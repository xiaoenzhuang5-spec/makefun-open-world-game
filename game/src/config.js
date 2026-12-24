// Aurel Vale — world constants, palette, landmarks, towns and roads.
// The whole vale is hand-placed geography over seeded noise terrain:
// a western sea, a lighthouse coast, three towns, six named landmarks,
// and a road network that ties them together so every route is a choice.

export const WORLD = { w: 4800, h: 3600 };
export const TILE = 48;
export const DAY_LENGTH = 300; // seconds for a full day/night cycle

export const PALETTE = {
  ink: '#22303c', gold: '#f2c14e', goldDeep: '#c98f2d', parchment: '#f7ecd2',
  panel: 'rgba(24,34,44,0.82)', panelEdge: 'rgba(242,193,78,0.55)',
  heart: '#ef5d6a', stamina: '#7ed491', coin: '#ffd95e',
};

// Landmarks pull the player across the map; each is drawn as a tall,
// recognisable silhouette and named on the map once discovered.
export const LANDMARKS = [
  { id: 'lighthouse', name: 'Sunspire Lighthouse', kind: 'lighthouse', x: 545, y: 2010, r: 95 },
  { id: 'castle', name: 'Emberfall Castle', kind: 'castle', x: 3320, y: 1020, r: 170 },
  { id: 'mill', name: 'Windrose Mill', kind: 'mill', x: 1930, y: 2720, r: 95 },
  { id: 'tower', name: 'Stonewatch Tower', kind: 'tower', x: 1480, y: 780, r: 80 },
  { id: 'shrine', name: 'Frostpine Shrine', kind: 'shrine', x: 3980, y: 430, r: 100 },
  { id: 'eldertree', name: 'The Eldertree', kind: 'eldertree', x: 2620, y: 660, r: 120 },
  { id: 'market', name: 'Dune Market', kind: 'market', x: 4180, y: 2620, r: 150 },
  { id: 'port', name: 'Port Lumen Docks', kind: 'port', x: 690, y: 2560, r: 130 },
];

export const TOWNS = [
  { id: 'lumenport', name: 'Lumenport', x: 1080, y: 2340, r: 300, roof: ['#c65b4e', '#d97b5f', '#b84a52', '#e09a5a'] },
  { id: 'brindle', name: 'Brindle Town', x: 2380, y: 1930, r: 320, roof: ['#7a5aa8', '#5f7fb8', '#c65b8a', '#4e9a8a'] },
  { id: 'frosthaven', name: 'Frosthaven', x: 3680, y: 560, r: 240, roof: ['#5f7fb8', '#7a5aa8', '#4e7a9a', '#8a6ab8'] },
];

// Roads are polylines between places; the dotted quest route follows them
// loosely, and driving off-road is slower, so the network matters.
export const ROADS = [
  [[1080, 2340], [820, 2220], [640, 2100], [560, 2040]],                       // to the lighthouse
  [[1080, 2340], [1500, 2240], [1950, 2080], [2380, 1930]],                   // Lumenport -> Brindle
  [[2380, 1930], [2720, 1620], [3020, 1300], [3300, 1100]],                   // Brindle -> Castle
  [[2380, 1930], [2200, 2320], [1980, 2640], [1930, 2720]],                   // Brindle -> Mill
  [[1930, 2720], [2600, 2820], [3350, 2760], [4050, 2660], [4180, 2620]],     // Mill -> Dune Market
  [[2380, 1930], [2050, 1500], [1700, 1080], [1500, 820]],                    // Brindle -> Stonewatch
  [[3320, 1020], [3520, 800], [3680, 600], [3920, 470], [3980, 430]],         // Castle -> Shrine
  [[2380, 1930], [2500, 1400], [2580, 900], [2620, 700]],                     // Brindle -> Eldertree
  [[1080, 2340], [880, 2460], [720, 2540]],                                   // to the docks
  [[4180, 2620], [4050, 2000], [3800, 1400], [3450, 1120]],                   // Market -> Castle (desert road)
];

// The river runs from the northern snowfields to the western sea.
export const RIVER = [[3050, -40], [2880, 420], [2680, 820], [2420, 1180], [2150, 1560],
  [1850, 1900], [1500, 2240], [1120, 2620], [760, 2920], [420, 3180], [120, 3380]];

export const LAKE = { x: 1720, y: 1280, rx: 400, ry: 270 };

export const SPAWN = { x: 1030, y: 2380 };
export const BUGGY_HOME = { x: 918, y: 2422, angle: -2.72 };
