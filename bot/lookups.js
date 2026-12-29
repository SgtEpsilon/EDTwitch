// EDSM lookups
async function edsm(path, params) {
  const res = await fetch(`https://www.edsm.net/${path}?` + new URLSearchParams(params), { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`EDSM ${res.status}`);
  return res.json();
}

export async function system(name) {
  const s = await edsm('api-v1/system', { systemName: name, showInformation: 1, showPrimaryStar: 1 });
  if (!s?.name) return `EDSM has no system called ${name}.`;
  const i = s.information || {};
  return [s.name, s.primaryStar?.type, i.allegiance, i.government, i.economy,
    i.population ? `pop ${i.population.toLocaleString('en-GB')}` : 'no population listed',
    i.faction && `controlled by ${i.faction}`].filter(Boolean).join(' | ');
}

export async function factions(name) {
  const s = await edsm('api-system-v1/factions', { systemName: name });
  const list = (s?.factions || []).filter(f => f.influence > 0).sort((a, b) => b.influence - a.influence);
  if (!list.length) return `No faction data for ${name}.`;
  return `${s.name}: ` + list.map(f => `${f.name} ${(f.influence * 100).toFixed(1)}%`).join(', ');
}

export async function stations(name) {
  const s = await edsm('api-system-v1/stations', { systemName: name });
  const list = (s?.stations || []).filter(x => x.type !== 'Fleet Carrier')
    .sort((a, b) => a.distanceToArrival - b.distanceToArrival);
  if (!list.length) return `No stations listed for ${name}.`;
  return `${s.name}: ` + list.slice(0, 6).map(x => `${x.name} (${x.type}, ${Math.round(x.distanceToArrival)} ls)`).join(', ');
}
