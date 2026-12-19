// Legge gli ID client Google dal file .env del progetto (non pubblicato) e li passa al compilatore.
fn main() {
  println!("cargo:rerun-if-changed=../.env");
  for key in ["SKYPLAN_GOOGLE_DESKTOP_CLIENT_ID", "SKYPLAN_GOOGLE_DESKTOP_CLIENT_SECRET"] {
    println!("cargo:rerun-if-env-changed={key}");
    let value = std::env::var(key).ok().or_else(|| {
      std::fs::read_to_string("../.env").ok()?.lines().find_map(|l| {
        let (k, v) = l.split_once('=')?;
        (k.trim() == key).then(|| v.trim().trim_matches('"').to_string())
      })
    });
    if let Some(v) = value.filter(|v| !v.is_empty()) {
      println!("cargo:rustc-env={key}={v}");
    }
  }
  tauri_build::build()
}
