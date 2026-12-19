//! Notifiche programmate di Windows per le scadenze (il giorno prima, alle 9).
//! Le programma Windows stesso: arrivano anche con Skyplan chiuso. Servono il collegamento nel menu Start
//! con l'AppUserModelID (lo crea l'installer) e lo stesso ID impostato all'avvio dell'app.

use serde::Deserialize;

pub const AUMID: &str = "com.cesa028.skyplan";

#[derive(Deserialize)]
pub struct Planned {
  id: u32,
  /// Millisecondi Unix
  at: i64,
  title: String,
  body: String,
}

/// Sostituisce le notifiche delle scadenze già programmate con quelle nuove.
#[tauri::command]
pub fn schedule_reminder_notifications(items: Vec<Planned>) -> Result<(), String> {
  if items.len() > 10 || items.iter().any(|i| i.title.chars().count() > 200 || i.body.chars().count() > 500) {
    return Err("Notifiche non valide".into());
  }
  #[cfg(windows)]
  {
    win::schedule(&items).map_err(|e| format!("Notifiche di Windows non disponibili: {e}"))
  }
  #[cfg(not(windows))]
  {
    let _ = items;
    Ok(())
  }
}

/// Notifica subito (es. "è disponibile una nuova versione").
#[tauri::command]
pub fn show_notification(title: String, body: String) -> Result<(), String> {
  if title.chars().count() > 200 || body.chars().count() > 500 {
    return Err("Notifica non valida".into());
  }
  #[cfg(windows)]
  {
    win::show(&title, &body).map_err(|e| format!("Notifiche di Windows non disponibili: {e}"))
  }
  #[cfg(not(windows))]
  {
    let _ = (title, body);
    Ok(())
  }
}

/// Collega le notifiche della finestra a Skyplan (nome e icona giusti).
pub fn set_app_id() {
  #[cfg(windows)]
  unsafe {
    let _ = windows::Win32::UI::Shell::SetCurrentProcessExplicitAppUserModelID(&windows::core::HSTRING::from(AUMID));
  }
}

#[cfg(windows)]
mod win {
  use windows::core::HSTRING;
  use windows::Data::Xml::Dom::XmlDocument;
  use windows::Foundation::DateTime;
  use windows::UI::Notifications::{ScheduledToastNotification, ToastNotificationManager};

  const GROUP: &str = "scadenze";
  /// Differenza tra 1/1/1601 (Windows) e 1/1/1970 (Unix), in unità da 100 ns
  const EPOCH_DIFF: i64 = 116_444_736_000_000_000;

  fn esc(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;").replace('\'', "&apos;")
  }

  fn toast_xml(title: &str, body: &str) -> windows::core::Result<XmlDocument> {
    let xml = XmlDocument::new()?;
    xml.LoadXml(&HSTRING::from(format!(
      r#"<toast><visual><binding template="ToastGeneric"><text>{}</text><text>{}</text></binding></visual></toast>"#,
      esc(title),
      esc(body)
    )))?;
    Ok(xml)
  }

  pub fn show(title: &str, body: &str) -> windows::core::Result<()> {
    let notifier = ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(super::AUMID))?;
    notifier.Show(&windows::UI::Notifications::ToastNotification::CreateToastNotification(&toast_xml(title, body)?)?)
  }

  pub fn schedule(items: &[super::Planned]) -> windows::core::Result<()> {
    let notifier = ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(super::AUMID))?;
    let existing = notifier.GetScheduledToastNotifications()?;
    let mut old = Vec::new();
    for i in 0..existing.Size()? {
      let n = existing.GetAt(i)?;
      if n.Group()? == GROUP {
        old.push(n);
      }
    }
    for n in &old {
      notifier.RemoveFromSchedule(n)?;
    }
    let now_ms = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0);
    for it in items.iter().filter(|i| i.at > now_ms + 5_000) {
      let xml = toast_xml(&it.title, &it.body)?;
      let when = DateTime { UniversalTime: it.at * 10_000 + EPOCH_DIFF };
      let toast = ScheduledToastNotification::CreateScheduledToastNotification(&xml, when)?;
      toast.SetGroup(&HSTRING::from(GROUP))?;
      toast.SetTag(&HSTRING::from(it.id.to_string()))?;
      notifier.AddToSchedule(&toast)?;
    }
    Ok(())
  }
}
