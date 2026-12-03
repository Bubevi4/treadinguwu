use std::fs;
use std::path::Path;

fn strip_module(src: &str) -> String {
    let mut out = String::new();
    for line in src.lines() {
        let trimmed = line.trim_start();
        if trimmed.starts_with("import ") {
            continue;
        }
        let mut line = line.to_string();
        if let Some(rest) = line.trim_start().strip_prefix("export ") {
            let indent = line.len() - line.trim_start().len();
            line = format!("{}{rest}", " ".repeat(indent));
        }
        if !line.starts_with(' ') && !line.starts_with('\t') {
            if let Some(rest) = line.strip_prefix("const ") {
                line = format!("var {rest}");
            } else if let Some(rest) = line.strip_prefix("let ") {
                line = format!("var {rest}");
            }
        }
        if let Some(idx) = line.find("??=") {
            let lhs = line[..idx].trim();
            let rhs = line[idx + 3..].trim();
            let indent = line.len() - line.trim_start().len();
            line = format!("{}{lhs} = {lhs} ?? {rhs}", " ".repeat(indent));
        }
        out.push_str(&line);
        out.push('\n');
    }
    out
}

fn main() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../..");
    let lib = root.join("public/lib");
    let mut bundle = String::from(
        r#"
if (!Array.prototype.at) {
  Array.prototype.at = function (n) {
    n = Math.trunc(n) || 0;
    if (n < 0) n += this.length;
    return this[n];
  };
}
"#,
    );
    for name in ["indicators.js", "backtest.js", "quant.js"] {
        let src = fs::read_to_string(lib.join(name)).unwrap_or_else(|e| panic!("{name}: {e}"));
        bundle.push_str(&strip_module(&src));
        bundle.push('\n');
        println!("cargo:rerun-if-changed={}", lib.join(name).display());
    }
    bundle.push_str(
        r#"
globalThis.__call = function (op, raw) {
  const req = raw ? JSON.parse(raw) : {};
  const pack = (v) => JSON.stringify(v, (_, x) => (typeof x === "number" && !Number.isFinite(x) ? null : x));
  if (op === "indicators") {
    return pack(INDICATORS.map((d) => ({
      id: d.id,
      name: d.name,
      inputs: (d.inputs || []).map((i) => ({ key: i.key, type: i.type, default: i.default, ...(i.options ? { options: i.options } : {}) })),
      outputs: (d.outputs || []).map((o) => o.key),
    })));
  }
  if (op === "compute") return pack(compute(req.id, req.bars, req.params || {}));
  if (op === "backtest") return pack(backtest(req.bars, req.strategy, { subBars: req.subBars || null }));
  if (op === "quant") return pack(quantChecks(req.bars, req.strategy, { subBars: req.subBars || null }));
  if (op === "validate") {
    try {
      const def = loadSource(req.code);
      validateIndicator(def, { run: true });
      return pack({ ok: true });
    } catch (e) {
      return pack({ ok: false, error: String(e && e.message || e) });
    }
  }
  if (op === "register") {
    try {
      const def = loadSource(req.code);
      def.id = req.id;
      registerIndicator(def);
      return pack({ ok: true, id: def.id });
    } catch (e) {
      return pack({ ok: false, error: String(e && e.message || e) });
    }
  }
  throw new Error("unknown engine op " + op);
};
function loadSource(code) {
  let src = String(code || "");
  if (!/export\s+default/.test(src) && /module\.exports\s*=/.test(src)) src = src.replace(/module\.exports\s*=/, "export default");
  if (!/export\s+default/.test(src)) throw new Error("The file must `export default { name, calc(bars, params, ta) { ... } }`.");
  src = src.replace(/export\s+default/, "return ");
  return (new Function(src))();
}
"#,
    );
    let out = Path::new(&std::env::var("OUT_DIR").unwrap()).join("engine.js");
    fs::write(out, bundle).unwrap();
}
