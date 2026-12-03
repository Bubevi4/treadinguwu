use std::fmt;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Tf {
    pub n: i64,
    pub unit: char,
    pub seconds: i64,
}

#[derive(Clone, Debug, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct Bar {
    pub time: i64,
    pub open: f64,
    pub high: f64,
    pub low: f64,
    pub close: f64,
    #[serde(default)]
    pub volume: f64,
}

const UNIT_SEC: [(char, i64); 6] = [
    ('s', 1),
    ('m', 60),
    ('h', 3600),
    ('D', 86400),
    ('W', 604800),
    ('M', 2_592_000),
];

pub fn parse_tf(tf: &str) -> Result<Tf, String> {
    let tf = tf.trim();
    let chars: Vec<char> = tf.chars().collect();
    if chars.is_empty() {
        return Err(format!("Bad timeframe \"{tf}\". Use forms like 1s, 5m, 4h, 1D, 1W, 1M."));
    }
    let unit = *chars.last().unwrap();
    let num: String = chars[..chars.len() - 1].iter().collect();
    let n = if num.is_empty() { 1 } else { num.parse::<i64>().unwrap_or(0) };
    let seconds_unit = UNIT_SEC.iter().find(|(u, _)| *u == unit).map(|(_, s)| *s);
    match seconds_unit {
        Some(unit_sec) if n >= 1 => Ok(Tf { n, unit, seconds: n * unit_sec }),
        _ => Err(format!("Bad timeframe \"{tf}\". Use forms like 1s, 5m, 4h, 1D, 1W, 1M.")),
    }
}

pub fn is_intraday(tf: &str) -> Result<bool, String> {
    Ok(parse_tf(tf)?.seconds < 86400)
}

/// Start of the bucket a bar at `t` (UTC seconds) belongs to.
pub fn bucket_start(t: i64, tf: &str) -> Result<i64, String> {
    let parsed = parse_tf(tf)?;
    if parsed.unit == 'M' {
        let days = t.div_euclid(86400);
        let (y, m, _) = civil_from_days(days);
        let months = y * 12 + (m as i64 - 1);
        let start = months - months.rem_euclid(parsed.n);
        let year = start.div_euclid(12);
        let month = start.rem_euclid(12) + 1;
        return Ok(unix_days(year, month as u32, 1) * 86400);
    }
    if parsed.unit == 'W' {
        let day = t.div_euclid(86400);
        let monday = day - (day + 3).rem_euclid(7);
        let week = monday.div_euclid(7);
        return Ok((monday - week.rem_euclid(parsed.n) * 7) * 86400);
    }
    let size = parsed.seconds;
    Ok(t.div_euclid(size) * size)
}

pub fn resample(bars: &[Bar], tf: &str) -> Result<Vec<Bar>, String> {
    let mut out: Vec<Bar> = Vec::new();
    for b in bars {
        let start = bucket_start(b.time, tf)?;
        if out.last().map(|c| c.time) != Some(start) {
            out.push(Bar {
                time: start,
                open: b.open,
                high: b.high,
                low: b.low,
                close: b.close,
                volume: b.volume,
            });
        } else if let Some(cur) = out.last_mut() {
            cur.high = cur.high.max(b.high);
            cur.low = cur.low.min(b.low);
            cur.close = b.close;
            cur.volume += b.volume;
        }
    }
    Ok(out)
}

pub fn native_base(tf: &str, natives: &[&str]) -> Option<String> {
    let want = parse_tf(tf).ok()?;
    if natives.iter().any(|n| *n == tf) {
        return Some(tf.to_string());
    }
    let mut candidates: Vec<(String, i64)> = natives
        .iter()
        .filter_map(|n| {
            let c = parse_tf(n).ok()?;
            let ok = if want.unit == 'M' {
                if c.unit == 'M' { want.n % c.n == 0 } else { c.seconds <= 86400 }
            } else if want.unit == 'W' {
                if c.unit == 'W' { want.n % c.n == 0 } else { c.seconds <= 86400 && 86400 % c.seconds == 0 }
            } else {
                c.unit != 'M' && c.unit != 'W' && c.seconds <= want.seconds && want.seconds % c.seconds == 0
            };
            ok.then_some(((*n).to_string(), c.seconds))
        })
        .collect();
    candidates.sort_by(|a, b| b.1.cmp(&a.1));
    candidates.into_iter().next().map(|(name, _)| name)
}

fn unix_days(year: i64, month: u32, day: u32) -> i64 {
    civil_to_days(year, month, day)
}

fn civil_to_days(y: i64, m: u32, d: u32) -> i64 {
    let y = if m <= 2 { y - 1 } else { y };
    let era = y.div_euclid(400);
    let yoe = (y - era * 400) as u64;
    let mp = if m > 2 { m - 3 } else { m + 9 };
    let doy = (153 * mp as u64 + 2) / 5 + d as u64 - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146097 + doe as i64 - 719468
}

fn civil_from_days(z: i64) -> (i64, u32, u32) {
    let z = z + 719468;
    let era = z.div_euclid(146097);
    let doe = (z - era * 146097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe as i64 + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = if m <= 2 { y + 1 } else { y };
    (y, m as u32, d as u32)
}

impl fmt::Display for Tf {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}{}", self.n, self.unit)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_timeframes() {
        assert_eq!(parse_tf("15m").unwrap().seconds, 900);
        assert_eq!(parse_tf("4h").unwrap().seconds, 14400);
        assert_eq!(parse_tf("1D").unwrap().seconds, 86400);
        assert!(parse_tf("banana").is_err());
    }

    #[test]
    fn weekly_buckets_start_on_monday() {
        let t = 1_792_069_200; // 2026-10-15 13:00:00 UTC
        assert_eq!(bucket_start(t, "1W").unwrap(), 1_791_763_200); // 2026-10-12
        assert_eq!(bucket_start(t, "1M").unwrap(), 1_790_812_800); // 2026-10-01
    }

    #[test]
    fn resample_keeps_ohlc() {
        let bars = vec![
            Bar { time: 0, open: 1.0, high: 3.0, low: 0.5, close: 2.0, volume: 10.0 },
            Bar { time: 60, open: 2.0, high: 4.0, low: 1.5, close: 3.0, volume: 5.0 },
        ];
        let out = resample(&bars, "5m").unwrap();
        assert_eq!(out.len(), 1);
        assert_eq!(out[0].open, 1.0);
        assert_eq!(out[0].close, 3.0);
        assert_eq!(out[0].high, 4.0);
        assert_eq!(out[0].low, 0.5);
        assert_eq!(out[0].volume, 15.0);
    }

    #[test]
    fn native_base_picks_the_divisor() {
        let n = ["1m", "5m", "15m", "1h", "4h", "1D", "1W", "1M"];
        assert_eq!(native_base("7m", &n).as_deref(), Some("1m"));
        assert_eq!(native_base("2h", &n).as_deref(), Some("1h"));
        assert_eq!(native_base("3D", &n).as_deref(), Some("1D"));
        assert_eq!(native_base("1W", &n).as_deref(), Some("1W"));
        assert_eq!(native_base("3M", &n).as_deref(), Some("1M"));
    }
}
