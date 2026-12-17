mod clipboard;
mod system_lock;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .manage(clipboard::ClipboardState::default())
    .invoke_handler(tauri::generate_handler![clipboard::platform::copy_secret])
    .setup(|app| {
      // Release only: exclude the main window from screenshots, recordings and
      // screen sharing. Fail-closed: any error aborts startup.
      #[cfg(not(debug_assertions))]
      {
        use tauri::Manager;
        app
          .get_webview_window("main")
          .ok_or("main window not found: cannot enable content protection")?
          .set_content_protected(true)?;
      }
      #[cfg(debug_assertions)]
      let _ = app;
      // Debug and release: emit `system-lock` on sleep, screen lock and user switch.
      system_lock::register(app.handle())?;
      Ok(())
    })
    .build(tauri::generate_context!())
    .expect("error while building tauri application")
    .run(|app, event| {
      if let tauri::RunEvent::Exit = event {
        clipboard::platform::clear_on_exit(app);
      }
    });
}
