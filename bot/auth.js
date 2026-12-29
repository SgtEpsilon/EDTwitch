// One-time login. Run it, open the link, log in as the BOT account, paste the redirected URL back.
import fs from 'node:fs';
import readline from 'node:readline/promises';
import { exchangeCode } from '@twurple/auth';
import cfg from './env.js';

const redirect = 'http://localhost:3000';
console.log('\nOpen this:\n\nhttps://id.twitch.tv/oauth2/authorize?' + new URLSearchParams({
  client_id: cfg.clientId, redirect_uri: redirect, response_type: 'code',
  scope: 'user:read:chat user:write:chat', force_verify: 'true'
}));
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const answer = await rl.question('\nThe page will fail to load. Paste its full address here: ');
rl.close();
const code = new URL(answer.trim()).searchParams.get('code');
const token = await exchangeCode(cfg.clientId, cfg.clientSecret, code, redirect);
fs.writeFileSync('token.json', JSON.stringify(token, null, 2), { mode: 0o600 });
console.log('Saved token.json');
