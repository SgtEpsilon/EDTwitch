// Links to the current build on EDSY or Coriolis
import { gzipSync } from 'node:zlib';

const SITES = {
  EDSY: 'https://edsy.org/#/I=',
  Coriolis: 'https://coriolis.io/import?data='
};

// The same format EDMC uses: gzipped Loadout event, URL-safe base64
export function longLink(loadout, site) {
  const data = gzipSync(JSON.stringify(loadout)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '%3D');
  return SITES[site] + data;
}

const cache = new Map();

// A full build link is too long for a Twitch message, so it is shortened. Returns null if that fails.
export async function buildLink(loadout, site) {
  const long = longLink(loadout, site);
  if (cache.has(long)) return cache.get(long);
  try {
    const res = await fetch('https://tinyurl.com/api-create.php?' + new URLSearchParams({ url: long }),
      { signal: AbortSignal.timeout(8000) });
    const short = (await res.text()).trim();
    if (!res.ok || !/^https?:\/\/tinyurl\.com\/\S+$/.test(short)) throw new Error(`TinyURL ${res.status}`);
    cache.set(long, short);
    return short;
  } catch (err) {
    console.error('Could not shorten build link:', err.message);
    return null;
  }
}
