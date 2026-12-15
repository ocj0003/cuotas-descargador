// =====================================================================
//  EXPLORAR MERCADOS DE JUGADORES (programa de ayuda)
//  Gasta 3 peticiones de OddsPapi:
//   1. Lista de todos los mercados de fútbol -> busca tiros y paradas
//   2. Un partido de LaLiga
//   3. Las cuotas de ese partido -> qué mercados de jugador tiene cada casa
//  Guarda las respuestas en mercados.json y partido_ejemplo.json
//
//  Se ejecuta con:  cargo run --bin explorar
// =====================================================================

use serde_json::Value;
use std::env;
use std::fs;

const URL_API: &str = "https://api.oddspapi.io/v4";
const CASAS: &str = "winamax.es,betway.es,bet365.es";

// Palabras que buscamos en los nombres de los mercados
const PALABRAS: [&str; 6] = ["shot", "save", "tiro", "parada", "goalkeeper", "player"];

fn main() {
    println!("=== EXPLORAR MERCADOS DE JUGADORES ===\n");

    let api_key = env::var("ODDSPAPI_KEY").unwrap_or_default();
    if api_key.is_empty() {
        println!("❌ Falta la clave. Escribe antes: $env:ODDSPAPI_KEY=\"tu_clave\"");
        return;
    }

    // 1. Todos los mercados de fútbol
    println!("1) Descargando la lista de mercados de fútbol...");
    let mercados = pedir(&format!("{URL_API}/markets?apiKey={api_key}&sportId=10"));
    guardar("mercados.json", &mercados);

    println!("\nMercados que parecen de jugador (tiros, paradas...):");
    let mut encontrados = 0;
    recorrer(&mercados, &mut |objeto| {
        let texto = objeto.to_string().to_lowercase();
        let es_jugador = objeto["playerProp"].as_bool() == Some(true);
        let tiene_palabra = PALABRAS.iter().any(|p| texto.contains(p));
        if es_jugador || (tiene_palabra && texto.len() < 600) {
            encontrados += 1;
            if encontrados <= 60 {
                println!("   {}", recortar(&objeto.to_string(), 220));
            }
        }
    });
    println!("   (Encontrados: {encontrados}. Todo está en mercados.json)");

    // 2. Un partido de LaLiga de los próximos días
    println!("\n2) Buscando un partido de LaLiga...");
    let ahora = chrono::Utc::now();
    let desde = ahora.format("%Y-%m-%dT%H:%M:%SZ");
    let hasta = (ahora + chrono::Duration::days(7)).format("%Y-%m-%dT%H:%M:%SZ");
    let partidos = pedir(&format!(
        "{URL_API}/fixtures?apiKey={api_key}&sportId=10&tournamentId=8&from={desde}&to={hasta}"
    ));
    let lista = if partidos.is_array() { &partidos } else { &partidos["data"] };
    let partido = lista
        .as_array()
        .and_then(|l| l.iter().find(|p| p["hasOdds"].as_bool() != Some(false)).cloned());

    let Some(partido) = partido else {
        println!("❌ No he encontrado partidos. Respuesta: {}", recortar(&partidos.to_string(), 300));
        return;
    };
    let id = texto(&partido["fixtureId"]);
    println!(
        "   {} vs {} (id {id})",
        texto(&partido["participant1Name"]),
        texto(&partido["participant2Name"])
    );

    // 3. Cuotas de ese partido
    println!("\n3) Descargando las cuotas de ese partido...");
    let cuotas = pedir(&format!("{URL_API}/odds?apiKey={api_key}&fixtureId={id}&bookmakers={CASAS}"));
    guardar("partido_ejemplo.json", &cuotas);

    let casas = if cuotas["bookmakerOdds"].is_object() {
        &cuotas["bookmakerOdds"]
    } else {
        &cuotas["data"]["bookmakerOdds"]
    };

    match casas.as_object() {
        None => println!("❌ No vienen casas. Respuesta: {}", recortar(&cuotas.to_string(), 300)),
        Some(mapa) => {
            for (casa, datos) in mapa {
                let ids: Vec<String> = datos["markets"]
                    .as_object()
                    .map(|m| m.keys().cloned().collect())
                    .unwrap_or_default();
                println!("\n   {casa}: {} mercados", ids.len());
                println!("   IDs: {}", recortar(&ids.join(", "), 600));
            }
        }
    }

    println!("\n✅ Listo. Mándame captura de todo esto y los archivos mercados.json y partido_ejemplo.json");
}

/// Hace la petición y devuelve el JSON (o Null si falla)
fn pedir(url: &str) -> Value {
    match reqwest::blocking::get(url) {
        Ok(respuesta) => {
            let estado = respuesta.status();
            let cuerpo = respuesta.text().unwrap_or_default();
            if !estado.is_success() {
                println!("   ❌ La API respondió {estado}: {}", recortar(&cuerpo, 300));
                return Value::Null;
            }
            serde_json::from_str(&cuerpo).unwrap_or(Value::Null)
        }
        Err(e) => {
            println!("   ❌ Error de conexión: {e}");
            Value::Null
        }
    }
}

/// Recorre todo el JSON y llama a la función con cada objeto que tenga un id de mercado
fn recorrer(valor: &Value, f: &mut dyn FnMut(&Value)) {
    match valor {
        Value::Array(lista) => lista.iter().for_each(|v| recorrer(v, f)),
        Value::Object(mapa) => {
            if mapa.contains_key("marketId") || mapa.contains_key("marketName") {
                f(valor);
            } else {
                mapa.values().for_each(|v| recorrer(v, f));
            }
        }
        _ => {}
    }
}

fn guardar(ruta: &str, valor: &Value) {
    let texto = serde_json::to_string_pretty(valor).unwrap_or_default();
    let _ = fs::write(ruta, texto);
}

fn texto(valor: &Value) -> String {
    match valor {
        Value::String(s) => s.clone(),
        Value::Null => String::new(),
        otro => otro.to_string(),
    }
}

fn recortar(texto: &str, maximo: usize) -> String {
    let corto: String = texto.chars().take(maximo).collect();
    if texto.chars().count() > maximo { format!("{corto}...") } else { corto }
}
