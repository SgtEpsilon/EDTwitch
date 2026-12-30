// Builds docs/commands.json for the website and, if configured, pushes it to GitHub
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BUILTINS } from './commands.js';
import { createStore } from './custom.js';

const FILE = fileURLToPath(new URL('../docs/commands.json', import.meta.url));

export function buildData(store, channel) {
  const aliases = name => [...store.all].filter(([, v]) => v.aliasOf === name).map(([n]) => n);
  return {
    channel,
    commands: [
      ...BUILTINS.map(b => ({
        name: b.name, usage: b.usage || b.name, about: b.about, group: b.group,
        aliases: b.aliases || [], mod: b.who === 'mod'
      })),
      ...[...store.all].filter(([, v]) => !v.aliasOf).sort(([a], [b]) => a.localeCompare(b)).map(([name, v]) => ({
        name, usage: name, group: 'Custom', aliases: aliases(name), mod: v.level === 'mod',
        about: v.level === 'mod' ? 'Moderator command' : v.reply   // mod replies stay private
      }))
    ]
  };
}

async function push(json, { repo, token, branch }) {
  const url = `https://api.github.com/repos/${repo}/contents/docs/commands.json`;
  const headers = { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'edtwitch-bot' };
  const current = await fetch(`${url}?ref=${encodeURIComponent(branch)}`, { headers, signal: AbortSignal.timeout(10000) });
  if (!current.ok && current.status !== 404) throw new Error(`GitHub ${current.status}`);
  const old = current.ok ? await current.json() : null;
  const content = Buffer.from(json).toString('base64');
  if (old?.content?.replace(/\n/g, '') === content) return;
  const res = await fetch(url, {
    method: 'PUT', headers, signal: AbortSignal.timeout(10000),
    body: JSON.stringify({ message: 'Update command list', content, branch, sha: old?.sha })
  });
  if (!res.ok) throw new Error(`GitHub ${res.status}`);
  console.log('Website command list updated');
}

// Waits a little after a change, so several edits become one commit
export function createPublisher(getData, github, delay = 30000) {
  let timer, queue = Promise.resolve();
  return () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      queue = queue.then(async () => {
        const json = JSON.stringify(getData(), null, 2) + '\n';
        if (github.repo && github.token) return push(json, github);
        fs.mkdirSync(new URL('../docs/', import.meta.url), { recursive: true });
        fs.writeFileSync(FILE, json);
      }).catch(err => console.error('Website update failed:', err.message));
    }, delay);
  };
}

// `npm run site` writes the file once, for committing by hand
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { process.loadEnvFile(new URL('.env', import.meta.url)); }
  catch (err) { if (err.code !== 'ENOENT') throw err; }
  const store = createStore(fileURLToPath(new URL('commands.json', import.meta.url)));
  fs.writeFileSync(FILE, JSON.stringify(buildData(store, process.env.TWITCH_CHANNEL || ''), null, 2) + '\n');
  console.log('Wrote', FILE);
}
