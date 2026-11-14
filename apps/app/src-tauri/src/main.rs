#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::webview::DownloadEvent;
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let downloads_folder = app.path().download_dir().ok();
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("HearBy")
                .inner_size(1280.0, 800.0)
                .min_inner_size(900.0, 560.0)
                .on_download(move |_webview, event| {
                    if let DownloadEvent::Requested { destination, .. } = event {
                        let file_name = destination.file_name().map(|name| name.to_owned());
                        if let (Some(folder), Some(name)) = (downloads_folder.as_ref(), file_name) {
                            *destination = folder.join(name);
                        }
                    }
                    true
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("HearBy could not start");
}
