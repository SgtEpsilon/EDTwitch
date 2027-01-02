"""EDTwitch plugin for EDMC: forwards journal events to the Twitch bot.

Set the bot address and secret in EDMC > File > Settings > EDTwitch Bot.
The main window shows an "EDTwitch:" line with the result of the last send.
"""
from __future__ import annotations

import json
import logging
import os
import queue
import threading
import time
import tkinter as tk
from typing import Any
from urllib.parse import urlsplit

import myNotebook as nb  # noqa: N813
import requests
from config import appname, config
from edmc_data import ship_name_map

PLUGIN_DIR = os.path.dirname(os.path.abspath(__file__))
DISPLAY_NAME = 'EDTwitch Bot'
VERSION = '1.2.0'
KEY_URL, KEY_SECRET = 'edtwitch_url', 'edtwitch_secret'
DEFAULT_PORT = 8787
STATUS_EVENT = '<<EDTwitchStatus>>'
PADX, PADY = 10, 4

WANTED = frozenset({'LoadGame', 'Loadout', 'Location', 'FSDJump', 'CarrierJump', 'Docked', 'Undocked', 'Scan',
                    'ScanOrganic', 'Rank', 'Progress', 'Promotion', 'Bounty', 'FactionKillBond', 'Died'})

logger = logging.getLogger(f'{appname}.{os.path.basename(PLUGIN_DIR)}')


class This:
    """Module globals."""

    def __init__(self) -> None:
        self.outbox: queue.Queue[tuple | None] = queue.Queue(maxsize=200)
        self.worker: threading.Thread | None = None
        self.ranks: dict[str, dict] = {}  # latest Rank / Progress, replayed in case the bot restarts
        self.loadout: dict | None = None  # latest full Loadout, for build links
        self.status = ''
        self.parent: tk.Misc | None = None
        self.value: tk.Label | None = None
        self.url_var: tk.StringVar | None = None
        self.secret_var: tk.StringVar | None = None


this = This()


# --- Settings ----------------------------------------------------------------
def _clean_url(raw: str | None) -> str:
    """Accepts "192.168.1.20", "192.168.1.20:8787" or a full http:// address."""
    url = (raw or '').strip().rstrip('/')
    if not url or 'LINUX-MACHINE-IP' in url:
        return ''
    if '://' not in url:
        url = f'http://{url}'
        try:
            if urlsplit(url).port is None:
                url = f'{url}:{DEFAULT_PORT}'
        except ValueError:
            pass  # reported when the send fails
    return url


def _old_config() -> dict:
    """config.json from version 1.0, used until the settings are saved in EDMC."""
    try:
        with open(os.path.join(PLUGIN_DIR, 'config.json'), encoding='utf-8-sig') as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except FileNotFoundError:
        return {}
    except (OSError, ValueError) as err:
        logger.warning('Ignoring config.json: %s', err)
        return {}


def _settings() -> tuple[str, str]:
    """(bot address, secret). Main thread only."""
    url = config.get_str(KEY_URL, default='') or ''
    secret = config.get_str(KEY_SECRET, default='') or ''
    if not url or not secret:
        old = _old_config()
        url = url or str(old.get('botUrl') or '')
        secret = secret or str(old.get('agentSecret') or '')
    return _clean_url(url), secret.strip()


# --- Status line -------------------------------------------------------------
def _set_status(text: str) -> None:
    """Safe from any thread."""
    this.status = text
    if this.parent is None or getattr(config, 'shutting_down', False):
        return
    try:
        this.parent.event_generate(STATUS_EVENT, when='tail')
    except (tk.TclError, RuntimeError):
        pass  # window is closing


def _show_status(_event: Any = None) -> None:
    if this.value is not None:
        this.value['text'] = this.status


def plugin_app(parent: tk.Frame) -> tuple[tk.Label, tk.Label]:
    this.parent = parent
    parent.bind_all(STATUS_EVENT, _show_status)
    label = tk.Label(parent, text='EDTwitch:')
    this.value = tk.Label(parent, text=this.status)
    return label, this.value


# --- Sending (worker thread) -------------------------------------------------
def _post(url: str, secret: str, events: list, live: bool) -> tuple[bool, str]:
    """(worked, short description)"""
    try:
        r = requests.post(url, data=json.dumps({'events': events, 'live': live}),
                          headers={'x-secret': secret.encode('utf-8')}, timeout=5, allow_redirects=False)
    except requests.RequestException as err:
        logger.warning('Could not reach the bot at %s: %s', url, err)
        return False, "can't reach bot"
    if r.status_code == 204:
        return True, f'connected {time.strftime("%H:%M")}'
    logger.warning('Bot at %s answered %s', url, r.status_code)
    return False, 'wrong secret' if r.status_code == 403 else f'bot error {r.status_code}'


def _run() -> None:
    while True:
        job = this.outbox.get()
        if job is None:
            return
        try:
            _set_status(_post(*job)[1])
        except Exception:  # one bad send must not end the worker
            logger.exception('Unexpected error while sending')
            _set_status('error: see EDMC log')


def _send(events: list, live: bool) -> None:
    url, secret = _settings()
    if not url or not secret:
        _set_status('not set up: see Settings')
        return
    for i in range(0, len(events), 200):  # batches, so a long session isn't rejected
        try:
            this.outbox.put_nowait((url, secret, events[i:i + 200], live))
        except queue.Full:
            logger.warning('Queue full, events dropped')


# --- Events ------------------------------------------------------------------
def _prepare(entry: dict) -> dict:
    """Copies an event, gives ships their readable names and remembers ranks."""
    event = dict(entry)
    name = event.get('event')
    if event.get('Ship'):
        event.setdefault('ShipSymbol', event['Ship'])  # build sites need the game's own name
        event['Ship'] = event.get('Ship_Localised') or ship_name_map.get(str(event['Ship']).lower(), event['Ship'])
    if name == 'Loadout' and event.get('Modules'):
        this.loadout = event
    if name in ('Rank', 'Progress'):
        this.ranks[name] = event
    elif name == 'Promotion':
        for key, value in event.items():
            if key in ('event', 'timestamp'):
                continue
            for kind, new in (('Rank', value), ('Progress', 0)):
                if kind in this.ranks:
                    this.ranks[kind] = {**this.ranks[kind], key: new}
    return event


def _sync() -> None:
    """Send everything useful from the current journal, without announcing any of it."""
    try:
        from monitor import monitor
        path = monitor.logfile
        if not path:
            return
        events = []
        with open(path, encoding='utf-8', errors='replace') as f:
            for line in f:
                try:
                    entry = json.loads(line)
                except ValueError:
                    continue  # half-written last line
                if isinstance(entry, dict) and entry.get('event') in WANTED:
                    events.append(_prepare(entry))
        if events:
            _send(events, False)
    except Exception:
        logger.exception('Could not read the current journal')


def plugin_start3(plugin_dir: str) -> str:
    this.status = 'waiting for the game' if all(_settings()) else 'not set up: see Settings'
    this.worker = threading.Thread(target=_run, name='EDTwitch worker', daemon=True)
    this.worker.start()
    return DISPLAY_NAME


def plugin_stop() -> None:
    try:
        while True:
            this.outbox.get_nowait()  # don't hold EDMC open for unsent events
    except queue.Empty:
        pass
    this.outbox.put_nowait(None)
    if this.worker is not None:
        this.worker.join(timeout=6)


def journal_entry(cmdr: str, is_beta: bool, system: str, station: str, entry: dict, state: dict) -> None:
    if is_beta:
        return
    name = entry.get('event')
    if name == 'StartUp':  # EDMC was started after the game
        _sync()
        return
    if name not in WANTED:
        return
    # Quietly resync first, so a restarted bot catches up
    snapshot = list(this.ranks.values())
    if system:
        snapshot.append({'event': 'Location', 'StarSystem': system,
                         'Docked': bool(station), 'StationName': station})
    if state.get('ShipType'):
        snapshot.append(_prepare({'event': 'Loadout', 'Ship': state['ShipType'], 'ShipName': state.get('ShipName'),
                                  'MaxJumpRange': state.get('MaxJumpRange'), 'Rebuy': state.get('Rebuy')}))
        if this.loadout and str(this.loadout['ShipSymbol']).lower() == str(state['ShipType']).lower():
            snapshot.append(this.loadout)
    if snapshot:
        _send(snapshot, False)
    _send([_prepare(entry)], True)


# --- Settings tab ------------------------------------------------------------
def plugin_prefs(parent: nb.Notebook, cmdr: str, is_beta: bool) -> nb.Frame:
    url, secret = _settings()
    this.url_var = tk.StringVar(value=url)
    this.secret_var = tk.StringVar(value=secret)
    result = tk.StringVar(value='')

    frame = nb.Frame(parent)
    frame.columnconfigure(1, weight=1)
    nb.Label(frame, text='Bot address (IP of the bot machine)').grid(row=0, column=0, padx=PADX, pady=PADY, sticky=tk.W)
    nb.EntryMenu(frame, textvariable=this.url_var, width=40).grid(row=0, column=1, padx=PADX, pady=PADY, sticky=tk.EW)
    nb.Label(frame, text='Secret (AGENT_SECRET in .env)').grid(row=1, column=0, padx=PADX, pady=PADY, sticky=tk.W)
    nb.EntryMenu(frame, textvariable=this.secret_var, width=40, show='*').grid(
        row=1, column=1, padx=PADX, pady=PADY, sticky=tk.EW)

    def test() -> None:
        url, secret = _clean_url(this.url_var.get()), this.secret_var.get().strip()
        if not url or not secret:
            result.set('Enter the address and secret first.')
            return
        result.set('Testing...')
        box: dict[str, tuple] = {}
        threading.Thread(target=lambda: box.update(r=_post(url, secret, [], False)), daemon=True).start()

        def poll() -> None:
            try:
                if 'r' not in box:
                    frame.after(150, poll)
                else:
                    result.set('Connected. Press OK to save.' if box['r'][0] else f'Failed: {box["r"][1]}')
            except tk.TclError:
                pass  # Settings was closed

        frame.after(150, poll)

    nb.Button(frame, text='Test connection', command=test).grid(row=2, column=0, padx=PADX, pady=8, sticky=tk.W)
    nb.Label(frame, textvariable=result).grid(row=2, column=1, padx=PADX, sticky=tk.W)
    return frame


def prefs_changed(cmdr: str, is_beta: bool) -> None:
    if this.url_var is None or this.secret_var is None:
        return
    config.set(KEY_URL, _clean_url(this.url_var.get()))
    config.set(KEY_SECRET, this.secret_var.get().strip())
    _set_status('saved' if all(_settings()) else 'not set up: see Settings')
    if not is_beta:
        _sync()
