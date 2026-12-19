//! Accesso con Google per l'app Windows.
//!
//! Flusso OAuth 2.0 per app desktop (RFC 8252): si apre il browser di sistema, Google
//! rimanda a un piccolo server su 127.0.0.1 aperto solo per la durata dell'accesso, il
//! codice viene scambiato con PKCE. Il refresh token resta in Gestione credenziali di
//! Windows e non passa mai al codice web; al web arriva solo un access token di un'ora.

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

const AUTH_URL: &str = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL: &str = "https://oauth2.googleapis.com/token";
const REVOKE_URL: &str = "https://oauth2.googleapis.com/revoke";
const SCOPES: &str = "openid email profile https://www.googleapis.com/auth/drive.appdata";
const KEYRING_SERVICE: &str = "com.cesa028.skyplan";
const KEYRING_USER: &str = "google-refresh-token";
const SIGN_IN_TIMEOUT: Duration = Duration::from_secs(300);
/// Il codice web riconosce questo testo e chiede all'utente di accedere di nuovo.
const AUTH_REQUIRED: &str = "AUTH_REQUIRED";

static CANCEL: AtomicBool = AtomicBool::new(false);

// Inseriti al momento della compilazione da build.rs (file .env), mai nel repository.
const CLIENT_ID: Option<&str> = option_env!("SKYPLAN_GOOGLE_DESKTOP_CLIENT_ID");
const CLIENT_SECRET: Option<&str> = option_env!("SKYPLAN_GOOGLE_DESKTOP_CLIENT_SECRET");

#[derive(Serialize)]
pub struct SignInResult {
    email: String,
    name: String,
    access_token: String,
    expires_at: u64,
}

#[derive(Serialize)]
pub struct TokenResult {
    access_token: String,
    expires_at: u64,
}

#[derive(Deserialize)]
struct TokenResponse {
    access_token: String,
    expires_in: u64,
    refresh_token: Option<String>,
    id_token: Option<String>,
    scope: Option<String>,
}

#[derive(Deserialize)]
struct TokenError {
    error: String,
}

#[derive(Deserialize, Default)]
struct IdClaims {
    email: Option<String>,
    name: Option<String>,
}

fn client() -> Result<(&'static str, &'static str), String> {
    match (CLIENT_ID, CLIENT_SECRET) {
        (Some(id), Some(secret)) if !id.is_empty() && !secret.is_empty() => Ok((id, secret)),
        _ => Err("Accesso Google non configurato in questa build (mancano gli ID client nel file .env).".into()),
    }
}

fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

fn random_string(bytes: usize) -> Result<String, String> {
    let mut buf = vec![0u8; bytes];
    getrandom::fill(&mut buf).map_err(|_| "Generatore casuale non disponibile.".to_string())?;
    Ok(URL_SAFE_NO_PAD.encode(buf))
}

fn keyring_entry() -> Result<keyring::Entry, String> {
    keyring::Entry::new(KEYRING_SERVICE, KEYRING_USER).map_err(|e| format!("Gestione credenziali di Windows non disponibile: {e}"))
}

fn http() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|e| format!("Errore di rete: {e}"))
}

fn network_error(e: reqwest::Error) -> String {
    if e.is_timeout() {
        "Google non risponde: riprova tra poco.".into()
    } else {
        "Impossibile raggiungere Google. Controlla la connessione.".into()
    }
}

/// Legge nome ed email dal token di identità ricevuto direttamente da Google (via HTTPS).
fn read_id_token(id_token: &str) -> IdClaims {
    id_token
        .split('.')
        .nth(1)
        .and_then(|p| URL_SAFE_NO_PAD.decode(p.trim_end_matches('=')).ok())
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default()
}

const PAGE_OK: &str = "<!doctype html><html lang=it><meta charset=utf-8><title>Skyplan</title>\
<body style=\"font-family:Segoe UI,system-ui,sans-serif;background:#0b1220;color:#e6edf6;display:grid;place-items:center;height:100vh;margin:0\">\
<div style=\"text-align:center\"><h1 style=\"font-weight:600\">Accesso completato</h1><p>Puoi chiudere questa scheda e tornare a Skyplan.</p></div>";
const PAGE_FAIL: &str = "<!doctype html><html lang=it><meta charset=utf-8><title>Skyplan</title>\
<body style=\"font-family:Segoe UI,system-ui,sans-serif;background:#0b1220;color:#e6edf6;display:grid;place-items:center;height:100vh;margin:0\">\
<div style=\"text-align:center\"><h1 style=\"font-weight:600\">Accesso non completato</h1><p>Torna a Skyplan e riprova.</p></div>";

/// Aspetta il ritorno da Google sul server locale. Restituisce il codice di autorizzazione.
fn wait_for_code(server: tiny_http::Server, state: String) -> Result<String, String> {
    let started = Instant::now();
    loop {
        if CANCEL.load(Ordering::SeqCst) {
            return Err("Accesso annullato.".into());
        }
        if started.elapsed() > SIGN_IN_TIMEOUT {
            return Err("Tempo scaduto: l'accesso nel browser non è stato completato.".into());
        }
        let Ok(Some(req)) = server.recv_timeout(Duration::from_millis(300)) else { continue };
        let Ok(url) = url::Url::parse(&format!("http://127.0.0.1{}", req.url())) else { continue };
        let params: std::collections::HashMap<_, _> = url.query_pairs().into_owned().collect();
        // Richieste estranee (es. favicon) senza i parametri attesi: ignorate
        if !params.contains_key("code") && !params.contains_key("error") {
            let _ = req.respond(tiny_http::Response::empty(404));
            continue;
        }
        let html = tiny_http::Header::from_bytes("Content-Type", "text/html; charset=utf-8").unwrap();
        // Richiesta che non viene da questo accesso (altro programma o pagina): ignorata, si continua ad aspettare Google
        if params.get("state") != Some(&state) {
            let _ = req.respond(tiny_http::Response::from_string(PAGE_FAIL).with_status_code(400).with_header(html));
            continue;
        }
        if let Some(err) = params.get("error") {
            let _ = req.respond(tiny_http::Response::from_string(PAGE_FAIL).with_header(html));
            return Err(if err == "access_denied" {
                "Hai negato il permesso: senza, Skyplan non può sincronizzare.".into()
            } else {
                format!("Google ha rifiutato l'accesso ({err}).")
            });
        }
        let _ = req.respond(tiny_http::Response::from_string(PAGE_OK).with_header(html));
        return Ok(params["code"].clone());
    }
}

#[tauri::command]
pub async fn google_sign_in(app: tauri::AppHandle) -> Result<SignInResult, String> {
    let (client_id, client_secret) = client()?;
    CANCEL.store(false, Ordering::SeqCst);

    let server = tiny_http::Server::http("127.0.0.1:0").map_err(|e| format!("Impossibile avviare l'accesso: {e}"))?;
    let port = server.server_addr().to_ip().map(|a| a.port()).ok_or("Porta locale non disponibile.")?;
    let redirect_uri = format!("http://127.0.0.1:{port}");

    let verifier = random_string(48)?;
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    let state = random_string(16)?;

    let mut auth = url::Url::parse(AUTH_URL).unwrap();
    auth.query_pairs_mut()
        .append_pair("client_id", client_id)
        .append_pair("redirect_uri", &redirect_uri)
        .append_pair("response_type", "code")
        .append_pair("scope", SCOPES)
        .append_pair("code_challenge", &challenge)
        .append_pair("code_challenge_method", "S256")
        .append_pair("state", &state)
        .append_pair("access_type", "offline")
        .append_pair("prompt", "consent select_account");

    use tauri_plugin_opener::OpenerExt;
    app.opener()
        .open_url(auth.as_str(), None::<&str>)
        .map_err(|_| "Impossibile aprire il browser per l'accesso.".to_string())?;

    let code = tokio::task::spawn_blocking(move || wait_for_code(server, state))
        .await
        .map_err(|_| "Accesso interrotto.".to_string())??;

    let res = http()?
        .post(TOKEN_URL)
        .form(&[
            ("client_id", client_id),
            ("client_secret", client_secret),
            ("code", code.as_str()),
            ("code_verifier", verifier.as_str()),
            ("grant_type", "authorization_code"),
            ("redirect_uri", redirect_uri.as_str()),
        ])
        .send()
        .await
        .map_err(network_error)?;
    if !res.status().is_success() {
        return Err(format!("Google ha rifiutato lo scambio del codice (codice {}).", res.status().as_u16()));
    }
    let tok: TokenResponse = res.json().await.map_err(|_| "Risposta di Google non leggibile.".to_string())?;
    if !tok.scope.as_deref().unwrap_or("").contains("drive.appdata") {
        return Err("Manca il permesso per Google Drive. Nella schermata di Google devi spuntare la casella \"Visualizzare, creare ed eliminare i propri dati di configurazione nel tuo account Google Drive\" e poi premere Continua: senza, Skyplan non può sincronizzare.".to_string());
    }
    let refresh = tok.refresh_token.ok_or("Google non ha fornito un token di rinnovo. Riprova.")?;
    keyring_entry()?.set_password(&refresh).map_err(|e| format!("Impossibile salvare l'accesso in Gestione credenziali: {e}"))?;

    let claims = tok.id_token.as_deref().map(read_id_token).unwrap_or_default();
    Ok(SignInResult {
        email: claims.email.unwrap_or_default(),
        name: claims.name.unwrap_or_default(),
        access_token: tok.access_token,
        expires_at: now_ms() + tok.expires_in * 1000,
    })
}

#[tauri::command]
pub fn google_cancel_sign_in() {
    CANCEL.store(true, Ordering::SeqCst);
}

#[tauri::command]
pub async fn google_access_token() -> Result<TokenResult, String> {
    let (client_id, client_secret) = client()?;
    let entry = keyring_entry()?;
    let refresh = match entry.get_password() {
        Ok(r) => r,
        Err(keyring::Error::NoEntry) => return Err(AUTH_REQUIRED.into()),
        Err(e) => return Err(format!("Gestione credenziali di Windows non leggibile: {e}")),
    };
    let res = http()?
        .post(TOKEN_URL)
        .form(&[
            ("client_id", client_id),
            ("client_secret", client_secret),
            ("refresh_token", refresh.as_str()),
            ("grant_type", "refresh_token"),
        ])
        .send()
        .await
        .map_err(network_error)?;
    if !res.status().is_success() {
        let err = res.json::<TokenError>().await.map(|e| e.error).unwrap_or_default();
        if err == "invalid_grant" {
            // Accesso revocato o scaduto: si dimentica il token
            let _ = entry.delete_credential();
            return Err(AUTH_REQUIRED.into());
        }
        return Err(format!("Google ha rifiutato il rinnovo dell'accesso ({err})."));
    }
    let tok: TokenResponse = res.json().await.map_err(|_| "Risposta di Google non leggibile.".to_string())?;
    Ok(TokenResult { access_token: tok.access_token, expires_at: now_ms() + tok.expires_in * 1000 })
}

#[tauri::command]
pub async fn google_sign_out() -> Result<(), String> {
    let entry = keyring_entry()?;
    if let Ok(refresh) = entry.get_password() {
        // Revoca su Google (se offline si ignora: il token viene comunque cancellato qui)
        if let Ok(c) = http() {
            let _ = c.post(REVOKE_URL).form(&[("token", refresh.as_str())]).send().await;
        }
    }
    match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(format!("Impossibile cancellare l'accesso da Gestione credenziali: {e}")),
    }
}
