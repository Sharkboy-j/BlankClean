use super::{
    CHANGED, Layout, Profile, Result, Robot, UNAVAILABLE, number, preferences, read, water_step,
};
use serde_json::{Value, json};

pub(super) fn floors(raw: &Value) -> Option<Vec<Value>> {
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

    pub(super) fn room_result(&mut self, args: &Value) -> Result<Value> {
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
        if args["op"] != operation || timestamp.is_none() || timestamp != args["timestamp"].as_str()
        {
            return Ok(Value::Null);
        }
        Ok(json!(code))
    }

    pub(super) fn expansion_parameter(&mut self, args: &Value) -> Result<(u8, Value)> {
        let current = self.floor.filter(|id| *id <= 99).ok_or(CHANGED)?;
        self.deerma_check_start()?;
        if args["floor"] != current || read(&mut self.link()?, &[(4, 18)])?[0] != true {
            return Err(CHANGED.into());
        }
        Ok((9, json!(current)))
    }

    pub(super) fn saved_map_parameter(&mut self, op: &str, args: &Value) -> Result<(u8, Value)> {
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
            Ok((17, json!(payload.to_string())))
        } else {
            Ok((9, json!(target)))
        }
    }

    pub(super) fn change_floor(
        &mut self,
        op: &str,
        args: &Value,
        (s, a): (u8, u8),
    ) -> Result<Value> {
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
        Ok(Value::Null)
    }

    pub(super) fn room_parameter(
        &self,
        profile: &Profile,
        op: &str,
        args: &Value,
    ) -> Result<(u8, Value)> {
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
        Ok(match op {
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
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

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
