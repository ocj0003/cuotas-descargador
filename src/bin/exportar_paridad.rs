//! Exporta resultados del modelo de Rust con precisión completa, para comprobar
//! que la versión de Python calcula exactamente lo mismo (prueba de paridad).
//! Uso: cargo run --release --bin exportar_paridad -- <carpeta_csv> <catalogo.json> <cuotas_partido.json> <salida.json>
#[path = "../modelo.rs"]
#[allow(dead_code)]
mod modelo;

use chrono::NaiveDate;
use modelo::{Estadistica, PartidoJugado};
use serde_json::{json, Value};
use std::fs;

const CASAS: [(&str, &str); 3] = [("bet365.es", "bet365"), ("winamax.es", "Winamax"), ("betway.es", "Betway")];

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let (carpeta, ruta_catalogo, ruta_cuotas, salida) = (&args[1], &args[2], &args[3], &args[4]);

    let mut jugados: Vec<PartidoJugado> = Vec::new();
    for t in ["2526", "2627"] {
        let texto = fs::read_to_string(format!("{carpeta}/{t}.csv")).unwrap();
        jugados.extend(modelo::leer_csv(&texto));
    }
    let catalogo = modelo::traducir_catalogo(&serde_json::from_str::<Value>(&fs::read_to_string(ruta_catalogo).unwrap()).unwrap());
    let cuotas: Value = serde_json::from_str(&fs::read_to_string(ruta_cuotas).unwrap()).unwrap();
    let casas_api = &cuotas["bookmakerOdds"];

    // Todas las apuestas del catálogo, en orden fijo
    let mut apuestas: Vec<(String, modelo::Apuesta)> = Vec::new();
    for (m, rs) in &catalogo {
        for (r, a) in rs {
            apuestas.push((format!("{m}-{r}"), a.clone()));
        }
    }
    apuestas.sort_by(|a, b| a.0.cmp(&b.0));

    // Partidos de prueba: los de la temporada 2026/27 (cada uno con su propio pasado)
    let inicio = NaiveDate::from_ymd_opt(2026, 8, 1).unwrap();
    let mut casos = Vec::new();
    for p in jugados.iter().filter(|p| p.fecha >= inicio) {
        let Some(prev) = modelo::prever(&jugados, &p.local, &p.visitante, p.fecha) else { continue };
        let medias: Value = [Estadistica::Goles, Estadistica::Corners, Estadistica::Amarillas, Estadistica::Tiros, Estadistica::Paradas]
            .iter()
            .map(|e| (format!("{e:?}"), json!(prev.media(*e))))
            .collect::<serde_json::Map<_, _>>()
            .into();
        let probs: Value = apuestas
            .iter()
            .map(|(k, a)| (k.clone(), json!(prev.probabilidad(a))))
            .collect::<serde_json::Map<_, _>>()
            .into();
        let fecha = format!("{}T18:00:00.000Z", p.fecha);
        let pick = modelo::mejor_apuesta(
            casas_api, &CASAS, &catalogo, &prev, "id", &fecha, &p.local, &p.visitante, &p.local, &p.visitante, &jugados, p.fecha,
        );
        let acierto = pick.as_ref().map(|k| modelo::comprobar(&k.apuesta, p));
        casos.push(json!({
            "local": p.local, "visitante": p.visitante, "fecha": p.fecha.to_string(),
            "medias": medias, "probabilidades": probs, "pick": pick, "acierto": acierto,
        }));
    }

    // Textos de todas las apuestas y nombres de equipos
    let textos: Value = apuestas
        .iter()
        .map(|(k, a)| (k.clone(), json!(modelo::texto_apuesta(a, "Sevilla", "Racing de Santander"))))
        .collect::<serde_json::Map<_, _>>()
        .into();
    let nombres = ["Sevilla FC", "RC Deportivo de A Coruna", "Atletico Madrid", "Espanyol Barcelona", "Rayo Vallecano", "Racing Santander", "Real Madrid", "CA Osasuna", "Equipo Raro"];
    let nombres: Value = nombres.iter().map(|n| (n.to_string(), json!([modelo::nombre_football_data(n), modelo::nombre_app(n)]))).collect::<serde_json::Map<_, _>>().into();

    let resultado = json!({
        "partidos_leidos": jugados.len(),
        "primer_partido": {"fecha": jugados[0].fecha.to_string(), "local": jugados[0].local, "goles_l": jugados[0].goles_l, "corners_v": jugados[0].corners_v},
        "apuestas_catalogo": apuestas.len(),
        "casos": casos,
        "textos": textos,
        "nombres": nombres,
    });
    fs::write(salida, serde_json::to_string(&resultado).unwrap()).unwrap();
    println!("Exportados {} partidos y {} apuestas", resultado["casos"].as_array().unwrap().len(), apuestas.len());
}
