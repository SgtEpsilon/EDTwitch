"""EDMC plugin: forwards journal events to the Twitch bot."""
import json
import logging
import os
import queue
import threading

import requests
from config import appname
from edmc_data import ship_name_map

logger = logging.getLogger(f"{appname}.{os.path.basename(os.path.dirname(__file__))}")

WANTED = {"LoadGame", "Loadout", "Location", "FSDJump", "CarrierJump",
          "Docked", "Undocked", "Scan", "ScanOrganic",
          "Rank", "Progress", "Promotion", "Bounty", "FactionKillBond", "Died"}

outbox = queue.Queue(maxsize=200)
cfg = {}


def ship_label(symbol):
    return ship_name_map.get((symbol or "").lower(), symbol)


def worker():
    while True:
        payload = outbox.get()
        if payload is None:
            return
        try:
            requests.post(cfg["botUrl"], data=json.dumps(payload),
                          headers={"x-secret": cfg["agentSecret"]}, timeout=5).raise_for_status()
        except Exception as err:  # bot offline: drop it rather than announce stale news later
            logger.warning("Could not reach bot: %s", err)


def send(events, live):
    try:
        outbox.put_nowait({"events": events, "live": live})
    except queue.Full:
        logger.warning("Queue full, event dropped")


def plugin_start3(plugin_dir):
    with open(os.path.join(plugin_dir, "config.json"), encoding="utf-8") as f:
        cfg.update(json.load(f))
    threading.Thread(target=worker, daemon=True).start()
    return "EDTwitchBot"


def plugin_stop():
    try:
        outbox.put_nowait(None)
    except queue.Full:
        pass


def journal_entry(cmdr, is_beta, system, station, entry, state):
    if is_beta:
        return
    # Quietly resync the bot first, so a restarted bot catches up
    snapshot = []
    if system:
        snapshot.append({"event": "Location", "StarSystem": system,
                         "Docked": bool(station), "StationName": station})
    if state.get("ShipType"):
        snapshot.append({"event": "Loadout", "Ship": ship_label(state["ShipType"]),
                         "ShipName": state.get("ShipName")})
    name = entry["event"]
    if name not in WANTED and name != "StartUp":
        return
    if snapshot:
        send(snapshot, False)
    if name in WANTED:
        event = dict(entry)
        if event.get("Ship"):
            event["Ship"] = event.get("Ship_Localised") or ship_label(event["Ship"])
        send([event], True)
