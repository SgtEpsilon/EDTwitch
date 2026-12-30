// Runs on the gaming PC: watches the newest journal and forwards events to the bot
const fs = require('fs'), path = require('path'), os = require('os');
const cfg = require('./config.json');
const dir = cfg.journalDir || path.join(os.homedir(), 'Saved Games', 'Frontier Developments', 'Elite Dangerous');
const WANTED = new Set(['LoadGame','Loadout','Location','FSDJump','CarrierJump','Docked','Undocked','Scan','ScanOrganic',
  'Rank','Progress','Promotion','Bounty','FactionKillBond','Died']);

let file = null, offset = 0, first = true, busy = false;

async function tick() {
  const newest = fs.readdirSync(dir).filter(f => /^Journal\..*\.log$/.test(f))
    .map(f => path.join(dir, f)).sort((a, b) => fs.statSync(a).mtimeMs - fs.statSync(b).mtimeMs).pop();
  if (!newest) return;
  const start = newest === file ? offset : 0;
  const buf = fs.readFileSync(newest).subarray(start);
  const end = buf.lastIndexOf(10) + 1;           // whole lines only
  if (!end) return;
  const events = buf.subarray(0, end).toString('utf8').split('\n').filter(Boolean)
    .flatMap(l => { try { const e = JSON.parse(l); return WANTED.has(e.event) ? [e] : []; } catch { return []; } });
  for (let i = 0; i < events.length; i += 200) {   // batches, so a long session isn't rejected
    const res = await fetch(cfg.botUrl, {
      method: 'POST', headers: { 'x-secret': cfg.agentSecret },
      body: JSON.stringify({ events: events.slice(i, i + 200), live: !first })  // no announcements for old history
    });
    if (!res.ok) throw new Error(`Bot replied ${res.status}`);
  }
  file = newest; offset = start + end; first = false;
}

setInterval(async () => {
  if (busy) return;
  busy = true;
  try { await tick(); } catch (e) { console.error(e.message); }
  busy = false;
}, 2000);
console.log('Watching', dir);
