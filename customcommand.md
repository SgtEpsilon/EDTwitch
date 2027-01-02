# Writing your own commands

| | Chat command | Code command |
|---|---|---|
| Made in | Twitch chat (mods) | `bot/mycommands.js` |
| Good for | Text replies with live values | Logic, maths, web lookups |
| Restart needed | No | Yes: `pm2 restart edtwitch-bot` |

## Chat commands

Template:

    !addcom !NAME -cd=10 YOUR REPLY

- `-cd=10` is the cooldown in seconds (optional, 10 by default). Mods skip it.
- `-mod` makes it moderator only: `!addcom !NAME -mod YOUR REPLY`
- Change it with `!editcom`, remove it with `!delcom !NAME`, add another name with `!alias !new !NAME`.

### Placeholders

| Placeholder | Becomes |
|---|---|
| `{user}` | Who typed the command |
| `{target}` | The first word after the command (a leading @ is removed), or the user |
| `{channel}` | Your channel name |
| `{count}` | How many times this command has been used |
| `{uptime}` | How long the stream has been live |
| `{system}` | Current system (masked after `!hide`) |
| `{station}` | Docked station (masked after `!hide`) |
| `{ship}` | Ship type |
| `{shipname}` | Your name for the ship |
| `{jumprange}` | Max jump range in ly |
| `{rebuy}` | Rebuy cost in cr |
| `{jumps}` | Jumps this session |
| `{ly}` | Light years jumped this session |
| `{bounties}` | Bounties this session in cr |
| `{bonds}` | Combat bonds this session in cr |
| `{deaths}` | Deaths this session |
| `{random:a\|b\|c}` | One of the options, picked at random |
| `{roll:20}` | A number from 1 to 20 |

### Examples to paste into chat

    !addcom !lurk {user} slips into silent running. Enjoy the lurk o7
    !addcom !hug {user} hugs {target}
    !addcom !trip {jumps} jumps and {ly} ly so far in the {ship} "{shipname}"
    !addcom !8ball {user}: {random:Yes|No|Ask again later|The Thargoids say no}
    !addcom !rip -cd=30 Rebuy screens seen in chat: {count}. Next one costs {rebuy} cr

## Code commands

Paste this between the `[` and `]` in `bot/mycommands.js`, then edit it. Keep the comma after the closing `}` so you can add more below.

```js
  {
    name: '!example',               // lower case, starts with !
    aliases: ['!ex'],               // optional other names
    usage: '!example [word]',       // shown by !help and on the website
    about: 'What this command does',
    group: 'Extra',                 // website heading
    // who: 'mod',                  // remove the // for moderators only
    // cooldown: 30,                // seconds, 10 if left out
    run: c => {
      return `Hello ${c.arg || c.user}!`;   // the chat reply; null says nothing
    }
  },
```

Use backticks (`` ` ``) for replies that contain `${...}`. Replies are cut off at 500 characters.

### What `c` gives you

| Name | What it is |
|---|---|
| `c.user` | Who typed it |
| `c.arg` | Everything after the command (may be empty) |
| `c.isMod` | `true` for you and your mods |
| `c.channel` | Your channel name |
| `c.hidden` | `true` after `!hide` |
| `c.state.system`, `c.state.station` | Location, or `null` |
| `c.state.ship`, `c.state.shipName` | Ship type and name, or `null` |
| `c.state.jumpRange`, `c.state.rebuy` | Numbers, or `null` |
| `c.state.rank`, `c.state.progress` | Ranks, e.g. `c.state.rank.Combat` (0 is the lowest) |
| `c.session.jumps`, `.ly`, `.bounties`, `.bonds`, `.samples`, `.deaths` | Session totals |
| `c.session.discoveries` | List of notable worlds (names include the system) |
| `await c.uptime()` | Stream uptime |
| `await c.findUser('name')` | A Twitch display name, or nothing if there's no such user |
| `await c.lookup.system(name)` | EDSM summary. Also `factions`, `stations`, `bodies`, `value`, `traffic`, `deaths` |
| `await c.lookup.distance(from, to)` | Distance between two systems |

**Stream sniping:** if your command shows a location (system, station or discoveries), check `c.hidden` first.

### More examples

```js
  {
    name: '!total',
    about: 'Credits earned from combat this session',
    run: c => `${(c.session.bounties + c.session.bonds).toLocaleString('en-GB')} cr from combat this session`
  },
  {
    name: '!inara',
    usage: '!inara [commander]',
    about: 'Search Inara for a commander',
    run: c => `https://inara.cz/elite/cmdrs/?search=${encodeURIComponent(c.arg || c.channel)}`
  },
  {
    name: '!near',
    usage: '!near system',
    about: 'How far you are from a system',
    run: c => {
      if (c.hidden) return 'Location is hidden right now.';
      if (!c.arg || !c.state.system) return 'Usage: !near <system> (needs game data)';
      return c.lookup.distance(c.state.system, c.arg);
    }
  },
```

## If the bot won't start after an edit

Run `pm2 logs edtwitch-bot`. Usual causes are a missing comma or backtick, or a name that is already used. `node --check mycommands.js` (in the `bot` folder) finds typing mistakes.
