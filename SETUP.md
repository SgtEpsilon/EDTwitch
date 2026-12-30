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

## 4. Command website (GitHub Pages)
1. Push this whole folder to a GitHub repository. `.gitignore` keeps `.env`, `token.json` and `commands.json` out of it. Never commit a filled-in `config.json`.
2. In the repository: Settings > Pages > Source: **Deploy from a branch**, branch `main`, folder `/docs`.
3. Put the address GitHub gives you in `SITE_URL` in `.env`. `!commands` will now link to it.

**Updating the list, automatic:** create a fine-grained token at https://github.com/settings/personal-access-tokens limited to this one repository, with **Contents: Read and write**. Set `GITHUB_REPO=yourname/reponame` and `GITHUB_TOKEN` in `.env`. About 30 seconds after `!addcom`, `!editcom`, `!alias` or `!delcom`, the bot commits the new list. Pull before you next push your own changes.

**Updating the list, by hand:** `npm run site`, then commit and push `docs/commands.json`.

Custom command replies are shown publicly on the website (moderator-only ones are not), so don't put anything private in them.

## Commands
The full list is on your website. `!help <command>` explains one in chat.

### Custom commands
- `!addcom !discord Join us: https://discord.gg/yourcode`
- `!addcom !hug {user} hugs {target}`
- `!addcom !fail -cd=30 Ship lost {count} times`
- `!editcom !discord -mod` (change who can use it, the cooldown or the text)
- `!alias !dc !discord`, `!delcom !discord`

Placeholders: `{user}` `{target}` `{channel}` `{count}` `{system}` `{station}` `{ship}` `{uptime}` `{random:a|b|c}` `{roll:20}`

`{system}` and `{station}` are masked while the location is hidden.

## Adding a built-in command
Add an entry to `BUILTINS` in `bot/commands.js`, then restart the bot. The website picks it up.
