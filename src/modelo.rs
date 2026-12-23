// =====================================================================
//  MODELO DE PICKS
//  1. Lee los partidos jugados de football-data.co.uk (gratis).
//  2. Calcula lo que se espera de cada equipo (goles, córners, tarjetas,
//     tiros y paradas) según cómo juega en casa / fuera y su forma reciente.
//  3. Con eso calcula la probabilidad de cada apuesta (Poisson o
//     binomial negativa) y la compara con la mejor cuota de las casas.
// =====================================================================

use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;

// ---------------------------------------------------------------------
//  Ajustes del modelo (los mismos que en la prueba con temporadas pasadas)
// ---------------------------------------------------------------------
pub const CUOTA_MIN: f64 = 1.50;
pub const CUOTA_MAX: f64 = 2.00;
pub const MAX_PICKS: usize = 3;
// Si una apuesta sale con más valor que esto, casi seguro es un error de datos
// (por ejemplo, la casa cuenta los tiros de otra forma). Se descarta.
const VALOR_MAXIMO: f64 = 0.25;
/// Cambiar a true para volver a meter los tiros en los picks
pub const TIROS_EN_PICKS: bool = false;
const VIDA_MEDIA_DIAS: f64 = 150.0; // un partido de hace 150 días pesa la mitad
const PESO_PREVIO: f64 = 6.0; // "partidos fantasma" con la media de la liga
const PESO_TIROS: f64 = 0.5; // goles: 50 % reales y 50 % estimados por tiros a puerta
const DIAS_HISTORIAL: i64 = 550; // usamos los partidos de los últimos ~18 meses

// ---------------------------------------------------------------------
//  Datos de un partido jugado (de football-data.co.uk)
// ---------------------------------------------------------------------
#[derive(Clone, Debug)]
pub struct PartidoJugado {
    pub fecha: NaiveDate,
    pub local: String,
    pub visitante: String,
    pub goles_l: f64,
    pub goles_v: f64,
    pub tiros_l: f64,
    pub tiros_v: f64,
    pub tiros_puerta_l: f64,
    pub tiros_puerta_v: f64,
    pub corners_l: f64,
    pub corners_v: f64,
    pub amarillas_l: f64,
    pub amarillas_v: f64,
}

/// Lee un archivo CSV de football-data.co.uk
pub fn leer_csv(texto: &str) -> Vec<PartidoJugado> {
    let texto = texto.trim_start_matches('\u{feff}'); // quita el BOM si lo hay
    let mut lineas = texto.lines();
    let Some(cabecera) = lineas.next() else {
        return Vec::new();
    };
    let columnas: Vec<&str> = cabecera.split(',').collect();
    let pos = |nombre: &str| columnas.iter().position(|c| c.trim() == nombre);

    let (Some(c_fecha), Some(c_l), Some(c_v)) = (pos("Date"), pos("HomeTeam"), pos("AwayTeam")) else {
        return Vec::new();
    };
    let nombres = ["FTHG", "FTAG", "HS", "AS", "HST", "AST", "HC", "AC", "HY", "AY"];
    let pos_num: Vec<Option<usize>> = nombres.iter().map(|n| pos(n)).collect();

    let mut partidos = Vec::new();
    for linea in lineas {
        let campos: Vec<&str> = linea.split(',').collect();
        let fecha = campos
            .get(c_fecha)
            .and_then(|f| NaiveDate::parse_from_str(f.trim(), "%d/%m/%Y").ok());
        let Some(fecha) = fecha else { continue };

        // Si falta algún número, el partido no se usa
        let mut v = [0.0; 10];
        let mut completo = true;
        for (i, p) in pos_num.iter().enumerate() {
            match p.and_then(|p| campos.get(p)).and_then(|t| t.trim().parse::<f64>().ok()) {
                Some(x) => v[i] = x,
                None => completo = false,
            }
        }
        if !completo {
            continue;
        }

        partidos.push(PartidoJugado {
            fecha,
            local: campos[c_l].trim().to_string(),
            visitante: campos[c_v].trim().to_string(),
            goles_l: v[0],
            goles_v: v[1],
            tiros_l: v[2],
            tiros_v: v[3],
            tiros_puerta_l: v[4],
            tiros_puerta_v: v[5],
            corners_l: v[6],
            corners_v: v[7],
            amarillas_l: v[8],
            amarillas_v: v[9],
        });
    }
    partidos
}

// ---------------------------------------------------------------------
//  Estadísticas que sabe predecir el modelo
// ---------------------------------------------------------------------
#[derive(Clone, Copy, PartialEq, Debug, Serialize, Deserialize)]
pub enum Estadistica {
    Goles,
    Corners,
    Amarillas,
    Tiros,
    Paradas,
}

impl Estadistica {
    pub fn nombre(&self) -> &'static str {
        match self {
            Estadistica::Goles => "goles",
            Estadistica::Corners => "córners",
            Estadistica::Amarillas => "tarjetas amarillas",
            Estadistica::Tiros => "tiros",
            Estadistica::Paradas => "paradas",
        }
    }

    /// Valor de la estadística (local, visitante) en un partido jugado.
    /// Para los goles se usa la mezcla de goles reales y tiros a puerta.
    fn valores(&self, p: &PartidoJugado, conversion: f64, mezclar_goles: bool) -> (f64, f64) {
        match self {
            Estadistica::Goles => {
                if mezclar_goles {
                    (
                        (1.0 - PESO_TIROS) * p.goles_l + PESO_TIROS * conversion * p.tiros_puerta_l,
                        (1.0 - PESO_TIROS) * p.goles_v + PESO_TIROS * conversion * p.tiros_puerta_v,
                    )
                } else {
                    (p.goles_l, p.goles_v)
                }
            }
            Estadistica::Corners => (p.corners_l, p.corners_v),
            Estadistica::Amarillas => (p.amarillas_l, p.amarillas_v),
            Estadistica::Tiros => (p.tiros_l, p.tiros_v),
            // Paradas del portero local = tiros a puerta del visitante que no fueron gol
            Estadistica::Paradas => (
                (p.tiros_puerta_v - p.goles_v).max(0.0),
                (p.tiros_puerta_l - p.goles_l).max(0.0),
            ),
        }
    }

    /// Córners y tarjetas varían más de lo que dice Poisson: usamos binomial negativa
    fn usa_binomial_negativa(&self) -> bool {
        matches!(self, Estadistica::Corners | Estadistica::Amarillas)
    }

    /// Valor mínimo exigido. En tiros el modelo es algo optimista, pedimos más.
    pub fn valor_minimo(&self) -> f64 {
        match self {
            Estadistica::Tiros => 0.06,
            _ => 0.03,
        }
    }
}

// ---------------------------------------------------------------------
//  Lo que se espera de un partido concreto
// ---------------------------------------------------------------------
pub struct Prevision {
    // media esperada (local, visitante) de cada estadística
    medias: HashMap<String, (f64, f64)>,
    // dispersión (varianza / media) del total y por equipo
    dispersion: HashMap<String, (f64, f64)>,
}

/// Calcula la previsión de un partido usando solo partidos jugados ANTES de `fecha`
pub fn prever(historial: &[PartidoJugado], local: &str, visitante: &str, fecha: NaiveDate) -> Option<Prevision> {
    let hist: Vec<&PartidoJugado> = historial
        .iter()
        .filter(|p| p.fecha < fecha && (fecha - p.fecha).num_days() <= DIAS_HISTORIAL)
        .collect();
    if hist.len() < 100 {
        return None;
    }

    // Cuántos goles salen por cada tiro a puerta en la liga
    let goles: f64 = hist.iter().map(|p| p.goles_l + p.goles_v).sum();
    let tiros_puerta: f64 = hist.iter().map(|p| p.tiros_puerta_l + p.tiros_puerta_v).sum();
    let conversion = if tiros_puerta > 0.0 { goles / tiros_puerta } else { 0.3 };

    // Peso de cada partido: los recientes cuentan más
    let pesos: Vec<f64> = hist
        .iter()
        .map(|p| 0.5_f64.powf((fecha - p.fecha).num_days() as f64 / VIDA_MEDIA_DIAS))
        .collect();

    let mut medias = HashMap::new();
    let mut dispersion = HashMap::new();

    for est in [
        Estadistica::Goles,
        Estadistica::Corners,
        Estadistica::Amarillas,
        Estadistica::Tiros,
        Estadistica::Paradas,
    ] {
        let valores: Vec<(f64, f64)> = hist.iter().map(|p| est.valores(p, conversion, true)).collect();

        // Media de la liga en casa y fuera
        let suma_pesos: f64 = pesos.iter().sum();
        let media_casa = valores.iter().zip(&pesos).map(|(v, w)| v.0 * w).sum::<f64>() / suma_pesos;
        let media_fuera = valores.iter().zip(&pesos).map(|(v, w)| v.1 * w).sum::<f64>() / suma_pesos;
        if media_casa <= 0.0 || media_fuera <= 0.0 {
            continue;
        }

        // Media de un equipo, mezclada con la de la liga ("partidos fantasma")
        let media_equipo = |es_suyo: &dyn Fn(&PartidoJugado) -> bool, coger: &dyn Fn(&(f64, f64)) -> f64, media_liga: f64| {
            let mut suma = PESO_PREVIO * media_liga;
            let mut total_pesos = PESO_PREVIO;
            for ((p, v), w) in hist.iter().zip(&valores).zip(&pesos) {
                if es_suyo(p) {
                    suma += coger(v) * w;
                    total_pesos += w;
                }
            }
            suma / total_pesos
        };

        let en_casa = |p: &PartidoJugado| p.local == local;
        let fuera = |p: &PartidoJugado| p.visitante == visitante;

        // Lo que hace el local EN CASA y lo que concede el visitante FUERA (y al revés)
        let ataque_local = media_equipo(&en_casa, &|v| v.0, media_casa) / media_casa;
        let concede_local = media_equipo(&en_casa, &|v| v.1, media_fuera) / media_fuera;
        let ataque_visit = media_equipo(&fuera, &|v| v.1, media_fuera) / media_fuera;
        let concede_visit = media_equipo(&fuera, &|v| v.0, media_casa) / media_casa;

        let esperado_local = media_casa * ataque_local * concede_visit;
        let esperado_visit = media_fuera * ataque_visit * concede_local;
        medias.insert(format!("{est:?}"), (esperado_local, esperado_visit));

        // Dispersión con los valores reales (sin mezclar)
        let reales: Vec<(f64, f64)> = hist.iter().map(|p| est.valores(p, conversion, false)).collect();
        let disp = |datos: Vec<f64>| -> f64 {
            let n = datos.len() as f64;
            let media = datos.iter().sum::<f64>() / n;
            let var = datos.iter().map(|x| (x - media).powi(2)).sum::<f64>() / (n - 1.0);
            if media > 0.0 { (var / media).max(1.0) } else { 1.0 }
        };
        let total = disp(reales.iter().map(|v| v.0 + v.1).collect());
        let equipo = (disp(reales.iter().map(|v| v.0).collect()) + disp(reales.iter().map(|v| v.1).collect())) / 2.0;
        dispersion.insert(format!("{est:?}"), (total, equipo));
    }

    Some(Prevision { medias, dispersion })
}

// ---------------------------------------------------------------------
//  Probabilidades
// ---------------------------------------------------------------------

/// Probabilidad de que salgan exactamente 0, 1, 2... (hasta `maximo`)
fn distribucion(media: f64, disp: f64, binomial_negativa: bool, maximo: usize) -> Vec<f64> {
    let mut p = vec![0.0; maximo + 1];
    if media <= 0.0 {
        p[0] = 1.0;
        return p;
    }
    if !binomial_negativa || disp <= 1.0001 {
        // Poisson
        p[0] = (-media).exp();
        for k in 1..=maximo {
            p[k] = p[k - 1] * media / k as f64;
        }
    } else {
        // Binomial negativa con la misma media y varianza = disp * media
        let q = 1.0 / disp;
        let r = media * q / (1.0 - q);
        p[0] = q.powf(r);
        for k in 1..=maximo {
            p[k] = p[k - 1] * (k as f64 - 1.0 + r) / k as f64 * (1.0 - q);
        }
    }
    p
}

/// Probabilidad de que la estadística sea MAYOR que la línea (ej. más de 9,5)
fn prob_mas_de(media: f64, disp: f64, binomial_negativa: bool, linea: f64) -> f64 {
    let dist = distribucion(media, disp, binomial_negativa, 80);
    let k = linea.floor() as usize;
    1.0 - dist.iter().take(k + 1).sum::<f64>()
}

/// A qué se refiere una apuesta
#[derive(Clone, Copy, PartialEq, Debug, Serialize, Deserialize)]
pub enum Alcance {
    Total,
    Local,
    Visitante,
}

/// Tipo de apuesta, ya traducida desde el catálogo de OddsPapi
#[derive(Clone, Debug, Serialize, Deserialize)]
pub enum Apuesta {
    Resultado(String),       // "1", "X", "2"
    DobleOportunidad(String), // "1X", "12", "2X"
    AmbosMarcan(bool),
    MasMenos { est: Estadistica, alcance: Alcance, linea: f64, mas: bool },
}

impl Prevision {
    /// Media esperada (local, visitante) de una estadística
    pub fn media(&self, est: Estadistica) -> Option<(f64, f64)> {
        self.medias.get(&format!("{est:?}")).copied()
    }

    /// Probabilidad de que salga una apuesta
    pub fn probabilidad(&self, apuesta: &Apuesta) -> Option<f64> {
        match apuesta {
            Apuesta::MasMenos { est, alcance, linea, mas } => {
                let (ml, mv) = *self.medias.get(&format!("{est:?}"))?;
                let (disp_total, disp_equipo) = *self.dispersion.get(&format!("{est:?}"))?;
                let bn = est.usa_binomial_negativa();
                let p = match alcance {
                    Alcance::Total => prob_mas_de(ml + mv, disp_total, bn, *linea),
                    Alcance::Local => prob_mas_de(ml, disp_equipo, bn, *linea),
                    Alcance::Visitante => prob_mas_de(mv, disp_equipo, bn, *linea),
                };
                Some(if *mas { p } else { 1.0 - p })
            }
            _ => {
                // Resultado, doble oportunidad y ambos marcan salen de los goles
                let (ml, mv) = *self.medias.get("Goles")?;
                let gl = distribucion(ml, 1.0, false, 12);
                let gv = distribucion(mv, 1.0, false, 12);
                let (mut p1, mut px, mut p2, mut ambos) = (0.0, 0.0, 0.0, 0.0);
                for (i, a) in gl.iter().enumerate() {
                    for (j, b) in gv.iter().enumerate() {
                        let p = a * b;
                        if i > j {
                            p1 += p;
                        } else if i == j {
                            px += p;
                        } else {
                            p2 += p;
                        }
                        if i > 0 && j > 0 {
                            ambos += p;
                        }
                    }
                }
                Some(match apuesta {
                    Apuesta::Resultado(r) => match r.as_str() {
                        "1" => p1,
                        "X" => px,
                        _ => p2,
                    },
                    Apuesta::DobleOportunidad(d) => match d.as_str() {
                        "1X" => p1 + px,
                        "12" => p1 + p2,
                        _ => px + p2,
                    },
                    Apuesta::AmbosMarcan(si) => {
                        if *si { ambos } else { 1.0 - ambos }
                    }
                    _ => return None,
                })
            }
        }
    }
}

/// Texto que ve el usuario. Ej: "Sevilla: más de 4,5 córners"
pub fn texto_apuesta(apuesta: &Apuesta, local: &str, visitante: &str) -> String {
    let linea_es = |l: f64| format!("{l:.1}").replace('.', ",");
    match apuesta {
        Apuesta::Resultado(r) => match r.as_str() {
            "1" => format!("Gana {local}"),
            "X" => "Empate".to_string(),
            _ => format!("Gana {visitante}"),
        },
        Apuesta::DobleOportunidad(d) => match d.as_str() {
            "1X" => format!("{local} o empate"),
            "12" => format!("Gana {local} o {visitante} (no empate)"),
            _ => format!("{visitante} o empate"),
        },
        Apuesta::AmbosMarcan(si) => format!("Ambos marcan: {}", if *si { "Sí" } else { "No" }),
        Apuesta::MasMenos { est, alcance, linea, mas } => {
            let cuanto = format!("{} {} {}", if *mas { "más de" } else { "menos de" }, linea_es(*linea), est.nombre());
            match (alcance, est) {
                (Alcance::Total, _) => primera_mayuscula(&format!("{cuanto} en el partido")),
                (Alcance::Local, Estadistica::Paradas) => format!("Portero del {local}: {cuanto}"),
                (Alcance::Visitante, Estadistica::Paradas) => format!("Portero del {visitante}: {cuanto}"),
                (Alcance::Local, _) => format!("{local}: {cuanto}"),
                (Alcance::Visitante, _) => format!("{visitante}: {cuanto}"),
            }
        }
    }
}

fn primera_mayuscula(texto: &str) -> String {
    let mut c = texto.chars();
    match c.next() {
        Some(p) => p.to_uppercase().collect::<String>() + c.as_str(),
        None => String::new(),
    }
}

/// ¿Ha salido la apuesta? (para el historial de aciertos)
pub fn comprobar(apuesta: &Apuesta, p: &PartidoJugado) -> bool {
    match apuesta {
        Apuesta::Resultado(r) => match r.as_str() {
            "1" => p.goles_l > p.goles_v,
            "X" => p.goles_l == p.goles_v,
            _ => p.goles_l < p.goles_v,
        },
        Apuesta::DobleOportunidad(d) => match d.as_str() {
            "1X" => p.goles_l >= p.goles_v,
            "12" => p.goles_l != p.goles_v,
            _ => p.goles_l <= p.goles_v,
        },
        Apuesta::AmbosMarcan(si) => (p.goles_l > 0.0 && p.goles_v > 0.0) == *si,
        Apuesta::MasMenos { est, alcance, linea, mas } => {
            let (l, v) = est.valores(p, 0.0, false);
            let valor = match alcance {
                Alcance::Total => l + v,
                Alcance::Local => l,
                Alcance::Visitante => v,
            };
            (valor > *linea) == *mas
        }
    }
}

// ---------------------------------------------------------------------
//  Catálogo de mercados de OddsPapi -> nuestras apuestas
// ---------------------------------------------------------------------

/// Traduce el catálogo (/markets) a: id de mercado -> (id de resultado -> apuesta)
pub fn traducir_catalogo(catalogo: &Value) -> HashMap<String, HashMap<String, Apuesta>> {
    let lista = if catalogo.is_array() { catalogo } else { &catalogo["data"] };
    let mut mapa = HashMap::new();

    for m in lista.as_array().cloned().unwrap_or_default() {
        if m["period"].as_str() != Some("fulltime") {
            continue; // solo partido completo (sin primera parte, prórroga...)
        }
        let tipo = m["marketType"].as_str().unwrap_or("");
        let linea = m["handicap"].as_f64().unwrap_or(0.0);
        let id_mercado = texto(&m["marketId"]);

        // Más/menos: solo líneas ",5" (sin devoluciones)
        let mas_menos = |est: Estadistica, alcance: Alcance| -> Option<(Estadistica, Alcance)> {
            if (linea.fract() - 0.5).abs() < 1e-9 { Some((est, alcance)) } else { None }
        };
        let tipo_mm = match tipo {
            "totals" => mas_menos(Estadistica::Goles, Alcance::Total),
            "teamtotals-team1" => mas_menos(Estadistica::Goles, Alcance::Local),
            "teamtotals-team2" => mas_menos(Estadistica::Goles, Alcance::Visitante),
            "totals-corners" => mas_menos(Estadistica::Corners, Alcance::Total),
            "teamtotals-corners-team1" => mas_menos(Estadistica::Corners, Alcance::Local),
            "teamtotals-corners-team2" => mas_menos(Estadistica::Corners, Alcance::Visitante),
            "totals-yellow-cards" => mas_menos(Estadistica::Amarillas, Alcance::Total),
            "teamtotals-yellow-cards-team1" => mas_menos(Estadistica::Amarillas, Alcance::Local),
            "teamtotals-yellow-cards-team2" => mas_menos(Estadistica::Amarillas, Alcance::Visitante),
            "totals-shots" => mas_menos(Estadistica::Tiros, Alcance::Total),
            "teamtotals-shots-team1" => mas_menos(Estadistica::Tiros, Alcance::Local),
            "teamtotals-shots-team2" => mas_menos(Estadistica::Tiros, Alcance::Visitante),
            "totals-saves" => mas_menos(Estadistica::Paradas, Alcance::Total),
            "teamtotals-saves-team1" => mas_menos(Estadistica::Paradas, Alcance::Local),
            "teamtotals-saves-team2" => mas_menos(Estadistica::Paradas, Alcance::Visitante),
            _ => None,
        };

        let mut resultados = HashMap::new();
        for o in m["outcomes"].as_array().cloned().unwrap_or_default() {
            let id = texto(&o["outcomeId"]);
            let nombre = o["outcomeName"].as_str().unwrap_or("");
            let apuesta = match (tipo, nombre) {
                ("1x2", "1" | "X" | "2") => Some(Apuesta::Resultado(nombre.to_string())),
                ("doublechance", "1X" | "12" | "2X") => Some(Apuesta::DobleOportunidad(nombre.to_string())),
                ("bothteamsscore", "Yes") => Some(Apuesta::AmbosMarcan(true)),
                ("bothteamsscore", "No") => Some(Apuesta::AmbosMarcan(false)),
                (_, "Over" | "Under") => tipo_mm.map(|(est, alcance)| Apuesta::MasMenos {
                    est,
                    alcance,
                    linea,
                    mas: nombre == "Over",
                }),
                _ => None,
            };
            if let Some(a) = apuesta {
                resultados.insert(id, a);
            }
        }
        if !resultados.is_empty() {
            mapa.insert(id_mercado, resultados);
        }
    }
    mapa
}

fn texto(v: &Value) -> String {
    match v {
        Value::String(s) => s.clone(),
        Value::Null => String::new(),
        otro => otro.to_string(),
    }
}

// ---------------------------------------------------------------------
//  Nombres de equipos: OddsPapi -> football-data
// ---------------------------------------------------------------------

/// Palabras clave (en orden: Espanyol antes que Barcelona, Atlético antes que Real Madrid)
const EQUIPOS: [(&str, &[&str]); 24] = [
    ("Espanol", &["espanyol", "espanol"]),
    ("Ath Madrid", &["atletico", "atletico madrid"]),
    ("Ath Bilbao", &["athletic"]),
    ("Real Madrid", &["real madrid"]),
    ("Barcelona", &["barcelona"]),
    ("Sociedad", &["sociedad"]),
    ("Betis", &["betis"]),
    ("Celta", &["celta"]),
    ("Vallecano", &["rayo", "vallecano"]),
    ("Santander", &["racing"]),
    ("La Coruna", &["coruna", "deportivo la"]),
    ("Alaves", &["alaves"]),
    ("Elche", &["elche"]),
    ("Getafe", &["getafe"]),
    ("Girona", &["girona"]),
    ("Levante", &["levante"]),
    ("Mallorca", &["mallorca"]),
    ("Osasuna", &["osasuna"]),
    ("Oviedo", &["oviedo"]),
    ("Sevilla", &["sevilla"]),
    ("Valencia", &["valencia"]),
    ("Villarreal", &["villarreal"]),
    ("Malaga", &["malaga"]),
    ("Las Palmas", &["las palmas"]),
];

/// Quita tildes y pasa a minúsculas
fn normalizar(nombre: &str) -> String {
    nombre
        .to_lowercase()
        .chars()
        .map(|c| match c {
            'á' | 'à' | 'ä' => 'a',
            'é' | 'è' | 'ë' => 'e',
            'í' | 'ì' | 'ï' => 'i',
            'ó' | 'ò' | 'ö' => 'o',
            'ú' | 'ù' | 'ü' => 'u',
            'ñ' => 'n',
            otro => otro,
        })
        .collect()
}

/// Nombre corto y bonito que se enseña en la app (football-data -> app)
const NOMBRES_APP: [(&str, &str); 24] = [
    ("Espanol", "Espanyol"),
    ("Ath Madrid", "Atlético de Madrid"),
    ("Ath Bilbao", "Athletic Club"),
    ("Real Madrid", "Real Madrid"),
    ("Barcelona", "Barcelona"),
    ("Sociedad", "Real Sociedad"),
    ("Betis", "Betis"),
    ("Celta", "Celta de Vigo"),
    ("Vallecano", "Rayo Vallecano"),
    ("Santander", "Racing de Santander"),
    ("La Coruna", "Deportivo"),
    ("Alaves", "Alavés"),
    ("Elche", "Elche"),
    ("Getafe", "Getafe"),
    ("Girona", "Girona"),
    ("Levante", "Levante"),
    ("Mallorca", "Mallorca"),
    ("Osasuna", "Osasuna"),
    ("Oviedo", "Real Oviedo"),
    ("Sevilla", "Sevilla"),
    ("Valencia", "Valencia"),
    ("Villarreal", "Villarreal"),
    ("Malaga", "Málaga"),
    ("Las Palmas", "Las Palmas"),
];

// --- Premier League (football-data E0) ---
// Palabras clave en orden: las de dos palabras ("manchester city", "west ham")
// antes que las sueltas, para no confundir equipos.
const EQUIPOS_PREMIER: [(&str, &[&str]); 46] = [
    ("Man City", &["manchester city", "man city"]),
    ("Man United", &["manchester united", "manchester utd", "man united", "man utd"]),
    ("Sheffield United", &["sheffield united", "sheffield utd"]),
    ("Sheffield Weds", &["sheffield wednesday", "sheffield weds"]),
    ("West Ham", &["west ham"]),
    ("West Brom", &["west brom"]),
    ("Nott'm Forest", &["nottingham", "nott'm"]),
    ("Wolves", &["wolverhampton", "wolves"]),
    ("Tottenham", &["tottenham"]),
    ("Newcastle", &["newcastle"]),
    ("Brighton", &["brighton"]),
    ("Crystal Palace", &["crystal palace"]),
    ("Aston Villa", &["aston villa"]),
    ("Bristol City", &["bristol city"]),
    ("QPR", &["queens park", "qpr"]),
    ("Arsenal", &["arsenal"]),
    ("Bournemouth", &["bournemouth"]),
    ("Brentford", &["brentford"]),
    ("Burnley", &["burnley"]),
    ("Chelsea", &["chelsea"]),
    ("Coventry", &["coventry"]),
    ("Everton", &["everton"]),
    ("Fulham", &["fulham"]),
    ("Hull", &["hull city"]),
    ("Ipswich", &["ipswich"]),
    ("Leeds", &["leeds"]),
    ("Leicester", &["leicester"]),
    ("Liverpool", &["liverpool"]),
    ("Southampton", &["southampton"]),
    ("Sunderland", &["sunderland"]),
    ("Luton", &["luton"]),
    ("Norwich", &["norwich"]),
    ("Watford", &["watford"]),
    ("Middlesbrough", &["middlesbrough"]),
    ("Stoke", &["stoke"]),
    ("Swansea", &["swansea"]),
    ("Cardiff", &["cardiff"]),
    ("Millwall", &["millwall"]),
    ("Blackburn", &["blackburn"]),
    ("Derby", &["derby county"]),
    ("Preston", &["preston"]),
    ("Portsmouth", &["portsmouth"]),
    ("Wrexham", &["wrexham"]),
    ("Birmingham", &["birmingham"]),
    ("Charlton", &["charlton"]),
    ("Oxford", &["oxford"]),
];

/// Nombre que se enseña en la app para cada equipo de la Premier (football-data -> app)
const NOMBRES_APP_PREMIER: [(&str, &str); 46] = [
    ("Man City", "Manchester City"),
    ("Man United", "Manchester United"),
    ("Sheffield United", "Sheffield United"),
    ("Sheffield Weds", "Sheffield Wednesday"),
    ("West Ham", "West Ham"),
    ("West Brom", "West Brom"),
    ("Nott'm Forest", "Nottingham Forest"),
    ("Wolves", "Wolves"),
    ("Tottenham", "Tottenham"),
    ("Newcastle", "Newcastle"),
    ("Brighton", "Brighton"),
    ("Crystal Palace", "Crystal Palace"),
    ("Aston Villa", "Aston Villa"),
    ("Bristol City", "Bristol City"),
    ("QPR", "QPR"),
    ("Arsenal", "Arsenal"),
    ("Bournemouth", "Bournemouth"),
    ("Brentford", "Brentford"),
    ("Burnley", "Burnley"),
    ("Chelsea", "Chelsea"),
    ("Coventry", "Coventry"),
    ("Everton", "Everton"),
    ("Fulham", "Fulham"),
    ("Hull", "Hull City"),
    ("Ipswich", "Ipswich"),
    ("Leeds", "Leeds"),
    ("Leicester", "Leicester"),
    ("Liverpool", "Liverpool"),
    ("Southampton", "Southampton"),
    ("Sunderland", "Sunderland"),
    ("Luton", "Luton"),
    ("Norwich", "Norwich"),
    ("Watford", "Watford"),
    ("Middlesbrough", "Middlesbrough"),
    ("Stoke", "Stoke"),
    ("Swansea", "Swansea"),
    ("Cardiff", "Cardiff"),
    ("Millwall", "Millwall"),
    ("Blackburn", "Blackburn"),
    ("Derby", "Derby"),
    ("Preston", "Preston"),
    ("Portsmouth", "Portsmouth"),
    ("Wrexham", "Wrexham"),
    ("Birmingham", "Birmingham"),
    ("Charlton", "Charlton"),
    ("Oxford", "Oxford"),
];

/// Nombre de football-data de un equipo según la liga ("SP1" = LaLiga, "E0" = Premier)
pub fn nombre_fd_liga(codigo_liga: &str, nombre_oddspapi: &str) -> Option<&'static str> {
    match codigo_liga {
        "SP1" => nombre_football_data(nombre_oddspapi),
        "E0" => {
            let n = normalizar(nombre_oddspapi);
            EQUIPOS_PREMIER
                .iter()
                .find(|(_, claves)| claves.iter().any(|c| n.contains(c)))
                .map(|(fd, _)| *fd)
        }
        _ => None,
    }
}

/// Nombre de la app de un equipo según la liga (o None si no se conoce)
pub fn nombre_app_liga(codigo_liga: &str, nombre_oddspapi: &str) -> Option<String> {
    let fd = nombre_fd_liga(codigo_liga, nombre_oddspapi)?;
    Some(match codigo_liga {
        "E0" => NOMBRES_APP_PREMIER.iter().find(|(f, _)| *f == fd).map_or(fd, |(_, app)| *app).to_string(),
        _ => nombre_desde_fd(fd),
    })
}

/// Nombre de la app a partir del nombre de football-data
fn nombre_desde_fd(fd: &str) -> String {
    NOMBRES_APP
        .iter()
        .find(|(f, _)| *f == fd)
        .map_or_else(|| fd.to_string(), |(_, app)| app.to_string())
}

/// Nombre de la app a partir del nombre de OddsPapi ("RC Deportivo de A Coruna" -> "Deportivo")
#[allow(dead_code)] // lo usa src/bin/exportar_paridad.rs
pub fn nombre_app(nombre_oddspapi: &str) -> String {
    match nombre_football_data(nombre_oddspapi) {
        Some(fd) => nombre_desde_fd(fd),
        None => nombre_oddspapi.to_string(),
    }
}

/// Busca el nombre de football-data de un equipo de OddsPapi
pub fn nombre_football_data(nombre_oddspapi: &str) -> Option<&'static str> {
    let n = normalizar(nombre_oddspapi);
    EQUIPOS
        .iter()
        .find(|(_, claves)| claves.iter().any(|c| n.contains(c)))
        .map(|(fd, _)| *fd)
}

// ---------------------------------------------------------------------
//  Elegir la mejor apuesta de un partido
// ---------------------------------------------------------------------

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Pick {
    pub id_partido: String,
    pub fecha: String,
    pub local: String,
    pub visitante: String,
    pub local_fd: String,
    pub visitante_fd: String,
    pub texto: String,
    pub categoria: String,
    pub cuota: f64,
    pub casa: String,
    pub probabilidad: f64, // en %
    pub valor: f64,        // en %
    pub apuesta: Apuesta,
    // Liga del pick ("LaLiga", "Premier League"). Los picks antiguos no la tienen: son de LaLiga.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub liga: Option<String>,
    // Datos que explican el pick (los picks antiguos no lo tienen)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub detalle: Option<Detalle>,
}

/// Cuota de una casa para la apuesta del pick
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct CuotaCasa {
    pub casa: String,
    pub cuota: f64,
}

/// Un partido reciente de un equipo, para la pantalla de detalle
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct PartidoDetalle {
    pub fecha: String,     // "06/12"
    pub rival: String,     // "Betis"
    pub marcador: String,  // "2-1" (local-visitante)
    pub resultado: String, // "V", "E" o "D" (visto desde el equipo)
    pub dato: f64,         // la estadística del pick en ese partido
}

/// Todo lo que enseña la pantalla "Por qué este pick"
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Detalle {
    pub explicacion: String,
    pub prob_casa: f64,          // lo que cree la casa (100 / cuota), en %
    pub estadistica: String,     // "goles", "córners"...
    pub esperado_local: f64,     // lo que espera el modelo de cada equipo
    pub esperado_visitante: f64,
    pub cuotas: Vec<CuotaCasa>,  // la misma apuesta en cada casa
    pub forma_local: String,     // últimos 5 partidos, ej. "VVEDV" (el último a la derecha)
    pub forma_visitante: String,
    pub titulo_local: String,    // "Sevilla en casa"
    pub titulo_visitante: String,
    pub etiqueta_local: String,  // qué significa el dato: "goles marcados"
    pub etiqueta_visitante: String,
    pub ultimos_local: Vec<PartidoDetalle>,
    pub ultimos_visitante: Vec<PartidoDetalle>,
}

/// Recorre todas las cuotas de todas las casas y devuelve la apuesta con más valor
#[allow(clippy::too_many_arguments)]
pub fn mejor_apuesta(
    casas_api: &Value,
    casas: &[(&str, &str)],
    catalogo: &HashMap<String, HashMap<String, Apuesta>>,
    prevision: &Prevision,
    id_partido: &str,
    fecha: &str,
    local: &str,
    visitante: &str,
    local_fd: &str,
    visitante_fd: &str,
    jugados: &[PartidoJugado],
    dia: NaiveDate,
) -> Option<Pick> {
    // 1. Mejor cuota de cada apuesta entre todas las casas
    let mut mejores: HashMap<String, (f64, String, Apuesta)> = HashMap::new();
    // y la cuota de cada casa (para enseñarlas en el detalle)
    let mut todas: HashMap<String, Vec<CuotaCasa>> = HashMap::new();
    for (codigo, nombre_casa) in casas {
        let casa = &casas_api[*codigo];
        if casa.is_null() || casa["suspended"].as_bool() == Some(true) {
            continue;
        }
        let Some(mercados) = casa["markets"].as_object() else { continue };
        for (id_mercado, mercado) in mercados {
            let Some(resultados) = catalogo.get(id_mercado) else { continue };
            for (id_resultado, apuesta) in resultados {
                let precio = &mercado["outcomes"][id_resultado]["players"]["0"];
                if precio["active"].as_bool() == Some(false) {
                    continue;
                }
                let cuota = precio["price"].as_f64().unwrap_or(0.0);
                let clave = format!("{id_mercado}-{id_resultado}");
                if cuota > 1.0 {
                    todas.entry(clave.clone()).or_default().push(CuotaCasa {
                        casa: nombre_casa.to_string(),
                        cuota,
                    });
                }
                if cuota > mejores.get(&clave).map_or(0.0, |m| m.0) {
                    mejores.insert(clave, (cuota, nombre_casa.to_string(), apuesta.clone()));
                }
            }
        }
    }

    // 2. De las que están en el rango de cuota, la de más valor
    // Recorremos las apuestas siempre en el mismo orden (el HashMap no tiene orden fijo)
    let mut lista: Vec<(String, (f64, String, Apuesta))> = mejores.into_iter().collect();
    lista.sort_by(|a, b| a.0.cmp(&b.0));

    let mut mejor: Option<(Pick, String)> = None;
    let mut mejor_valor = f64::NEG_INFINITY; // valor sin redondear de la mejor apuesta
    for (clave, (cuota, casa, apuesta)) in lista {
        if !(CUOTA_MIN..=CUOTA_MAX).contains(&cuota) {
            continue;
        }
        let Some(prob) = prevision.probabilidad(&apuesta) else { continue };
        let valor = prob * cuota - 1.0;
        // Con la variable MOSTRAR_TODO se ven todas las apuestas analizadas
        if std::env::var("MOSTRAR_TODO").is_ok() {
            println!(
                "      {:<48} {:.2} ({:<7}) prob {:5.1} %  valor {:+6.1} %",
                texto_apuesta(&apuesta, local, visitante), cuota, casa, prob * 100.0, valor * 100.0
            );
        }
        let minimo = match &apuesta {
            Apuesta::MasMenos { est, .. } => est.valor_minimo(),
            _ => 0.03,
        };
        if valor < minimo || valor > VALOR_MAXIMO {
            continue;
        }
        // Los tiros no se usan para los picks hasta comprobar que las casas
        // los cuentan igual que football-data (el modelo exageraba en ese mercado)
        if !TIROS_EN_PICKS {
            if let Apuesta::MasMenos { est: Estadistica::Tiros, .. } = &apuesta {
                continue;
            }
        }
        if valor > mejor_valor {
            mejor_valor = valor;
            let categoria = match &apuesta {
                Apuesta::MasMenos { est, .. } => est.nombre().to_string(),
                Apuesta::AmbosMarcan(_) => "ambos marcan".to_string(),
                _ => "resultado".to_string(),
            };
            mejor = Some((Pick {
                id_partido: id_partido.to_string(),
                fecha: fecha.to_string(),
                local: local.to_string(),
                visitante: visitante.to_string(),
                local_fd: local_fd.to_string(),
                visitante_fd: visitante_fd.to_string(),
                texto: texto_apuesta(&apuesta, local, visitante),
                categoria,
                cuota,
                casa,
                probabilidad: (prob * 1000.0).round() / 10.0,
                valor: (valor * 1000.0).round() / 10.0,
                apuesta,
                liga: None,
                detalle: None,
            }, clave));
        }
    }

    // 3. Datos que explican el pick elegido
    let (mut pick, clave) = mejor?;
    let mut cuotas = todas.remove(&clave).unwrap_or_default();
    cuotas.sort_by(|a, b| b.cuota.total_cmp(&a.cuota));
    pick.detalle = Some(crear_detalle(&pick, prevision, jugados, local_fd, visitante_fd, dia, cuotas));
    Some(pick)
}

// ---------------------------------------------------------------------
//  Detalle del pick ("Por qué este pick")
// ---------------------------------------------------------------------

/// Número con coma: es(1.25, 1) -> "1,3"
fn es(x: f64, decimales: usize) -> String {
    format!("{x:.decimales$}").replace('.', ",")
}

/// Últimos `n` partidos de un equipo antes del día del pick (el más reciente primero).
/// `sitio`: Some(true) solo en casa, Some(false) solo fuera, None todos.
fn ultimos<'a>(jugados: &'a [PartidoJugado], equipo: &str, sitio: Option<bool>, dia: NaiveDate, n: usize) -> Vec<&'a PartidoJugado> {
    let mut lista: Vec<&PartidoJugado> = jugados
        .iter()
        .filter(|p| p.fecha < dia)
        .filter(|p| match sitio {
            Some(true) => p.local == equipo,
            Some(false) => p.visitante == equipo,
            None => p.local == equipo || p.visitante == equipo,
        })
        .collect();
    lista.sort_by(|a, b| b.fecha.cmp(&a.fecha));
    lista.truncate(n);
    lista
}

/// "V", "E" o "D" visto desde el equipo
fn resultado_de(p: &PartidoJugado, equipo: &str) -> &'static str {
    let (mios, suyos) = if p.local == equipo { (p.goles_l, p.goles_v) } else { (p.goles_v, p.goles_l) };
    if mios > suyos {
        "V"
    } else if mios == suyos {
        "E"
    } else {
        "D"
    }
}

fn crear_detalle(
    pick: &Pick,
    prevision: &Prevision,
    jugados: &[PartidoJugado],
    local_fd: &str,
    visitante_fd: &str,
    dia: NaiveDate,
    cuotas: Vec<CuotaCasa>,
) -> Detalle {
    let local = pick.local.as_str();
    let visitante = pick.visitante.as_str();

    // Qué estadística mirar y qué dato enseñar de cada partido reciente:
    // (estadística, etiqueta local, etiqueta visitante, dato del local en casa, dato del visitante fuera)
    type Dato = fn(f64, f64) -> f64;
    let a_favor_local: Dato = |l, _| l;
    let en_contra_local: Dato = |_, v| v;
    let suma: Dato = |l, v| l + v;
    let etiquetas = |est: Estadistica| -> (&'static str, &'static str) {
        match est {
            Estadistica::Goles => ("goles marcados", "goles encajados"),
            Estadistica::Corners => ("córners a favor", "córners en contra"),
            Estadistica::Amarillas => ("amarillas propias", "amarillas del rival"),
            Estadistica::Tiros => ("tiros hechos", "tiros recibidos"),
            Estadistica::Paradas => ("paradas de su portero", "paradas del portero rival"),
        }
    };
    let (est, etiqueta_l, etiqueta_v, dato_l, dato_v): (Estadistica, String, String, Dato, Dato) = match &pick.apuesta {
        Apuesta::MasMenos { est, alcance, .. } => {
            let (favor, contra) = etiquetas(*est);
            match alcance {
                // Lo que hace el local en casa y lo que concede el visitante fuera
                Alcance::Local => (*est, favor.into(), contra.into(), a_favor_local, a_favor_local),
                // Lo que concede el local en casa y lo que hace el visitante fuera
                Alcance::Visitante => (*est, contra.into(), favor.into(), en_contra_local, en_contra_local),
                Alcance::Total => {
                    let t = format!("{} en el partido", est.nombre());
                    (*est, t.clone(), t, suma, suma)
                }
            }
        }
        // 1X2, doble oportunidad y ambos marcan: goles de cada uno
        _ => (Estadistica::Goles, "goles marcados".into(), "goles marcados".into(), a_favor_local, en_contra_local),
    };

    // Partidos recientes: el local en casa y el visitante fuera
    let filas = |lista: Vec<&PartidoJugado>, equipo: &str, en_casa: bool, dato: Dato| -> Vec<PartidoDetalle> {
        lista
            .into_iter()
            .map(|p| {
                let (l, v) = est.valores(p, 0.0, false);
                PartidoDetalle {
                    fecha: p.fecha.format("%d/%m").to_string(),
                    rival: nombre_desde_fd(if en_casa { &p.visitante } else { &p.local }),
                    marcador: format!("{}-{}", p.goles_l, p.goles_v),
                    resultado: resultado_de(p, equipo).to_string(),
                    dato: dato(l, v),
                }
            })
            .collect()
    };
    let ultimos_local = filas(ultimos(jugados, local_fd, Some(true), dia, 5), local_fd, true, dato_l);
    let ultimos_visitante = filas(ultimos(jugados, visitante_fd, Some(false), dia, 5), visitante_fd, false, dato_v);

    // Forma: últimos 5 partidos (en casa o fuera), el más reciente a la derecha
    let forma = |equipo: &str| -> String {
        ultimos(jugados, equipo, None, dia, 5).iter().rev().map(|p| resultado_de(p, equipo)).collect()
    };

    // Lo que espera el modelo
    let (esp_l, esp_v) = prevision.media(est).unwrap_or((0.0, 0.0));
    let prob = pick.probabilidad;
    let prob_casa = 100.0 / pick.cuota;

    let mut explicacion = match &pick.apuesta {
        Apuesta::MasMenos { est, alcance, linea, mas } => {
            let (esperado, quien) = match alcance {
                Alcance::Total => (esp_l + esp_v, "entre los dos equipos".to_string()),
                Alcance::Local if *est == Estadistica::Paradas => (esp_l, format!("del portero del {local}")),
                Alcance::Visitante if *est == Estadistica::Paradas => (esp_v, format!("del portero del {visitante}")),
                Alcance::Local => (esp_l, format!("del {local}")),
                Alcance::Visitante => (esp_v, format!("del {visitante}")),
            };
            format!(
                "El modelo espera {} {} {quien}. La línea es {}, así que calcula un {} % de que haya {} de {}.",
                es(esperado, 1),
                est.nombre(),
                es(*linea, 1),
                es(prob, 1),
                if *mas { "más" } else { "menos" },
                es(*linea, 1)
            )
        }
        otra => {
            let p = |r: &str| prevision.probabilidad(&Apuesta::Resultado(r.to_string())).unwrap_or(0.0) * 100.0;
            let mut t = format!(
                "Goles esperados: {local} {} - {} {visitante}. Con eso, el modelo da: gana {local} {} %, empate {} %, gana {visitante} {} %.",
                es(esp_l, 1), es(esp_v, 1), es(p("1"), 1), es(p("X"), 1), es(p("2"), 1)
            );
            if matches!(otra, Apuesta::AmbosMarcan(_)) {
                let ambos = prevision.probabilidad(&Apuesta::AmbosMarcan(true)).unwrap_or(0.0) * 100.0;
                t.push_str(&format!(" Que marquen los dos: {} %.", es(ambos, 1)));
            }
            t
        }
    };
    explicacion.push_str(&format!(
        " La cuota {} de {} equivale a un {} %: es lo que cree la casa. El modelo le da un {} %, por eso el pick tiene un valor de +{} %.",
        es(pick.cuota, 2), pick.casa, es(prob_casa, 1), es(prob, 1), es(pick.valor, 1)
    ));

    Detalle {
        explicacion,
        prob_casa: (prob_casa * 10.0).round() / 10.0,
        estadistica: est.nombre().to_string(),
        esperado_local: (esp_l * 100.0).round() / 100.0,
        esperado_visitante: (esp_v * 100.0).round() / 100.0,
        cuotas,
        forma_local: forma(local_fd),
        forma_visitante: forma(visitante_fd),
        titulo_local: format!("{local} en casa"),
        titulo_visitante: format!("{visitante} fuera"),
        etiqueta_local: etiqueta_l,
        etiqueta_visitante: etiqueta_v,
        ultimos_local,
        ultimos_visitante,
    }
}
