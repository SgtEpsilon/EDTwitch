import fs from 'node:fs';
import http from 'node:http';
import { RefreshingAuthProvider } from '@twurple/auth';
import { ApiClient } from '@twurple/api';
import { EventSubWsListener } from '@twurple/eventsub-ws';
import cfg from './env.js';
import * as lookup from './lookups.js';
import { state, session, handle, resetSession } from './game.js';
import { run } from './commands.js';
import { createStore } from './custom.js';
import { buildData, createPublisher } from './site.js';

const read = (f, fallback) => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : fallback;
const publish = createPublisher(() => buildData(custom, cfg.channel), cfg.github);
const custom = createStore('commands.json', () => publish());
publish();   // catch up with anything changed while the bot was off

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

async function uptime() {
  const stream = await api.streams.getStreamByUserId(channel.id);
  if (!stream) return 'offline';
  const mins = Math.floor((Date.now() - stream.startDate) / 60000);
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

// Everything a command is allowed to use
const context = (arg, user, isMod) => ({
  arg, user, isMod, state, session, hidden, lookup, custom, uptime, resetSession,
  channel: cfg.channel, siteUrl: cfg.siteUrl,
  setHidden: v => { hidden = v; },
  findUser: async login => (await api.users.getUserByName(login))?.displayName
});

const listener = new EventSubWsListener({ apiClient: api });
listener.onChannelChatMessage(channel.id, botId, async msg => {
  const text = msg.messageText.trim();
  if (!text.startsWith('!')) { linesSinceTimer++; return; }
  const [first, ...rest] = text.split(/\s+/);
  const cmd = first.toLowerCase();
  const isMod = msg.chatterId === channel.id || 'moderator' in msg.badges;
  try {
    const reply = await run(cmd, context(rest.join(' '), msg.chatterDisplayName, isMod));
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
