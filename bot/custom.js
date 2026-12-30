// Custom commands, stored in commands.json
import fs from 'node:fs';

const NAME = /^![\p{L}\p{N}_]{1,30}$/u;
export const normalise = s => (s.startsWith('!') ? s : `!${s}`).toLowerCase();

export function createStore(file, onChange = () => {}) {
  const raw = file && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  // Older files stored just the reply text
  const all = new Map(Object.entries(raw).map(([name, v]) =>
    [name, typeof v === 'string' ? { reply: v, level: 'everyone', cooldown: null, count: 0 } : v]));

  const save = () => {
    if (!file) return;
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(Object.fromEntries(all), null, 2));
    fs.renameSync(`${file}.tmp`, file);
  };
  const changed = () => { save(); onChange(); };

  return {
    all,
    save,
    // Follows an alias to the command it points at
    resolve(name) {
      const entry = all.get(name);
      if (!entry?.aliasOf) return entry ? [name, entry] : null;
      const target = all.get(entry.aliasOf);
      return target ? [entry.aliasOf, target] : null;
    },
    // edit = false adds a new command, edit = true changes an existing one
    set(arg, edit, reserved) {
      const words = arg.split(/\s+/).filter(Boolean);
      const usage = `Usage: ${edit ? '!editcom' : '!addcom'} !name [-mod|-everyone] [-cd=30] reply text`;
      if (!words.length) return usage;
      const name = normalise(words.shift());
      const options = {};
      while (words.length) {
        const cd = /^-cd=(\d{1,4})$/.exec(words[0]);
        if (cd) options.cooldown = Number(cd[1]);
        else if (words[0] === '-mod') options.level = 'mod';
        else if (words[0] === '-everyone') options.level = 'everyone';
        else break;
        words.shift();
      }
      if (!NAME.test(name)) return 'Command names can only use letters, numbers and _';
      if (reserved.has(name)) return `${name} is a built-in command.`;
      const old = all.get(name);
      if (!edit && old) return `${name} already exists, use !editcom.`;
      if (edit && !old) return `${name} doesn't exist, use !addcom.`;
      if (old?.aliasOf) return `${name} is an alias of ${old.aliasOf}. Edit that one instead.`;
      if (words.length) options.reply = words.join(' ');
      if (!edit && !options.reply) return usage;
      if (edit && !Object.keys(options).length) return usage;
      all.set(name, { reply: '', level: 'everyone', cooldown: null, count: 0, ...old, ...options });
      changed();
      return `${edit ? 'Updated' : 'Added'} ${name}`;
    },
    alias(arg, reserved) {
      const [a, b] = arg.split(/\s+/);
      if (!a || !b) return 'Usage: !alias !new !existing';
      const name = normalise(a), found = this.resolve(normalise(b));
      if (!NAME.test(name)) return 'Command names can only use letters, numbers and _';
      if (reserved.has(name) || all.has(name)) return `${name} is already taken.`;
      if (!found) return `${normalise(b)} isn't a custom command.`;
      all.set(name, { aliasOf: found[0] });
      changed();
      return `${name} now runs ${found[0]}`;
    },
    remove(arg) {
      if (!arg.trim()) return 'Usage: !delcom !name';
      const name = normalise(arg.trim().split(/\s+/)[0]);
      if (!all.delete(name)) return `${name} isn't a custom command.`;
      for (const [other, v] of all) if (v.aliasOf === name) all.delete(other);
      changed();
      return `Removed ${name}`;
    }
  };
}

// {user} {target} {channel} {count} {system} {station} {ship} {uptime} {random:a|b|c} {roll:100}
export async function fill(text, vars) {
  const uptime = text.includes('{uptime}') ? await vars.uptime() : '';
  // A single pass, so whatever a viewer types is never expanded a second time
  return text.replace(/\{(\w+)(?::([^{}]*))?\}/g, (whole, key, arg) => {
    if (key === 'random' && arg) { const o = arg.split('|'); return o[Math.floor(Math.random() * o.length)]; }
    if (key === 'roll') return 1 + Math.floor(Math.random() * (Number(arg) || 100));
    if (key === 'uptime') return uptime;
    return ['user', 'target', 'channel', 'count', 'system', 'station', 'ship'].includes(key) ? vars[key] : whole;
  });
}
