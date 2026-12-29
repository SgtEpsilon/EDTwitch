import fs from 'node:fs';
import http from 'node:http';
import { RefreshingAuthProvider } from '@twurple/auth';
import { ApiClient } from '@twurple/api';
import { EventSubWsListener } from '@twurple/eventsub-ws';
import cfg from './env.js';
import * as lookup from './lookups.js';
import { state, handle } from './game.js';

const read = (f, fallback) => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : fallback;
const custom = read('commands.json', {});
const save = () => fs.writeFileSync('commands.json', JSON.stringify(custom, null, 2));

const auth = new RefreshingAuthProvider({ clientId: cfg.clientId, clientSecret: cfg.clientSecret });
auth.onRefresh((_id, t) => fs.writeFileSync('token.json', JSON.stringify(t, null, 2), { mode: 0o600 }));
const botId = await auth.addUserForToken(read('token.json'), ['chat']);
const api = new ApiClient({ authProvider: auth });
const channel = await api.users.getUserByName(cfg.channel);
if (!channel) throw new Error(`Channel ${cfg.channel} not found`);

const say = text => api.asUser(botId, ctx => ctx.chat.sendChatMessage(channel.id, text.slice(0, 500)))
  .catch(err => console.error('Send failed:', err.message));

let hidden = false;          // !hide stops location leaks (stream snipers)
let linesSinceTimer = 0;
const cooldown = new Map();

const where = () => hidden ? 'Location is hidden right now.'
  : !state.system ? 'No game data yet.'
  : `${state.system}${state.station ? `, docked at ${state.station}` : ''}`;

async function run(cmd, arg, isMod) {
  if (isMod && (cmd === '!hide' || cmd === '!show')) {
    hidden = cmd === '!hide';
    return `Location ${hidden ? 'hidden' : 'visible'}.`;
  }
  if (isMod && cmd === '!addcom') {
    const [name, ...words] = arg.split(' ');
    if (!name?.startsWith('!') || !words.length) return 'Usage: !addcom !name reply text';
    custom[name.toLowerCase()] = words.join(' '); save();
    return `Added ${name}`;
  }
  if (isMod && cmd === '!delcom') {
    delete custom[arg.toLowerCase()]; save();
    return `Removed ${arg}`;
  }
  if (cmd === '!ship') return state.ship ? `${state.ship}${state.shipName ? ` "${state.shipName}"` : ''}` : 'No ship data yet.';
  if (['!system', '!factions', '!stations'].includes(cmd)) {
    if (!arg && cmd === '!system') return where();
    const target = arg || (hidden ? null : state.system);
    if (!target) return `Usage: ${cmd} <system name>`;
    return lookup[cmd.slice(1)](target);
  }
  if (cmd === '!commands') return ['!system', '!ship', '!factions', '!stations', ...Object.keys(custom)].join(' ');
  return Object.hasOwn(custom, cmd) ? custom[cmd] : null;
}

const listener = new EventSubWsListener({ apiClient: api });
listener.onChannelChatMessage(channel.id, botId, async msg => {
  const text = msg.messageText.trim();
  if (!text.startsWith('!')) { linesSinceTimer++; return; }
  const [first, ...rest] = text.split(/\s+/);
  const cmd = first.toLowerCase();
  const isMod = msg.chatterId === channel.id || 'moderator' in msg.badges;
  if (!isMod) {
    if (Date.now() - (cooldown.get(cmd) || 0) < 10000) return;
    cooldown.set(cmd, Date.now());
  }
  try {
    const reply = await run(cmd, rest.join(' '), isMod);
    if (reply) await say(reply);
  } catch (err) {
    console.error(err.message);
    await say('That lookup failed, try again shortly.');
  }
});
listener.start();

// Timed messages, only if chat has been active
let next = 0;
if (cfg.timer?.messages?.length) setInterval(() => {
  if (linesSinceTimer < cfg.timer.minChatLines) return;
  linesSinceTimer = 0;
  say(cfg.timer.messages[next++ % cfg.timer.messages.length]);
}, cfg.timer.minutes * 60000);

// Receives journal events from the gaming PC
http.createServer((req, res) => {
  if (req.method !== 'POST' || req.headers['x-secret'] !== cfg.agentSecret) return res.writeHead(403).end();
  let body = '';
  req.on('data', d => { body += d; if (body.length > 2e6) req.destroy(); });
  req.on('end', () => {
    try {
      const { events, live } = JSON.parse(body);
      for (const e of events) {
        const out = handle(e);
        if (!out || !live || !cfg.announce[out.type]) continue;
        if (hidden && out.type !== 'discovery') continue;
        if (hidden && e.event === 'Scan') continue;
        say(out.text);
      }
      res.writeHead(204).end();
    } catch { res.writeHead(400).end(); }
  });
}).listen(cfg.port, () => console.log(`Bot running in #${cfg.channel}, journal port ${cfg.port}`));
