use super::{
    CHANGED, Link, Profile, Result, Robot, UNAVAILABLE, inner, number, preferences, read, unpack,
};
use serde_json::{Value, json};

pub(super) fn snapshots(link: &mut Link<'_>) -> Option<Vec<Value>> {
    let rows = read(link, &[(2, 25)]).ok()?;
    Some(timers(&rows[0])?.iter().map(timer_snapshot).collect())
}

impl Robot {
    pub(super) fn quiet_hours_parameter(&mut self, args: &Value) -> Result<Value> {
        let rows = read(&mut self.link()?, &[(4, 1)])?;
        let mut quiet = unpack(&rows[0], false);
        if quiet.is_object() == false {
            return Err(CHANGED.into());
        }
        for (key, max) in [
            ("startHour", 23),
            ("startMin", 59),
            ("endHour", 23),
            ("endMin", 59),
        ] {
            quiet[key] = json!(number(&args[key], max)?);
        }
        if quiet["startHour"] == quiet["endHour"] && quiet["startMin"] == quiet["endMin"] {
            return Err(UNAVAILABLE.into());
        }
        for key in ["notDust", "notDry", "notCut"] {
            if quiet.get(key).is_some() {
                quiet[key] = json!(u8::from(args[key].as_bool().ok_or(UNAVAILABLE)?));
            }
        }
        Ok(json!(quiet.to_string()))
    }

    pub(super) fn schedule_parameter(&mut self, profile: &Profile, args: &Value) -> Result<Value> {
        let rows = read(&mut self.link()?, &[(2, 25)])?;
        let existing = timers(&rows[0]).ok_or(CHANGED)?;
        let mut timer = schedule(profile, args, &existing)?;
        if args["action"] == "edit" && args["previous"]["type"] == 2 {
            let floor = self.floor.filter(|id| *id <= 99).ok_or(CHANGED)?;
            if self.floor_saved != Some(true)
                || inner(&args["previous"]["mapId"]) != floor
                || args["floor"] != floor
            {
                return Err(CHANGED.into());
            }
        }
        if matches!(args["action"].as_str(), Some("add" | "edit"))
            && let Some(rooms) = args.get("rooms")
        {
            let floor = self.floor.filter(|id| *id <= 99).ok_or(CHANGED)?;
            let rooms = rooms.as_array().ok_or(UNAVAILABLE)?;
            if self.floor_saved != Some(true)
                || args["floor"] != floor
                || rooms.is_empty()
                || rooms.len() > self.rooms.len()
            {
                return Err(CHANGED.into());
            }
            let mut selected = Vec::new();
            for room in rooms {
                let id = u32::from(number(room, 63)?);
                if self.rooms.contains(&id) == false || selected.contains(&id) {
                    return Err(CHANGED.into());
                }
                selected.push(id);
            }
            timer["type"] = json!(2);
            timer["mapId"] = json!(floor);
            timer["cleanValues"] = json!(selected);
        }
        Ok(json!(timer.to_string()))
    }
}

fn timers(raw: &Value) -> Option<Vec<Value>> {
    if raw == "" {
        return Some(vec![]);
    }
    let mut rows = unpack(raw, true);
    let list = rows.as_array_mut()?;
    let mut ids = Vec::new();
    for row in list.iter_mut() {
        for key in ["on", "type", "hour", "min"] {
            if let Some(n) = row[key].as_str().and_then(|s| s.parse::<u8>().ok()) {
                row[key] = json!(n);
            }
        }
        let id = inner(&row["id"])
            .as_u64()
            .filter(|n| (1..=10).contains(n))?;
        if ids.contains(&id) {
            return None;
        }
        ids.push(id);
    }
    Some(std::mem::take(list))
}

fn timer_snapshot(row: &Value) -> Value {
    let mut snapshot = json!({});
    for key in [
        "id",
        "hour",
        "min",
        "on",
        "type",
        "repeat",
        "workMode",
        "fanMode",
        "waterMode",
        "routePrefer",
        "cleanCount",
        "mapId",
        "cleanValues",
    ] {
        if let Some(setting) = row.get(key) {
            snapshot[key] = setting.clone();
        }
    }
    snapshot
}

fn schedule(profile: &Profile, args: &Value, existing: &[Value]) -> Result<Value> {
    match args["action"].as_str() {
        Some("add" | "edit") => {
            let (action, id, on) = if args["action"] == "edit" {
                let previous = &args["previous"];
                let timer = existing
                    .iter()
                    .find(|row| row["id"] == previous["id"] && timer_snapshot(row) == *previous)
                    .ok_or(CHANGED)?;
                let Some(1 | 2) = timer["type"].as_u64() else {
                    return Err(UNAVAILABLE.into());
                };
                let enabled = args["enabled"].as_bool().ok_or(UNAVAILABLE)?;
                ("mod", timer["id"].clone(), u8::from(enabled))
            } else {
                let id = (1_u8..=10)
                    .find(|n| existing.iter().all(|row| inner(&row["id"]) != *n))
                    .ok_or(CHANGED)?;
                ("add", json!(id.to_string()), 1)
            };
            let hour = number(&args["hour"], 23)?;
            let minute = number(&args["min"], 59)?;
            let repeat = args["repeat"]
                .as_str()
                .filter(|mask| {
                    mask.len() == 8
                        && mask.bytes().all(|ch| matches!(ch, b'0' | b'1'))
                        && mask[1..].contains('1')
                        && (mask.starts_with('1') || mask[1..].matches('1').count() == 1)
                })
                .ok_or(UNAVAILABLE)?;
            let [count, mode, fan, water, route] = preferences(profile, args)?;
            Ok(
                json!({"action":action,"id":id,"on":on,"type":1,"repeat":repeat,
                "hour":hour,"min":minute,"workMode":mode,"fanMode":fan,"waterMode":water,
                "routePrefer":route,"cleanCount":count,"mapId":"","cleanValues":[]}),
            )
        }
        Some("mod" | "del") => {
            let id = &args["id"];
            let mut timer = existing
                .iter()
                .find(|r| &r["id"] == id && timer_snapshot(r) == timer_snapshot(args))
                .ok_or(CHANGED)?
                .clone();
            if args["action"] == "del" {
                Ok(json!({"action":"del","id":id}))
            } else {
                if timer["repeat"]
                    .as_str()
                    .is_none_or(|mask| mask.starts_with('1') == false)
                    || matches!(timer["on"].as_u64(), Some(0 | 1)) == false
                {
                    return Err(CHANGED.into());
                }
                timer["action"] = json!("mod");
                timer["on"] = json!(u8::from(timer["on"] == 0));
                Ok(timer)
            }
        }
        _ => Err(UNAVAILABLE.into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use base64::{Engine, engine::general_purpose::STANDARD};
    use std::io::Write;

    #[test]
    fn timers_validate_changes_and_limit_inflated_size() {
        let profile = crate::profiles::find("deerma.vacuum.a2505").unwrap();
        let compressed = |data: &[u8]| {
            let mut writer =
                flate2::write::ZlibEncoder::new(Vec::new(), flate2::Compression::fast());
            writer.write_all(data).unwrap();
            json!(STANDARD.encode(writer.finish().unwrap()))
        };
        let rows = timers(&compressed(
            br#"[{"id":"2","hour":"8","min":"45","on":1,"type":1,"repeat":"11111111"}]"#,
        ))
        .unwrap();
        let mut args = rows[0].clone();
        args["action"] = json!("mod");
        assert_eq!(schedule(profile, &args, &rows).unwrap()["on"], 0);
        args["min"] = json!(50);
        assert!(schedule(profile, &args, &rows).is_err());
        assert!(timers(&compressed(&vec![b' '; 65537])).is_none());
        assert!(timers(&json!("invalid")).is_none());
    }
}
