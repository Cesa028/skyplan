//! Previsioni del Servizio Meteo dell'Aeronautica Militare (meteoam.it).
//! Non esiste un'API pubblica documentata: usiamo lo stesso endpoint dei meteogrammi del sito.
//! Il browser lo blocca (CORS), per questo la richiesta parte da qui. Si invia solo la coordinata del luogo.

const BASE: &str = "https://api.meteoam.it/deda-meteograms/api/GetMeteogram/preset1";

#[tauri::command]
pub async fn meteoam_forecast(lat: f64, lon: f64) -> Result<String, String> {
  if !(-90.0..=90.0).contains(&lat) || !(-180.0..=180.0).contains(&lon) {
    return Err("Coordinate non valide".into());
  }
  let url = format!("{BASE}/{lat:.2},{lon:.2}");
  let client = reqwest::Client::builder()
    .timeout(std::time::Duration::from_secs(15))
    .user_agent("Skyplan (app desktop, uso personale)")
    .build()
    .map_err(|e| e.to_string())?;
  let res = client
    .get(url)
    .send()
    .await
    .map_err(|_| "Servizio Meteo AM non raggiungibile".to_string())?;
  if !res.status().is_success() {
    return Err(format!("Servizio Meteo AM: errore {}", res.status().as_u16()));
  }
  const MAX: usize = 2 * 1024 * 1024;
  if res.content_length().is_some_and(|n| n as usize > MAX) {
    return Err("Risposta del Servizio Meteo AM troppo grande".into());
  }
  let body = res.bytes().await.map_err(|_| "Risposta del Servizio Meteo AM non leggibile".to_string())?;
  if body.len() > MAX {
    return Err("Risposta del Servizio Meteo AM troppo grande".into());
  }
  String::from_utf8(body.to_vec()).map_err(|_| "Risposta del Servizio Meteo AM non leggibile".to_string())
}
