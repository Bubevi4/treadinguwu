use rquickjs::{CatchResultExt, Context, Function, Runtime};

pub struct Engine {
    runtime: Runtime,
    context: Context,
}

impl Engine {
    pub fn new() -> Result<Self, String> {
        let runtime = Runtime::new().map_err(|e| e.to_string())?;
        let context = Context::full(&runtime).map_err(|e| e.to_string())?;
        context
            .with(|ctx| {
                ctx.eval::<(), _>(include_str!(concat!(env!("OUT_DIR"), "/engine.js")))
                    .catch(&ctx)
                    .map_err(|e| format!("engine failed to load: {e}"))
            })?;
        Ok(Self { runtime, context })
    }

    pub fn call(&self, op: &str, payload: &serde_json::Value) -> Result<serde_json::Value, String> {
        let raw = serde_json::to_string(payload).unwrap_or_else(|_| "{}".into());
        self.context
            .with(|ctx| {
                let call: Function = ctx.globals().get("__call").map_err(|e| e.to_string())?;
                let out: String = call.call((op, raw)).map_err(|e| e.to_string())?;
                serde_json::from_str(&out).map_err(|e| e.to_string())
            })
    }
}

// The runtime must outlive the context. Silence the unused-field lint by naming it in Drop.
impl Drop for Engine {
    fn drop(&mut self) {
        let _ = &self.runtime;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sma_matches_the_plain_average() {
        let engine = Engine::new().unwrap();
        let bars: Vec<serde_json::Value> = (1..=5)
            .map(|n| {
                serde_json::json!({
                    "time": n, "open": n, "high": n, "low": n, "close": n, "volume": 1
                })
            })
            .collect();
        let out = engine
            .call(
                "compute",
                &serde_json::json!({
                    "id": "sma",
                    "params": { "length": 3 },
                    "bars": bars
                }),
            )
            .expect("compute");
        let value = out.get("value").and_then(|v| v.as_array()).expect("value");
        assert!(value[0].is_null() && value[1].is_null());
        assert_eq!(value[2].as_f64().unwrap(), 2.0);
        assert_eq!(value[4].as_f64().unwrap(), 4.0);
    }

    #[test]
    fn custom_indicator_uses_the_same_ta() {
        let engine = Engine::new().unwrap();
        let code = include_str!("../../../../custom/ema-ribbon-squeeze.js");
        let loaded = engine
            .call("register", &serde_json::json!({ "code": code, "id": "custom:ema-ribbon-squeeze" }))
            .unwrap();
        assert_eq!(loaded["ok"], true, "{loaded}");
        let bars: Vec<serde_json::Value> = (1..=40)
            .map(|n| serde_json::json!({"time": n, "open": n, "high": n, "low": n, "close": n, "volume": 1}))
            .collect();
        let out = engine
            .call("compute", &serde_json::json!({"id": "custom:ema-ribbon-squeeze", "bars": bars, "params": {}}))
            .unwrap();
        assert!(out["fast"].as_array().unwrap().len() == 40, "{out}");
    }
}
