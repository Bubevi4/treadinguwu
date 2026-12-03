use include_dir::{include_dir, Dir};
use std::fs;
use std::path::{Path, PathBuf};

static PUBLIC: Dir<'_> = include_dir!("$CARGO_MANIFEST_DIR/../../../public");

#[derive(Clone, Debug)]
pub struct Layout {
    pub root: PathBuf,
    pub data_dir: PathBuf,
    pub custom_dir: PathBuf,
    /// explicit, in-place, copied, or fresh
    pub mode: &'static str,
    pub legacy_root: Option<PathBuf>,
}

pub fn resolve() -> Layout {
    if let Ok(data) = std::env::var("QT_DATA_DIR") {
        let data_dir = PathBuf::from(data);
        let custom_dir = std::env::var("QT_CUSTOM_DIR")
            .map(PathBuf::from)
            .unwrap_or_else(|_| sibling_custom(&data_dir));
        let _ = fs::create_dir_all(&data_dir);
        let _ = fs::create_dir_all(&custom_dir);
        return Layout {
            root: data_dir.parent().unwrap_or(Path::new(".")).to_path_buf(),
            data_dir,
            custom_dir,
            mode: "explicit",
            legacy_root: None,
        };
    }

    let root = app_root();
    if is_legacy(&root) {
        let data_dir = root.join("data");
        let custom_dir = root.join("custom");
        let _ = fs::create_dir_all(&data_dir);
        let _ = fs::create_dir_all(&custom_dir);
        note(&data_dir, "in-place", &root);
        return Layout {
            root: root.clone(),
            data_dir,
            custom_dir,
            mode: "in-place",
            legacy_root: Some(root),
        };
    }

    let fresh_root = fresh_root();
    let data_dir = fresh_root.join("data");
    let custom_dir = fresh_root.join("custom");
    let _ = fs::create_dir_all(&data_dir);
    let _ = fs::create_dir_all(&custom_dir);
    if let Some(legacy) = find_legacy_near(&root) {
        if data_dir.read_dir().map(|mut d| d.next().is_none()).unwrap_or(true) {
            copy_tree(&legacy.join("data"), &data_dir);
            copy_tree(&legacy.join("custom"), &custom_dir);
            note(&data_dir, "copied", &legacy);
            return Layout {
                root: fresh_root,
                data_dir,
                custom_dir,
                mode: "copied",
                legacy_root: Some(legacy),
            };
        }
    }
    Layout {
        root: fresh_root,
        data_dir,
        custom_dir,
        mode: "fresh",
        legacy_root: None,
    }
}

fn sibling_custom(data_dir: &Path) -> PathBuf {
    data_dir.parent().unwrap_or(Path::new(".")).join("custom")
}

fn app_root() -> PathBuf {
    if let Ok(root) = std::env::var("OTT_ROOT") {
        return PathBuf::from(root);
    }
    for start in [exe_dir(), std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."))] {
        let mut dir = start;
        for _ in 0..8 {
            if dir.join("public").join("index.html").is_file() || is_legacy(&dir) {
                return dir;
            }
            if !dir.pop() {
                break;
            }
        }
    }
    exe_dir()
}

/// Page and scripts shipped inside the executable. A checkout still wins when the file is on disk.
pub fn read_public(base: &Path, rel: &str) -> Option<Vec<u8>> {
    let rel = rel.trim_matches(['/', '\\']);
    let rel = if rel.is_empty() { "index.html" } else { rel };
    if rel.split(['/', '\\']).any(|part| part == "..") {
        return None;
    }
    let disk = base.join(rel);
    if disk.is_file() {
        if let Ok(bytes) = fs::read(&disk) {
            return Some(bytes);
        }
    }
    embedded_file(rel).map(|bytes| bytes.to_vec())
}

fn embedded_file(rel: &str) -> Option<&'static [u8]> {
    let rel = rel.replace('\\', "/");
    PUBLIC.get_file(rel).map(|file| file.contents())
}

pub fn public_dir(layout: &Layout) -> PathBuf {
    if let Ok(root) = std::env::var("OTT_ROOT") {
        return PathBuf::from(root).join("public");
    }
    let mut dir = layout.root.clone();
    if dir.join("public").join("index.html").is_file() {
        return dir.join("public");
    }
    dir = exe_dir();
    for _ in 0..8 {
        if dir.join("public").join("index.html").is_file() {
            return dir.join("public");
        }
        if !dir.pop() {
            break;
        }
    }
    layout.root.join("public")
}

fn exe_dir() -> PathBuf {
    std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|p| p.to_path_buf()))
        .unwrap_or_else(|| PathBuf::from("."))
}

fn fresh_root() -> PathBuf {
    let base = std::env::var("XDG_DATA_HOME")
        .map(PathBuf::from)
        .unwrap_or_else(|_| {
            let home = std::env::var("HOME").unwrap_or_else(|_| ".".into());
            PathBuf::from(home).join(".local").join("share")
        });
    if cfg!(windows) {
        if let Ok(appdata) = std::env::var("APPDATA") {
            return PathBuf::from(appdata).join("opentraderterminal");
        }
    }
    base.join("opentraderterminal")
}

fn is_legacy(dir: &Path) -> bool {
    dir.join("server.js").is_file() && dir.join("data").is_dir()
}

fn find_legacy_near(start: &Path) -> Option<PathBuf> {
    let mut dir = start.to_path_buf();
    for _ in 0..8 {
        if is_legacy(&dir) {
            return Some(dir);
        }
        if !dir.pop() {
            break;
        }
    }
    None
}

fn copy_tree(src: &Path, dst: &Path) {
    let Ok(entries) = fs::read_dir(src) else { return };
    let _ = fs::create_dir_all(dst);
    for entry in entries.flatten() {
        let to = dst.join(entry.file_name());
        if entry.path().is_dir() {
            copy_tree(&entry.path(), &to);
        } else if !to.exists() {
            let _ = fs::copy(entry.path(), to);
        }
    }
}

fn note(data_dir: &Path, mode: &str, legacy: &Path) {
    let path = data_dir.join("desktop-migration.json");
    if path.exists() {
        return;
    }
    let body = serde_json::json!({
        "from": "node",
        "mode": mode,
        "legacyRoot": legacy,
    });
    let _ = fs::write(path, serde_json::to_string_pretty(&body).unwrap_or_default());
}

pub fn read_json(dir: &Path, name: &str, fallback: serde_json::Value) -> serde_json::Value {
    let path = dir.join(format!("{name}.json"));
    fs::read_to_string(path)
        .ok()
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or(fallback)
}

pub fn write_json(dir: &Path, name: &str, value: &serde_json::Value) -> std::io::Result<()> {
    let _ = fs::create_dir_all(dir);
    let path = dir.join(format!("{name}.json"));
    let tmp = dir.join(format!("{name}.json.tmp"));
    let text = serde_json::to_string_pretty(value).unwrap_or_else(|_| "{}".into());
    fs::write(&tmp, &text)?;
    if fs::rename(&tmp, &path).is_err() {
        fs::write(&path, text)?;
        let _ = fs::remove_file(tmp);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn page_is_inside_the_binary() {
        let missing = Path::new("C:/no/such/opentraderterminal/public");
        let page = read_public(missing, "index.html").expect("embedded index");
        let text = String::from_utf8(page.clone()).expect("utf-8");
        assert!(text.contains("<title>OpenTraderTerminal</title>"));
        assert!(read_public(missing, "/css/app.css").unwrap().len() > 100);
        assert!(read_public(missing, "js/app.js").unwrap().len() > 100);
        assert!(read_public(missing, "../package.json").is_none());
        assert_eq!(read_public(missing, "").unwrap(), page);
    }
}
