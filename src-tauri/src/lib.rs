mod dflight;
mod google;
mod meteoam;
mod notify;
mod updater;

pub fn run() {
  tauri::Builder::default()
    // Una sola finestra: aprire di nuovo l'app riporta in primo piano quella esistente
    .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
      use tauri::Manager;
      if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.set_focus();
      }
    }))
    // Ricorda posizione e dimensione della finestra
    .plugin(tauri_plugin_window_state::Builder::default().build())
    .plugin(tauri_plugin_opener::init())
    // Si apre sempre a finestra intera (massimizzata)
    .setup(|app| {
      use tauri::Manager;
      notify::set_app_id();
      if let Some(w) = app.get_webview_window("main") {
        let _ = w.maximize();
      }
      Ok(())
    })
    // Chiudendo la finestra principale l'app termina, anche se la finestra D-Flight è nascosta
    .on_window_event(|window, event| {
      if window.label() == "main" {
        if let tauri::WindowEvent::CloseRequested { .. } = event {
          tauri::Manager::app_handle(window).exit(0);
        }
      }
    })
    .invoke_handler(tauri::generate_handler![
      google::google_sign_in,
      google::google_cancel_sign_in,
      google::google_access_token,
      google::google_sign_out,
      meteoam::meteoam_forecast,
      notify::schedule_reminder_notifications,
      notify::show_notification,
      updater::install_update,
      dflight::open_dflight,
      dflight::dflight_saved_user,
      dflight::dflight_save_credentials,
      dflight::dflight_clear_credentials,
      dflight::dflight_prewarm,
      dflight::focus_main,
    ])
    .run(tauri::generate_context!())
    .expect("Impossibile avviare Skyplan");
}
