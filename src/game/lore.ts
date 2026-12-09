export interface LoreEntry {
  id: string;
  code: string;
  title: string;
  author: string;
  timestamp: string;
  category: 'note' | 'cassette';
  locationHint: string;
  worldPosition: { x: number; z: number };
  transcript: string;
}

export const LORE_ENTRIES: LoreEntry[] = [
  {
    id: 'lore_01_turbine_shift',
    code: 'LOG-01 // CASSETTE',
    title: '01:23 Shift Handover',
    author: 'Sr. Eng. V. Morozov',
    timestamp: '26 APR 1986 · 01:18',
    category: 'cassette',
    locationHint: 'Main Turbine Hall',
    worldPosition: { x: -2.4, z: 3.6 },
    transcript:
      'Tape rolling. Turbine spin-down test is five minutes behind schedule. The rods are jamming at two meters, and something inside the lower condenser gallery keeps knocking on the steel bulkheads. Nobody is scheduled down there.',
  },
  {
    id: 'lore_02_workshop_welder',
    code: 'NOTE-02 // DOSSIER',
    title: 'Arc-Welding Emergency Doors',
    author: 'Foreman A. Savchenko',
    timestamp: '27 APR 1986 · 04:40',
    category: 'note',
    locationHint: 'Sector 4 Crafting Workshop',
    worldPosition: { x: -12.6, z: 16.5 },
    transcript:
      'If the big brute from Cooling Tower 3 follows you inside, shutting the steel door buys seconds—nothing more. Run four heavy arc welds across the latch seams. It will still hammer through, but four slams give you time to slip out the opposite bay.',
  },
  {
    id: 'lore_03_geiger_anom',
    code: 'LOG-03 // CASSETTE',
    title: 'Acoustic Lure Field Test',
    author: 'Dr. I. Melnyk (Pripyat Bio-Lab)',
    timestamp: '28 APR 1986 · 22:09',
    category: 'cassette',
    locationHint: 'SW Decontamination Bay',
    worldPosition: { x: -24.5, z: 19.2 },
    transcript:
      'Subjects are nearly blind in heavy ash storms, hunting primarily by thermal flare signatures and high-frequency radio pulses. We tossed a magnesium flare across the yard and all three turned away from the breaker box immediately.',
  },
  {
    id: 'lore_04_motor_pool',
    code: 'NOTE-04 // DOSSIER',
    title: 'KAMAZ-4310 Lead Shielding Spec',
    author: 'Capt. D. Bondarenko',
    timestamp: '29 APR 1986 · 09:15',
    category: 'note',
    locationHint: 'West Motor Pool Checkpoint',
    worldPosition: { x: -30.5, z: -2.4 },
    transcript:
      'Do not try to drive the KAMAZ out unarmored. Gamma spikes past the west gate will fry the starter relay in three hundred meters unless the cab has fresh lead plates, a clean diesel injector, and an EMP-shielded ignition core.',
  },
  {
    id: 'lore_05_helipad_beacon',
    code: 'LOG-05 // CASSETTE',
    title: 'Mi-8 Emergency Airlift Abort',
    author: 'Pilot Maj. S. Hrytsenko',
    timestamp: '30 APR 1986 · 17:52',
    category: 'cassette',
    locationHint: 'East Substation / Helipad Approach',
    worldPosition: { x: 26.2, z: -9.5 },
    transcript:
      'Mayday, Pripyat Tower—rotor hydraulic pressure zeroed out right after touchdown! The landing floodlights died when Breaker Two blew. Once all three substations come back online, expect thirty seconds of loud turbine spin-up. Hold the pad—they will hear us.',
  },
  {
    id: 'lore_06_metro_d4',
    code: 'NOTE-06 // DOSSIER',
    title: 'Classified Line D-4 Schematic',
    author: 'Directorate IX · Sealed Memo',
    timestamp: '01 MAY 1986 · 02:11',
    category: 'note',
    locationHint: 'North Reactor Tunnel D-4',
    worldPosition: { x: 3.4, z: -36.5 },
    transcript:
      'Beneath the north cooling canal lies armored evac spur D-4. The outer blast bulkhead was welded shut after the first containment breach. Only a thermite charge, an encrypted override key, and a rewound traction coil will clear the tunnel.',
  },
  {
    id: 'lore_07_substation_surge',
    code: 'LOG-07 // CASSETTE',
    title: 'Grid Cascade Warning',
    author: 'Tech. N. Lysenko',
    timestamp: '02 MAY 1986 · 14:33',
    category: 'cassette',
    locationHint: 'Central Control Bunker',
    worldPosition: { x: 16.5, z: 14.5 },
    transcript:
      'Warning to any liquidator resetting the yard breakers: throwing Breaker One wakes the pack in the ruins. Throwing Breaker Two triggers a twenty-second blackout surge through the floodlights—every creature in Sector 4 goes into a sprint frenzy. Take cover before you throw it!',
  },
  {
    id: 'lore_08_final_evac',
    code: 'LOG-08 // CASSETTE',
    title: 'Last Broadcast From Sector 4',
    author: 'Dr. O. Kravchuk',
    timestamp: '03 MAY 1986 · 05:01',
    category: 'cassette',
    locationHint: 'Northeast Reactor Yard',
    worldPosition: { x: 21.8, z: -26.4 },
    transcript:
      'If you found this tape, the evacuation bus never returned. We painted yellow arrows on the concrete walls and wired beacon flares over the workshop and vehicles so someone might still make it out. Trust your CRT radar—and never leave a door unlatched behind you.',
  },
];

export function getLoreEntryById(id: string): LoreEntry | undefined {
  return LORE_ENTRIES.find((entry) => entry.id === id);
}
