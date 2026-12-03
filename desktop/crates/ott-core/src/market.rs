use crate::series::{native_base, resample, Bar};
use reqwest::blocking::Client;
use serde_json::Value;
use std::time::Duration;

pub struct Market {
    http: Client,
}

impl Market {
    pub fn new() -> Self {
        let http = Client::builder()
            .timeout(Duration::from_secs(12))
            .user_agent("Mozilla/5.0")
            .build()
            .unwrap_or_else(|_| Client::new());
        Self { http }
    }

    pub fn resolve(&self, raw: &str) -> Result<Value, String> {
        let input = raw.trim().to_uppercase().replace(' ', "");
        if input.is_empty() {
            return Err("Empty symbol".into());
        }
        if let Some((ex, ticker)) = input.split_once(':') {
            return Ok(serde_json::json!({ "id": format!("{ex}:{ticker}"), "exchange": ex, "ticker": ticker }));
        }
        if input.ends_with("USDT") || input.ends_with("USDC") || input.ends_with("FDUSD") || input.ends_with(".P") {
            return Ok(serde_json::json!({ "id": format!("BINANCE:{input}"), "exchange": "BINANCE", "ticker": input }));
        }
        if input.len() == 6 && input.chars().all(|c| c.is_ascii_alphabetic()) {
            let quotes = ["USDT", "USD", "EUR", "GBP", "JPY"];
            if quotes.iter().any(|q| input.ends_with(q)) {
                return Ok(serde_json::json!({ "id": format!("FX:{input}"), "exchange": "FX", "ticker": input }));
            }
        }
        Ok(serde_json::json!({ "id": format!("US:{input}"), "exchange": "US", "ticker": input }))
    }

    pub fn candles(&self, raw: &str, tf: &str, limit: usize) -> Result<Value, String> {
        let sym = self.resolve(raw)?;
        let limit = limit.clamp(10, 50_000);
        let exchange = sym["exchange"].as_str().unwrap_or("");
        let ticker = sym["ticker"].as_str().unwrap_or("").to_string();
        let id = sym["id"].as_str().unwrap_or("").to_string();
        let (provider, bars) = if exchange == "BINANCE" && !ticker.ends_with(".P") {
            ("Binance", self.binance(&ticker, tf, limit, false)?)
        } else if exchange == "BINANCE" {
            let pair = ticker.trim_end_matches(".P");
            match self.binance(pair, tf, limit, true) {
                Ok(bars) => ("Binance futures", bars),
                Err(_) => ("Bybit", self.bybit(pair, tf, limit)?),
            }
        } else if exchange == "US" || exchange == "FX" || exchange == "YAHOO" || exchange == "CME" {
            let yahoo = match exchange {
                "FX" => format!("{ticker}=X"),
                "CME" => format!("{ticker}=F"),
                "YAHOO" => ticker.clone(),
                _ => ticker.clone(),
            };
            ("Yahoo", self.yahoo(&yahoo, tf, limit)?)
        } else {
            return Err(format!("No source for {id} in this build yet"));
        };
        Ok(serde_json::json!({
            "symbol": id,
            "tf": tf,
            "provider": provider,
            "candles": bars,
            "notes": []
        }))
    }

    pub fn quotes(&self, symbols: &[String]) -> Value {
        let mut out = serde_json::Map::new();
        let mut binance = Vec::new();
        let mut resolved = Vec::new();
        for raw in symbols {
            match self.resolve(raw) {
                Ok(sym) => {
                    if sym["exchange"] == "BINANCE" && !sym["ticker"].as_str().unwrap_or("").ends_with(".P") {
                        binance.push(sym["ticker"].as_str().unwrap_or("").to_string());
                    }
                    resolved.push(sym);
                }
                Err(e) => {
                    out.insert(raw.clone(), serde_json::json!({ "error": e }));
                }
            }
        }
        if !binance.is_empty() {
            let q = serde_json::to_string(&binance).unwrap_or_else(|_| "[]".into());
            let url = format!("https://api.binance.com/api/v3/ticker/24hr?symbols={}", urlencoding(&q));
            if let Ok(rows) = self.get_json(&url) {
                if let Some(rows) = rows.as_array() {
                    for row in rows {
                        let symbol = row["symbol"].as_str().unwrap_or("");
                        out.insert(
                            format!("BINANCE:{symbol}"),
                            serde_json::json!({
                                "price": num(&row["lastPrice"]),
                                "changePct": num(&row["priceChangePercent"]),
                                "volume": num(&row["quoteVolume"])
                            }),
                        );
                    }
                }
            }
        }
        for sym in resolved {
            let id = sym["id"].as_str().unwrap_or("").to_string();
            if out.contains_key(&id) {
                continue;
            }
            match self.candles(&id, "1D", 3) {
                Ok(pack) => {
                    let candles = pack["candles"].as_array().cloned().unwrap_or_default();
                    if let Some(last) = candles.last() {
                        let prev = candles.len().checked_sub(2).and_then(|i| candles.get(i));
                        let price = last["close"].as_f64().unwrap_or(0.0);
                        let change = prev
                            .and_then(|p| p["close"].as_f64())
                            .filter(|p| *p != 0.0)
                            .map(|p| (price - p) / p * 100.0)
                            .unwrap_or(0.0);
                        out.insert(
                            id,
                            serde_json::json!({
                                "price": price,
                                "changePct": change,
                                "volume": last["volume"].as_f64().unwrap_or(0.0)
                            }),
                        );
                    }
                }
                Err(e) => {
                    out.insert(id, serde_json::json!({ "error": e }));
                }
            }
        }
        Value::Object(out)
    }

    fn binance(&self, ticker: &str, tf: &str, limit: usize, futures: bool) -> Result<Vec<Bar>, String> {
        let natives = ["1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "6h", "8h", "12h", "1D", "3D", "1W", "1M"];
        let base = native_base(tf, &natives).ok_or_else(|| format!("Binance can't build a {tf} chart"))?;
        let base_sec = crate::series::parse_tf(&base).map_err(|e| e)?.seconds;
        let want_sec = crate::series::parse_tf(tf).map_err(|e| e)?.seconds;
        let ratio = (want_sec / base_sec).max(1) as usize;
        let want = (limit * ratio + ratio).min(50_000);
        let interval = match base.as_str() {
            "1D" => "1d",
            "3D" => "3d",
            "1W" => "1w",
            "1M" => "1M",
            other => other,
        };
        let mut out = Vec::new();
        let mut end_time: Option<i64> = None;
        while out.len() < want {
            let n = (want - out.len()).min(1000);
            let mut url = if futures {
                format!("https://fapi.binance.com/fapi/v1/klines?symbol={ticker}&interval={interval}&limit={n}")
            } else {
                format!("https://api.binance.com/api/v3/klines?symbol={ticker}&interval={interval}&limit={n}")
            };
            if let Some(end) = end_time {
                url.push_str(&format!("&endTime={end}"));
            }
            let rows = self.get_json(&url)?;
            let rows = rows.as_array().cloned().unwrap_or_default();
            if rows.is_empty() {
                break;
            }
            let first_open = rows[0][0].as_f64().unwrap_or(0.0) as i64;
            let page: Vec<Bar> = rows
                .iter()
                .filter_map(|k| {
                    Some(Bar {
                        time: (k[0].as_f64()? / 1000.0) as i64,
                        open: num(&k[1]),
                        high: num(&k[2]),
                        low: num(&k[3]),
                        close: num(&k[4]),
                        volume: num(&k[5]),
                    })
                })
                .collect();
            let page_len = page.len();
            out.splice(0..0, page);
            end_time = Some(first_open - 1);
            if page_len < n {
                break;
            }
        }
        if base == tf {
            if out.len() > limit {
                out = out.split_off(out.len() - limit);
            }
            Ok(out)
        } else {
            let merged = resample(&out, tf)?;
            Ok(if merged.len() > limit { merged[merged.len() - limit..].to_vec() } else { merged })
        }
    }

    fn bybit(&self, ticker: &str, tf: &str, limit: usize) -> Result<Vec<Bar>, String> {
        let interval = match tf {
            "1D" => "D",
            "1W" => "W",
            "1M" => "M",
            other => other.trim_end_matches(|c| c == 'm' || c == 'h'),
        };
        let url = format!("https://api.bybit.com/v5/market/kline?category=linear&symbol={ticker}&interval={interval}&limit={limit}");
        let body = self.get_json(&url)?;
        let list = body["result"]["list"].as_array().cloned().unwrap_or_default();
        let mut bars: Vec<Bar> = list
            .iter()
            .filter_map(|k| {
                Some(Bar {
                    time: k[0].as_str()?.parse::<i64>().ok()? / 1000,
                    open: k[1].as_str()?.parse().ok()?,
                    high: k[2].as_str()?.parse().ok()?,
                    low: k[3].as_str()?.parse().ok()?,
                    close: k[4].as_str()?.parse().ok()?,
                    volume: k[5].as_str()?.parse().unwrap_or(0.0),
                })
            })
            .collect();
        bars.reverse();
        if bars.is_empty() {
            return Err("Bybit returned no bars".into());
        }
        Ok(bars)
    }

    fn yahoo(&self, symbol: &str, tf: &str, limit: usize) -> Result<Vec<Bar>, String> {
        let (interval, range) = match tf {
            "1m" => ("1m", "5d"),
            "5m" => ("5m", "1mo"),
            "15m" => ("15m", "1mo"),
            "1h" => ("60m", "730d"),
            "1W" => ("1wk", "max"),
            "1M" => ("1mo", "max"),
            _ => ("1d", "20y"),
        };
        let url = format!(
            "https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?interval={interval}&range={range}&includePrePost=false"
        );
        let body = self.get_json(&url)?;
        let result = body["chart"]["result"]
            .get(0)
            .ok_or_else(|| "Yahoo returned no data for that symbol".to_string())?;
        let times = result["timestamp"].as_array().cloned().unwrap_or_default();
        let quote = &result["indicators"]["quote"][0];
        let mut bars = Vec::new();
        for (i, t) in times.iter().enumerate() {
            let Some(time) = t.as_i64() else { continue };
            let open = quote["open"].get(i).and_then(|v| v.as_f64());
            let high = quote["high"].get(i).and_then(|v| v.as_f64());
            let low = quote["low"].get(i).and_then(|v| v.as_f64());
            let close = quote["close"].get(i).and_then(|v| v.as_f64());
            let Some(close) = close else { continue };
            bars.push(Bar {
                time,
                open: open.unwrap_or(close),
                high: high.unwrap_or(close),
                low: low.unwrap_or(close),
                close,
                volume: quote["volume"].get(i).and_then(|v| v.as_f64()).unwrap_or(0.0),
            });
        }
        if bars.len() > limit {
            bars = bars.split_off(bars.len() - limit);
        }
        if bars.is_empty() {
            return Err("Yahoo returned no bars".into());
        }
        Ok(bars)
    }

    fn get_json(&self, url: &str) -> Result<Value, String> {
        let res = self.http.get(url).send().map_err(|e| e.to_string())?;
        let status = res.status();
        if !status.is_success() {
            return Err(format!("HTTP {status}"));
        }
        res.json().map_err(|e| e.to_string())
    }
}

fn num(v: &Value) -> f64 {
    v.as_f64().or_else(|| v.as_str().and_then(|s| s.parse().ok())).unwrap_or(0.0)
}

fn urlencoding(s: &str) -> String {
    let mut out = String::new();
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => out.push(b as char),
            _ => out.push_str(&format!("%{b:02X}")),
        }
    }
    out
}
