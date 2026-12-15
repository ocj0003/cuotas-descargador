// =====================================================================
//  EXPLORAR API-FOOTBALL (programa de ayuda)
//  Comprueba qué datos da el plan gratis para LaLiga y guarda un ejemplo
//  de cada cosa en archivos af_*.json. Gasta unas 7 peticiones de 100/día.
//
//  Se ejecuta con:  cargo run --bin explorar_stats
// =====================================================================

use serde_json::Value;
use std::env;
use std::fs;

const URL_API: &str = "https://v3.football.api-sports.io";
const ID_LALIGA: u32 = 140;

fn main() {
    println!("=== EXPLORAR API-FOOTBALL ===\n");

    let clave = env::var("APIFOOTBALL_KEY").unwrap_or_default();
    if clave.is_empty() {
        println!("❌ Falta la clave. Escribe antes: $env:APIFOOTBALL_KEY=\"tu_clave\"");
        return;
    }

    // 0. Estado de la cuenta (plan y peticiones usadas hoy)
    println!("0) Estado de la cuenta...");
    let estado = pedir(&clave, "/status", "af_estado.json");
    println!(
        "   Plan: {} · Peticiones hoy: {} de {}",
        texto(&estado["response"]["subscription"]["plan"]),
        texto(&estado["response"]["requests"]["current"]),
        texto(&estado["response"]["requests"]["limit_day"])
    );

    // 1. Temporada actual de LaLiga y qué datos tiene
    println!("\n1) Temporada actual de LaLiga...");
    let liga = pedir(&clave, &format!("/leagues?id={ID_LALIGA}&current=true"), "af_liga.json");
    let temporada = &liga["response"][0]["seasons"][0];
    let anio = temporada["year"].as_u64().unwrap_or(0);
    println!("   Temporada: {anio} ({} a {})", texto(&temporada["start"]), texto(&temporada["end"]));
    println!("   Datos disponibles: {}", recortar(&temporada["coverage"].to_string(), 400));
    if anio == 0 {
        println!("❌ No sale la temporada. Mándame captura.");
        return;
    }

    // 2. Próximos partidos (7 días)
    println!("\n2) Próximos partidos de LaLiga...");
    let hoy = chrono::Utc::now();
    let desde = hoy.format("%Y-%m-%d");
    let hasta = (hoy + chrono::Duration::days(7)).format("%Y-%m-%d");
    let partidos = pedir(
        &clave,
        &format!("/fixtures?league={ID_LALIGA}&season={anio}&from={desde}&to={hasta}"),
        "af_partidos.json",
    );
    let lista = partidos["response"].as_array().cloned().unwrap_or_default();
    println!("   Encontrados: {}", lista.len());
    for p in lista.iter().take(10) {
        println!(
            "   {} · {} vs {}",
            recortar(&texto(&p["fixture"]["date"]), 16),
            texto(&p["teams"]["home"]["name"]),
            texto(&p["teams"]["away"]["name"])
        );
    }
    let Some(primero) = lista.first() else {
        println!("❌ No hay partidos (o el plan no deja). Mándame captura.");
        return;
    };
    let id_partido = texto(&primero["fixture"]["id"]);
    let id_local = texto(&primero["teams"]["home"]["id"]);

    // 3. Estadísticas del equipo local
    println!("\n3) Estadísticas de {}...", texto(&primero["teams"]["home"]["name"]));
    let est = pedir(
        &clave,
        &format!("/teams/statistics?league={ID_LALIGA}&season={anio}&team={id_local}"),
        "af_equipo.json",
    );
    let r = &est["response"];
    println!("   Racha: {}", texto(&r["form"]));
    println!(
        "   Goles a favor por partido (casa/fuera): {} / {}",
        texto(&r["goals"]["for"]["average"]["home"]),
        texto(&r["goals"]["for"]["average"]["away"])
    );
    println!(
        "   Goles en contra por partido (casa/fuera): {} / {}",
        texto(&r["goals"]["against"]["average"]["home"]),
        texto(&r["goals"]["against"]["average"]["away"])
    );

    // 4. Lesionados y sancionados de ese partido
    println!("\n4) Lesionados y sancionados del partido...");
    let les = pedir(&clave, &format!("/injuries?fixture={id_partido}"), "af_lesionados.json");
    let bajas = les["response"].as_array().cloned().unwrap_or_default();
    println!("   Bajas: {}", bajas.len());
    for b in bajas.iter().take(8) {
        println!(
            "   {} ({}) · {} · {}",
            texto(&b["player"]["name"]),
            texto(&b["team"]["name"]),
            texto(&b["player"]["type"]),
            texto(&b["player"]["reason"])
        );
    }

    // 5. Estadísticas de los jugadores del equipo local (página 1)
    println!("\n5) Jugadores del equipo local (tiros a puerta y paradas)...");
    let jug = pedir(&clave, &format!("/players?team={id_local}&season={anio}"), "af_jugadores.json");
    println!("   Páginas: {}", texto(&jug["paging"]["total"]));
    for j in jug["response"].as_array().cloned().unwrap_or_default().iter().take(12) {
        let s = &j["statistics"][0];
        println!(
            "   {} · {} · partidos {} · min {} · tiros a puerta {} · paradas {}",
            texto(&j["player"]["name"]),
            texto(&s["games"]["position"]),
            texto(&s["games"]["appearences"]),
            texto(&s["games"]["minutes"]),
            texto(&s["shots"]["on"]),
            texto(&s["goals"]["saves"])
        );
    }

    // 6. Predicción de API-Football para el partido (para comparar)
    println!("\n6) Predicción de la API para el partido...");
    let pred = pedir(&clave, &format!("/predictions?fixture={id_partido}"), "af_prediccion.json");
    let pr = &pred["response"][0]["predictions"];
    println!("   Porcentajes 1/X/2: {}", pr["percent"]);
    println!("   Consejo de la API: {}", texto(&pr["advice"]));

    println!("\n✅ Listo. Mándame captura y los archivos af_*.json (puedes meterlos en un zip).");
}

/// Hace la petición, guarda la respuesta en un archivo y enseña los errores si los hay
fn pedir(clave: &str, ruta: &str, archivo: &str) -> Value {
    let cliente = reqwest::blocking::Client::new();
    let respuesta = cliente
        .get(format!("{URL_API}{ruta}"))
        .header("x-apisports-key", clave)
        .send();

    let json: Value = match respuesta {
        Ok(r) => r.json().unwrap_or(Value::Null),
        Err(e) => {
            println!("   ❌ Error de conexión: {e}");
            return Value::Null;
        }
    };

    // API-Football avisa de los problemas en el campo "errors"
    let errores = &json["errors"];
    let hay_errores = match errores {
        Value::Array(a) => !a.is_empty(),
        Value::Object(o) => !o.is_empty(),
        _ => false,
    };
    if hay_errores {
        println!("   ⚠️  La API avisa: {}", recortar(&errores.to_string(), 300));
    }

    let _ = fs::write(archivo, serde_json::to_string_pretty(&json).unwrap_or_default());
    json
}

fn texto(valor: &Value) -> String {
    match valor {
        Value::String(s) => s.clone(),
        Value::Null => "-".to_string(),
        otro => otro.to_string(),
    }
}

fn recortar(texto: &str, maximo: usize) -> String {
    let corto: String = texto.chars().take(maximo).collect();
    if texto.chars().count() > maximo { format!("{corto}...") } else { corto }
}
