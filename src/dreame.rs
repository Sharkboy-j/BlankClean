// Cloud sessions stay in a private helper. Only sanctioned actions and the selected unit
// cross this boundary. The WebView never receives the account's refresh token or broker.
use super::{
    EXPIRED, Login, Result, Robot, SERVICE, State, account, keychain, lock, open_pipe, parse,
};
use serde_json::{Value, json};
use std::io::{BufRead, BufReader, Write};
use std::sync::mpsc;
use std::time::Duration;

const OFFLINE: &str = "Нет ответа от Dreamehome. Проверьте подключение.";
const UNSUPPORTED: &str = "Это устройство Dreamehome пока не поддерживается.";

#[tauri::command]
pub fn dreame_begin(
    state: tauri::State<State>,
    account: String,
    password: String,
    region: String,
) -> Result<()> {
    let mut pending = lock(&state.auth)?;
    *pending = None;
    let req = json!({"op":"dreame","account":account,"password":password,"region":region});
    let (child, input) = open_pipe(&state, &req)?;
    *pending = Some(session(child, input)?);
    Ok(())
}

fn session(child: super::privacy::Worker, input: std::process::ChildStdin) -> Result<Login> {
    let output = lock(&child)?.stdout.take().ok_or(OFFLINE)?;
    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || {
        for line in BufReader::new(output).lines() {
            if tx
                .send(line.map_err(|_| OFFLINE.to_owned()).and_then(|s| parse(&s)))
                .is_err()
            {
                break;
            }
        }
    });
    Ok(Login {
        child,
        input: Some(input),
        rx,
        found: None,
        persist: false,
        maps: false,
    })
}

pub fn choices(login: &mut Login, reply: Value) -> Result<Value> {
    let devices: Vec<_> = reply["devices"]
        .as_array()
        .ok_or(OFFLINE)?
        .iter()
        .map(|d| json!({"name": d["name"],"model":d["model"],"supported":d["supported"] == true}))
        .collect();
    let result = json!({"devices":devices,"provider":"dreamehome"});
    login.found = Some(result.clone());
    Ok(result)
}

fn exchange(login: &mut Login, req: Value) -> Result<Value> {
    let input = login.input.as_mut().ok_or(EXPIRED)?;
    writeln!(input, "{req}").map_err(|_| OFFLINE)?;
    receive(login)
}

pub fn valid_unit(unit: &str) -> bool {
    unit.starts_with("dh") && unit.len() == 18 && unit[2..].bytes().all(|b| b.is_ascii_hexdigit())
}

fn store(token: &Value, unit: &str, model: &Value) -> bool {
    let Ok(slot) = account(Some(unit)) else {
        return false;
    };
    if !valid_unit(unit) || !token["refresh"].is_string() || !model.is_string() {
        return false;
    }
    let record = json!({"region":token["region"],"tag":token["tag"],"refresh":token["refresh"],"model":model});
    serde_json::to_vec(&record)
        .is_ok_and(|bytes| keychain::set_generic_password(SERVICE, &slot, &bytes).is_ok())
}

fn receive(login: &mut Login) -> Result<Value> {
    // Renewal events have their own private envelope. Never forward a token to the UI.
    let mut failed = false;
    loop {
        let mut reply = match login.rx.recv_timeout(Duration::from_secs(60)) {
            Ok(reply) => reply?,
            Err(_) => {
                login.input.take();
                let _ = lock(&login.child)?.kill();
                return Err(OFFLINE.into());
            }
        };
        let token = reply.as_object_mut().ok_or(OFFLINE)?.remove("_renew");
        if let Some(token) = token {
            if login.persist {
                let target = login
                    .found
                    .as_ref()
                    .filter(|v| v["unit"].is_string())
                    .unwrap_or(&reply);
                let unit = target["unit"].as_str().ok_or(OFFLINE)?;
                if !store(&token, unit, &target["model"]) {
                    failed = true;
                    login.persist = false;
                }
            }
            if reply.as_object().is_some_and(|obj| obj.is_empty()) {
                continue;
            }
        }
        if failed {
            reply["saveFailed"] = json!(true);
        }
        return Ok(reply);
    }
}

pub fn restore(state: &State, current: &mut Option<Robot>, unit: &str) -> Result<Value> {
    lock(&state.gate)?.allow()?;
    let bytes =
        keychain::get_generic_password(SERVICE, &account(Some(unit))?).map_err(|_| EXPIRED)?;
    let saved: Value = serde_json::from_slice(&bytes).map_err(|_| EXPIRED)?;
    let model = saved["model"].clone();
    let (child, input) = open_pipe(state, &json!({"op":"dreame","resume":saved,"unit":unit}))?;
    let mut login = session(child, input)?;
    login.found = Some(json!({"unit":unit,"model":model}));
    login.persist = true;
    let data = receive(&mut login)?;
    if data["unit"] != unit {
        return Err(EXPIRED.into());
    }
    activate(state, current, login, model, data)
}

pub fn select(
    state: &State,
    current: &mut Option<Robot>,
    index: usize,
    save: bool,
) -> Result<Value> {
    lock(&state.gate)?.allow()?;
    let mut login = lock(&state.auth)?.take().ok_or(EXPIRED)?;
    let item = &login.found.as_ref().ok_or(EXPIRED)?["devices"][index];
    if login.input.is_none() || item["supported"] != true {
        return Err(UNSUPPORTED.into());
    }
    let model = item["model"].clone();
    login.persist = save;
    let data = exchange(
        &mut login,
        json!({"op":"select", "index":index,"save":save}),
    )?;
    activate(state, current, login, model, data)
}

fn activate(
    state: &State,
    current: &mut Option<Robot>,
    mut login: Login,
    model: Value,
    mut data: Value,
) -> Result<Value> {
    if data["model"] != model
        || data["provider"] != "dreamehome"
        || !data["unit"].as_str().is_some_and(valid_unit)
    {
        return Err(OFFLINE.into());
    }
    let mut others = lock(&state.others)?;
    let mut cloud = lock(&state.cloud)?;
    let mut map = lock(&state.map)?;
    let mut active = lock(&state.dreame)?;
    lock(&state.gate)?.allow()?;
    if let Some(old) = current.take() {
        others.insert(old.unit(), (old, cloud.take()));
    }
    *map = None;
    if login.persist {
        data["slot"] = data["unit"].clone();
    }
    login.found = Some(json!({"unit":data["unit"],"model":model}));
    *active = Some(login);
    Ok(data)
}

pub fn map_access(state: &State, unit: &str, enabled: bool) -> Result<()> {
    let mut active = lock(&state.dreame)?;
    let login = active
        .as_mut()
        .filter(|l| l.found.as_ref().is_some_and(|v| v["unit"] == unit))
        .ok_or(EXPIRED)?;
    if enabled {
        lock(&state.gate)?.allow()?;
    }
    login.maps = enabled;
    Ok(())
}

pub fn device(state: &State, unit: &str, op: &str, value: u8, rooms: &[u32]) -> Result<Value> {
    let mut active = lock(&state.dreame)?;
    let login = active.as_mut().ok_or(EXPIRED)?;
    if login.found.as_ref().and_then(|v| v["unit"].as_str()) != Some(unit) {
        return Err(EXPIRED.into());
    }
    if op == "disconnect" {
        *active = None;
        return Ok(Value::Null);
    }
    let valid = match op {
        "poll" | "refresh" | "resume" | "pause" | "home" | "stop" | "dust" | "wash" | "dry"
        | "pauseWash" | "resumeWash" | "stopDry" => value == 0 && rooms.is_empty(),
        "map" => login.maps && rooms.is_empty() && value == 0,
        "start" => {
            value == 0
                && (rooms.is_empty()
                    || (login.maps
                        && rooms.len() <= 61
                        && rooms.iter().all(|id| (1..=61).contains(id))))
        }
        "water" => rooms.is_empty() && (1..=3).contains(&value),
        "mode" | "fan" => rooms.is_empty() && (1..=4).contains(&value),
        _ => false,
    };
    if !valid {
        return Err(UNSUPPORTED.into());
    }
    lock(&state.gate)?.allow()?;
    let mut result = exchange(
        login,
        json!({"op":op,"unit":unit,"value":value,"rooms":rooms}),
    )?;
    match op {
        "map" if result["png"].is_string() && result["rooms"].is_array() => Ok(result),
        "poll" | "refresh" if result["unit"] == unit && result["provider"] == "dreamehome" => {
            result["cloud"] = json!(login.maps);
            if !login.maps {
                result["rooms"] = json!([]);
            }
            Ok(result)
        }
        "poll" | "refresh" => Err(OFFLINE.into()),
        _ if result["ok"] == true => Ok(Value::Null),
        _ => Err(OFFLINE.into()),
    }
}

#[test]
#[cfg(unix)]
fn selected_robot_only_and_no_unrequested_actions() {
    use std::process::{Command, Stdio};
    let state = State::default();
    let mut child = Command::new("sh")
        .args(["-c", r#"
          echo '{"devices":[{"name":"Test","model":"dreame.vacuum.r502ka","supported":true,"did":"private"}]}'
          while IFS= read -r line; do
            case "$line" in
              *'"op":"select"'*|*'"op":"poll"'*) echo '{"provider":"dreamehome","model":"dreame.vacuum.r502ka","unit":"dh0123456789abcdef","status":2,"_renew":{"refresh":"private"}}' ;;
              *'"op":"home"'*) echo '{"ok":true}' ;;
              *) exit 1 ;;
            esac
          done
        "#])
        .stdin(Stdio::piped()).stderr(Stdio::piped()).stdout(Stdio::piped()).spawn().unwrap();
    let input = child.stdin.take().unwrap();
    let worker = lock(&state.gate)
        .unwrap()
        .register(child, "dreame")
        .unwrap();
    let mut login = session(worker.clone(), input).unwrap();
    let reply = login
        .rx
        .recv_timeout(Duration::from_secs(3))
        .unwrap()
        .unwrap();
    assert!(
        !choices(&mut login, reply)
            .unwrap()
            .to_string()
            .contains("private")
    );
    *lock(&state.auth).unwrap() = Some(login);
    let mut current = None;
    let selected = select(&state, &mut current, 0, false).unwrap();
    assert!(selected.get("_renew").is_none());
    assert_eq!(selected["unit"], "dh0123456789abcdef");
    assert_eq!(
        device(&state, "other", "home", 0, &[]).unwrap_err(),
        EXPIRED
    );
    assert_eq!(
        device(&state, "dh0123456789abcdef", "start", 0, &[3]).unwrap_err(),
        UNSUPPORTED
    );
    assert_eq!(
        device(&state, "dh0123456789abcdef", "drive", 0, &[]).unwrap_err(),
        UNSUPPORTED
    );
    assert_eq!(
        device(&state, "dh0123456789abcdef", "poll", 0, &[]).unwrap()["status"],
        2
    );
    assert!(device(&state, "dh0123456789abcdef", "home", 0, &[]).is_ok());
    lock(&state.gate).unwrap().blocked = true;
    assert_eq!(
        device(&state, "dh0123456789abcdef", "home", 0, &[]).unwrap_err(),
        super::privacy::BLOCKED
    );
    assert!(device(&state, "dh0123456789abcdef", "disconnect", 0, &[]).is_ok());
    assert!(lock(&worker).unwrap().try_wait().unwrap().is_some());
    assert_eq!(
        device(&state, "dh0123456789abcdef", "poll", 0, &[]).unwrap_err(),
        EXPIRED
    );
}

#[test]
#[cfg(target_os = "macos")]
#[ignore = "Uses a temporary synthetic keychain entry and a mock worker"]
fn remember_rotate_and_forget_keychain() {
    use std::process::{Command, Stdio};
    let unit = format!("dh{:016x}", rand::random::<u64>());
    let slot = account(Some(&unit)).unwrap();
    let model = json!("dreame.vacuum.r502ka");
    let state = State::default();
    struct Cleanup(String);
    impl Drop for Cleanup {
        fn drop(&mut self) {
            let _ = keychain::delete_generic_password(SERVICE, &self.0);
        }
    }
    let test_key =
        |refresh: &str| json!({"tag":"test","region":"eu","refresh":refresh,"password":"excluded"});
    assert!(keychain::get_generic_password(SERVICE, &slot).is_err());
    let _cleanup = Cleanup(slot.clone());
    assert!(store(&test_key("one"), &unit, &model));
    let read = || {
        serde_json::from_slice::<Value>(&keychain::get_generic_password(SERVICE, &slot).unwrap())
            .unwrap()
    };
    let first = read();
    assert_eq!(first["refresh"], "one");
    assert_eq!(first["model"], model);
    assert!(first.get("password").is_none());
    let mut child = Command::new("sh")
        .args([
            "-c",
            r#"
      while IFS= read -r line;do
        echo '{"_renew":{"tag":"test","region":"eu","refresh":"two"}}'
        echo '{"unit":"'$1'","provider":"dreamehome","status":2}'
      done
    "#,
            "mock",
            &unit,
        ])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    let input = child.stdin.take().unwrap();
    let worker = lock(&state.gate)
        .unwrap()
        .register(child, "dreame")
        .unwrap();
    let mut login = session(worker, input).unwrap();
    login.found = Some(json!({"unit":unit,"model":model}));
    login.persist = true;
    *lock(&state.dreame).unwrap() = Some(login);
    let response = device(&state, &unit, "poll", 0, &[]).unwrap();
    assert!(response.get("_renew").is_none());
    assert_eq!(read()["refresh"], "two");
    super::forget_slot(&state, Some(&unit)).unwrap();
    device(&state, &unit, "poll", 0, &[]).unwrap();
    assert!(keychain::get_generic_password(SERVICE, &slot).is_err());
}
