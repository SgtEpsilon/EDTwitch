// Every built-in command lives here. The website is generated from this list,
// so a new entry shows up in chat and on the site without any other changes.
import { fill, normalise } from './custom.js';
import { buildLink } from './builds.js';
import { MY_COMMANDS } from './mycommands.js';

const num = n => Math.round(n).toLocaleString('en-GB');
const HIDDEN = 'Location is hidden right now.';

const RANKS = {
  combat: ['Combat', 'Harmless,Mostly Harmless,Novice,Competent,Expert,Master,Dangerous,Deadly,Elite'],
  trade: ['Trade', 'Penniless,Mostly Penniless,Peddler,Dealer,Merchant,Broker,Entrepreneur,Tycoon,Elite'],
  explore: ['Explore', 'Aimless,Mostly Aimless,Scout,Surveyor,Trailblazer,Pathfinder,Ranger,Pioneer,Elite'],
  merc: ['Soldier', 'Defenceless,Mostly Defenceless,Rookie,Soldier,Gunslinger,Warrior,Gladiator,Deadeye,Elite'],
  exo: ['Exobiologist', 'Directionless,Mostly Directionless,Compiler,Collector,Cataloguer,Taxonomist,Ecologist,Geneticist,Elite']
};

function rankLine(state, label) {
  const [key, list] = RANKS[label];
  const i = state.rank[key];
  if (i === undefined) return null;
  const names = list.split(',');
  const name = names[i] ?? `Elite ${['I', 'II', 'III', 'IV', 'V'][i - 9] ?? ''}`.trim();
  const pct = state.progress[key];
  return `${label[0].toUpperCase()}${label.slice(1)}: ${name}${pct !== undefined && i < 13 ? ` (${pct}%)` : ''}`;
}

const where = c => c.hidden ? HIDDEN
  : !c.state.system ? 'No game data yet.'
  : `${c.state.system}${c.state.station ? `, docked at ${c.state.station}` : ''}`;

// Commands that take a system name and default to the current one
const lookupCommand = (name, about) => ({
  name, usage: `${name} [system]`, about, group: 'Galaxy',
  run: c => {
    const target = c.arg || (c.hidden ? null : c.state.system);
    return target ? c.lookup[name.slice(1)](target) : `Usage: ${name} <system name>`;
  }
});

const fromHere = (c, to) => c.hidden ? HIDDEN : !c.state.system ? 'No game data yet.' : c.lookup.distance(c.state.system, to);

export const BUILTINS = [
  { name: '!system', usage: '!system [system]', about: 'Current location, or details about a system', group: 'Galaxy',
    run: c => c.arg ? c.lookup.system(c.arg) : where(c) },
  lookupCommand('!factions', 'Factions and influence in a system'),
  lookupCommand('!stations', 'Nearest stations in a system'),
  lookupCommand('!bodies', 'Stars, planets and landable bodies'),
  lookupCommand('!value', 'Estimated exploration value'),
  lookupCommand('!traffic', 'How busy a system is'),
  lookupCommand('!deaths', 'Commander deaths in a system'),
  { name: '!distance', aliases: ['!dist'], usage: '!distance system [, other system]', group: 'Galaxy',
    about: 'Distance from here, or between two systems (separate with a comma)',
    run: c => {
      const [a, b] = c.arg.split(',').map(s => s.trim());
      if (!a) return 'Usage: !distance <system> or !distance <system>, <system>';
      return b ? c.lookup.distance(a, b) : fromHere(c, a);
    } },
  { name: '!sol', about: 'Distance from here to Sol', group: 'Galaxy', run: c => fromHere(c, 'Sol') },
  { name: '!colonia', about: 'Distance from here to Colonia', group: 'Galaxy', run: c => fromHere(c, 'Colonia') },

  { name: '!ship', usage: '!ship [coriolis]', about: 'The ship being flown, with a link to its build (EDSY or Coriolis)', group: 'Commander',
    run: async c => {
      if (!c.state.ship) return 'No ship data yet.';
      const ship = `${c.state.ship}${c.state.shipName ? ` "${c.state.shipName}"` : ''}`;
      if (!c.state.build) return ship;
      const site = c.arg.toLowerCase() === 'coriolis' ? 'Coriolis' : 'EDSY';
      const link = await buildLink(c.state.build, site);
      return link ? `${ship} - ${site}: ${link}` : `${ship} (build link unavailable, try again shortly)`;
    } },
  { name: '!jumprange', aliases: ['!range'], about: 'Maximum jump range of this ship', group: 'Commander',
    run: c => c.state.jumpRange ? `Max jump range: ${c.state.jumpRange.toFixed(2)} ly` : 'No jump range data yet.' },
  { name: '!rebuy', about: 'Rebuy cost of this ship', group: 'Commander',
    run: c => c.state.rebuy ? `Rebuy: ${num(c.state.rebuy)} cr` : 'No rebuy data yet.' },
  { name: '!station', about: 'Where the commander is docked', group: 'Commander',
    run: c => c.hidden ? HIDDEN : c.state.station ? `Docked at ${c.state.station}` : 'Not docked.' },
  { name: '!rank', usage: '!rank [combat|trade|explore|merc|exo]', about: 'Pilot ranks and progress', group: 'Commander',
    run: c => {
      const wanted = Object.hasOwn(RANKS, c.arg.toLowerCase()) ? [c.arg.toLowerCase()] : ['combat', 'trade', 'explore'];
      return wanted.map(l => rankLine(c.state, l)).filter(Boolean).join(' | ') || 'No rank data yet.';
    } },

  { name: '!session', about: 'Totals for this session', group: 'Session',
    run: c => {
      const s = c.session;
      return [`jumps ${s.jumps} (${num(s.ly)} ly)`, `bounties ${num(s.bounties)} cr`, `bonds ${num(s.bonds)} cr`,
        `notable worlds ${s.discoveries.length}`, `bio samples ${s.samples}`, `deaths ${s.deaths}`].join(' | ');
    } },
  { name: '!jumps', about: 'Jumps made this session', group: 'Session',
    run: c => `${c.session.jumps} jumps, ${num(c.session.ly)} ly this session` },
  { name: '!bounties', about: 'Bounties and combat bonds this session', group: 'Session',
    run: c => `Bounties ${num(c.session.bounties)} cr, combat bonds ${num(c.session.bonds)} cr this session` },
  { name: '!discoveries', about: 'Notable worlds scanned this session', group: 'Session',
    run: c => {
      const list = c.session.discoveries;
      if (!list.length) return 'No notable worlds yet this session.';
      return c.hidden ? `${list.length} notable worlds this session.` : list.slice(-5).join(', ');
    } },

  { name: '!uptime', about: 'How long the stream has been live', group: 'Chat',
    run: async c => `Stream uptime: ${await c.uptime()}` },
  { name: '!gametime', aliases: ['!time'], about: 'Current in-game date and time', group: 'Chat',
    run: () => {
      const d = new Date();
      return `In-game time: ${d.getUTCFullYear() + 1286}-${d.toISOString().slice(5, 16).replace('T', ' ')} UTC`;
    } },
  { name: '!roll', usage: '!roll [sides]', about: 'Roll a dice (100 sides by default)', group: 'Chat',
    run: c => {
      const sides = Math.min(Math.max(parseInt(c.arg, 10) || 100, 2), 1000000);
      return `${c.user} rolled ${1 + Math.floor(Math.random() * sides)} (1-${sides})`;
    } },
  { name: '!commands', about: 'Link to this list', group: 'Chat',
    run: c => c.siteUrl ? `All commands: ${c.siteUrl}`
      : [...BUILTINS.filter(b => b.who !== 'mod').map(b => b.name),
         ...[...c.custom.all].filter(([, v]) => !v.aliasOf && v.level !== 'mod').map(([n]) => n)].join(' ') },
  { name: '!help', usage: '!help command', about: 'What a command does', group: 'Chat',
    run: c => {
      if (!c.arg) return 'Usage: !help <command>';
      const name = normalise(c.arg.split(/\s+/)[0]);
      const b = find(name);
      if (b) return `${b.usage || b.name}: ${b.about}`;
      return c.custom.resolve(name) ? `${name} is a custom command.` : `No command called ${name}.`;
    } },

  { name: '!so', who: 'mod', usage: '!so username', about: 'Shout out another streamer', group: 'Moderation',
    run: async c => {
      const login = c.arg.split(/\s+/)[0].replace(/^@/, '').toLowerCase();
      if (!/^\w{1,25}$/.test(login)) return 'Usage: !so <username>';
      const user = await c.findUser(login);
      return user ? `Go and follow ${user} at https://twitch.tv/${login} o7` : `No Twitch user called ${login}.`;
    } },
  { name: '!addcom', who: 'mod', usage: '!addcom !name [-mod] [-cd=30] reply', about: 'Add a custom command', group: 'Moderation',
    run: c => c.custom.set(c.arg, false, RESERVED) },
  { name: '!editcom', who: 'mod', usage: '!editcom !name [-mod|-everyone] [-cd=30] [reply]', about: 'Change a custom command', group: 'Moderation',
    run: c => c.custom.set(c.arg, true, RESERVED) },
  { name: '!delcom', who: 'mod', usage: '!delcom !name', about: 'Delete a custom command or alias', group: 'Moderation',
    run: c => c.custom.remove(c.arg) },
  { name: '!alias', who: 'mod', usage: '!alias !new !existing', about: 'Another name for a custom command', group: 'Moderation',
    run: c => c.custom.alias(c.arg, RESERVED) },
  { name: '!hide', who: 'mod', about: 'Hide the location (stops stream sniping)', group: 'Moderation',
    run: c => { c.setHidden(true); return 'Location hidden.'; } },
  { name: '!show', who: 'mod', about: 'Show the location again', group: 'Moderation',
    run: c => { c.setHidden(false); return 'Location visible.'; } },
  { name: '!resetsession', who: 'mod', about: 'Set session totals back to zero', group: 'Moderation',
    run: c => { c.resetSession(); return 'Session totals reset.'; } }
];

// Your own commands from mycommands.js
const taken = new Set(BUILTINS.flatMap(b => [b.name, ...(b.aliases || [])]));
for (const c of MY_COMMANDS) {
  for (const n of [c.name, ...(c.aliases || [])]) {
    if (!/^![a-z0-9_]+$/.test(n)) throw new Error(`mycommands.js: "${n}" must be ! then lower case letters, numbers or _`);
    if (taken.has(n)) throw new Error(`mycommands.js: ${n} is already a command`);
    taken.add(n);
  }
  BUILTINS.push({ about: 'No description', group: 'Extra', ...c });
}

const byName = new Map(BUILTINS.flatMap(b => [b.name, ...(b.aliases || [])].map(n => [n, b])));
export const RESERVED = new Set(byName.keys());
const find = name => byName.get(name);

const cooldowns = new Map();

// Returns the chat reply, or null to stay quiet
export async function run(cmd, ctx) {
  const builtin = find(cmd);
  const found = builtin ? null : ctx.custom.resolve(cmd);
  if (!builtin && !found) return null;
  const [key, entry] = builtin ? [builtin.name, builtin] : found;
  if ((builtin ? builtin.who : entry.level) === 'mod' && !ctx.isMod) return null;
  if (!ctx.isMod) {
    const wait = (entry.cooldown ?? 10) * 1000;
    if (Date.now() - (cooldowns.get(key) || 0) < wait) return null;
    cooldowns.set(key, Date.now());
  }
  if (builtin) return builtin.run(ctx);

  entry.count++;
  ctx.custom.save();
  return fill(entry.reply, {
    user: ctx.user,
    target: ctx.arg.split(/\s+/)[0].replace(/^@/, '') || ctx.user,
    channel: ctx.channel,
    count: entry.count,
    system: ctx.hidden ? 'a hidden location' : ctx.state.system || 'an unknown system',
    station: ctx.hidden ? 'a hidden station' : ctx.state.station || 'no station',
    ship: ctx.state.ship || 'an unknown ship',
    shipname: ctx.state.shipName || 'an unnamed ship',
    jumprange: ctx.state.jumpRange ? ctx.state.jumpRange.toFixed(2) : 'unknown',
    rebuy: ctx.state.rebuy ? num(ctx.state.rebuy) : 'unknown',
    jumps: ctx.session.jumps,
    ly: num(ctx.session.ly),
    bounties: num(ctx.session.bounties),
    bonds: num(ctx.session.bonds),
    deaths: ctx.session.deaths,
    uptime: ctx.uptime
  });
}
