// =====================================================================
//  TENIS (fase T1): cuotas del ganador del partido
//
//  1. Una petición trae los partidos de tenis de los próximos días.
//  2. Nos quedamos con los individuales de los circuitos ATP y WTA
//     (sin Challenger, ITF ni dobles) y elegimos los 3 torneos con más
//     partidos (los Grand Slams van siempre primero).
//  3. Una petición por casa trae las cuotas de esos 3 torneos a la vez.
//  Total: 4 peticiones por ejecución (1 si esa semana no hay torneos).
//  Todavía no hay modelo ni picks de tenis: solo cuotas.
// =====================================================================

use serde::Serialize;
use serde_json::Value;
use std::collections::HashMap;

use crate::{actualizar, esperar, fusionar_cuotas, hacer_peticion, leer_cuota, nombre_bonito, texto, url_api, MejorCuota, CASAS};

// Tenis = 12 en OddsPapi
const ID_TENIS: u32 = 12;
// Mercado "Winner" (ganador del partido): 121 = jugador 1, 122 = jugador 2
const MERCADO_GANADOR: &str = "121";
const GANA_1: &str = "121";
const GANA_2: &str = "122";
// El orden de juego se conoce con poca antelación: miramos 3 días
const DIAS_TENIS: i64 = 3;
// La petición por torneo admite como mucho 3 torneos
const MAX_TORNEOS: usize = 3;
/// Peticiones que gasta el tenis cuando hay torneos: 1 lista + 1 por casa
pub const PETICIONES: usize = 1 + CASAS.len();
const GRAND_SLAMS: [&str; 5] = ["australian open", "french open", "roland garros", "wimbledon", "us open"];

#[derive(Serialize, Clone, Debug)]
pub struct PartidoTenis {
    pub id: String,
    pub circuito: String, // "ATP" o "WTA"
    pub torneo: String,   // "Basel"
    pub fecha: String,
    pub jugador_1: String,
    pub jugador_2: String,
    pub mejor_1: MejorCuota,
    pub mejor_2: MejorCuota,
    pub numero_casas: usize,
    // Suma de 1/cuota de las dos mejores cuotas (menos de 1 = surebet)
    pub suma_probabilidades: f64,
}

/// Descarga los partidos y las cuotas. Si algo falla, devuelve la lista vacía
/// (el fútbol se guarda igual).
pub fn descargar(api_key: &str) -> Vec<PartidoTenis> {
    let ahora = chrono::Utc::now();
    let desde = ahora.format("%Y-%m-%dT%H:%M:%SZ");
    let hasta = (ahora + chrono::Duration::days(DIAS_TENIS)).format("%Y-%m-%dT%H:%M:%SZ");
    println!("\n🎾 Descargando partidos de tenis...");
    let json = hacer_peticion(&format!(
        "{}/fixtures?apiKey={api_key}&sportId={ID_TENIS}&from={desde}&to={hasta}",
        url_api()
    ));
    let lista = lista_de(&json);
    let principales: Vec<(&Value, &'static str)> =
        lista.iter().filter_map(|p| circuito_principal(p).map(|c| (p, c))).collect();
    let torneos = elegir_torneos(&principales);
    println!(
        "   Partidos de tenis: {} · individuales ATP/WTA: {} · torneos elegidos: {}",
        lista.len(),
        principales.len(),
        torneos.len()
    );
    if torneos.is_empty() {
        println!("   Esta semana no hay torneos ATP ni WTA (no se gasta nada más).");
        return Vec::new();
    }

    let ids: Vec<String> = torneos.iter().map(|t| t.to_string()).collect();
    let mut respuestas = Vec::new();
    for (codigo, nombre) in CASAS {
        esperar();
        println!("   Cuotas de tenis de {nombre}...");
        respuestas.push(hacer_peticion(&format!(
            "{}/odds-by-tournaments?apiKey={api_key}&tournamentIds={}&bookmaker={codigo}",
            url_api(),
            ids.join(",")
        )));
    }
    let cuotas = fusionar_cuotas(&respuestas);
    let partidos = resumir(&principales, &torneos, &cuotas);
    println!("   Partidos de tenis con cuotas: {}", partidos.len());
    partidos
}

/// Junta cada partido de los torneos elegidos con sus cuotas, del más cercano al más lejano
fn resumir(principales: &[(&Value, &'static str)], torneos: &[u64], cuotas: &HashMap<String, Value>) -> Vec<PartidoTenis> {
    let mut partidos: Vec<PartidoTenis> = principales
        .iter()
        .filter(|(p, _)| p["tournamentId"].as_u64().is_some_and(|t| torneos.contains(&t)))
        .filter_map(|(p, circuito)| cuotas.get(&texto(&p["fixtureId"])).and_then(|c| resumen(p, c, circuito)))
        .collect();
    partidos.sort_by(|a, b| a.fecha.cmp(&b.fecha).then(a.id.cmp(&b.id)));
    partidos
}

/// La lista de partidos puede venir directamente o dentro de "data"
fn lista_de(json: &Value) -> Vec<Value> {
    let lista = if json.is_array() { json } else { &json["data"] };
    lista.as_array().cloned().unwrap_or_default()
}

/// "ATP" o "WTA" si es un partido individual de esos circuitos (si no, None)
fn circuito_principal(p: &Value) -> Option<&'static str> {
    if p["hasOdds"].as_bool() == Some(false) {
        return None;
    }
    let torneo = texto(&p["tournamentName"]);
    if !torneo.to_lowercase().contains("singles") {
        return None; // dobles y mixtos fuera
    }
    // El circuito sale en "categoryName"; si no viene, en el nombre del torneo
    let categoria = texto(&p["categoryName"]);
    let categoria = if categoria.is_empty() { torneo.split(' ').next().unwrap_or("").to_string() } else { categoria };
    match categoria.as_str() {
        "ATP" => Some("ATP"),
        "WTA" => Some("WTA"),
        _ => None, // Challenger, WTA 125K, ITF, UTR...
    }
}

/// Como mucho MAX_TORNEOS: primero los Grand Slams, luego los que tienen más partidos
fn elegir_torneos(principales: &[(&Value, &'static str)]) -> Vec<u64> {
    let mut cuenta: HashMap<u64, (usize, bool)> = HashMap::new();
    for (p, _) in principales {
        if let Some(id) = p["tournamentId"].as_u64() {
            let nombre = texto(&p["tournamentName"]).to_lowercase();
            let grande = GRAND_SLAMS.iter().any(|g| nombre.contains(g));
            let e = cuenta.entry(id).or_insert((0, grande));
            e.0 += 1;
        }
    }
    let mut torneos: Vec<(u64, usize, bool)> = cuenta.into_iter().map(|(id, (n, g))| (id, n, g)).collect();
    torneos.sort_by(|a, b| b.2.cmp(&a.2).then(b.1.cmp(&a.1)).then(a.0.cmp(&b.0)));
    torneos.into_iter().take(MAX_TORNEOS).map(|(id, _, _)| id).collect()
}

/// "ATP Basel, Switzerland Men Singles" -> "Basel"
pub fn nombre_torneo(nombre: &str) -> String {
    let mut n = nombre.trim();
    for inicio in ["ATP ", "WTA "] {
        n = n.strip_prefix(inicio).unwrap_or(n);
    }
    let n = n.split(',').next().unwrap_or(n);
    let mut n = n.trim();
    for final_ in [" Men Singles", " Women Singles", " Singles"] {
        n = n.strip_suffix(final_).unwrap_or(n);
    }
    n.trim().to_string()
}

/// Mejor cuota de cada jugador entre las casas (None si falta alguna)
fn resumen(p: &Value, cuotas: &Value, circuito: &str) -> Option<PartidoTenis> {
    let vacia = MejorCuota { cuota: 0.0, casa: String::new() };
    let (mut mejor_1, mut mejor_2) = (vacia.clone(), vacia);
    let mut numero_casas = 0;
    for (codigo, nombre) in CASAS {
        let casa = &cuotas["bookmakerOdds"][codigo];
        if casa.is_null() || casa["suspended"].as_bool() == Some(true) {
            continue;
        }
        let resultados = &casa["markets"][MERCADO_GANADOR]["outcomes"];
        let (c1, c2) = (leer_cuota(resultados, GANA_1), leer_cuota(resultados, GANA_2));
        if c1 == 0.0 && c2 == 0.0 {
            continue;
        }
        numero_casas += 1;
        actualizar(&mut mejor_1, c1, nombre);
        actualizar(&mut mejor_2, c2, nombre);
    }
    if mejor_1.cuota == 0.0 || mejor_2.cuota == 0.0 {
        return None;
    }
    let suma = 1.0 / mejor_1.cuota + 1.0 / mejor_2.cuota;
    Some(PartidoTenis {
        id: texto(&p["fixtureId"]),
        circuito: circuito.to_string(),
        torneo: nombre_torneo(&texto(&p["tournamentName"])),
        fecha: texto(&p["startTime"]),
        jugador_1: nombre_bonito(&texto(&p["participant1Name"])),
        jugador_2: nombre_bonito(&texto(&p["participant2Name"])),
        mejor_1,
        mejor_2,
        numero_casas,
        suma_probabilidades: (suma * 10000.0).round() / 10000.0,
    })
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use serde_json::json;

    fn partido(id: &str, torneo_id: u64, torneo: &str, categoria: &str, j1: &str, j2: &str) -> Value {
        json!({ "fixtureId": id, "tournamentId": torneo_id, "tournamentName": torneo, "categoryName": categoria,
                "participant1Name": j1, "participant2Name": j2, "startTime": format!("2027-01-1{}T10:00:00Z", id.len()), "hasOdds": true })
    }

    fn ganador(c1: f64, c2: f64) -> Value {
        json!({ "markets": { "121": { "outcomes": {
            "121": { "players": { "0": { "price": c1, "active": true } } },
            "122": { "players": { "0": { "price": c2, "active": true } } }
        } } } })
    }

    #[test]
    fn solo_individuales_atp_y_wta() {
        let lista = [
            partido("a", 1, "ATP Brisbane, Australia Men Singles", "ATP", "Alcaraz, Carlos", "Sinner, Jannik"),
            partido("b", 2, "WTA Brisbane, Australia Women Singles", "WTA", "Swiatek, Iga", "Gauff, Coco"),
            partido("c", 3, "ATP Brisbane, Australia Men Doubles", "ATP", "A / B", "C / D"),
            partido("d", 4, "Challenger Noumea Men Singles", "Challenger", "X", "Y"),
            partido("e", 5, "ITF M15 Antalya Men Singles", "ITF Men", "X", "Y"),
            // sin categoryName: se mira el nombre del torneo
            json!({ "fixtureId": "f", "tournamentId": 6, "tournamentName": "WTA Auckland, New Zealand Women Singles" }),
        ];
        let circuitos: Vec<Option<&str>> = lista.iter().map(circuito_principal).collect();
        assert_eq!(circuitos, vec![Some("ATP"), Some("WTA"), None, None, None, Some("WTA")]);
    }

    #[test]
    fn grand_slam_primero_y_como_mucho_tres() {
        let ps = [
            partido("1", 10, "ATP Adelaide Men Singles", "ATP", "a", "b"),
            partido("2", 10, "ATP Adelaide Men Singles", "ATP", "a", "b"),
            partido("3", 10, "ATP Adelaide Men Singles", "ATP", "a", "b"),
            partido("4", 20, "WTA Hobart Women Singles", "WTA", "a", "b"),
            partido("5", 20, "WTA Hobart Women Singles", "WTA", "a", "b"),
            partido("6", 30, "ATP Australian Open Men Singles", "ATP", "a", "b"),
            partido("7", 40, "ATP Auckland Men Singles", "ATP", "a", "b"),
        ];
        let principales: Vec<(&Value, &str)> = ps.iter().map(|p| (p, "ATP")).collect();
        assert_eq!(elegir_torneos(&principales), vec![30, 10, 20]);
    }

    #[test]
    fn nombres_de_torneo() {
        assert_eq!(nombre_torneo("ATP Basel, Switzerland Men Singles"), "Basel");
        assert_eq!(nombre_torneo("WTA Australian Open Women Singles"), "Australian Open");
        assert_eq!(nombre_torneo("Wimbledon"), "Wimbledon");
    }

    #[test]
    fn mejor_cuota_de_cada_jugador() {
        let ps = [partido("a", 1, "ATP Brisbane, Australia Men Singles", "ATP", "Alcaraz, Carlos", "Sinner, Jannik")];
        let principales: Vec<(&Value, &str)> = ps.iter().map(|p| (p, "ATP")).collect();
        let respuestas = [
            json!([{ "fixtureId": "a", "bookmakerOdds": { "bet365.es": ganador(1.90, 1.90) } }]),
            json!([{ "fixtureId": "a", "bookmakerOdds": { "winamax.es": ganador(2.00, 1.80) } }]),
            json!([{ "fixtureId": "a", "bookmakerOdds": { "betway.es": ganador(1.85, 1.95) } }]),
        ];
        let cuotas = fusionar_cuotas(&respuestas);
        let r = resumir(&principales, &[1], &cuotas);
        assert_eq!(r.len(), 1);
        let p = &r[0];
        assert_eq!((p.jugador_1.as_str(), p.jugador_2.as_str()), ("Carlos Alcaraz", "Jannik Sinner"));
        assert_eq!((p.mejor_1.cuota, p.mejor_1.casa.as_str()), (2.0, "Winamax"));
        assert_eq!((p.mejor_2.cuota, p.mejor_2.casa.as_str()), (1.95, "Betway"));
        assert_eq!((p.torneo.as_str(), p.circuito.as_str(), p.numero_casas), ("Brisbane", "ATP", 3));
        // de otro torneo no elegido: fuera
        assert!(resumir(&principales, &[99], &cuotas).is_empty());
    }

    #[test]
    fn sin_cuota_de_un_jugador_no_sale() {
        let ps = [partido("a", 1, "ATP X Men Singles", "ATP", "a", "b")];
        let principales: Vec<(&Value, &str)> = ps.iter().map(|p| (p, "ATP")).collect();
        let cuotas = fusionar_cuotas(&[json!([{ "fixtureId": "a", "bookmakerOdds": { "bet365.es": ganador(1.5, 0.0) } }])]);
        assert!(resumir(&principales, &[1], &cuotas).is_empty());
    }
}
