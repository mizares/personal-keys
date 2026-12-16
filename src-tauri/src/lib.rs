mod clipboard;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .manage(clipboard::ClipboardState::default())
    .invoke_handler(tauri::generate_handler![clipboard::platform::copy_secret])
    .build(tauri::generate_context!())
    .expect("error while building tauri application")
    .run(|app, event| {
      if let tauri::RunEvent::Exit = event {
        clipboard::platform::clear_on_exit(app);
      }
    });
}
