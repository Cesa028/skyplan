//! Finestra con la mappa D-Flight dentro Skyplan.
//! L'accesso lo fa l'utente sul sito di D-Flight, una volta sola: la sessione resta salvata come in un normale browser.
//! Skyplan non conosce né salva nome utente e password. La finestra non ha accesso ai comandi dell'app (nessuna capability).
//!
//! D-Flight tiene la sessione solo in memoria (nessun cookie di accesso salvato): per questo chiudere la finestra
//! la nasconde soltanto, e l'accesso resta valido finché Skyplan è aperta. Inoltre Windows (WebView2, come Edge)
//! può proporre di salvare la password nel proprio archivio e compilarla alla volta successiva.

use serde::{Deserialize, Serialize};
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

const URL: &str = "https://www.d-flight.it/web-app/";
const LABEL: &str = "dflight";
const KEYRING_SERVICE: &str = "Skyplan D-Flight";
const KEYRING_USER: &str = "accesso";

#[derive(Serialize, Deserialize)]
struct Saved {
  u: String,
  p: String,
}

fn entry() -> Result<keyring::Entry, String> {
  keyring::Entry::new(KEYRING_SERVICE, KEYRING_USER).map_err(|e| format!("Gestione credenziali di Windows non disponibile: {e}"))
}

fn load() -> Option<Saved> {
  serde_json::from_str(&entry().ok()?.get_password().ok()?).ok()
}

/// Chiude davvero la finestra D-Flight (anche se nascosta), così riparte con le credenziali nuove.
fn drop_window(app: &tauri::AppHandle) {
  if let Some(w) = app.get_webview_window(LABEL) {
    let _ = w.destroy();
  }
}

/// Nome utente salvato (la password non esce mai da Gestione credenziali, se non verso il sito D-Flight).
#[tauri::command]
pub fn dflight_saved_user() -> Option<String> {
  load().map(|s| s.u)
}

#[tauri::command]
pub fn dflight_save_credentials(app: tauri::AppHandle, user: String, password: String) -> Result<(), String> {
  let user = user.trim().to_string();
  if user.is_empty() || password.is_empty() {
    return Err("Inserisci nome utente e password.".into());
  }
  let json = serde_json::to_string(&Saved { u: user, p: password }).map_err(|e| e.to_string())?;
  entry()?.set_password(&json).map_err(|e| format!("Non sono riuscito a salvare in Gestione credenziali: {e}"))?;
  drop_window(&app);
  prewarm(app);
  Ok(())
}

#[tauri::command]
pub fn dflight_clear_credentials(app: tauri::AppHandle) -> Result<(), String> {
  match entry()?.delete_credential() {
    Ok(()) | Err(keyring::Error::NoEntry) => {}
    Err(e) => return Err(format!("Non sono riuscito a cancellare le credenziali: {e}")),
  }
  drop_window(&app);
  Ok(())
}

/// Script che compila il login di D-Flight. Gira solo su d-flight.it, nella pagina principale, con al massimo 2 tentativi
/// per finestra (distanziati di 2 minuti) per non rischiare il blocco dell'account.
fn autologin_script(s: &Saved) -> String {
  let u = serde_json::to_string(&s.u).unwrap_or_default();
  let p = serde_json::to_string(&s.p).unwrap_or_default();
  format!(
    r#"(function () {{
  if (window.top !== window || !/(^|\.)d-flight\.it$/.test(location.hostname)) return;
  var U = {u}, P = {p};
  var KEY = 'skyplan_autologin_tries', LAST = 0;
  function tries() {{ return Number(sessionStorage.getItem(KEY) || 0); }}
  function setVal(el, v) {{
    var set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    el.focus(); set.call(el, v);
    ['input', 'change', 'blur'].forEach(function (t) {{ el.dispatchEvent(new Event(t, {{ bubbles: true }})); }});
  }}
  // Compila e preme "Accedi". Se dopo il clic il modulo è ancora lì (pagina non pronta), riprova una volta sola.
  function submit(us, pw, round) {{
    if (!us.value) setVal(us, U);
    if (!pw.value) setVal(pw, P);
    var n = 0, t = setInterval(function () {{
      var b = document.getElementById('LoginButton');
      if (b && !b.disabled) {{
        clearInterval(t); b.click();
        if (round < 2) setTimeout(function () {{
          var us2 = document.querySelector('input[formcontrolname="username"]'), pw2 = document.getElementById('PasswordInput');
          if (us2 && pw2 && document.getElementById('LoginButton')) submit(us2, pw2, round + 1);
        }}, 3500);
      }} else if (++n > 160) clearInterval(t);
    }}, 75);
  }}
  function fill() {{
    var us = document.querySelector('input[formcontrolname="username"]');
    var pw = document.getElementById('PasswordInput');
    if (!us || !pw) return false;
    if (tries() >= 1 || Date.now() - LAST < 120000) return true;
    LAST = Date.now(); sessionStorage.setItem(KEY, String(tries() + 1));
    setVal(us, U); setVal(pw, P);
    submit(us, pw, 1);
    return true;
  }}
  setInterval(function () {{
    if (fill()) return;
    var b = document.getElementById('userButton');
    if (b && !sessionStorage.getItem('skyplan_login_opened')) {{
      sessionStorage.setItem('skyplan_login_opened', '1');
      setTimeout(function () {{ b.click(); }}, 150);
    }}
  }}, 120);
}})();"#
  )
}

fn build(app: &tauri::AppHandle, visible: bool) -> Result<tauri::WebviewWindow, String> {
  let url = URL.parse().map_err(|_| "Indirizzo non valido".to_string())?;
  let mut builder = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::External(url));
  if let Some(saved) = load() {
    builder = builder.initialization_script(autologin_script(&saved));
  }
  let win = builder
    .title("D-Flight — mappa zone UAS")
    .inner_size(1100.0, 800.0)
    .min_inner_size(380.0, 560.0)
    .center()
    .visible(visible)
    .focused(visible)
    // Solo pagine sicure (il login può passare da SPID o da altri servizi di identità)
    .on_navigation(|u| u.scheme() == "https")
    .build()
    .map_err(|e| e.to_string())?;

  // Chiudere nasconde la finestra: l'accesso a D-Flight non va perso
  let hidden = win.clone();
  win.on_window_event(move |e| {
    if let tauri::WindowEvent::CloseRequested { api, .. } = e {
      api.prevent_close();
      let _ = hidden.hide();
    }
  });

  #[cfg(windows)]
  enable_autofill(&win);
  Ok(win)
}

#[tauri::command]
pub async fn open_dflight(app: tauri::AppHandle) -> Result<(), String> {
  let win = match app.get_webview_window(LABEL) {
    Some(w) => w,
    None => build(&app, true)?,
  };
  let _ = win.show();
  let _ = win.unminimize();
  win.set_focus().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn dflight_prewarm(app: tauri::AppHandle) {
  prewarm(app);
}

/// Riporta in primo piano la finestra principale (prima di Windows Hello, che altrimenti può comparire dietro o far perdere il focus).
#[tauri::command]
pub fn focus_main(app: tauri::AppHandle) {
  if let Some(w) = app.get_webview_window("main") {
    let _ = w.unminimize();
    let _ = w.set_focus();
  }
}

/// All'avvio, se c'è un accesso salvato, prepara la finestra D-Flight nascosta: quando la apri è già pronta e con il login fatto.
pub fn prewarm(app: tauri::AppHandle) {
  if load().is_none() || app.get_webview_window(LABEL).is_some() {
    return;
  }
  tauri::async_runtime::spawn(async move {
    tokio::time::sleep(std::time::Duration::from_secs(3)).await;
    let _ = build(&app, false);
  });
}

/// Chiede a WebView2 di offrire il salvataggio e la compilazione automatica di password e moduli.
#[cfg(windows)]
fn enable_autofill(win: &tauri::WebviewWindow) {
  let _ = win.with_webview(|wv| unsafe {
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Settings4;
    use windows_core::Interface;
    if let Ok(core) = wv.controller().CoreWebView2() {
      if let Ok(settings) = core.Settings() {
        if let Ok(s4) = settings.cast::<ICoreWebView2Settings4>() {
          let _ = s4.SetIsPasswordAutosaveEnabled(true);
          let _ = s4.SetIsGeneralAutofillEnabled(true);
        }
      }
    }
  });
}
