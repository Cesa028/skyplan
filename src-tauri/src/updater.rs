//! Aggiornamento dell'app per Windows, come in Cassaforte: scarica l'installer dell'ultima release di GitHub,
//! ne controlla dimensione e impronta SHA-256 e lo avvia in silenzio; l'installer chiude Skyplan e lo riapre.
//! L'indirizzo del file lo ricostruisce questo codice dal numero di versione (mai preso dall'interfaccia)
//! e i reindirizzamenti sono ammessi solo verso server https di GitHub.

use sha2::{Digest, Sha256};
use std::io::Write;

const REPO: &str = "Cesa028/skyplan";
const ALLOWED_HOSTS: [&str; 4] = ["api.github.com", "github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com"];
const MAX_SIZE: u64 = 300 * 1024 * 1024;

fn parse(v: &str) -> Option<[u32; 3]> {
  let mut it = v.split('.');
  let mut out = [0u32; 3];
  for slot in &mut out {
    let p = it.next()?;
    if p.is_empty() || p.len() > 3 || !p.bytes().all(|b| b.is_ascii_digit()) {
      return None;
    }
    *slot = p.parse().ok()?;
  }
  if it.next().is_some() {
    return None;
  }
  Some(out)
}

fn host_ok(u: &url::Url) -> bool {
  u.scheme() == "https" && u.host_str().is_some_and(|h| ALLOWED_HOSTS.contains(&h)) && u.port().is_none()
}

#[tauri::command]
pub async fn install_update(app: tauri::AppHandle, version: String, size: u64, sha256: String) -> Result<(), String> {
  let new = parse(&version).ok_or("Numero di versione non valido.")?;
  let cur = parse(env!("CARGO_PKG_VERSION")).ok_or("Versione installata non valida.")?;
  if new <= cur {
    return Err("Hai già questa versione.".into());
  }
  if size == 0 || size > MAX_SIZE || sha256.len() != 64 || !sha256.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f')) {
    return Err("Dati dell'aggiornamento non validi.".into());
  }
  let name = format!("Skyplan-Setup-{version}.exe");
  let url = format!("https://github.com/{REPO}/releases/download/v{version}/{name}");

  let client = reqwest::Client::builder()
    .user_agent("Skyplan-updater")
    .redirect(reqwest::redirect::Policy::custom(|a| {
      if a.previous().len() > 6 {
        a.error("troppi reindirizzamenti")
      } else if host_ok(a.url()) {
        a.follow()
      } else {
        a.error("indirizzo non attendibile")
      }
    }))
    .timeout(std::time::Duration::from_secs(600))
    .build()
    .map_err(|_| "Non riesco a preparare il download.".to_string())?;
  let mut res = client.get(&url).send().await.map_err(|_| "Non riesco a contattare GitHub. Controlla la connessione a Internet.".to_string())?;
  if !res.status().is_success() {
    return Err(format!("GitHub ha risposto con un errore ({}). Riprova più tardi.", res.status().as_u16()));
  }

  let dir = std::env::temp_dir().join(format!("skyplan-update-{}", std::process::id()));
  std::fs::create_dir_all(&dir).map_err(|e| format!("Non riesco a salvare l'aggiornamento ({e})."))?;
  let path = dir.join(&name);
  let part = dir.join(format!("{name}.part"));
  let result = async {
    let mut file = std::fs::File::create(&part).map_err(|e| format!("Non riesco a salvare l'aggiornamento ({e})."))?;
    let mut hasher = Sha256::new();
    let mut got: u64 = 0;
    while let Some(chunk) = res.chunk().await.map_err(|_| "Download interrotto. Riprova.".to_string())? {
      got += chunk.len() as u64;
      if got > size {
        return Err("Il file scaricato è più grande del previsto: non lo installo.".to_string());
      }
      hasher.update(&chunk);
      file.write_all(&chunk).map_err(|e| format!("Non riesco a salvare l'aggiornamento ({e})."))?;
    }
    file.flush().map_err(|e| format!("Non riesco a salvare l'aggiornamento ({e})."))?;
    drop(file);
    let hex: String = hasher.finalize().iter().map(|b| format!("{b:02x}")).collect();
    if got != size || hex != sha256 {
      return Err("Il file scaricato è incompleto o alterato: non lo installo.".to_string());
    }
    std::fs::rename(&part, &path).map_err(|e| format!("Non riesco a salvare l'aggiornamento ({e})."))?;
    Ok(())
  }
  .await;
  if result.is_err() {
    let _ = std::fs::remove_file(&part);
  }
  result?;

  // Installazione silenziosa nella cartella attuale; /RELAUNCH=1 fa riaprire Skyplan a fine installazione
  let target = std::env::current_exe().ok().and_then(|p| p.parent().map(|d| d.to_path_buf())).ok_or("Cartella dell'app non trovata.")?;
  let mut cmd = std::process::Command::new(&path);
  cmd.args(["/SILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/CLOSEAPPLICATIONS", "/RELAUNCH=1"]).arg(format!("/DIR={}", target.display()));
  #[cfg(windows)]
  {
    use std::os::windows::process::CommandExt;
    cmd.creation_flags(0x0000_0008 | 0x0000_0200); // DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP
  }
  cmd.spawn().map_err(|e| format!("Non riesco ad avviare l'installer ({e})."))?;
  // Lascia all'interfaccia il tempo di rispondere, poi chiude l'app: l'installer la riaprirà
  tauri::async_runtime::spawn(async move {
    tokio::time::sleep(std::time::Duration::from_millis(800)).await;
    app.exit(0);
  });
  Ok(())
}
