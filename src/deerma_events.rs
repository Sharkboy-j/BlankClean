use super::{FAILED, Result, State, lock, open_pipe, privacy};
use serde_json::{Value, json};
use std::io::{BufRead, BufReader, Write};
use std::sync::mpsc;
use std::time::Duration;

pub(super) struct Stream {
    worker: privacy::Worker,
    input: std::process::ChildStdin,
    replies: mpsc::Receiver<Value>,
    did: String,
    maps: bool,
    region: String,
}

impl Drop for Stream {
    fn drop(&mut self) {
        if let Ok(mut child) = self.worker.lock() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

impl Stream {
    fn open(state: &State, req: &Value, maps: bool) -> Result<Self> {
        let did = req["did"].as_str().ok_or(FAILED)?.to_owned();
        let region = req["region"].as_str().ok_or(FAILED)?.to_owned();
        // Подписке не нужен сеанс QR. Доступ OAuth читает только CloudBridge.
        let (worker, input) = open_pipe(
            state,
            &json!({
                "op":"deerma_events","did":did,"region":region,"maps":maps
            }),
        )?;
        let reader = lock(&worker)?.stdout.take().ok_or(FAILED)?;
        let (sender, replies) = mpsc::sync_channel(1);
        std::thread::spawn(move || {
            for line in BufReader::new(reader).lines().map_while(|line| line.ok()) {
                let Ok(reply) = serde_json::from_str::<Value>(&line) else {
                    break;
                };
                if sender.send(reply).is_err() {
                    break;
                }
            }
        });
        Ok(Self {
            worker,
            input,
            replies,
            did,
            maps,
            region,
        })
    }
}

impl State {
    pub(super) fn deerma_events(&self, req: &Value, maps: bool, bit: bool) -> Result<Value> {
        let mut slot = lock(&self.events)?;
        lock(&self.gate)?.allow()?;
        let config = std::env::var_os("BC_XIAOMI_EVENTS")
            .map(std::path::PathBuf::from)
            .or_else(|| {
                std::env::home_dir().map(|p| p.join(".config/blankclean/xiaomi-events.json"))
            });
        if config.is_none_or(|path| !path.is_file()) {
            *slot = None;
            return Ok(json!({"state":"off"}));
        }
        if slot
            .as_ref()
            .is_none_or(|s| req["did"] != s.did || req["region"] != s.region || s.maps != maps)
        {
            *slot = Some(Stream::open(self, req, maps)?);
        }
        let stream = slot.as_mut().ok_or(FAILED)?;
        let op = if bit { "bit" } else { "poll" };
        let reply = writeln!(stream.input, "{op}")
            .ok()
            .and_then(|_| stream.replies.recv_timeout(Duration::from_secs(12)).ok());
        if !matches!(
            reply.as_ref().and_then(|r| r["state"].as_str()),
            Some("online" | "connecting")
        ) {
            *slot = None;
        }
        lock(&self.gate)?.allow()?;
        reply.ok_or_else(|| FAILED.to_owned())
    }
}
