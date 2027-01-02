// Turns journal events into current state, session totals and chat announcements
export const state = { system: null, station: null, ship: null, shipName: null, jumpRange: null, rebuy: null, build: null, rank: {}, progress: {} };

const fresh = () => ({ jumps: 0, ly: 0, bounties: 0, bonds: 0, samples: 0, deaths: 0, discoveries: [] });
export const session = fresh();

const counted = new Set();   // journal events already added to the totals
const bodies = new Set();    // notable bodies already reported
export function resetSession() { Object.assign(session, fresh()); bodies.clear(); }

// The PC agent re-sends the journal when it restarts, so only count each event once
function isNew(e) {
  const key = JSON.stringify(e);
  if (counted.has(key)) return false;
  counted.add(key);
  return true;
}

export function handle(e) {
  switch (e.event) {
    case 'LoadGame':
    case 'Loadout': {
      const ship = e.Ship_Localised || e.Ship;
      // Build links need the whole Loadout, with the game's own ship name (e.g. krait_mkii)
      const { ShipSymbol, Ship_Localised, ...raw } = e;
      const symbol = ShipSymbol || e.Ship;
      if (e.event === 'Loadout' && e.Modules) state.build = { ...raw, Ship: symbol };
      else if (state.build && symbol && (symbol.toLowerCase() !== state.build.Ship.toLowerCase()
        || (e.ShipID !== undefined && e.ShipID !== state.build.ShipID))) state.build = null;   // changed ship
      if (ship) {
        if (ship !== state.ship) { state.jumpRange = null; state.rebuy = null; }
        state.ship = ship;
      }
      state.shipName = e.ShipName || null;
      if (e.MaxJumpRange) state.jumpRange = e.MaxJumpRange;
      if (e.Rebuy) state.rebuy = e.Rebuy;
      return null;
    }
    case 'Location':
      state.system = e.StarSystem;
      state.station = e.Docked ? e.StationName : null;
      return null;
    case 'FSDJump':
    case 'CarrierJump':
      state.system = e.StarSystem;
      state.station = null;
      if (e.event === 'FSDJump' && isNew(e)) { session.jumps++; session.ly += e.JumpDist || 0; }
      return { type: 'jump', text: `Arrived in ${e.StarSystem}${e.Population ? '' : ' (uninhabited)'}` };
    case 'Docked':
      state.station = e.StationName;
      return { type: 'dock', text: `Docked at ${e.StationName}` };
    case 'Undocked':
      state.station = null;
      return null;
    case 'Rank':
    case 'Progress': {
      const { event, timestamp, ...values } = e;
      Object.assign(state[event === 'Rank' ? 'rank' : 'progress'], values);
      return null;
    }
    case 'Promotion': {
      const { event, timestamp, ...values } = e;
      Object.assign(state.rank, values);
      for (const key of Object.keys(values)) state.progress[key] = 0;
      return null;
    }
    case 'Bounty':
      if (isNew(e)) session.bounties += e.TotalReward ?? e.Reward ?? 0;
      return null;
    case 'FactionKillBond':
      if (isNew(e)) session.bonds += e.Reward || 0;
      return null;
    case 'Died':
      if (isNew(e)) session.deaths++;
      return null;
    case 'Scan': {
      const notable = /earthlike|water world|ammonia world/i.test(e.PlanetClass || '');
      if (!notable || e.ScanType === 'NavBeaconDetail' || bodies.has(e.BodyName)) return null;
      bodies.add(e.BodyName);
      session.discoveries.push(`${e.PlanetClass}: ${e.BodyName}`);
      return { type: 'discovery', text: `${e.PlanetClass}: ${e.BodyName}${e.WasDiscovered === false ? ' - undiscovered!' : ''}` };
    }
    case 'ScanOrganic':
      if (e.ScanType !== 'Analyse') return null;
      if (isNew(e)) session.samples++;
      return { type: 'discovery', text: `Sample complete: ${e.Species_Localised || e.Species}` };
    default:
      return null;
  }
}
