use crate::engine::Engine;
use crate::market::Market;
use crate::paths::{self, Layout};
use serde_json::{json, Value};
use std::fs;
use std::io::{Cursor, Read};
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};
use tiny_http::{Header, Method, Request, Response, Server, StatusCode};

pub struct App {
    pub layout: Layout,
    pub market: Market,
    pub engine: Engine,
    pub version: String,
}

impl App {
    pub fn boot() -> Result<Self, String> {
        let layout = paths::resolve();
        let engine = Engine::new()?;
        load_custom(&layout, &engine);
        let version = std::env::var("OTT_VERSION").unwrap_or_else(|_| read_version(&layout));
        Ok(Self {
            layout,
            market: Market::new(),
            engine,
            version,
        })
    }
}

pub fn serve(preferred: u16) -> ! {
    let (server, port) = bind(preferred);
    let app = boot_or_exit();
    announce(&app, port);
    for req in server.incoming_requests() {
        handle(&app, req);
    }
    unreachable!("server loop ended");
}

pub fn spawn(preferred: u16) -> u16 {
    let (server, port) = bind(preferred);
    let (ready_tx, ready_rx) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        let app = match App::boot() {
            Ok(app) => app,
            Err(err) => {
                eprintln!("OpenTraderTerminal failed to start: {err}");
                let _ = ready_tx.send(false);
                std::process::exit(1);
            }
        };
        announce(&app, port);
        let _ = ready_tx.send(true);
        for req in server.incoming_requests() {
            handle(&app, req);
        }
    });
    if ready_rx.recv().ok() != Some(true) {
        std::process::exit(1);
    }
    port
}

fn boot_or_exit() -> App {
    App::boot().unwrap_or_else(|err| {
        eprintln!("OpenTraderTerminal failed to start: {err}");
        std::process::exit(1);
    })
}

fn announce(app: &App, port: u16) {
    let url = format!("http://localhost:{port}");
    println!(
        "\n  OpenTraderTerminal {} is running\n\n  Open:  {url}\n  Stop:  Ctrl+C\n  Data:  {}\n",
        app.version,
        app.layout.data_dir.display()
    );
}

fn bind(preferred: u16) -> (Server, u16) {
    for port in preferred..preferred + 30 {
        if let Ok(server) = Server::http(format!("127.0.0.1:{port}")) {
            let bound = server.server_addr().to_ip().map(|a| a.port()).unwrap_or(port);
            return (server, bound);
        }
    }
    let server = Server::http("127.0.0.1:0").expect("bind a port");
    let port = server.server_addr().to_ip().map(|a| a.port()).unwrap_or(preferred);
    (server, port)
}

fn handle(app: &App, mut req: Request) {
    let url = req.url().to_string();
    let (path, query) = url.split_once('?').unwrap_or((url.as_str(), ""));
    let path = urlencoding_decode(path);
    if !allowed(&req) {
        let _ = respond(req, 403, "Forbidden: OpenTraderTerminal only answers to this computer.");
        return;
    }
    if !path.starts_with("/api/") {
        if path == "/" || path == "/index.html" {
            let _ = file(req, &paths::public_dir(&app.layout), "index.html");
            return;
        }
        if let Some(rel) = path.strip_prefix("/custom/") {
            let _ = file(req, &app.layout.custom_dir, rel);
            return;
        }
        let _ = file(req, &paths::public_dir(&app.layout), path.trim_start_matches('/'));
        return;
    }
    let q = query_map(query);
    let method = req.method().clone();
    let result = dispatch(app, &method, &path, &q, &mut req);
    match result {
        Ok((status, body)) => {
            let stop = body.contains("\"shutdown\":true");
            let _ = respond(req, status, &body);
            if stop {
                std::process::exit(0);
            }
        }
        Err(err) => {
            let body = json!({ "error": err.1 }).to_string();
            let _ = respond(req, err.0, &body);
        }
    }
}

fn dispatch(app: &App, method: &Method, path: &str, q: &std::collections::HashMap<String, String>, req: &mut Request) -> Result<(u16, String), (u16, String)> {
    if path == "/api/health" {
        let alerts = paths::read_json(&app.layout.data_dir, "alerts", json!([]));
        let active = alerts.as_array().map(|a| a.iter().filter(|x| x["active"] != false).count()).unwrap_or(0);
        let feeds = feed_names(&app.layout);
        return Ok((200, json!({
            "ok": true,
            "app": "opentraderterminal",
            "version": app.version,
            "runtime": "rust",
            "root": app.layout.root,
            "providers": {},
            "feeds": feeds,
            "alerts": active,
            "legacy": {
                "mode": app.layout.mode,
                "root": app.layout.legacy_root,
            }
        }).to_string()));
    }
    if path == "/api/resolve" {
        let sym = q.get("symbol").map(String::as_str).unwrap_or("");
        return json_ok(app.market.resolve(sym).map_err(|e| (400, e))?);
    }
    if path == "/api/candles" {
        let sym = q.get("symbol").map(String::as_str).unwrap_or("");
        let tf = q.get("tf").map(String::as_str).unwrap_or("1D");
        let limit = q.get("limit").and_then(|s| s.parse().ok()).unwrap_or(1500);
        return json_ok(app.market.candles(sym, tf, limit).map_err(|e| (502, e))?);
    }
    if path == "/api/quotes" {
        let symbols = q.get("symbols").map(String::as_str).unwrap_or("");
        let list: Vec<String> = symbols.split(',').filter(|s| !s.is_empty()).take(200).map(|s| s.to_string()).collect();
        return json_ok(app.market.quotes(&list));
    }
    if path == "/api/indicators" {
        return json_ok(app.engine.call("indicators", &json!({})).map_err(|e| (500, e))?);
    }
    if path == "/api/state" {
        if method == &Method::Get {
            return json_ok(paths::read_json(&app.layout.data_dir, "state", json!({})));
        }
        if method == &Method::Put {
            let patch = read_json_body(req)?;
            let mut next = paths::read_json(&app.layout.data_dir, "state", json!({}));
            if let (Some(obj), Some(patch)) = (next.as_object_mut(), patch.as_object()) {
                for (k, v) in patch {
                    obj.insert(k.clone(), v.clone());
                }
            }
            paths::write_json(&app.layout.data_dir, "state", &next).map_err(|e| (500, e.to_string()))?;
            return json_ok(json!({ "ok": true }));
        }
    }
    if path == "/api/backtest" && method == &Method::Post {
        let body = read_json_body(req)?;
        let symbol = body["symbol"].as_str().ok_or((400, "Send { symbol, tf, strategy }".into()))?;
        let tf = body["tf"].as_str().unwrap_or("1D");
        let limit = body["limit"].as_u64().unwrap_or(1500) as usize;
        let pack = app.market.candles(symbol, tf, limit).map_err(|e| (502, e))?;
        let candles = pack["candles"].clone();
        let strategy = body["strategy"].clone();
        let ran = app.engine.call("backtest", &json!({ "bars": candles, "strategy": strategy })).map_err(|e| (400, e))?;
        let mut out = json!({
            "symbol": pack["symbol"],
            "tf": tf,
            "provider": pack["provider"],
            "bars": candles.as_array().map(|a| a.len()).unwrap_or(0),
            "stats": ran["stats"],
            "trades": ran["trades"],
        });
        if body["equity"] == true {
            out["equity"] = ran["equity"].clone();
        }
        if body["quantChecks"] == true {
            let q = app.engine.call("quant", &json!({ "bars": candles, "strategy": strategy })).map_err(|e| (400, e))?;
            out["quantChecks"] = json!({
                "passed": q["passed"],
                "total": q["gates"].as_array().map(|g| g.len()).unwrap_or(0),
                "gates": q["gates"],
                "walkForward": q["walkForward"],
                "monteCarlo": q["monteCarlo"],
            });
        }
        return json_ok(out);
    }
    if path == "/api/alerts" {
        if method == &Method::Get {
            return json_ok(paths::read_json(&app.layout.data_dir, "alerts", json!([])));
        }
        if method == &Method::Post {
            let mut body = read_json_body(req)?;
            if body["symbol"].as_str().unwrap_or("").is_empty() && body["watchlist"].as_str().unwrap_or("").is_empty() {
                return Err((400, "An alert needs a symbol or a watchlist".into()));
            }
            body["id"] = json!(format!("a{}", now_ms()));
            body["active"] = json!(true);
            body["createdAt"] = json!(now_ms());
            let mut alerts = paths::read_json(&app.layout.data_dir, "alerts", json!([]));
            alerts.as_array_mut().ok_or((500, "alerts file is not a list".into()))?.push(body.clone());
            paths::write_json(&app.layout.data_dir, "alerts", &alerts).map_err(|e| (500, e.to_string()))?;
            return json_ok(body);
        }
    }
    if path == "/api/alerts/log" {
        return json_ok(paths::read_json(&app.layout.data_dir, "alert-log", json!([])));
    }
    if path == "/api/alerts/check" && method == &Method::Post {
        return json_ok(json!({ "ok": true }));
    }
    if let Some(id) = path.strip_prefix("/api/alerts/") {
        let mut alerts = paths::read_json(&app.layout.data_dir, "alerts", json!([]));
        let list = alerts.as_array_mut().ok_or((500, "alerts file is not a list".into()))?;
        if method == &Method::Delete {
            list.retain(|a| a["id"].as_str() != Some(id));
            paths::write_json(&app.layout.data_dir, "alerts", &alerts).map_err(|e| (500, e.to_string()))?;
            return json_ok(json!({ "ok": true }));
        }
    }
    if path == "/api/custom" && method == &Method::Get {
        return json_ok(list_custom(&app.layout));
    }
    if path == "/api/custom" && method == &Method::Post {
        let body = read_json_body(req)?;
        let mut code = body["code"].as_str().unwrap_or("").to_string();
        if !code.contains("export default") && code.contains("module.exports") {
            code = code.replacen("module.exports =", "export default", 1);
        }
        let name = body["name"].as_str().unwrap_or("indicator");
        let file = format!("{}.js", slug(name));
        let full = app.layout.custom_dir.join(&file);
        let before = fs::read_to_string(&full).ok();
        fs::create_dir_all(&app.layout.custom_dir).ok();
        fs::write(&full, &code).map_err(|e| (500, e.to_string()))?;
        let id = format!("custom:{}", file.trim_end_matches(".js"));
        let checked = app.engine.call("register", &json!({ "code": code, "id": id })).map_err(|e| (400, e))?;
        if checked["ok"] != true {
            if let Some(prev) = before {
                let _ = fs::write(&full, prev);
            } else {
                let _ = fs::remove_file(&full);
            }
            return Err((400, checked["error"].as_str().unwrap_or("indicator refused").into()));
        }
        return json_ok(json!({ "ok": true, "file": file, "id": id }));
    }
    if path == "/api/updates/status" {
        return json_ok(json!({ "enabled": false, "version": app.version, "runtime": "rust" }));
    }
    if path == "/api/shutdown" && method == &Method::Post {
        return Ok((200, json!({ "ok": true, "shutdown": true }).to_string()));
    }
    Err((404, "Unknown endpoint".into()))
}

fn load_custom(layout: &Layout, engine: &Engine) {
    let Ok(rd) = fs::read_dir(&layout.custom_dir) else { return };
    for entry in rd.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if !name.ends_with(".js") {
            continue;
        }
        let Ok(code) = fs::read_to_string(entry.path()) else { continue };
        let id = format!("custom:{}", name.trim_end_matches(".js"));
        let _ = engine.call("register", &json!({ "code": code, "id": id }));
    }
}

fn list_custom(layout: &Layout) -> Value {
    let mut out = Vec::new();
    if let Ok(rd) = fs::read_dir(&layout.custom_dir) {
        for entry in rd.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if name.ends_with(".js") {
                out.push(json!({
                    "file": name,
                    "id": format!("custom:{}", name.trim_end_matches(".js")),
                }));
            }
        }
    }
    Value::Array(out)
}

fn feed_names(layout: &Layout) -> Vec<String> {
    let v = paths::read_json(&layout.data_dir, "feeds", json!({}));
    let mut names = Vec::new();
    for key in ["alpaca", "polygon", "oanda"] {
        if v.get(key).map(|x| x.is_object()).unwrap_or(false) {
            names.push(key.into());
        }
    }
    names
}

fn read_json_body(req: &mut Request) -> Result<Value, (u16, String)> {
    let mut buf = String::new();
    req.as_reader().take(2_000_000).read_to_string(&mut buf).map_err(|e| (400, e.to_string()))?;
    if buf.is_empty() {
        return Ok(json!({}));
    }
    serde_json::from_str(&buf).map_err(|_| (400, "The request body isn't valid JSON".into()))
}

fn json_ok(v: Value) -> Result<(u16, String), (u16, String)> {
    Ok((200, v.to_string()))
}

fn respond(req: Request, status: u16, body: &str) -> Result<(), ()> {
    let content_type: &[u8] = if body.starts_with('{') || body.starts_with('[') {
        b"application/json"
    } else {
        b"text/plain; charset=utf-8"
    };
    let header = Header::from_bytes(b"Content-Type", content_type).unwrap();
    let cache = Header::from_bytes(b"Cache-Control", b"no-store").unwrap();
    let res = Response::new(
        StatusCode(status),
        vec![header, cache],
        Cursor::new(body.as_bytes().to_vec()),
        Some(body.len()),
        None,
    );
    req.respond(res).map_err(|_| ())
}

fn file(req: Request, base: &Path, rel: &str) -> Result<(), ()> {
    if rel.split(['/', '\\']).any(|p| p == "..") {
        return respond(req, 403, "Forbidden");
    }
    match paths::read_public(base, rel) {
        Some(bytes) => {
            let mime = mime(rel);
            let header = Header::from_bytes(b"Content-Type", mime.as_bytes()).unwrap();
            let res = Response::new(StatusCode(200), vec![header], Cursor::new(bytes.clone()), Some(bytes.len()), None);
            req.respond(res).map_err(|_| ())
        }
        None => respond(req, 404, "Not found"),
    }
}

fn mime(path: &str) -> String {
    if path.ends_with(".html") { "text/html; charset=utf-8".into() }
    else if path.ends_with(".js") { "text/javascript; charset=utf-8".into() }
    else if path.ends_with(".css") { "text/css; charset=utf-8".into() }
    else if path.ends_with(".json") { "application/json".into() }
    else if path.ends_with(".svg") { "image/svg+xml".into() }
    else if path.ends_with(".png") { "image/png".into() }
    else { "application/octet-stream".into() }
}

fn allowed(req: &Request) -> bool {
    let host = header(req, "host").unwrap_or_default();
    let host = host.split(':').next().unwrap_or("");
    if host != "localhost" && host != "127.0.0.1" && host != "::1" {
        return false;
    }
    if *req.method() != Method::Get && *req.method() != Method::Head {
        header(req, "x-qt").as_deref() == Some("1")
    } else {
        true
    }
}

fn header(req: &Request, name: &str) -> Option<String> {
    req.headers()
        .iter()
        .find(|h| h.field.as_str().as_str().eq_ignore_ascii_case(name))
        .map(|h| h.value.as_str().to_string())
}

fn query_map(q: &str) -> std::collections::HashMap<String, String> {
    let mut map = std::collections::HashMap::new();
    for pair in q.split('&') {
        if pair.is_empty() { continue; }
        let (k, v) = pair.split_once('=').unwrap_or((pair, ""));
        map.insert(urlencoding_decode(k), urlencoding_decode(v));
    }
    map
}

fn urlencoding_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::new();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(v) = u8::from_str_radix(std::str::from_utf8(&bytes[i + 1..i + 3]).unwrap_or(""), 16) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        if bytes[i] == b'+' { out.push(b' '); } else { out.push(bytes[i]); }
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn slug(s: &str) -> String {
    let mut out = String::new();
    for c in s.chars().flat_map(|c| c.to_lowercase()) {
        if c.is_ascii_alphanumeric() { out.push(c); }
        else if !out.ends_with('-') { out.push('-'); }
    }
    let out = out.trim_matches('-');
    if out.is_empty() { "indicator".into() } else { out.chars().take(60).collect() }
}

fn now_ms() -> u128 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0)
}

fn read_version(layout: &Layout) -> String {
    let path = layout.root.join("package.json");
    fs::read_to_string(path)
        .ok()
        .and_then(|t| serde_json::from_str::<Value>(&t).ok())
        .and_then(|v| v["version"].as_str().map(|s| s.to_string()))
        .unwrap_or_else(|| "1.0.0".into())
}
