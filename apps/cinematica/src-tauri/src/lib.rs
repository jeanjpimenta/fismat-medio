use tauri::{LogicalSize, Manager, Size};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_min_size(Some(Size::Logical(LogicalSize::new(760.0, 520.0))));
                if let Ok(Some(monitor)) = window.current_monitor() {
                    let scale = monitor.scale_factor();
                    let logical_w = monitor.size().width as f64 / scale;
                    let logical_h = monitor.size().height as f64 / scale;
                    let target_w = (logical_w * 0.92).clamp(760.0, 1340.0);
                    let target_h = (logical_h * 0.90).clamp(520.0, 860.0);
                    let _ = window.set_size(Size::Logical(LogicalSize::new(target_w, target_h)));
                    let _ = window.center();
                }
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Erro ao iniciar o FisMat Cinemática");
}
