use super::{BAD, Layout, Link, Profile, Result, Robot, UNAVAILABLE, inner};
use base64::{Engine, engine::general_purpose::STANDARD};
use serde_json::{Value, json};
use std::io::Read;

const CHANGED: &str = "Состояние изменилось. Обновите данные робота.";
// Только пакеты из списка языков Xiaomi Home для a2505. Адрес и контрольная сумма не приходят от клиента.
const VOICE_PACKS: &[(&str, &str, &str, &str)] = &[
    ("2_3", "en", "English", "57d3988873e69caf959fea905b415692"),
    ("3_3", "ru", "Русский", "0446ae8b8e130a14e5ad72460a271ccd"),
    ("4_3", "de", "Deutsch", "b2caffaabf5d59fbba226967bfe4a2b8"),
    ("5_3", "it", "Italiano", "66812fdbda3e96ea3104be3bd7631c54"),
    ("6_3", "fr", "Français", "e55aa110b810d1b933f2c8528f3af321"),
    ("7_3", "pl", "Polski", "a85ea624c042572a8bed26329d734f80"),
    ("8_3", "es", "Español", "1289fa706d78edec4fddae7bc708ae9b"),
    ("9_3", "kr", "한국어", "707c660aba6316c363062e3448a55986"),
    ("10_3", "tw", "國語", "d4c224fd1e7711221bcbc82f1f8435c8"),
    ("11_5", "vt", "Tiếng Việt", "72ccfb0681c71ecc868d261b1d104ee9"),
    ("12_1", "pt", "Português (Brasil)", "353b9567ee150fc23acd35e5fbffe328"),
    ("13_1", "tr", "Türkçe", "2d80e868d0e59f8b7fa52737425e2fd3"),
    ("14_1", "ua", "Українська", "0bba1eac70a95d7c4cc5aed6729a81cf"),
];

fn voice_state(link: &mut Link<'_>) -> Result<Value> {
    let rows = read(link, &[(6, 1), (6, 2)])?;
    let code = |raw: &Value| {
        raw.as_str()
            .filter(|s| s.len() <= 24 && s.bytes().all(|c| c.is_ascii_digit() || c == b'_'))
            .map(str::to_owned)
    };
    let current = code(&rows[1])
        .filter(|s| s.as_bytes().first().is_some_and(u8::is_ascii_digit))
        .ok_or(BAD)?;
    Ok(json!({"current":current,"target":code(&rows[0])}))
}

const PARTS: &[&str] = &[
    "sideBrush",
    "rollBrush",
    "filter",
    "mop",
    "dustbag",
    "mopCleaningTrough",
    "filterScreen",
    "engineSensor",
    "baseStationOutlet",
];

pub(super) fn zone_input(areas: &[[i32; 4]]) -> Value {
    // Convert SDK coordinates in millimeters back to 5 cm cells on the X90 display.
    let corners = areas
        .iter()
        .map(|&[x, y, a, b]| {
            let [left, top, right, bottom] = [x, -b, a, -y].map(|mm| (mm + 25) / 50);
            format!("{left},{top},{right},{top},{right},{bottom},{left},{bottom}")
        })
        .collect::<Vec<_>>()
        .join(",");
    json!([{"piid":5,"value":2},{"piid":28,"value":corners}])
}

pub(super) fn room_input(list: &str) -> Value {
    json!([{"piid":5,"value":3},{"piid":28,"value":list}])
}

pub(super) fn clean_targets(raw: &Value) -> Option<Vec<u16>> {
    let list = raw.as_str()?.trim();
    if list.is_empty() || list.len() > 512 {
        return None;
    }
    let targets = list
        .split(',')
        .map(|part| part.trim().parse::<u16>().ok().filter(|n| *n <= 800))
        .collect::<Option<Vec<_>>>()?;
    (targets.len() <= 40).then_some(targets)
}

fn water_status(raw: &Value) -> Option<(u8, u8)> {
    let (step, code) = raw.as_str()?.split_once('_')?;
    let step = step.parse::<u8>().ok()?;
    (step <= 7).then_some((step, code.parse().ok()?))
}

pub(super) fn water_report(raw: &Value) -> Value {
    match water_status(raw) {
        Some((step, code)) => json!({"step":step,"code":code}),
        None => Value::Null,
    }
}

pub(super) fn water_step(raw: &Value) -> Option<u8> {
    let (step, code) = water_status(raw)?;
    (code == 0 && (1..=6).contains(&step)).then_some(step)
}

fn dock_task(status: u64, checking: bool) -> Option<&'static str> {
    if checking {
        return Some("checkWater");
    }
    match status {
        12 | 16 | 31 => Some("wash"),
        17 | 32 => Some("dry"),
        18 | 23 | 30 => Some("dust"),
        22 | 24 | 33 => Some("cut"),
        25 => Some("selfClean"),
        26 | 27 | 29 | 34 | 36 | 37 => Some("other"),
        _ => None,
    }
}

fn dock_stop(task: Option<&str>) -> Option<&'static str> {
    match task? {
        "dust" => Some("stopDust"),
        "wash" => Some("stopWash"),
        "dry" => Some("stopDry"),
        "cut" => Some("stopCut"),
        "selfClean" => Some("stopSelfClean"),
        "checkWater" => Some("stopWater"),
        "other" => Some("stopWork"),
        _ => None,
    }
}

pub(super) fn station_state(out: &mut Value) {
    if let Some(status) = out["status"].as_u64() {
        out["pausedJob"] = json!(matches!(status, 6 | 20 | 35 | 38));
        out["returnPaused"] = json!(status == 19);
        let task = dock_task(status, out["checkStep"].is_number());
        // Сохраняем общую проверку команд остановки, уточняем только отображение.
        out["dockTask"] = json!(match (status, task) {
            (12, Some("wash")) => Some("toWash"),
            (23, Some("dust")) => Some("toDust"),
            (24, Some("cut")) => Some("toCut"),
            (26, Some("other")) => Some("removePads"),
            (27, Some("other")) => Some("attachPads"),
            (29 | 34, Some("other")) => Some("refill"),
            (36, Some("other")) => Some("toRemovePads"),
            (37, Some("other")) => Some("toAttachPads"),
            _ => task,
        });
        out["dockReady"] = json!(matches!(status, 9 | 13) && out["dockTask"].is_null());
    }
}

pub(super) fn handles(op: &str) -> bool {
    matches!(
        op,
        "stop"
            | "dust"
            | "wash"
            | "dry"
            | "stopDust"
            | "stopWash"
            | "stopDry"
            | "cut"
            | "stopCut"
            | "selfClean"
            | "stopSelfClean"
            | "checkWater"
            | "stopWater"
            | "stopWork"
            | "spot"
            | "resume"
            | "edgeClean"
            | "carpetClean"
            | "aiClean"
            | "customClean"
            | "fastMap"
            | "cleanMap"
    )
}

fn floors(raw: &Value) -> Option<Vec<Value>> {
    let mut saved = Vec::new();
    let mut ids = Vec::new();
    for item in raw.as_str()?.split(',').filter(|item| !item.is_empty()) {
        let (id, name) = item.split_once('_').unwrap_or((item, ""));
        let id = id.parse::<u8>().ok().filter(|n| *n <= 99)?;
        if ids.contains(&id) || saved.len() >= 20 {
            return None;
        }
        ids.push(id);
        saved.push(json!({"id":id,"name":name.chars().take(80).collect::<String>()}));
    }
    Some(saved)
}

pub(super) fn read(link: &mut Link<'_>, ids: &[(u8, u8)]) -> Result<Vec<Value>> {
    let items: Vec<_> = ids
        .iter()
        .map(|(s, p)| json!({"siid":s,"piid":p,"did":format!("deerma-{s}-{p}")}))
        .collect();
    let reply = link.request("get_properties", json!(items))?;
    let rows = reply.as_array().ok_or(BAD)?;
    Ok(ids
        .iter()
        .map(|&(s, p)| {
            rows.iter()
                .find(|r| r["siid"] == s && r["piid"] == p && r["code"] == 0)
                .map(|r| r["value"].clone())
                .unwrap_or_default()
        })
        .collect())
}

fn virtual_list(layer: &str, items: &Value, bounds: [i32; 4], scene: &Value) -> Result<String> {
    let rows = items.as_array().ok_or(UNAVAILABLE)?;
    let limit = if layer == "carpets" { 20 } else { 10 };
    if rows.len() > limit {
        return Err(UNAVAILABLE.into());
    }
    let [left, bottom, right, top] = bounds;
    let mut list = Vec::new();
    let mut carpets: Vec<Vec<[i32; 2]>> = Vec::new();
    for row in rows {
        let coords = if layer == "carpets" {
            &row["points"]
        } else {
            row
        };
        let points: Vec<[i32; 2]> =
            serde_json::from_value(coords.clone()).map_err(|_| UNAVAILABLE)?;
        let line = layer == "walls" || (layer == "thresholds" && points.len() == 2);
        let count = if line { 2 } else { 4 };
        if points.len() != count || points[0] == points[1] {
            return Err(UNAVAILABLE.into());
        }
        let mut fields = Vec::new();
        for &[x, y] in &points {
            if x < 0 || y < 0 || x > (right - left) / 50 || y > (top - bottom) / 50 {
                return Err(CHANGED.into());
            }
            fields.push((left / 50 + x).to_string());
            fields.push((-top / 50 + y).to_string());
        }
        // Порог может быть отрезком с продублированными концами.
        if let [a, b, c, d] = points.as_slice()
            && (layer != "thresholds" || a != d || b != c)
        {
            let first = cross(points[0], points[1], points[2]).signum();
            if first == 0
                || (1..4).any(|i| {
                    cross(points[i], points[(i + 1) % 4], points[(i + 2) % 4]).signum() != first
                })
            {
                return Err(UNAVAILABLE.into());
            }
        }
        if layer == "carpets" {
            if carpets.iter().any(|other| intersects(other, &points)) {
                return Err("Ковры не должны пересекаться.".into());
            }
            if row["prefer"] != Value::Null {
                let [mode, boost, twice, first]: [u8; 4] =
                    serde_json::from_value(row["prefer"].clone()).map_err(|_| UNAVAILABLE)?;
                if mode > 3 || boost > 1 || twice > 1 || first > 1 {
                    return Err(UNAVAILABLE.into());
                }
                fields.push(format!("{mode}_{boost}_{twice}_{first}"));
            }
            carpets.push(points);
        } else if layer != "thresholds" {
            for marker in [&scene["dock"], &scene["bot"]] {
                if let (Some(x), Some(y)) = (marker[0].as_f64(), marker[1].as_f64())
                    && covers(&points, [x.round() as i32, y.round() as i32])
                {
                    return Err("Ограничение перекрывает робота или станцию.".into());
                }
            }
        }
        list.push(fields.join(","));
    }
    Ok(list.join(";"))
}

fn cross([x, y]: [i32; 2], [a, b]: [i32; 2], [u, v]: [i32; 2]) -> i32 {
    (a - x) * (v - y) - (b - y) * (u - x)
}

fn intersects(a: &[[i32; 2]], b: &[[i32; 2]]) -> bool {
    // Разделяющая ось допускает общую границу соседних ковров.
    for (polygon, other) in [(a, b), (b, a)] {
        for i in 0..4 {
            let side = |p| cross(polygon[i], polygon[(i + 1) % 4], p);
            let inside = side(polygon[(i + 2) % 4]).signum();
            if other.iter().all(|&point| side(point) * inside <= 0) {
                return false;
            }
        }
    }
    true
}

fn covers(points: &[[i32; 2]], point: [i32; 2]) -> bool {
    if points.len() == 2 {
        let [x, y] = point;
        let [a, b] = points[0];
        let [c, d] = points[1];
        return cross(points[0], points[1], point) == 0
            && (a.min(c)..=a.max(c)).contains(&x)
            && (b.min(d)..=b.max(d)).contains(&y);
    }
    let mut sides = (0..4).map(|i| cross(points[i], points[(i + 1) % 4], point));
    sides.clone().all(|n| n >= 0) || sides.all(|n| n <= 0)
}

fn split_line(args: &Value, room: u8, bounds: [i32; 4], scene: &Value) -> Result<String> {
    let [[x, y], [u, v]]: [[i32; 2]; 2] =
        serde_json::from_value(args["points"].clone()).map_err(|_| UNAVAILABLE)?;
    let [left, bottom, right, top] = bounds;
    let (width, height) = ((right - left) / 50 + 1, (top - bottom) / 50 + 1);
    if !(1..=800).contains(&width)
        || !(1..=800).contains(&height)
        || [x, u].iter().any(|&n| n < 0 || n >= width)
        || [y, v].iter().any(|&n| n < 0 || n >= height)
    {
        return Err(CHANGED.into());
    }
    let mut mask = vec![false; (width * height) as usize];
    for block in scene["blocks"].as_array().ok_or(CHANGED)? {
        if block[4] != room {
            continue;
        }
        let [bx, by, w, h, _]: [i32; 5] =
            serde_json::from_value(block.clone()).map_err(|_| CHANGED)?;
        if bx < 0 || by < 0 || w < 1 || h < 1 || w > width - bx || h > height - by {
            return Err(CHANGED.into());
        }
        for row in by..by + h {
            let start = (row * width + bx) as usize;
            mask[start..start + w as usize].fill(true);
        }
    }
    // Линия должна пересекать выбранную комнату, оба конца остаются снаружи.
    let steps = (u - x).abs().max((v - y).abs());
    let inside = |a, b| mask[(b * width + a) as usize];
    if inside(x, y)
        || inside(u, v)
        || (1..steps).all(|step| {
            let at = |a, b| (a * (steps - step) + b * step + steps / 2) / steps;
            !inside(at(x, u), at(y, v))
        })
    {
        return Err(UNAVAILABLE.into());
    }
    let (ox, oy) = (left / 50, -top / 50);
    Ok(format!("{},{},{},{}", ox + x, oy + y, ox + u, oy + v))
}

fn connected_rooms(args: &Value, scene: &Value) -> Result<Vec<u8>> {
    let ids: Vec<u8> = serde_json::from_value(args["rooms"].clone()).map_err(|_| UNAVAILABLE)?;
    if !(2..=15).contains(&ids.len()) {
        return Err(UNAVAILABLE.into());
    }
    let rooms = scene["rooms"].as_array().ok_or(CHANGED)?;
    let mut connected = vec![ids[0]];
    let mut cursor = 0;
    while let Some(&id) = connected.get(cursor) {
        let room = rooms.iter().find(|r| r["id"] == id).ok_or(CHANGED)?;
        let neighbors = room["neighbors"].as_array().ok_or(CHANGED)?;
        for &next in &ids {
            if neighbors.iter().any(|n| *n == next) && !connected.contains(&next) {
                connected.push(next);
            }
        }
        cursor += 1;
    }
    if connected.len() != ids.len() {
        return Err(UNAVAILABLE.into());
    }
    Ok(ids)
}

impl Robot {
    // An X90 may still report "docked" while it is checking the water supply.
    // Read again after the user has selected rooms or confirmed a zone.
    pub(super) fn deerma_check_start(&mut self) -> Result<()> {
        if self.pending_floor.is_some() {
            return Err(CHANGED.into());
        }
        let state = read(&mut self.link()?, &[(2, 2), (2, 34)])?;
        if !matches!(state[0].as_u64(), Some(0 | 1 | 9 | 13 | 14))
            || water_step(&state[1]).is_some()
        {
            return Err(CHANGED.into());
        }
        Ok(())
    }

    pub fn edit_rooms(
        &mut self,
        op: &str,
        args: &Value,
        bounds: [i32; 4],
        scene: &Value,
    ) -> Result<Value> {
        let profile = self.profile()?;
        let (s, a) = profile.action(op)?;
        let floor = self.floor.filter(|id| *id <= 99).ok_or(CHANGED)?;
        if profile.layout != Layout::Deerma
            || self.remote
            || self.floor_saved != Some(true)
            || args["floor"] != floor
        {
            return Err(CHANGED.into());
        }
        let mut command = json!({"mapId":floor});
        match op {
            "mergeRooms" => command["roomIds"] = json!(connected_rooms(args, scene)?),
            "splitRoom" => {
                let room = number(&args["room"], 63)?;
                if self.rooms.len() >= 15 || !self.rooms.contains(&u32::from(room)) {
                    return Err(CHANGED.into());
                }
                command["roomId"] = json!(room);
                command["points"] = json!(split_line(args, room, bounds, scene)?);
            }
            _ => return Err(UNAVAILABLE.into()),
        }
        let _guard = self.require_bit_off()?;
        self.deerma_check_start()?;
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map_err(|_| UNAVAILABLE)?;
        command["ts"] = json!(now.as_secs().to_string());
        self.link()?
            .action(s, a, json!([{"piid":10,"value":command.to_string()}]))?;
        self.rooms.clear();
        Ok(json!({"timestamp":command["ts"]}))
    }

    pub fn save_markings(
        &mut self,
        args: &Value,
        bounds: [i32; 4],
        scene: &Value,
    ) -> Result<Value> {
        let profile = self.profile()?;
        let floor = self.floor.filter(|id| *id <= 99).ok_or(CHANGED)?;
        let layer = args["layer"].as_str().ok_or(UNAVAILABLE)?;
        let op = match layer {
            "walls" => "setWalls",
            "restricted" => "setRestricted",
            "dry" => "setDry",
            "carpets" => "setCarpets",
            "thresholds" => "setThresholds",
            _ => return Err(UNAVAILABLE.into()),
        };
        let (s, a) = profile.action(op)?;
        if profile.layout != Layout::Deerma
            || self.remote
            || self.floor_saved != Some(true)
            || args["floor"] != floor
            || scene[layer].as_array().is_none()
            || scene[layer] != args["before"]
        {
            return Err(CHANGED.into());
        }
        let list = virtual_list(layer, &args["items"], bounds, scene)?;
        let parameter = json!({"mapId":floor,"virtualList":list}).to_string();
        let _guard = self.require_bit_off()?;
        self.deerma_check_start()?;
        self.link()?
            .action(s, a, json!([{"piid":17,"value":parameter}]))?;
        Ok(Value::Null)
    }
    pub(super) fn deerma_command(&mut self, op: &str) -> Result<()> {
        let profile = self.profile()?;
        let job = self.job;
        let mut link = self.link()?;
        // The robot may have finished the cycle or left the dock while waiting for confirmation.
        let state = read(&mut link, &[(2, 2), (2, 34), (2, 38), (2, 36), (2, 5)])?;
        let status = state[0].as_u64().ok_or(CHANGED)?;
        let active = dock_task(status, water_step(&state[1]).is_some());
        let docked = matches!(status, 9 | 13) && active.is_none();
        let ready = docked || (matches!(status, 0 | 1 | 14) && active.is_none());
        // Общий «Стоп» выбирает действие по свежему статусу, а отдельная кнопка
        // станции не должна отменять другую операцию при смене режима.
        let cancel = dock_stop(active);
        let op = if op == "stop" { cancel.unwrap_or(op) } else { op };
        let allowed = match op {
            "stop" => active.is_none(),
            key if key.starts_with("stop") => cancel == Some(key),
            "checkWater" => docked && (state[2] == true || state[3] == true),
            "wash" | "dry" | "dust" | "cut" | "selfClean" => docked,
            "resume" => {
                matches!(status, 6 | 20 | 35 | 38)
                    && active.is_none()
                    && job.is_some_and(|id| (1..=10).contains(&id) && state[4] == id)
            }
            "fastMap" | "cleanMap" | "spot" | "edgeClean" | "carpetClean" | "aiClean"
            | "customClean" => ready,
            _ => false,
        };
        if allowed == false {
            return Err(CHANGED.into());
        }
        let (s, a) = profile.action(op)?;
        let input = match op {
            // The plugin sends the boolean as a string.
            "wash" | "dry" | "dust" | "stopWash" | "stopDry" | "stopDust" => {
                json!([{"piid":10,"value":(op.starts_with("stop") == false).to_string()}])
            }
            "spot" | "resume" | "edgeClean" | "carpetClean" | "aiClean" | "customClean" => {
                let kind = match op {
                    "spot" => 4,
                    "customClean" => 6,
                    "carpetClean" => 8,
                    "edgeClean" => 9,
                    "aiClean" => 10,
                    _ => job.ok_or(CHANGED)?,
                };
                json!([{"piid":5,"value":kind},{"piid":28,"value":""}])
            }
            _ => json!([]),
        };
        link.action(s, a, input)
    }

    pub fn deerma_tool(&mut self, op: &str, args: &Value) -> Result<Value> {
        let profile = self.profile()?;
        if profile.layout != Layout::Deerma || self.remote {
            return Err(UNAVAILABLE.into());
        }
        if matches!(op, "enterBitMode" | "quitBitMode" | "bitTest" | "bitState") {
            return self.deerma_bit(op, args);
        }
        if op == "details" {
            let mut link = self.link()?;
            let props = read(&mut link, &[(4, 1), (4, 4), (4, 5), (2, 40)])?;
            let quiet = unpack(&props[0], false);
            let parts = remaining(&props[2]);
            let existing = read(&mut link, &[(2, 25)])
                .ok()
                .and_then(|rows| timers(&rows[0]));
            let schedules = existing.map(|rows| rows.iter().map(timer_snapshot).collect::<Vec<_>>());
            return Ok(
                json!({"bit":self.bit_state(),"floors":floors(&props[3]),"quiet":quiet,"parts":parts,"zone":props[1],"schedules":schedules}),
            );
        }
        let _guard = self.require_bit_off()?;
        if op == "roomResult" {
            let rows = read(&mut self.link()?, &[(2, 11)])?;
            let reply = rows[0].as_str().unwrap_or_default();
            let mut parts = reply.split('_');
            let operation = match parts.next() {
                Some("split") => "splitRoom",
                Some("merge") => "mergeRooms",
                _ => return Ok(Value::Null),
            };
            let code = parts.next().and_then(|part| part.parse::<u8>().ok());
            let timestamp = parts.next().filter(|part| {
                (1..=12).contains(&part.len()) && part.bytes().all(|c| c.is_ascii_digit())
            });
            if args["op"] != operation || timestamp.is_none() || timestamp != args["timestamp"].as_str() {
                return Ok(Value::Null);
            }
            return Ok(json!(code));
        }
        if op == "serial" {
            let rows = read(&mut self.link()?, &[(1, 5)])?;
            if rows[0].is_null() || rows[0] == "" {
                return Ok(Value::Null);
            }
            let serial = rows[0]
                .as_str()
                .filter(|s| (1..=96).contains(&s.len()) && !s.contains(char::is_control))
                .ok_or(BAD)?;
            return Ok(json!(serial));
        }
        if op == "voiceInfo" {
            profile.action("downloadVoice")?;
            let state = voice_state(&mut self.link()?)?;
            let packs: Vec<_> = VOICE_PACKS
                .iter()
                .map(|(code, _, name, _)| json!({"code":code,"name":name}))
                .collect();
            return Ok(json!({"state":state,"packs":packs}));
        }
        let (s, a) = profile.action(op)?;
        let (piid, parameter) = match op {
            "downloadVoice" if args["confirmed"] == true => {
                let &(code, language, _, md5) = VOICE_PACKS
                    .iter()
                    .find(|pack| args["code"] == pack.0)
                    .ok_or(UNAVAILABLE)?;
                let mut link = self.link()?;
                let state = voice_state(&mut link)?;
                if state != args["previous"] || state["current"] == code {
                    return Err(CHANGED.into());
                }
                let url = format!("https://deerma-data-sg.ks3-sgp.ksyuncs.com/%20a2505_a2506/sounds/v4/{language}.tar.gz");
                link.action(s, a, json!([
                    {"piid":1,"value":code}, {"piid":5,"value":url}, {"piid":6,"value":md5}
                ]))?;
                return Ok(Value::Null);
            }
            "reportLog" if args["confirmed"] == true => {
                self.link()?.action(s, a, json!([]))?;
                return Ok(Value::Null);
            }
            "timeZone" => (
                4,
                json!(
                    args.as_i64()
                        .filter(|n| (-720..=840).contains(n))
                        .ok_or(UNAVAILABLE)?
                ),
            ),
            "resetPart" => {
                let part = args
                    .as_str()
                    .filter(|name| PARTS.contains(name))
                    .ok_or(UNAVAILABLE)?;
                let rows = read(&mut self.link()?, &[(4, 5)])?;
                if remaining(&rows[0])[part].is_number() == false {
                    return Err(CHANGED.into());
                }
                (5, json!(part))
            }
            "quietHours" => {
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
                (1, json!(quiet.to_string()))
            }
            "schedule" => {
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
                (10, json!(timer.to_string()))
            }
            "acceptExpansion" | "rejectExpansion" => {
                let current = self.floor.filter(|id| *id <= 99).ok_or(CHANGED)?;
                self.deerma_check_start()?;
                if args["floor"] != current || read(&mut self.link()?, &[(4, 18)])?[0] != true {
                    return Err(CHANGED.into());
                }
                (9, json!(current))
            }
            "deleteMap" | "replaceMap" | "clearMapsExcept" => {
                let current = self.floor.filter(|id| *id <= 99).ok_or(CHANGED)?;
                let target = number(&args["target"], 99)?;
                self.deerma_check_start()?;
                let rows = read(&mut self.link()?, &[(2, 40)])?;
                let saved = floors(&rows[0]).ok_or(CHANGED)?;
                if args["floor"] != current
                    || args["floors"].as_array() != Some(&saved)
                    || saved.iter().filter(|m| m["id"] == target).count() != 1
                    || (op == "clearMapsExcept" && saved.len() < 2)
                {
                    return Err(CHANGED.into());
                }
                if op == "replaceMap" {
                    if self.floor_saved != Some(false) || current == target {
                        return Err(CHANGED.into());
                    }
                    let payload = json!({"mapId":current,"replaceMapId":target});
                    (17, json!(payload.to_string()))
                } else {
                    (9, json!(target))
                }
            }
            "switchFloor" | "saveFloor" => {
                let current = self.floor.filter(|id| *id <= 99);
                let restore = op == "switchFloor" && args["restore"] == true;
                let target = number(if restore { &args["floor"] } else { args }, 99)?;
                let rows = read(&mut self.link()?, &[(2, 2), (2, 40), (2, 34)])?;
                if self.pending_floor.is_some()
                    || !matches!(rows[0].as_u64(), Some(0 | 1 | 9 | 13 | 14))
                    || water_step(&rows[2]).is_some()
                {
                    return Err(CHANGED.into());
                }
                if op == "switchFloor" {
                    let saved = floors(&rows[1]).ok_or(CHANGED)?;
                    if saved.iter().all(|floor| floor["id"] != target)
                        || (restore && args["floors"].as_array() != Some(&saved))
                    {
                        return Err(CHANGED.into());
                    }
                    if let Some(active) = current {
                        if self.floor_saved != Some(true) || (target == active) != restore {
                            return Err(CHANGED.into());
                        }
                    } else if !restore || !self.map_enabled {
                        return Err(CHANGED.into());
                    }
                } else if Some(target) != current || self.floor_saved != Some(false) {
                    return Err(CHANGED.into());
                }
                self.link()?
                    .action(s, a, json!([{"piid":9,"value":target}]))?;
                self.pending_floor = (op == "switchFloor").then_some(target);
                self.rooms.clear();
                return Ok(Value::Null);
            }
            "mapName" | "roomName" | "roomOrder" | "roomSettings" => {
                let floor = self.floor.filter(|id| *id <= 99).ok_or(CHANGED)?;
                if self.floor_saved != Some(true) || matches!(self.status, 1 | 2 | 9) == false {
                    return Err(CHANGED.into());
                }
                let name = || {
                    args["name"]
                        .as_str()
                        .map(str::trim)
                        .filter(|n| {
                            (1..=24).contains(&n.chars().count())
                                && n.chars().any(char::is_control) == false
                        })
                        .ok_or(UNAVAILABLE)
                };
                match op {
                    "mapName" => {
                        let title = name()?;
                        if title.contains(',') || title.contains('_') {
                            return Err(UNAVAILABLE.into());
                        }
                        (17, json!(format!("{floor}_{title}")))
                    }
                    "roomName" => {
                        let room = number(&args["room"], 63)?;
                        if self.rooms.contains(&u32::from(room)) == false {
                            return Err(CHANGED.into());
                        }
                        let category = number(&args["category"], 17)?.to_string();
                        let info = json!({"mapId":floor,"rooms":[{"roomId":room,"name":name()?,"category":category}]});
                        (17, json!(info.to_string()))
                    }
                    _ => {
                        let rows = args.as_array().ok_or(UNAVAILABLE)?;
                        let mut ids = self.rooms.clone();
                        let mut list = Vec::new();
                        for room in rows {
                            let id = number(&room["id"], 63)?;
                            let index = ids
                                .iter()
                                .position(|n| *n == u32::from(id))
                                .ok_or(CHANGED)?;
                            ids.swap_remove(index);
                            if op == "roomOrder" {
                                list.push(id.to_string());
                            } else {
                                let [count, mode, wind, water, route] = preferences(profile, room)?;
                                list.push(format!("{id}_{count}_{mode}_{wind}_{water}_{route}"));
                            }
                        }
                        if rows.is_empty() || ids.is_empty() == false {
                            return Err(CHANGED.into());
                        }
                        let key = if op == "roomOrder" { "order" } else { "custom" };
                        (
                            10,
                            json!(json!({"mapId":floor,(key):list.join(",")}).to_string()),
                        )
                    }
                }
            }
            _ => return Err(UNAVAILABLE.into()),
        };
        self.link()?
            .action(s, a, json!([{"piid":piid,"value":parameter}]))?;
        if matches!(
            op,
            "acceptExpansion" | "rejectExpansion" | "deleteMap" | "replaceMap" | "clearMapsExcept"
        ) {
            self.rooms.clear();
        }
        Ok(Value::Null)
    }
}

fn number(raw: &Value, max: u8) -> Result<u8> {
    raw.as_u64()
        .filter(|n| *n <= u64::from(max))
        .map(|n| n as u8)
        .ok_or_else(|| UNAVAILABLE.into())
}

fn preferences(profile: &Profile, row: &Value) -> Result<[u8; 5]> {
    let mut encoded = [0; 5];
    for (i, key) in ["times", "mode", "fan", "water", "route"]
        .iter()
        .enumerate()
    {
        let raw = profile.encode(key, number(&row[*key], 4)?)?;
        encoded[i] = number(&raw, 4)?;
    }
    Ok(encoded)
}

fn unpack(raw: &Value, compressed: bool) -> Value {
    let plain = inner(raw);
    if plain.is_array() || plain.is_object() {
        return plain;
    }
    let Ok(bytes) = STANDARD.decode(raw.as_str().unwrap_or_default()) else {
        return Value::Null;
    };
    if compressed {
        let mut text = Vec::new();
        let reader: Box<dyn Read + '_> = if bytes.starts_with(&[31, 139]) {
            Box::new(flate2::read::GzDecoder::new(bytes.as_slice()))
        } else {
            Box::new(flate2::read::ZlibDecoder::new(bytes.as_slice()))
        };
        if reader.take(65537).read_to_end(&mut text).is_err() || text.len() > 65536 {
            return Value::Null;
        }
        return serde_json::from_slice(&text).unwrap_or_default();
    }
    serde_json::from_slice(&bytes).unwrap_or_default()
}

fn remaining(raw: &Value) -> Value {
    let mut parts = json!({});
    if let Some(rows) = unpack(raw, false).as_array() {
        for row in rows {
            if let Some(part) = row["type"].as_str().filter(|name| PARTS.contains(name))
                && let Some(used) = row["used"].as_u64().filter(|n| *n <= 100)
            {
                parts[part] = json!(100 - used);
            }
        }
    }
    parts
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
        let id = inner(&row["id"]).as_u64().filter(|n| (1..=10).contains(n))?;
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
        "id", "hour", "min", "on", "type", "repeat", "workMode", "fanMode", "waterMode",
        "routePrefer", "cleanCount", "mapId", "cleanValues",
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
    use std::io::Write;

    #[test]
    fn station_stop_uses_current_task() {
        for (modes, cancel) in [
            (&[12, 16, 31][..], "stopWash"),
            (&[17, 32], "stopDry"),
            (&[18, 23, 30], "stopDust"),
            (&[22, 24, 33], "stopCut"),
            (&[25], "stopSelfClean"),
            (&[26, 27, 29, 34, 36, 37], "stopWork"),
        ] {
            for &status in modes {
                assert_eq!(dock_stop(dock_task(status, false)), Some(cancel));
            }
        }
        assert_eq!(dock_stop(dock_task(9, true)), Some("stopWater"));
        assert_eq!(dock_stop(dock_task(9, false)), None);
        assert_eq!(dock_stop(dock_task(4, false)), None);
    }

    #[test]
    fn station_modes_and_pause() {
        for (status, task) in [
            (16, "wash"),
            (17, "dry"),
            (18, "dust"),
            (22, "cut"),
            (25, "selfClean"),
            (12, "toWash"),
            (23, "toDust"),
            (24, "toCut"),
            (26, "removePads"),
            (27, "attachPads"),
            (29, "refill"),
            (34, "refill"),
            (36, "toRemovePads"),
            (37, "toAttachPads"),
        ] {
            let mut state = json!({"status":status});
            station_state(&mut state);
            assert_eq!(state["dockTask"], task);
            assert_eq!(state["dockReady"], false);
        }
        let mut state = json!({"status":9, "checkStep":water_step(&json!("2_0"))});
        station_state(&mut state);
        assert_eq!(state["dockTask"], "checkWater");
        assert_eq!(state["dockReady"], false);
        assert_eq!(water_step(&json!("7_0")), None);
        assert_eq!(water_step(&json!("4_249")), None);
        assert_eq!(water_report(&json!("4_249")), json!({"step":4,"code":249}));
        assert_eq!(water_report(&json!("7_0")), json!({"step":7,"code":0}));
        for raw in ["8_0", "", "2_0_1", "3_x"] {
            assert!(water_report(&json!(raw)).is_null());
        }
        let mut state = json!({"status":19});
        station_state(&mut state);
        assert_eq!(state["returnPaused"], true);
        assert_eq!(state["pausedJob"], false);
    }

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

    #[test]
    fn markings_round_trip() {
        let bounds = [10000, -19950, 17950, -15000];
        let scene = json!({"bot":[11,11,null],"dock":[39,48]});
        let carpet = json!({"points":[[10,10],[50,10],[50,40],[10,40]],"prefer":[0,1,0,0]});
        let other = json!({"points":[[60,60],[90,60],[90,85],[60,85]],"prefer":null});
        assert_eq!(
            virtual_list("carpets", &json!([carpet, other]), bounds, &scene).unwrap(),
            "210,310,250,310,250,340,210,340,0_1_0_0;260,360,290,360,290,385,260,385"
        );
        assert_eq!(
            virtual_list(
                "thresholds",
                &json!([
                    [[82, 20], [119, 20], [119, 20], [82, 20]],
                    [[72, 50], [91, 50]]
                ]),
                bounds,
                &scene
            )
            .unwrap(),
            "282,320,319,320,319,320,282,320;272,350,291,350"
        );
        assert_eq!(
            virtual_list("walls", &json!([]), bounds, &scene).unwrap(),
            ""
        );
        assert!(virtual_list("carpets", &json!([carpet, carpet]), bounds, &scene).is_err());
        assert!(virtual_list("restricted", &json!([carpet["points"]]), bounds, &scene).is_err());
        assert!(virtual_list("walls", &json!([[[2, 48], [80, 48]]]), bounds, &scene).is_err());
        assert!(virtual_list("walls", &json!([[[2, 48], [160, 47]]]), bounds, &scene).is_err());
        assert!(
            virtual_list(
                "dry",
                &json!([[[10, 2], [50, 5], [10, 30], [50, 30]]]),
                bounds,
                &scene
            )
            .is_err()
        );
    }
}
