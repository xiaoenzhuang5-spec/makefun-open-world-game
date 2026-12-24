// The quest chain: six errands that walk (and drive) the player across
// the whole vale — coast, mill fields, castle, desert, snow shrine, home.

import { LANDMARKS, TOWNS } from './config.js';

const place = (id) => LANDMARKS.find((l) => l.id === id) || TOWNS.find((t) => t.id === id);

export const QUESTS = [
  {
    id: 'lantern', title: 'The Sun Lantern', reward: 40,
    text: 'Carry Mara\u2019s sun lantern to the Sunspire Lighthouse.',
    target: () => ({ ...place('lighthouse'), label: 'Sunspire Lighthouse' }),
  },
  {
    id: 'petals', title: 'Petals for the Mill', reward: 55, collect: 'petals', need: 5,
    text: 'Gather 5 glowing sunpetals in the mill fields.',
    thenText: 'Bring the sunpetals to Windrose Mill.',
    target: () => ({ ...place('mill'), label: 'Windrose Mill' }),
  },
  {
    id: 'castle', title: 'Road to Emberfall', reward: 80,
    text: 'Drive the castle road to Emberfall Castle. A buggy waits in every town.',
    target: () => ({ ...place('castle'), label: 'Emberfall Castle' }),
  },
  {
    id: 'seal', title: 'A Seal for the Dunes', reward: 90,
    text: 'Deliver the royal seal to the Dune Market, far across the sand.',
    target: () => ({ ...place('market'), label: 'Dune Market' }),
  },
  {
    id: 'shrine', title: 'The Frostpine Pilgrimage', reward: 110,
    text: 'Climb to the Frostpine Shrine and ring the winter bell.',
    target: () => ({ ...place('shrine'), label: 'Frostpine Shrine' }),
  },
  {
    id: 'home', title: 'Homecoming', reward: 150,
    text: 'Return to Lumenport plaza — the vale is yours now.',
    target: () => ({ ...place('lumenport'), label: 'Lumenport' }),
  },
];

export function makeQuestState() {
  return { index: 0, collected: 0, done: false, banner: null, bannerT: 0 };
}

export function currentQuest(state) {
  return state.done ? null : QUESTS[state.index];
}

// Where the gold route leads right now (petals first, then the mill).
export function questTarget(state, world) {
  const q = currentQuest(state);
  if (!q) return null;
  if (q.collect && state.collected < q.need) {
    let best = null, bestD = Infinity;
    for (const p of world.petals) {
      if (p.taken) continue;
      const d = (p.x - state.px) ** 2 + (p.y - state.py) ** 2;
      if (d < bestD) { bestD = d; best = p; }
    }
    if (best) return { x: best.x, y: best.y, label: `Sunpetal ${state.collected + 1} of ${q.need}`, r: 46 };
  }
  return q.target();
}

export function questText(state) {
  const q = currentQuest(state);
  if (!q) return 'Free roam — every road in Aurel Vale is open.';
  if (q.collect && state.collected >= q.need) return q.thenText;
  return q.text;
}
