// Turns journal events into current state and chat announcements
export const state = { system: null, station: null, ship: null, shipName: null };

export function handle(e) {
  switch (e.event) {
    case 'LoadGame':
    case 'Loadout':
      if (e.Ship) state.ship = e.Ship_Localised || e.Ship;
      state.shipName = e.ShipName || null;
      return null;
    case 'Location':
      state.system = e.StarSystem;
      state.station = e.Docked ? e.StationName : null;
      return null;
    case 'FSDJump':
    case 'CarrierJump':
      state.system = e.StarSystem;
      state.station = null;
      return { type: 'jump', text: `Arrived in ${e.StarSystem}${e.Population ? '' : ' (uninhabited)'}` };
    case 'Docked':
      state.station = e.StationName;
      return { type: 'dock', text: `Docked at ${e.StationName}` };
    case 'Undocked':
      state.station = null;
      return null;
    case 'Scan': {
      const notable = /earthlike|water world|ammonia world/i.test(e.PlanetClass || '');
      if (!notable || e.ScanType === 'NavBeaconDetail') return null;
      return { type: 'discovery', text: `${e.PlanetClass}: ${e.BodyName}${e.WasDiscovered === false ? ' - undiscovered!' : ''}` };
    }
    case 'ScanOrganic':
      if (e.ScanType !== 'Analyse') return null;
      return { type: 'discovery', text: `Sample complete: ${e.Species_Localised || e.Species}` };
    default:
      return null;
  }
}
