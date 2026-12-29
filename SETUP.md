# Setup

## 1. Twitch
1. Make a bot account (or just use your own).
2. At https://dev.twitch.tv/console register an application. OAuth Redirect URL: `http://localhost:3000`, client type: Confidential.
3. Copy the Client ID and generate a Client Secret.

## 2. Linux machine (Node.js 20 or newer)
1. Unzip, then `cd ed-twitch-bot/bot`
2. `npm install`
3. `cp .env.example .env` and fill it in.
4. `npm run auth` and log in as the bot account (a private browser window helps).
5. `npm start`
6. If the bot is a separate account, type `/mod botname` in your chat.

## 3. Gaming PC (use ONE of these, not both, or you get double announcements)

**EDMC plugin**
1. In EDMC: Settings > Plugins > Open (the plugins folder).
2. Copy `edmc-plugin/EDTwitchBot` into it.
3. Edit its `config.json`: the Linux machine's LAN IP and the same secret as the bot.
4. Restart EDMC.

**Or the standalone script**
1. Copy the `pc-agent` folder over, and `config.example.json` to `config.json`, then fill it in.
2. `node agent.js`

Keep port 8787 on your home network only. Do not forward it on your router.

## Commands
- Everyone: `!system [name]`, `!ship`, `!factions [name]`, `!stations [name]`, `!commands`
- You and mods: `!addcom !name text`, `!delcom !name`, `!hide`, `!show`
