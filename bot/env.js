// Loads .env (Node 20.12+) and builds the config
try { process.loadEnvFile(new URL('.env', import.meta.url)); }
catch (err) { if (err.code !== 'ENOENT') throw err; }

const need = key => {
  if (!process.env[key]) throw new Error(`Missing ${key} in .env`);
  return process.env[key];
};
const flag = (key, fallback) => process.env[key] ? process.env[key] === 'true' : fallback;

export default {
  clientId: need('TWITCH_CLIENT_ID'),
  clientSecret: need('TWITCH_CLIENT_SECRET'),
  channel: need('TWITCH_CHANNEL'),
  port: Number(process.env.PORT || 8787),
  agentSecret: need('AGENT_SECRET'),
  siteUrl: process.env.SITE_URL || '',
  github: {
    repo: process.env.GITHUB_REPO || '',
    token: process.env.GITHUB_TOKEN || '',
    branch: process.env.GITHUB_BRANCH || 'main'
  },
  announce: {
    jump: flag('ANNOUNCE_JUMP', true),
    dock: flag('ANNOUNCE_DOCK', false),
    discovery: flag('ANNOUNCE_DISCOVERY', true)
  },
  timer: {
    minutes: Number(process.env.TIMER_MINUTES || 20),
    minChatLines: Number(process.env.TIMER_MIN_CHAT_LINES || 5),
    messages: (process.env.TIMER_MESSAGES || '').split('|').map(s => s.trim()).filter(Boolean)
  }
};
