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

const num = n => Math.round(n).toLocaleString('en-GB');

export async function bodies(name) {
  const s = await edsm('api-system-v1/bodies', { systemName: name });
  const list = s?.bodies || [];
  if (!list.length) return `No body data for ${name}.`;
  const stars = list.filter(b => b.type === 'Star').length;
  const planets = list.filter(b => b.type === 'Planet');
  return `${s.name}: ${stars} star(s), ${planets.length} planet(s)/moon(s), ${planets.filter(b => b.isLandable).length} landable (as known to EDSM)`;
}

export async function value(name) {
  const s = await edsm('api-system-v1/estimated-value', { systemName: name });
  if (!s?.name) return `No value data for ${name}.`;
  const top = [...(s.valuableBodies || [])].sort((a, b) => b.valueMax - a.valueMax).slice(0, 3);
  return `${s.name}: scan ${num(s.estimatedValue || 0)} cr, mapped ${num(s.estimatedValueMapped || 0)} cr` +
    (top.length ? `. Best: ${top.map(b => `${b.bodyName} (${num(b.valueMax)} cr)`).join(', ')}` : '');
}

export async function traffic(name) {
  const s = await edsm('api-system-v1/traffic', { systemName: name });
  const t = s?.traffic;
  return t ? `${s.name} traffic (EDSM): ${num(t.day)} today, ${num(t.week)} this week, ${num(t.total)} total` : `No traffic data for ${name}.`;
}

export async function deaths(name) {
  const s = await edsm('api-system-v1/deaths', { systemName: name });
  const d = s?.deaths;
  return d ? `${s.name} deaths (EDSM): ${num(d.day)} today, ${num(d.week)} this week, ${num(d.total)} total` : `No death data for ${name}.`;
}

export async function distance(from, to) {
  const [a, b] = await Promise.all([from, to].map(n => edsm('api-v1/system', { systemName: n, showCoordinates: 1 })));
  if (!a?.coords) return `EDSM has no coordinates for ${from}.`;
  if (!b?.coords) return `EDSM has no coordinates for ${to}.`;
  const ly = Math.hypot(a.coords.x - b.coords.x, a.coords.y - b.coords.y, a.coords.z - b.coords.z);
  return `${a.name} to ${b.name}: ${ly.toLocaleString('en-GB', { maximumFractionDigits: 2 })} ly`;
}
