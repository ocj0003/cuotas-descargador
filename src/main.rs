// =====================================================================
//  DESCARGADOR DE CUOTAS (versión OddsPapi)
//  1. Pide a la API los partidos de LaLiga, Premier y Champions de los próximos días.
//  2. Pide las cuotas de bet365, Winamax y Betway (España) por torneo:
//     una petición por casa trae las 3 ligas a la vez.
//  3. Busca la mejor cuota de cada resultado (1, X, 2).
//  4. Con las estadísticas de football-data.co.uk elige los 3 picks de la jornada
//     de cada liga con modelo (LaLiga y Premier; la Champions solo tiene cuotas).
//  5. Lo guarda todo en cuotas.json (lo que lee la app) y apunta los picks
//     en historial.json para llevar la cuenta de aciertos y fallos.
// =====================================================================

mod modelo;
mod tenis;

use modelo::{PartidoJugado, Pick};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, HashMap};
use std::env;
use std::fs;

const URL_API_REAL: &str = "https://api.oddspapi.io/v4";

/// Dirección de la API. Solo para pruebas en local se puede cambiar con ODDSPAPI_URL.
fn url_api() -> String {
    env::var("ODDSPAPI_URL").unwrap_or_else(|_| URL_API_REAL.to_string())
}

// Fútbol = 10 (según la documentación de OddsPapi)
const ID_FUTBOL: u32 = 10;

/// Una competición: id en OddsPapi, nombre que ve el usuario y sus estadísticas.
#[derive(Clone, Copy)]
struct Liga {
    id: u64,
    nombre: &'static str,
    // Archivo de football-data.co.uk con sus partidos ("SP1", "E0"). Sin él no hay modelo ni picks.
    codigo_fd: Option<&'static str>,
    // Carpeta donde se guarda la copia de sus estadísticas
    carpeta: &'static str,
}

impl Liga {
    fn con_picks(&self) -> bool {
        self.codigo_fd.is_some()
    }
}

// Ids de la documentación de OddsPapi: LaLiga 8, Premier League 17, Champions 7.
// OJO: la petición por torneo admite como mucho 3 torneos.
// La Premier se validó con 3 temporadas (informes/premier/resultado.txt).
const LIGAS: [Liga; 3] = [
    Liga { id: 8, nombre: "LaLiga", codigo_fd: Some("SP1"), carpeta: "estadisticas" },
    Liga { id: 17, nombre: "Premier League", codigo_fd: Some("E0"), carpeta: "estadisticas/premier" },
    Liga { id: 7, nombre: "Champions League", codigo_fd: None, carpeta: "" },
];

// Cuántos días hacia delante buscamos partidos
const DIAS: i64 = 7;

// Máximo de partidos por liga y ejecución (con la petición por torneo no gastan peticiones)
const MAX_PARTIDOS_LIGA: usize = 20;

// Plan B: si la petición por torneo falla, se piden las cuotas partido a partido
// (como antes), solo de LaLiga y como mucho estos partidos.
// OJO: cada partido gasta 1 petición, y el plan gratis tiene 250 al mes.
const MAX_PARTIDOS_RESCATE: usize = 8;

// La API pide esperar al menos 1 segundo entre peticiones
const ESPERA_MS: u64 = 1100;

// Casas que queremos comparar: (código en la API, nombre bonito)
const CASAS: [(&str, &str); 3] = [
    ("bet365.es", "bet365"),
    ("winamax.es", "Winamax"),
    ("betway.es", "Betway"),
];

// En la API, el mercado 1X2 es el 101 y los resultados son:
// 101 = gana local, 102 = empate, 103 = gana visitante
const MERCADO_1X2: &str = "101";
const RESULTADO_LOCAL: &str = "101";
const RESULTADO_EMPATE: &str = "102";
const RESULTADO_VISITANTE: &str = "103";

// Cuotas de jugadores que buscamos: (mercado, resultado, tipo, mínimo)
// "mínimo" = cuántos hacen falta para ganar. Ej: "más de 2,5 paradas" = 3 o más.
// Tiros a puerta: mercado 10753 (lo tienen bet365 y Winamax)
// Paradas: mercados 102751 a 102769 (lo tiene Winamax)
const MERCADOS_JUGADOR: [(&str, &str, &str, u32); 18] = [
    ("10753", "10754", "tiros_a_puerta", 1),
    ("10753", "10755", "tiros_a_puerta", 2),
    ("10753", "10756", "tiros_a_puerta", 3),
    ("10753", "10757", "tiros_a_puerta", 4),
    ("102624", "102624", "tiros_a_puerta", 1),
    ("102626", "102626", "tiros_a_puerta", 2),
    ("102628", "102628", "tiros_a_puerta", 3),
    ("102630", "102630", "tiros_a_puerta", 4),
    ("102751", "102751", "paradas", 1),
    ("102753", "102753", "paradas", 2),
    ("102755", "102755", "paradas", 3),
    ("102757", "102757", "paradas", 4),
    ("102759", "102759", "paradas", 5),
    ("102761", "102761", "paradas", 6),
    ("102763", "102763", "paradas", 7),
    ("102765", "102765", "paradas", 8),
    ("102767", "102767", "paradas", 9),
    ("102769", "102769", "paradas", 10),
];

// ---------------------------------------------------------------------
//  Estructuras para ESCRIBIR nuestro cuotas.json
//  (igual que antes, así la app no tiene que cambiar)
// ---------------------------------------------------------------------

#[derive(Serialize, Clone, Debug)]
struct MejorCuota {
    cuota: f64,
    casa: String,
}

#[derive(Serialize)]
struct PartidoResumen {
    liga: String,
    fecha: String,
    local: String,
    visitante: String,
    mejor_local: MejorCuota,
    mejor_empate: MejorCuota,
    mejor_visitante: MejorCuota,
    numero_casas: usize,
    // Suma de 1/cuota de las tres mejores cuotas.
    // Si es menor que 1, juntando casas se gana pase lo que pase (surebet).
    suma_probabilidades: f64,
    // Mejores cuotas de jugadores (tiros a puerta, paradas)
    jugadores: Vec<CuotaJugador>,
}

#[derive(Serialize, Clone)]
struct CuotaJugador {
    tipo: String,             // "tiros_a_puerta" o "paradas"
    jugador: String,          // "Andre Almeida"
    id_jugador: String,       // id del jugador en OddsPapi
    minimo: u32,              // 2 = "2 o más"
    texto: String,            // "2+ tiros a puerta"
    cuota: f64,
    casa: String,
    probabilidad_cuota: f64,  // lo que dice la cuota, en % (1 / cuota)
}

#[derive(Serialize)]
struct ArchivoCuotas {
    actualizado: String,
    // Los (como mucho) 3 mejores picks de la jornada
    picks: Vec<Pick>,
    // Resumen de aciertos y fallos de los picks anteriores
    historial: ResumenHistorial,
    partidos: Vec<PartidoResumen>,
    // Tenis: solo cuotas del ganador (todavía sin modelo ni picks)
    tenis: Vec<tenis::PartidoTenis>,
}

// Un pick guardado en historial.json con su estado
#[derive(Serialize, Deserialize, Clone)]
struct EntradaHistorial {
    #[serde(flatten)]
    pick: Pick,
    estado: String, // "pendiente", "acierto" o "fallo"
}

#[derive(Serialize)]
struct ResumenHistorial {
    picks: usize,
    aciertos: usize,
    fallos: usize,
    pendientes: usize,
    beneficio_unidades: f64, // apostando 1 unidad a cada pick
    ultimos: Vec<EntradaHistorial>,
}

const ARCHIVO_HISTORIAL: &str = "historial.json";
const ARCHIVO_CATALOGO: &str = "mercados_cache.json";

// ---------------------------------------------------------------------
//  Programa principal
// ---------------------------------------------------------------------

fn main() {
    println!("=== DESCARGADOR DE CUOTAS (bet365, Winamax, Betway) ===\n");

    // La API key se lee de una variable de entorno para no escribirla en el código
    let api_key = env::var("ODDSPAPI_KEY").unwrap_or_default();
    let modo_prueba = api_key.is_empty();

    // En GitHub no queremos el modo prueba: si falta la clave, paramos con error
    if modo_prueba && env::var("GITHUB_ACTIONS").is_ok() {
        println!("❌ Falta el secreto ODDSPAPI_KEY en GitHub. No se actualiza nada.");
        std::process::exit(1);
    }

    if modo_prueba {
        println!("(Sin API key) Modo prueba con ejemplo_partidos.json y ejemplo_cuotas.json\n");
    }

    // 1. Lista de partidos de cada liga
    let ejemplo_partidos = if modo_prueba { leer_json("ejemplo_partidos.json") } else { Value::Null };
    let mut lista: Vec<(Value, Liga)> = Vec::new();
    for (i, liga) in LIGAS.iter().enumerate() {
        let partidos = if modo_prueba {
            ejemplo_partidos.clone()
        } else {
            if i > 0 {
                esperar();
            }
            descargar_partidos(&api_key, liga.id)
        };
        let de_la_liga = sacar_lista(&partidos, liga.id);
        println!("Partidos de {} encontrados: {}", liga.nombre, de_la_liga.len());
        lista.extend(de_la_liga.into_iter().take(MAX_PARTIDOS_LIGA).map(|p| (p, *liga)));
    }

    // Datos para el modelo: partidos jugados (football-data) y catálogo de mercados (OddsPapi)
    // Partidos jugados de cada liga con modelo (clave: nombre de la liga)
    let mut jugados: HashMap<&str, Vec<PartidoJugado>> = HashMap::new();
    for liga in LIGAS.iter().filter(|l| l.con_picks()) {
        let de_la_liga = cargar_football_data(liga);
        println!("Partidos jugados de {} para las estadísticas: {}", liga.nombre, de_la_liga.len());
        jugados.insert(liga.nombre, de_la_liga);
    }
    let catalogo = modelo::traducir_catalogo(&cargar_catalogo(&api_key, modo_prueba));
    println!("Mercados del catálogo que sabe analizar el modelo: {}\n", catalogo.len());

    // 2. Cuotas de las 3 ligas: una petición por casa (3 en total)
    let mut todos: Vec<PartidoResumen> = Vec::new();
    let mut candidatos: Vec<Pick> = Vec::new();
    let ejemplo_cuotas = if modo_prueba { leer_json("ejemplo_cuotas.json") } else { Value::Null };

    // Para volver al método antiguo sin tocar el código: variable CUOTAS_POR_PARTIDO=1
    let por_partido = env::var("CUOTAS_POR_PARTIDO").map_or(false, |v| v == "1");
    let mut cuotas_torneos = if modo_prueba || por_partido || lista.is_empty() {
        HashMap::new()
    } else {
        esperar();
        descargar_cuotas_torneos(&api_key)
    };
    println!("Partidos con cuotas en la petición por torneo: {}\n", cuotas_torneos.len());
    // Si la petición por torneo no ha funcionado, el tenis (que también la usa) no se intenta:
    // así el plan B de LaLiga nunca nos pasa de las 250 peticiones del mes
    let torneos_fallan = !modo_prueba && !por_partido && !lista.is_empty() && cuotas_torneos.is_empty();
    let mut rescates = 0;

    for (partido, liga) in &lista {
        let id = texto(&partido["fixtureId"]);
        let local = texto(&partido["participant1Name"]);
        let visitante = texto(&partido["participant2Name"]);
        let fecha = texto(&partido["startTime"]);

        let cuotas = if modo_prueba {
            ejemplo_cuotas[&id].clone()
        } else if let Some(c) = cuotas_torneos.remove(&id) {
            c
        } else if liga.nombre == LIGAS[0].nombre && rescates < MAX_PARTIDOS_RESCATE {
            // Plan B (solo LaLiga): pedir las cuotas de este partido como antes
            rescates += 1;
            println!("Descargando cuotas de {local} vs {visitante} (partido a partido)...");
            esperar();
            descargar_cuotas(&api_key, &id)
        } else {
            Value::Null
        };

        // La mejor apuesta de este partido según el modelo (solo en las ligas con picks)
        if let (Some(codigo), Some(jugados_liga)) = (liga.codigo_fd, jugados.get(liga.nombre)) {
            if let Some(mut pick) =
                analizar_partido(&cuotas, codigo, jugados_liga, &catalogo, &id, &fecha, &local, &visitante)
            {
                pick.liga = Some(liga.nombre.to_string());
                candidatos.push(pick);
            }
        }

        // En la app se enseña el nombre corto ("Deportivo" en vez de "RC Deportivo de A Coruna")
        let local = nombre_para_app(liga.codigo_fd, &local);
        let visitante = nombre_para_app(liga.codigo_fd, &visitante);
        if let Some(resumen) = calcular_mejores_cuotas(&cuotas, liga.nombre, local, visitante, fecha) {
            todos.push(resumen);
        } else {
            println!("   (Sin cuotas de estas casas para {id} · {})", liga.nombre);
        }
    }
    if rescates > 0 {
        println!("\n⚠️  {rescates} partidos de LaLiga se han pedido uno a uno (gastan 1 petición cada uno).");
    }

    // Los 3 picks de la jornada de cada liga: los de más probabilidad entre los que tienen valor
    let picks = elegir_picks(candidatos);

    println!("\n🏆 PICKS DE LA JORNADA: {}", picks.len());
    for (i, p) in picks.iter().enumerate() {
        println!(
            "   {}. [{}] {} - {} · {} · {:.2} ({}) · prob {:.1} % · valor +{:.1} %",
            i + 1, p.liga.as_deref().unwrap_or("LaLiga"), p.local, p.visitante, p.texto, p.cuota, p.casa,
            p.probabilidad, p.valor
        );
    }
    if picks.is_empty() {
        println!("   Ninguna apuesta tiene valor suficiente esta vez.");
    }

    // Historial: apuntamos los picks nuevos y comprobamos los que ya se jugaron
    let historial = actualizar_historial(&picks, &jugados);

    // Ordenamos los partidos por fecha (el más cercano primero)
    todos.sort_by(|a, b| a.fecha.cmp(&b.fecha));

    mostrar_resumen(&todos);

    // Si no hay ningún partido (la API ha fallado o no hay cuotas),
    // NO sobrescribimos el cuotas.json bueno que ya teníamos.
    if todos.is_empty() {
        println!("\n❌ No se ha conseguido ningún partido. Se mantiene el cuotas.json anterior.");
        std::process::exit(1);
    }

    // 3. Guardamos el resultado en cuotas.json
    // Tenis (no impide guardar el fútbol si falla)
    let tenis = if modo_prueba || torneos_fallan {
        Vec::new()
    } else {
        esperar();
        tenis::descargar(&api_key)
    };

    let archivo = ArchivoCuotas {
        actualizado: chrono::Utc::now().to_rfc3339(),
        picks,
        historial,
        partidos: todos,
        tenis,
    };
    let texto_json = serde_json::to_string_pretty(&archivo).expect("Error al crear el JSON");
    fs::write("cuotas.json", texto_json).expect("No se pudo guardar cuotas.json");

    println!("\n✅ Guardado cuotas.json con {} partidos", archivo.partidos.len());
}

// ---------------------------------------------------------------------
//  Modelo de picks
// ---------------------------------------------------------------------

/// Los MAX_PICKS picks de más probabilidad de cada liga (LaLiga primero, luego la Premier)
fn elegir_picks(candidatos: Vec<Pick>) -> Vec<Pick> {
    let mut picks = Vec::new();
    for liga in &LIGAS {
        let mut de_la_liga: Vec<Pick> =
            candidatos.iter().filter(|p| p.liga.as_deref() == Some(liga.nombre)).cloned().collect();
        de_la_liga.sort_by(|a, b| b.probabilidad.total_cmp(&a.probabilidad));
        picks.extend(de_la_liga.into_iter().take(modelo::MAX_PICKS));
    }
    picks
}

/// Busca la mejor apuesta de un partido (o None si no hay ninguna con valor)
#[allow(clippy::too_many_arguments)]
fn analizar_partido(
    cuotas: &Value,
    codigo_liga: &str,
    jugados: &[PartidoJugado],
    catalogo: &std::collections::HashMap<String, std::collections::HashMap<String, modelo::Apuesta>>,
    id: &str,
    fecha: &str,
    local: &str,
    visitante: &str,
) -> Option<Pick> {
    let (Some(local_fd), Some(visitante_fd)) =
        (modelo::nombre_fd_liga(codigo_liga, local), modelo::nombre_fd_liga(codigo_liga, visitante))
    else {
        println!("   ⚠️  No sé cómo se llama {local} o {visitante} en football-data. Partido sin pick.");
        return None;
    };
    let dia = chrono::NaiveDate::parse_from_str(fecha.get(0..10)?, "%Y-%m-%d").ok()?;
    let prevision = modelo::prever(jugados, local_fd, visitante_fd, dia)?;

    let casas_api = if cuotas["bookmakerOdds"].is_object() {
        &cuotas["bookmakerOdds"]
    } else {
        &cuotas["data"]["bookmakerOdds"]
    };

    let local_app = nombre_para_app(Some(codigo_liga), local);
    let visitante_app = nombre_para_app(Some(codigo_liga), visitante);
    modelo::mejor_apuesta(
        casas_api, &CASAS, catalogo, &prevision, id, fecha, &local_app, &visitante_app, local_fd, visitante_fd,
        jugados, dia,
    )
}

/// Descarga los partidos jugados de una liga, de esta temporada y la anterior (football-data.co.uk).
/// Cada descarga buena se guarda en la carpeta de la liga (plan B si otro día falla).
/// Para probar sin internet: variable FOOTBALL_DATA_DIR con archivos 2627.csv, 2526.csv...
/// (los de la Premier, en su subcarpeta "premier").
fn cargar_football_data(liga: &Liga) -> Vec<PartidoJugado> {
    let Some(codigo) = liga.codigo_fd else {
        return Vec::new();
    };
    use chrono::Datelike;
    let hoy = chrono::Utc::now().date_naive();
    let anio = if hoy.month() >= 7 { hoy.year() } else { hoy.year() - 1 };
    let temporadas = [
        format!("{:02}{:02}", (anio - 1) % 100, anio % 100),
        format!("{:02}{:02}", anio % 100, (anio + 1) % 100),
    ];

    // Algunas webs rechazan las descargas que no dicen qué programa son
    let cliente = reqwest::blocking::Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) CuotasApp/1.0")
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .expect("No se pudo crear el cliente HTTP");

    let _ = fs::create_dir_all(liga.carpeta);
    // Subcarpeta de la liga dentro de "estadisticas" ("" para LaLiga, "premier"...)
    let subcarpeta = liga.carpeta.strip_prefix("estadisticas").unwrap_or("").trim_start_matches('/');
    let mut jugados = Vec::new();

    for temporada in &temporadas {
        let copia = format!("{}/{temporada}.csv", liga.carpeta);

        let texto = match env::var("FOOTBALL_DATA_DIR") {
            Ok(carpeta) => {
                let carpeta = if subcarpeta.is_empty() { carpeta } else { format!("{carpeta}/{subcarpeta}") };
                fs::read_to_string(format!("{carpeta}/{temporada}.csv")).unwrap_or_default()
            }
            Err(_) => {
                let url = format!("https://www.football-data.co.uk/mmz4281/{temporada}/{codigo}.csv");
                let descarga = cliente
                    .get(&url)
                    .send()
                    .and_then(|r| r.error_for_status())
                    .and_then(|r| r.text());
                match descarga {
                    Ok(t) if t.contains("HomeTeam") => {
                        println!("   Estadísticas {} {temporada}: descargadas", liga.nombre);
                        let _ = fs::write(&copia, &t);
                        t
                    }
                    resultado => {
                        let motivo = match resultado {
                            Err(e) => e.to_string(),
                            Ok(_) => "la respuesta no es un CSV".to_string(),
                        };
                        println!("   ⚠️  Estadísticas {} {temporada}: no se pudieron descargar ({motivo})", liga.nombre);
                        match fs::read_to_string(&copia) {
                            Ok(t) => {
                                println!("      Uso la copia guardada en {copia}");
                                t
                            }
                            Err(_) => String::new(),
                        }
                    }
                }
            }
        };
        jugados.extend(modelo::leer_csv(&texto));
    }
    jugados
}

/// Catálogo de mercados de OddsPapi. Se guarda en mercados_cache.json y se renueva
/// cada 30 días, para no gastar una petición en cada ejecución.
fn cargar_catalogo(api_key: &str, modo_prueba: bool) -> Value {
    let reciente = fs::metadata(ARCHIVO_CATALOGO)
        .and_then(|m| m.modified())
        .map(|t| t.elapsed().map_or(false, |e| e.as_secs() < 30 * 24 * 3600))
        .unwrap_or(false);

    if reciente || modo_prueba {
        if let Ok(texto) = fs::read_to_string(ARCHIVO_CATALOGO) {
            if let Ok(json) = serde_json::from_str(&texto) {
                return json;
            }
        }
    }
    if modo_prueba {
        return Value::Null;
    }

    println!("Descargando el catálogo de mercados...");
    let catalogo = hacer_peticion(&format!("{}/markets?apiKey={api_key}&sportId={ID_FUTBOL}", url_api()));
    if !catalogo.is_null() {
        let _ = fs::write(ARCHIVO_CATALOGO, catalogo.to_string());
    }
    catalogo
}

/// Añade los picks nuevos a historial.json, comprueba los que ya se jugaron
/// y devuelve el resumen para la app
fn actualizar_historial(picks: &[Pick], jugados: &HashMap<&str, Vec<PartidoJugado>>) -> ResumenHistorial {
    let mut historial: Vec<EntradaHistorial> = fs::read_to_string(ARCHIVO_HISTORIAL)
        .ok()
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_default();

    // 1. Picks nuevos (solo uno por partido: el primero que se dio)
    for pick in picks {
        if !historial.iter().any(|h| h.pick.id_partido == pick.id_partido) {
            historial.push(EntradaHistorial { pick: pick.clone(), estado: "pendiente".to_string() });
        }
    }

    // 2. Comprobar los pendientes con los resultados de football-data
    for entrada in historial.iter_mut().filter(|h| h.estado == "pendiente") {
        let Some(dia) = entrada
            .pick
            .fecha
            .get(0..10)
            .and_then(|f| chrono::NaiveDate::parse_from_str(f, "%Y-%m-%d").ok())
        else {
            continue;
        };
        // Los picks antiguos no dicen su liga: son de LaLiga
        let liga = entrada.pick.liga.as_deref().unwrap_or(LIGAS[0].nombre);
        let Some(jugados_liga) = jugados.get(liga) else {
            continue;
        };
        let jugado = jugados_liga.iter().find(|p| {
            p.local == entrada.pick.local_fd
                && p.visitante == entrada.pick.visitante_fd
                && (p.fecha - dia).num_days().abs() <= 2
        });
        if let Some(p) = jugado {
            entrada.estado = if modelo::comprobar(&entrada.pick.apuesta, p) { "acierto" } else { "fallo" }.to_string();
        }
    }

    historial.sort_by(|a, b| b.pick.fecha.cmp(&a.pick.fecha));
    let _ = fs::write(ARCHIVO_HISTORIAL, serde_json::to_string_pretty(&historial).unwrap_or_default());

    let aciertos = historial.iter().filter(|h| h.estado == "acierto").count();
    let fallos = historial.iter().filter(|h| h.estado == "fallo").count();
    let beneficio: f64 = historial
        .iter()
        .map(|h| match h.estado.as_str() {
            "acierto" => h.pick.cuota - 1.0,
            "fallo" => -1.0,
            _ => 0.0,
        })
        .sum();

    println!(
        "\n📒 Historial: {} picks · {aciertos} aciertos · {fallos} fallos · beneficio {:+.2} u",
        historial.len(),
        beneficio
    );

    ResumenHistorial {
        picks: historial.len(),
        aciertos,
        fallos,
        pendientes: historial.len() - aciertos - fallos,
        beneficio_unidades: (beneficio * 100.0).round() / 100.0,
        ultimos: historial.into_iter().take(30).collect(),
    }
}

// ---------------------------------------------------------------------
//  Peticiones a la API
// ---------------------------------------------------------------------

/// Pide los partidos de una liga de los próximos DIAS días
fn descargar_partidos(api_key: &str, id_liga: u64) -> Value {
    let ahora = chrono::Utc::now();
    let desde = ahora.format("%Y-%m-%dT%H:%M:%SZ");
    let hasta = (ahora + chrono::Duration::days(DIAS)).format("%Y-%m-%dT%H:%M:%SZ");

    let url = format!(
        "{}/fixtures?apiKey={api_key}&sportId={ID_FUTBOL}&tournamentId={id_liga}&from={desde}&to={hasta}",
        url_api()
    );
    hacer_peticion(&url)
}

/// Pide las cuotas de un partido para nuestras casas
fn descargar_cuotas(api_key: &str, id_partido: &str) -> Value {
    let casas: Vec<&str> = CASAS.iter().map(|(codigo, _)| *codigo).collect();
    let url = format!(
        "{}/odds?apiKey={api_key}&fixtureId={id_partido}&bookmakers={}",
        url_api(),
        casas.join(",")
    );
    hacer_peticion(&url)
}

/// Pide las cuotas de todos los próximos partidos de las 3 ligas.
/// La API solo deja una casa por petición: son 3 peticiones (una por casa).
/// Devuelve, por id de partido, un JSON con "bookmakerOdds" igual que el de /odds.
fn descargar_cuotas_torneos(api_key: &str) -> HashMap<String, Value> {
    let torneos: Vec<String> = LIGAS.iter().map(|l| l.id.to_string()).collect();
    let mut respuestas = Vec::new();
    for (i, (codigo, nombre)) in CASAS.iter().enumerate() {
        if i > 0 {
            esperar();
        }
        println!("Descargando cuotas de {nombre} (las {} ligas a la vez)...", LIGAS.len());
        let url = format!(
            "{}/odds-by-tournaments?apiKey={api_key}&tournamentIds={}&bookmaker={codigo}",
            url_api(),
            torneos.join(",")
        );
        respuestas.push(hacer_peticion(&url));
    }
    fusionar_cuotas(&respuestas)
}

/// Junta las respuestas de cada casa en un solo "bookmakerOdds" por partido
fn fusionar_cuotas(respuestas: &[Value]) -> HashMap<String, Value> {
    let mut por_partido: HashMap<String, serde_json::Map<String, Value>> = HashMap::new();
    for respuesta in respuestas {
        // La API puede devolver la lista directamente o dentro de "data"
        let lista = if respuesta.is_array() { respuesta } else { &respuesta["data"] };
        for partido in lista.as_array().into_iter().flatten() {
            let id = texto(&partido["fixtureId"]);
            let Some(casas) = partido["bookmakerOdds"].as_object() else {
                continue;
            };
            if id.is_empty() || casas.is_empty() {
                continue;
            }
            let entrada = por_partido.entry(id).or_default();
            for (codigo, datos) in casas {
                entrada.insert(codigo.clone(), datos.clone());
            }
        }
    }
    por_partido
        .into_iter()
        .map(|(id, casas)| (id, serde_json::json!({ "bookmakerOdds": casas })))
        .collect()
}

/// Espera un poco entre peticiones para no pasarnos del límite de la API
fn esperar() {
    std::thread::sleep(std::time::Duration::from_millis(ESPERA_MS));
}

/// Hace la petición y devuelve el JSON. Si falla, enseña el error y devuelve Null.
fn hacer_peticion(url: &str) -> Value {
    let respuesta = match reqwest::blocking::get(url) {
        Ok(r) => r,
        Err(e) => {
            println!("   ❌ Error de conexión: {e}");
            return Value::Null;
        }
    };

    let estado = respuesta.status();
    let cuerpo = respuesta.text().unwrap_or_default();

    if !estado.is_success() {
        println!("   ❌ La API respondió {estado}: {}", recortar(&cuerpo));
        return Value::Null;
    }

    match serde_json::from_str(&cuerpo) {
        Ok(json) => json,
        Err(_) => {
            println!("   ❌ No entiendo la respuesta: {}", recortar(&cuerpo));
            Value::Null
        }
    }
}

// ---------------------------------------------------------------------
//  Procesar los datos
// ---------------------------------------------------------------------

/// La API puede devolver la lista directamente o dentro de "data".
/// Nos quedamos solo con los partidos de la liga pedida
/// (si un partido no dice su liga, se cuenta como LaLiga, como antes).
fn sacar_lista(json: &Value, id_liga: u64) -> Vec<Value> {
    let lista = if json.is_array() { json } else { &json["data"] };

    lista
        .as_array()
        .cloned()
        .unwrap_or_default()
        .into_iter()
        .filter(|p| p["tournamentId"].as_u64().map_or(id_liga == LIGAS[0].id, |id| id == id_liga))
        // Si la API dice que el partido aún no tiene cuotas, no gastamos una petición en él
        .filter(|p| p["hasOdds"].as_bool() != Some(false))
        .collect()
}

/// Recorre las casas de un partido y se queda con la cuota más alta de cada resultado
fn calcular_mejores_cuotas(
    cuotas: &Value,
    liga: &str,
    local: String,
    visitante: String,
    fecha: String,
) -> Option<PartidoResumen> {
    // Las cuotas pueden venir en "bookmakerOdds" directamente o dentro de "data"
    let casas_api = if cuotas["bookmakerOdds"].is_object() {
        &cuotas["bookmakerOdds"]
    } else {
        &cuotas["data"]["bookmakerOdds"]
    };

    let vacia = MejorCuota { cuota: 0.0, casa: String::new() };
    let mut mejor_local = vacia.clone();
    let mut mejor_empate = vacia.clone();
    let mut mejor_visitante = vacia;
    let mut numero_casas = 0;

    for (codigo, nombre) in CASAS {
        let casa = &casas_api[codigo];

        // Si la casa no está o tiene el partido suspendido, la saltamos
        if casa.is_null() || casa["suspended"].as_bool() == Some(true) {
            continue;
        }

        let resultados = &casa["markets"][MERCADO_1X2]["outcomes"];
        let cuota_1 = leer_cuota(resultados, RESULTADO_LOCAL);
        let cuota_x = leer_cuota(resultados, RESULTADO_EMPATE);
        let cuota_2 = leer_cuota(resultados, RESULTADO_VISITANTE);

        if cuota_1 == 0.0 && cuota_x == 0.0 && cuota_2 == 0.0 {
            continue;
        }
        numero_casas += 1;

        actualizar(&mut mejor_local, cuota_1, nombre);
        actualizar(&mut mejor_empate, cuota_x, nombre);
        actualizar(&mut mejor_visitante, cuota_2, nombre);
    }

    // Si falta alguna cuota, no mostramos el partido
    if mejor_local.cuota == 0.0 || mejor_empate.cuota == 0.0 || mejor_visitante.cuota == 0.0 {
        return None;
    }

    let suma = 1.0 / mejor_local.cuota + 1.0 / mejor_empate.cuota + 1.0 / mejor_visitante.cuota;

    let jugadores = sacar_cuotas_jugadores(casas_api);

    Some(PartidoResumen {
        liga: liga.to_string(),
        fecha,
        local,
        visitante,
        mejor_local,
        mejor_empate,
        mejor_visitante,
        numero_casas,
        suma_probabilidades: (suma * 1000.0).round() / 1000.0,
        jugadores,
    })
}

/// Busca las cuotas de tiros a puerta y paradas en todas las casas
/// y se queda con la mejor de cada jugador y cada línea
fn sacar_cuotas_jugadores(casas_api: &Value) -> Vec<CuotaJugador> {
    // Clave: (tipo, id del jugador, mínimo) -> la mejor cuota encontrada
    let mut mejores: BTreeMap<(String, String, u32), CuotaJugador> = BTreeMap::new();

    for (codigo, nombre_casa) in CASAS {
        let casa = &casas_api[codigo];
        if casa.is_null() || casa["suspended"].as_bool() == Some(true) {
            continue;
        }

        for (mercado, resultado, tipo, minimo) in MERCADOS_JUGADOR {
            let jugadores = &casa["markets"][mercado]["outcomes"][resultado]["players"];
            let Some(lista) = jugadores.as_object() else {
                continue;
            };

            for (id, datos) in lista {
                if datos["active"].as_bool() == Some(false) {
                    continue;
                }
                let cuota = datos["price"].as_f64().unwrap_or(0.0);
                // Cuotas de 1,01 o menos no sirven para nada
                if cuota <= 1.01 {
                    continue;
                }

                let clave = (tipo.to_string(), id.clone(), minimo);
                let cuota_anterior = mejores.get(&clave).map_or(0.0, |c| c.cuota);
                if cuota > cuota_anterior {
                    let nombre = nombre_bonito(datos["playerName"].as_str().unwrap_or("?"));
                    let que = if tipo == "paradas" { "paradas" } else { "tiros a puerta" };
                    mejores.insert(
                        clave,
                        CuotaJugador {
                            tipo: tipo.to_string(),
                            jugador: nombre,
                            id_jugador: id.clone(),
                            minimo,
                            texto: format!("{minimo}+ {que}"),
                            cuota,
                            casa: nombre_casa.to_string(),
                            probabilidad_cuota: (1000.0 / cuota).round() / 10.0,
                        },
                    );
                }
            }
        }
    }

    // Ordenamos por tipo, nombre del jugador y línea
    let mut resultado: Vec<CuotaJugador> = mejores.into_values().collect();
    resultado.sort_by(|a, b| {
        a.tipo.cmp(&b.tipo).then(a.jugador.cmp(&b.jugador)).then(a.minimo.cmp(&b.minimo))
    });
    resultado
}

/// Nombre que ve el usuario. Los de LaLiga y la Premier salen de las tablas del modelo
/// ("Deportivo", "Manchester City"); en la Champions se prueban las dos tablas,
/// y si no está en ninguna solo pierde el "FC" ("FC Bayern Munchen" -> "Bayern Munchen").
fn nombre_para_app(codigo_liga: Option<&str>, nombre: &str) -> String {
    let tablas = match codigo_liga {
        Some(codigo) => vec![codigo],
        None => vec!["SP1", "E0"],
    };
    if let Some(app) = tablas.iter().find_map(|c| modelo::nombre_app_liga(c, nombre)) {
        return app;
    }
    let mut limpio = nombre.trim();
    for final_ in [" FC", " AFC", " F.C."] {
        limpio = limpio.strip_suffix(final_).unwrap_or(limpio);
    }
    for inicio in ["FC ", "AFC "] {
        limpio = limpio.strip_prefix(inicio).unwrap_or(limpio);
    }
    if limpio.is_empty() { nombre.to_string() } else { limpio.to_string() }
}

/// "Almeida, Andre" -> "Andre Almeida"
fn nombre_bonito(nombre: &str) -> String {
    match nombre.split_once(", ") {
        Some((apellido, nombre_pila)) => format!("{nombre_pila} {apellido}"),
        None => nombre.to_string(),
    }
}

/// Saca el precio de un resultado: outcomes -> "101" -> players -> "0" -> price
fn leer_cuota(resultados: &Value, id_resultado: &str) -> f64 {
    let precio = &resultados[id_resultado]["players"]["0"];
    // Si la cuota está marcada como no activa, no la usamos
    if precio["active"].as_bool() == Some(false) {
        return 0.0;
    }
    precio["price"].as_f64().unwrap_or(0.0)
}

/// Si la cuota nueva es mejor que la que teníamos, la guardamos
fn actualizar(mejor: &mut MejorCuota, cuota: f64, casa: &str) {
    if cuota > mejor.cuota {
        mejor.cuota = cuota;
        mejor.casa = casa.to_string();
    }
}

// ---------------------------------------------------------------------
//  Utilidades
// ---------------------------------------------------------------------

fn leer_json(ruta: &str) -> Value {
    let texto = fs::read_to_string(ruta).unwrap_or_else(|_| panic!("No encuentro {ruta}"));
    serde_json::from_str(&texto).unwrap_or_else(|_| panic!("{ruta} no tiene el formato correcto"))
}

/// Convierte un valor del JSON en texto (sirve para números y para textos)
fn texto(valor: &Value) -> String {
    match valor {
        Value::String(s) => s.clone(),
        Value::Null => String::new(),
        otro => otro.to_string(),
    }
}

/// Corta un texto largo para que el error no ocupe toda la pantalla
fn recortar(texto: &str) -> String {
    texto.chars().take(300).collect()
}

/// Muestra una tabla con los partidos por la consola
fn mostrar_resumen(partidos: &[PartidoResumen]) {
    println!();
    for p in partidos {
        println!("[{}] {} vs {}  ({} casas)", p.liga, p.local, p.visitante, p.numero_casas);
        println!("   1: {:.2} ({})", p.mejor_local.cuota, p.mejor_local.casa);
        println!("   X: {:.2} ({})", p.mejor_empate.cuota, p.mejor_empate.casa);
        println!("   2: {:.2} ({})", p.mejor_visitante.cuota, p.mejor_visitante.casa);
        if p.suma_probabilidades < 1.0 {
            println!("   ⚠️  ¡Posible surebet! Suma = {}", p.suma_probabilidades);
        }
        if !p.jugadores.is_empty() {
            println!("   Cuotas de jugadores: {} (ejemplos:)", p.jugadores.len());
            for c in p.jugadores.iter().filter(|c| c.minimo <= 2).take(4) {
                println!("      {} · {}: {:.2} ({})", c.jugador, c.texto, c.cuota, c.casa);
            }
        }
    }
}

// ---------------------------------------------------------------------
//  Pruebas (cargo test)
// ---------------------------------------------------------------------

#[cfg(test)]
mod pruebas {
    use super::*;
    use serde_json::json;

    fn cuota_1x2(l: f64, x: f64, v: f64) -> Value {
        json!({ "markets": { "101": { "outcomes": {
            "101": { "players": { "0": { "price": l, "active": true } } },
            "102": { "players": { "0": { "price": x, "active": true } } },
            "103": { "players": { "0": { "price": v, "active": true } } }
        } } } })
    }

    #[test]
    fn junta_las_casas_de_cada_partido() {
        let bet365 = json!([
            { "fixtureId": "a", "tournamentId": 8, "bookmakerOdds": { "bet365.es": cuota_1x2(2.0, 3.0, 4.0) } },
            { "fixtureId": "b", "tournamentId": 17, "bookmakerOdds": { "bet365.es": cuota_1x2(1.5, 4.0, 6.0) } }
        ]);
        // Otra casa con la lista dentro de "data"
        let winamax = json!({ "data": [
            { "fixtureId": "a", "bookmakerOdds": { "winamax.es": cuota_1x2(2.2, 2.9, 3.8) } }
        ] });
        let fallo = Value::Null; // una casa que no responde no rompe nada

        let juntas = fusionar_cuotas(&[bet365, winamax, fallo]);
        assert_eq!(juntas.len(), 2);
        let a = juntas["a"]["bookmakerOdds"].as_object().unwrap();
        assert!(a.contains_key("bet365.es") && a.contains_key("winamax.es"));

        let resumen = calcular_mejores_cuotas(&juntas["a"], "LaLiga", "A".into(), "B".into(), "f".into()).unwrap();
        assert_eq!(resumen.mejor_local.cuota, 2.2);
        assert_eq!(resumen.mejor_local.casa, "Winamax");
        assert_eq!(resumen.mejor_empate.casa, "bet365");
        assert_eq!(resumen.numero_casas, 2);
        assert_eq!(resumen.liga, "LaLiga");
    }

    #[test]
    fn nombres_sin_fc() {
        assert_eq!(nombre_para_app(Some("E0"), "Arsenal FC"), "Arsenal");
        assert_eq!(nombre_para_app(Some("E0"), "Manchester United"), "Manchester United");
        assert_eq!(nombre_para_app(Some("SP1"), "RC Deportivo de A Coruna"), "Deportivo");
        // Champions: equipos de LaLiga y Premier con su nombre; los demás sin "FC"
        assert_eq!(nombre_para_app(None, "Atletico Madrid"), "Atlético de Madrid");
        assert_eq!(nombre_para_app(None, "Tottenham Hotspur"), "Tottenham");
        assert_eq!(nombre_para_app(None, "FC Bayern Munchen"), "Bayern Munchen");
        assert_eq!(nombre_para_app(None, "Inter"), "Inter");
        assert_eq!(nombre_para_app(None, "FC"), "FC");
    }

    #[test]
    fn partidos_sin_cuotas_no_cuentan() {
        let r = json!([{ "fixtureId": "c", "bookmakerOdds": {} }, { "bookmakerOdds": { "bet365.es": {} } }]);
        assert!(fusionar_cuotas(&[r]).is_empty());
    }

    #[test]
    fn cada_partido_va_a_su_liga() {
        let lista = json!([
            { "fixtureId": "1", "tournamentId": 8 },
            { "fixtureId": "2", "tournamentId": 17 },
            { "fixtureId": "3", "tournamentId": 7, "hasOdds": false },
            { "fixtureId": "4" }
        ]);
        let ids = |liga: u64| -> Vec<String> { sacar_lista(&lista, liga).iter().map(|p| texto(&p["fixtureId"])).collect() };
        assert_eq!(ids(8), vec!["1", "4"]);
        assert_eq!(ids(17), vec!["2"]);
        assert!(ids(7).is_empty()); // sin cuotas: no se gasta nada en él
    }

    #[test]
    fn ligas_con_picks_y_caben_en_una_peticion() {
        assert!(LIGAS.len() <= 3);
        let con_picks: Vec<&str> = LIGAS.iter().filter(|l| l.con_picks()).map(|l| l.nombre).collect();
        assert_eq!(con_picks, vec!["LaLiga", "Premier League"]);
    }

    #[test]
    fn equipos_de_la_premier() {
        use modelo::nombre_fd_liga as fd;
        for (oddspapi, esperado) in [
            ("Manchester City", "Man City"), ("Manchester United", "Man United"), ("Newcastle United", "Newcastle"),
            ("Tottenham Hotspur", "Tottenham"), ("Brighton & Hove Albion", "Brighton"), ("Nottingham Forest", "Nott'm Forest"),
            ("Wolverhampton Wanderers", "Wolves"), ("West Ham United", "West Ham"), ("Leeds United", "Leeds"),
            ("Coventry City", "Coventry"), ("Hull City", "Hull"), ("Ipswich Town", "Ipswich"), ("AFC Bournemouth", "Bournemouth"),
            ("Sheffield Wednesday", "Sheffield Weds"), ("West Bromwich Albion", "West Brom"), ("Crystal Palace", "Crystal Palace"),
        ] {
            assert_eq!(fd("E0", oddspapi), Some(esperado), "{oddspapi}");
        }
        assert_eq!(fd("E0", "Real Madrid"), None);
        assert_eq!(fd("SP1", "Manchester City"), None);
        assert_eq!(fd("XX", "Arsenal"), None);
    }

    fn pick_de(liga: &str, prob: f64) -> Pick {
        let mut p: Pick = serde_json::from_value(json!({
            "id_partido": format!("{liga}{prob}"), "fecha": "2026-12-20T15:00:00Z", "local": "A", "visitante": "B",
            "local_fd": "A", "visitante_fd": "B", "texto": "t", "categoria": "resultado", "cuota": 1.7, "casa": "bet365",
            "probabilidad": prob, "valor": 5.0, "apuesta": {"Resultado": "1"}
        })).unwrap();
        p.liga = Some(liga.to_string());
        p
    }

    #[test]
    fn tres_picks_por_liga() {
        let mut c: Vec<Pick> = [70.0, 60.0, 65.0, 55.0].iter().map(|&x| pick_de("LaLiga", x)).collect();
        c.extend([62.0, 80.0].iter().map(|&x| pick_de("Premier League", x)));
        let picks = elegir_picks(c);
        let resumen: Vec<(String, f64)> =
            picks.iter().map(|p| (p.liga.clone().unwrap(), p.probabilidad)).collect();
        assert_eq!(resumen, vec![
            ("LaLiga".into(), 70.0), ("LaLiga".into(), 65.0), ("LaLiga".into(), 60.0),
            ("Premier League".into(), 80.0), ("Premier League".into(), 62.0),
        ]);
    }

    #[test]
    fn picks_antiguos_sin_liga() {
        // Un pick de historial.json de antes no tiene "liga": se lee igual y al guardarlo no la gana
        let mut v = serde_json::to_value(pick_de("LaLiga", 60.0)).unwrap();
        v.as_object_mut().unwrap().remove("liga");
        let p: Pick = serde_json::from_value(v.clone()).unwrap();
        assert!(p.liga.is_none());
        assert_eq!(serde_json::to_value(&p).unwrap(), v);
    }
}
