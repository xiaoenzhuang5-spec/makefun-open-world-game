// World generation: biomes from noise and geography, then everything
// placed on them — towns, lamps, trees, rocks, collectibles and colliders.

import { WORLD, LANDMARKS, TOWNS, ROADS, RIVER, LAKE, BUGGY_HOME } from './config.js';
import { makeRng, fbm, hash2, clamp, dist, distToPolyline } from './random.js';

export const BIOME_COLORS = {
  deep: '#1d5f86', water: '#2e86b8', shallow: '#57b6c9', foam: '#cdeef2',
  sand: '#ecd9a0', grass: '#79b657', meadow: '#8fc45e', forest: '#5d9c4e',
  hill: '#a8b45e', rock: '#9a958c', snow: '#eef4f8', desert: '#e8c37c',
  dune: '#dcb26a', plaza: '#d9c49a', field: '#cdb15e', fieldGreen: '#93b856',
};

// The biome under a world point. Geography first (sea, lake, river,
// snowfields, desert), then noise for forest, meadow and high ground.
export function biomeAt(x, y) {
  const coast = 400 + fbm(3.1, y * 0.0009, 41, 3) * 300;
  if (x < coast - 90) return 'deep';
  if (x < coast - 25) return 'water';
  if (x < coast + 42) return 'sand';
  const lakeD = ((x - LAKE.x) / LAKE.rx) ** 2 + ((y - LAKE.y) / LAKE.ry) ** 2;
  if (lakeD < 0.72) return 'water';
  if (lakeD < 1) return 'shallow';
  if (lakeD < 1.18) return 'sand';
  const riverD = distToPolyline(x, y, RIVER);
  if (riverD < 33) return 'water';
  if (riverD < 50) return 'sand';
  const h = fbm(x * 0.00042, y * 0.00042, 7, 4);
  const m = fbm(x * 0.0006 + 9, y * 0.0006, 23, 4);
  const snowLine = 520 + fbm(x * 0.0008, 5.5, 53, 3) * 520 + (fbm(x * 0.004, 2.2, 59, 2) - 0.5) * 220;
  if (y < snowLine - 140) return h > 0.68 ? 'rock' : 'snow';
  if (y < snowLine) return h > 0.66 ? 'rock' : (m > 0.45 ? 'forest' : 'meadow');
  const desertEdge = 3380 + fbm(8.8, y * 0.0007, 67, 3) * 760 + (fbm(4.4, y * 0.004, 71, 2) - 0.5) * 300;
  if (x > desertEdge && y > 1580) return hash2(x >> 6, y >> 6, 3) > 0.5 ? 'desert' : 'dune';
  if (h > 0.74) return 'rock';
  if (h > 0.66) return 'hill';
  if (m > 0.58) return 'forest';
  if (m > 0.44) return 'meadow';
  return 'grass';
}

export const isWater = (kind) => kind === 'deep' || kind === 'water' || kind === 'shallow';
export const roadDistance = (x, y) => Math.min(...ROADS.map((r) => distToPolyline(x, y, r)));

function nearPlace(x, y, pad) {
  for (const t of TOWNS) if (dist(x, y, t.x, t.y) < t.r * 0.72 + pad) return true;
  for (const l of LANDMARKS) if (dist(x, y, l.x, l.y) < l.r + pad) return true;
  return false;
}

// Houses ring each town plaza; farmhouses and cabins fill the gaps.
function placeBuildings(rng) {
  const buildings = [];
  const walls = ['#f3e2c2', '#eed9b8', '#f7ecd2', '#e8d3ae', '#f0dfc8'];
  for (const town of TOWNS) {
    const count = town.id === 'frosthaven' ? 9 : 13;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rng() * 0.35;
      const rad = 150 + (i % 2) * 95 + rng() * 55;
      const x = town.x + Math.cos(a) * rad * 1.18;
      const y = town.y + Math.sin(a) * rad * 0.82;
      if (roadDistance(x, y) < 78 || isWater(biomeAt(x, y))) continue;
      if (buildings.some((b) => dist(x, y, b.x, b.y) < 105)) continue;
      buildings.push({
        x, y, w: 74 + rng() * 34, h: 62 + rng() * 26,
        roof: town.roof[(rng() * town.roof.length) | 0],
        wall: walls[(rng() * walls.length) | 0],
        seed: rng() * 100, town: town.id,
      });
    }
  }
  // Lone farmhouses by the mill fields and a cabin in the pines.
  buildings.push(
    { x: 1720, y: 2560, w: 86, h: 68, roof: '#b84a52', wall: '#f3e2c2', seed: 5, town: 'farm' },
    { x: 2180, y: 2900, w: 80, h: 64, roof: '#c98f2d', wall: '#eed9b8', seed: 9, town: 'farm' },
    { x: 1620, y: 1020, w: 72, h: 60, roof: '#6a4a3a', wall: '#e8d3ae', seed: 13, town: 'cabin' },
    { x: 3050, y: 2250, w: 78, h: 62, roof: '#7a5aa8', wall: '#f7ecd2', seed: 17, town: 'farm' },
  );
  return buildings;
}

// Lamps line the roads and plazas; they light the vale after dark.
function placeLamps() {
  const lamps = [];
  for (const road of ROADS) {
    for (let i = 0; i < road.length - 1; i++) {
      const [ax, ay] = road[i], [bx, by] = road[i + 1];
      const len = dist(ax, ay, bx, by);
      for (let d = 190; d < len; d += 380) {
        const t = d / len, side = ((d / 380) | 0) % 2 ? 1 : -1;
        const nx = -(by - ay) / len * side, ny = (bx - ax) / len * side;
        lamps.push({ x: ax + (bx - ax) * t + nx * 52, y: ay + (by - ay) * t + ny * 52 });
      }
    }
  }
  for (const town of TOWNS) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.4;
      lamps.push({ x: town.x + Math.cos(a) * 118, y: town.y + Math.sin(a) * 88 });
    }
  }
  return lamps.filter((l) => !isWater(biomeAt(l.x, l.y)));
}

// Trees, rocks and plants, chosen by biome and kept off roads and plazas.
function scatterDecor(rng) {
  const decor = [];
  const kinds = {
    forest: ['pine', 'pine', 'oak', 'bush', 'rock'],
    meadow: ['oak', 'flowers', 'bush', 'flowers'],
    grass: ['oak', 'bush', 'flowers', 'rock'],
    hill: ['pine', 'rock', 'rock', 'bush'],
    rock: ['rock', 'pine', 'crystal'],
    snow: ['pine', 'pine', 'rock', 'crystal'],
    desert: ['cactus', 'rock', 'bush'],
    dune: ['cactus', 'rock'],
    sand: ['palm', 'rock', 'bush'],
  };
  for (let i = 0; i < 5200 && decor.length < 1650; i++) {
    const x = 120 + rng() * (WORLD.w - 240);
    const y = 90 + rng() * (WORLD.h - 180);
    const biome = biomeAt(x, y);
    const options = kinds[biome];
    if (!options) continue;
    if (roadDistance(x, y) < 58 || nearPlace(x, y, 26)) continue;
    if (decor.some((d) => Math.abs(d.x - x) < 30 && Math.abs(d.y - y) < 30)) continue;
    const kind = options[(rng() * options.length) | 0];
    decor.push({ kind, x, y, s: 0.8 + rng() * 0.55, seed: rng() * 100, biome });
  }
  // A welcoming grove around the spawn plaza and the lighthouse path.
  for (let i = 0; i < 26; i++) {
    const a = rng() * Math.PI * 2, rad = 330 + rng() * 260;
    const x = 1080 + Math.cos(a) * rad, y = 2340 + Math.sin(a) * rad * 0.8;
    if (!isWater(biomeAt(x, y)) && roadDistance(x, y) > 60) {
      decor.push({ kind: i % 3 ? 'oak' : 'pine', x, y, s: 0.95 + rng() * 0.4, seed: rng() * 100, biome: 'grass' });
    }
  }
  return decor;
}

function scatterCollectibles(rng) {
  const coins = [], apples = [], gems = [], petals = [];
  for (const road of ROADS) {
    for (let i = 0; i < road.length - 1; i++) {
      const [ax, ay] = road[i], [bx, by] = road[i + 1];
      const len = dist(ax, ay, bx, by);
      for (let d = 260; d < len; d += 520) {
        const t = d / len;
        coins.push({ x: ax + (bx - ax) * t + (rng() - 0.5) * 70, y: ay + (by - ay) * t + (rng() - 0.5) * 70, taken: false });
      }
    }
  }
  for (let i = 0; i < 34; i++) {
    const x = 500 + rng() * 4100, y = 200 + rng() * 3200;
    if (!isWater(biomeAt(x, y))) coins.push({ x, y, taken: false });
  }
  for (const town of TOWNS) {
    for (let i = 0; i < 4; i++) {
      apples.push({ x: town.x + (rng() - 0.5) * 420, y: town.y + (rng() - 0.5) * 320, taken: false });
    }
  }
  for (let i = 0; i < 10; i++) {
    const x = 900 + rng() * 3600, y = 120 + rng() * 700;
    if (biomeAt(x, y) === 'snow' || biomeAt(x, y) === 'rock') gems.push({ x, y, taken: false });
  }
  // Sunpetals glow in the mill fields for the second quest.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    petals.push({ x: 1930 + Math.cos(a) * (230 + (i % 3) * 90), y: 2720 + Math.sin(a) * (180 + (i % 2) * 80), taken: false });
  }
  return { coins, apples, gems, petals };
}

export function generateWorld(seed = 20261224) {
  const rng = makeRng(seed);
  const buildings = placeBuildings(rng);
  const decor = scatterDecor(rng);
  const lamps = placeLamps();
  const { coins, apples, gems, petals } = scatterCollectibles(rng);

  const colliders = [];
  for (const b of buildings) colliders.push({ x: b.x, y: b.y, r: Math.max(b.w, b.h) * 0.44 });
  for (const d of decor) {
    if (d.kind === 'oak' || d.kind === 'pine' || d.kind === 'palm') colliders.push({ x: d.x, y: d.y, r: 15 * d.s });
    if (d.kind === 'rock') colliders.push({ x: d.x, y: d.y, r: 20 * d.s });
    if (d.kind === 'cactus') colliders.push({ x: d.x, y: d.y, r: 13 * d.s });
  }
  for (const l of LANDMARKS) {
    if (l.kind !== 'market' && l.kind !== 'port') colliders.push({ x: l.x, y: l.y, r: l.kind === 'castle' ? 118 : 46 });
  }

  const vehicles = [
    { name: 'Sunbuggy', x: BUGGY_HOME.x, y: BUGGY_HOME.y, angle: BUGGY_HOME.angle, speed: 0, color: '#e8833a', accent: '#f2c14e' },
    { name: 'Brindle Runner', x: 2520, y: 2030, angle: 2.6, speed: 0, color: '#5f7fb8', accent: '#dfe9f5' },
    { name: 'Dune Skimmer', x: 4040, y: 2500, angle: -2.2, speed: 0, color: '#4e9a8a', accent: '#f7ecd2' },
  ];

  return { buildings, decor, lamps, coins, apples, gems, petals, colliders, vehicles };
}

// Push a circle out of every collider it overlaps; returns true if it hit.
export function resolveCollisions(body, radius, colliders) {
  let hit = false;
  for (const c of colliders) {
    const dx = body.x - c.x, dy = body.y - c.y;
    const d = Math.hypot(dx, dy), min = radius + c.r;
    if (d > 0.01 && d < min) {
      body.x = c.x + (dx / d) * min;
      body.y = c.y + (dy / d) * min;
      hit = true;
    }
  }
  body.x = clamp(body.x, 60, WORLD.w - 60);
  body.y = clamp(body.y, 60, WORLD.h - 60);
  return hit;
}
