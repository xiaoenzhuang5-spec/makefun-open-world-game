// Living things: the explorer, townsfolk with names and small talk,
// sheep, ducks, birds and butterflies — plus the particle weather
// (leaves, fireflies, chimney smoke, buggy dust) that makes it breathe.

import { SPAWN, TOWNS } from './config.js';
import { makeRng, clamp, dist } from './random.js';

export function makePlayer() {
  return {
    x: SPAWN.x, y: SPAWN.y, vx: 0, vy: 0, face: 1, angle: 0,
    walkCycle: 0, moving: false, sprinting: false, swimming: false,
    hearts: 5, maxHearts: 5, stamina: 1, coins: 12, level: 1, xp: 0,
    vehicle: null, clickTarget: null,
  };
}

const FOLK = [
  ['Mara', 'lumenport', '#c65b8a', 'The lighthouse keeper is waiting for that lantern, love.'],
  ['Old Tam', 'lumenport', '#7a5aa8', 'Roads are honest. Shortcuts through the pines, less so.'],
  ['Pip', 'lumenport', '#4e9a8a', 'I counted forty gulls today. Forty!'],
  ['Sella', 'brindle', '#5f7fb8', 'Brindle bread, best in the vale. Try the market stall.'],
  ['Corin', 'brindle', '#c98f2d', 'Castle road climbs hard, but the view pays you back.'],
  ['Wren', 'brindle', '#ef5d6a', 'Sunpetals glow by the mill at dusk. Pick five for me?'],
  ['Halla', 'frosthaven', '#8a6ab8', 'The shrine crystals sing when the wind is north.'],
  ['Bram', 'frosthaven', '#4e7a9a', 'Mind the snowfields. Bring apples, they mend more than hunger.'],
  ['Zafir', 'market', '#e8833a', 'Dune Market! Spices, silk, and a skimmer that flies.'],
  ['Noma', 'market', '#b84a52', 'The desert road home is long. Travel by lamplight.'],
];

export function makeTownsfolk() {
  const rng = makeRng(777);
  return FOLK.map(([name, home, color, line], i) => {
    const town = TOWNS.find((t) => t.id === home);
    const base = town ? { x: town.x, y: town.y } : { x: 4180, y: 2620 };
    return {
      name, line, color, home: base,
      x: base.x + (rng() - 0.5) * 340, y: base.y + (rng() - 0.5) * 250,
      tx: base.x, ty: base.y, wait: rng() * 4, face: rng() > 0.5 ? 1 : -1,
      walkCycle: rng() * 9, moving: false, seed: i * 13.7,
    };
  });
}

export function updateTownsfolk(folk, dt, t) {
  for (const n of folk) {
    n.wait -= dt;
    const d = dist(n.x, n.y, n.tx, n.ty);
    if (d < 12 || n.wait < -14) {
      n.moving = false;
      if (n.wait <= 0) {
        const a = Math.sin(t * 0.37 + n.seed * 9) * Math.PI * 2;
        n.tx = n.home.x + Math.cos(a) * (60 + (n.seed % 5) * 42);
        n.ty = n.home.y + Math.sin(a) * (48 + (n.seed % 4) * 36);
        n.wait = 3 + (n.seed % 3);
      }
    } else {
      const sp = 46;
      n.x += ((n.tx - n.x) / d) * sp * dt;
      n.y += ((n.ty - n.y) / d) * sp * dt;
      n.face = n.tx >= n.x ? 1 : -1;
      n.walkCycle += dt * 7;
      n.moving = true;
    }
  }
}

export function makeAnimals() {
  const rng = makeRng(4242);
  const sheep = [], ducks = [], birds = [], butterflies = [];
  for (let i = 0; i < 14; i++) {
    const cx = i < 8 ? 2150 : 1500, cy = i < 8 ? 2450 : 1750;
    sheep.push({ x: cx + (rng() - 0.5) * 520, y: cy + (rng() - 0.5) * 360, home: { x: cx, y: cy }, seed: rng() * 90, graze: rng() });
  }
  for (let i = 0; i < 7; i++) ducks.push({ x: 1720 + (rng() - 0.5) * 480, y: 1280 + (rng() - 0.5) * 300, seed: rng() * 90 });
  for (let i = 0; i < 9; i++) birds.push({ x: rng() * 4800, y: rng() * 3600, seed: rng() * 90, speed: 90 + rng() * 70 });
  for (let i = 0; i < 16; i++) butterflies.push({ x: 900 + rng() * 2600, y: 1400 + rng() * 1600, seed: rng() * 90 });
  return { sheep, ducks, birds, butterflies };
}

export function updateAnimals(animals, dt, t) {
  for (const s of animals.sheep) {
    const wander = Math.sin(t * 0.11 + s.seed) + Math.cos(t * 0.07 + s.seed * 2);
    if (wander > 0.9) {
      s.x += Math.cos(s.seed + t * 0.05) * 16 * dt;
      s.y += Math.sin(s.seed * 3 + t * 0.04) * 12 * dt;
    }
    s.graze = 0.5 + 0.5 * Math.sin(t * 0.6 + s.seed);
  }
  for (const d of animals.ducks) {
    d.x += Math.cos(t * 0.16 + d.seed) * 22 * dt;
    d.y += Math.sin(t * 0.13 + d.seed * 2) * 16 * dt;
  }
  for (const b of animals.birds) {
    b.x += b.speed * dt; b.y += Math.sin(t * 0.8 + b.seed) * 26 * dt;
    if (b.x > 4950) { b.x = -150; b.y = (b.seed * 37) % 3400; }
  }
  for (const f of animals.butterflies) {
    f.x += Math.cos(t * 0.9 + f.seed) * 34 * dt;
    f.y += Math.sin(t * 1.3 + f.seed * 2) * 30 * dt;
  }
}

// One particle pool for leaves, fireflies, smoke, dust, sparkles, confetti.
export function makeParticles() { return []; }

export function spawnParticle(pool, p) {
  if (pool.length < 700) pool.push({ life: 0, maxLife: 2, vx: 0, vy: 0, size: 3, kind: 'spark', color: '#fff', ...p });
}

export function updateParticles(pool, dt) {
  for (let i = pool.length - 1; i >= 0; i--) {
    const p = pool[i];
    p.life += dt;
    if (p.life >= p.maxLife) { pool.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.kind === 'leaf') { p.x += Math.sin(p.life * 5 + p.seed) * 26 * dt; p.vy = Math.min(p.vy + 30 * dt, 46); }
    if (p.kind === 'confetti') p.vy = Math.min(p.vy + 260 * dt, 190);
    if (p.kind === 'smoke') { p.vy -= 8 * dt; p.size += 7 * dt; }
  }
}

export function burstConfetti(pool, x, y) {
  const colors = ['#f2c14e', '#ef5d6a', '#7ed491', '#5f7fb8', '#c65b8a'];
  for (let i = 0; i < 70; i++) {
    const a = (i / 70) * Math.PI * 2, sp = 90 + (i % 7) * 34;
    spawnParticle(pool, {
      kind: 'confetti', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 190,
      size: 4 + (i % 3) * 2, maxLife: 1.8 + (i % 5) * 0.22, color: colors[i % colors.length], seed: i,
    });
  }
}

export const clampToWorld = (body) => {
  body.x = clamp(body.x, 60, 4740);
  body.y = clamp(body.y, 60, 3540);
};
