fn main() {
    // WebKitGTK's GPU path leaves a gray window on this machine: the GBM buffer never gets created.
    for (key, value) in [
        ("WEBKIT_DISABLE_DMABUF_RENDERER", "1"),
        ("WEBKIT_DISABLE_COMPOSITING_MODE", "1"),
    ] {
        if std::env::var_os(key).is_none() {
            std::env::set_var(key, value);
        }
    }
    let port = std::env::var("PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(3777);
    let bound = ott_core::spawn(port);
    let url = format!("http://127.0.0.1:{bound}/");
    tauri::Builder::default()
        .setup(move |app| {
            tauri::WebviewWindowBuilder::new(app, "main", tauri::WebviewUrl::External(url.parse().unwrap()))
                .title("OpenTraderTerminal")
                .inner_size(1400.0, 900.0)
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("OpenTraderTerminal window");
}
