// =====================================================================
//  DESCARGADOR DE CUOTAS (versión OddsPapi)
//  1. Pide a la API los partidos de LaLiga de los próximos días.
//  2. Para cada partido pide las cuotas de bet365, Winamax y Betway (España).
//  3. Busca la mejor cuota de cada resultado (1, X, 2).
//  4. Con las estadísticas de football-data.co.uk elige los 3 picks de la jornada.
//  5. Lo guarda todo en cuotas.json (lo que lee la app) y apunta los picks
//     en historial.json para llevar la cuenta de aciertos y fallos.
// =====================================================================

mod modelo;

use modelo::{PartidoJugado, Pick};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;
use std::env;
use std::fs;

const URL_API: &str = "https://api.oddspapi.io/v4";

// Fútbol = 10, LaLiga = 8 (según la documentación de OddsPapi)
const ID_FUTBOL: u32 = 10;
const ID_LALIGA: u64 = 8;
const NOMBRE_LIGA: &str = "LaLiga";

// Cuántos días hacia delante buscamos partidos
const DIAS: i64 = 7;

// Máximo de partidos por ejecución.
// OJO: cada partido gasta 1 petición, y el plan gratis tiene 250 al mes.
const MAX_PARTIDOS: usize = 10;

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

#[derive(Serialize, Clone)]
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
const CARPETA_ESTADISTICAS: &str = "estadisticas";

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

    // 1. Lista de partidos
    let partidos = if modo_prueba {
        leer_json("ejemplo_partidos.json")
    } else {
        descargar_partidos(&api_key)
    };

    let lista = sacar_lista(&partidos);
    println!("Partidos de {NOMBRE_LIGA} encontrados: {}", lista.len());

    // Datos para el modelo: partidos jugados (football-data) y catálogo de mercados (OddsPapi)
    let jugados = cargar_football_data();
    println!("Partidos jugados cargados para las estadísticas: {}", jugados.len());
    let catalogo = modelo::traducir_catalogo(&cargar_catalogo(&api_key, modo_prueba));
    println!("Mercados del catálogo que sabe analizar el modelo: {}\n", catalogo.len());

    // 2. Cuotas de cada partido
    let mut todos: Vec<PartidoResumen> = Vec::new();
    let mut candidatos: Vec<Pick> = Vec::new();
    let ejemplo_cuotas = if modo_prueba { leer_json("ejemplo_cuotas.json") } else { Value::Null };

    for partido in lista.iter().take(MAX_PARTIDOS) {
        let id = texto(&partido["fixtureId"]);
        let local = texto(&partido["participant1Name"]);
        let visitante = texto(&partido["participant2Name"]);
        let fecha = texto(&partido["startTime"]);

        let cuotas = if modo_prueba {
            ejemplo_cuotas[&id].clone()
        } else {
            println!("Descargando cuotas de {local} vs {visitante}...");
            descargar_cuotas(&api_key, &id)
        };

        // La mejor apuesta de este partido según el modelo
        if let Some(pick) = analizar_partido(&cuotas, &jugados, &catalogo, &id, &fecha, &local, &visitante) {
            candidatos.push(pick);
        }

        // En la app se enseña el nombre corto ("Deportivo" en vez de "RC Deportivo de A Coruna")
        let local = modelo::nombre_app(&local);
        let visitante = modelo::nombre_app(&visitante);
        if let Some(resumen) = calcular_mejores_cuotas(&cuotas, local, visitante, fecha) {
            todos.push(resumen);
        } else {
            println!("   (Sin cuotas de estas casas para {id})");
        }
    }

    // Los 3 picks de la jornada: los de más probabilidad entre los que tienen valor
    candidatos.sort_by(|a, b| b.probabilidad.total_cmp(&a.probabilidad));
    let picks: Vec<Pick> = candidatos.into_iter().take(modelo::MAX_PICKS).collect();

    println!("\n🏆 PICKS DE LA JORNADA: {}", picks.len());
    for (i, p) in picks.iter().enumerate() {
        println!(
            "   {}. {} - {} · {} · {:.2} ({}) · prob {:.1} % · valor +{:.1} %",
            i + 1, p.local, p.visitante, p.texto, p.cuota, p.casa, p.probabilidad, p.valor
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
    let archivo = ArchivoCuotas {
        actualizado: chrono::Utc::now().to_rfc3339(),
        picks,
        historial,
        partidos: todos,
    };
    let texto_json = serde_json::to_string_pretty(&archivo).expect("Error al crear el JSON");
    fs::write("cuotas.json", texto_json).expect("No se pudo guardar cuotas.json");

    println!("\n✅ Guardado cuotas.json con {} partidos", archivo.partidos.len());
}

// ---------------------------------------------------------------------
//  Modelo de picks
// ---------------------------------------------------------------------

/// Busca la mejor apuesta de un partido (o None si no hay ninguna con valor)
fn analizar_partido(
    cuotas: &Value,
    jugados: &[PartidoJugado],
    catalogo: &std::collections::HashMap<String, std::collections::HashMap<String, modelo::Apuesta>>,
    id: &str,
    fecha: &str,
    local: &str,
    visitante: &str,
) -> Option<Pick> {
    let (Some(local_fd), Some(visitante_fd)) =
        (modelo::nombre_football_data(local), modelo::nombre_football_data(visitante))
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

    let local_app = modelo::nombre_app(local);
    let visitante_app = modelo::nombre_app(visitante);
    modelo::mejor_apuesta(
        casas_api, &CASAS, catalogo, &prevision, id, fecha, &local_app, &visitante_app, local_fd, visitante_fd,
        jugados, dia,
    )
}

/// Descarga los partidos jugados de esta temporada y la anterior (football-data.co.uk).
/// Cada descarga buena se guarda en la carpeta "estadisticas" (plan B si otro día falla).
/// Para probar sin internet: variable FOOTBALL_DATA_DIR con archivos 2627.csv, 2526.csv...
fn cargar_football_data() -> Vec<PartidoJugado> {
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

    let _ = fs::create_dir_all(CARPETA_ESTADISTICAS);
    let mut jugados = Vec::new();

    for temporada in &temporadas {
        let copia = format!("{CARPETA_ESTADISTICAS}/{temporada}.csv");

        let texto = match env::var("FOOTBALL_DATA_DIR") {
            Ok(carpeta) => fs::read_to_string(format!("{carpeta}/{temporada}.csv")).unwrap_or_default(),
            Err(_) => {
                let url = format!("https://www.football-data.co.uk/mmz4281/{temporada}/SP1.csv");
                let descarga = cliente
                    .get(&url)
                    .send()
                    .and_then(|r| r.error_for_status())
                    .and_then(|r| r.text());
                match descarga {
                    Ok(t) if t.contains("HomeTeam") => {
                        println!("   Estadísticas {temporada}: descargadas");
                        let _ = fs::write(&copia, &t);
                        t
                    }
                    resultado => {
                        let motivo = match resultado {
                            Err(e) => e.to_string(),
                            Ok(_) => "la respuesta no es un CSV".to_string(),
                        };
                        println!("   ⚠️  Estadísticas {temporada}: no se pudieron descargar ({motivo})");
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
    let catalogo = hacer_peticion(&format!("{URL_API}/markets?apiKey={api_key}&sportId={ID_FUTBOL}"));
    if !catalogo.is_null() {
        let _ = fs::write(ARCHIVO_CATALOGO, catalogo.to_string());
    }
    catalogo
}

/// Añade los picks nuevos a historial.json, comprueba los que ya se jugaron
/// y devuelve el resumen para la app
fn actualizar_historial(picks: &[Pick], jugados: &[PartidoJugado]) -> ResumenHistorial {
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
        let jugado = jugados.iter().find(|p| {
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

/// Pide los partidos de LaLiga de los próximos DIAS días
fn descargar_partidos(api_key: &str) -> Value {
    let ahora = chrono::Utc::now();
    let desde = ahora.format("%Y-%m-%dT%H:%M:%SZ");
    let hasta = (ahora + chrono::Duration::days(DIAS)).format("%Y-%m-%dT%H:%M:%SZ");

    let url = format!(
        "{URL_API}/fixtures?apiKey={api_key}&sportId={ID_FUTBOL}&tournamentId={ID_LALIGA}&from={desde}&to={hasta}"
    );
    hacer_peticion(&url)
}

/// Pide las cuotas de un partido para nuestras casas
fn descargar_cuotas(api_key: &str, id_partido: &str) -> Value {
    let casas: Vec<&str> = CASAS.iter().map(|(codigo, _)| *codigo).collect();
    let url = format!(
        "{URL_API}/odds?apiKey={api_key}&fixtureId={id_partido}&bookmakers={}",
        casas.join(",")
    );
    hacer_peticion(&url)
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
/// Nos quedamos solo con los partidos de LaLiga.
fn sacar_lista(json: &Value) -> Vec<Value> {
    let lista = if json.is_array() { json } else { &json["data"] };

    lista
        .as_array()
        .cloned()
        .unwrap_or_default()
        .into_iter()
        .filter(|p| p["tournamentId"].as_u64().map_or(true, |id| id == ID_LALIGA))
        // Si la API dice que el partido aún no tiene cuotas, no gastamos una petición en él
        .filter(|p| p["hasOdds"].as_bool() != Some(false))
        .collect()
}

/// Recorre las casas de un partido y se queda con la cuota más alta de cada resultado
fn calcular_mejores_cuotas(
    cuotas: &Value,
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
        liga: NOMBRE_LIGA.to_string(),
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
