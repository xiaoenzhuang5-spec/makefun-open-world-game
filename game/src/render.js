// Rendering: the vale is pre-painted once onto an offscreen canvas
// (biomes, roads, plazas, fields), then each frame draws the visible
// slice, y-sorted trees/buildings/landmarks/people so depth reads,
// a dotted gold quest route, and a day/night light pass with lamps,
// lit windows, fireflies and the lighthouse beam after dark.

import { WORLD, LANDMARKS, TOWNS, ROADS, PALETTE } from './config.js';
import { biomeAt, BIOME_COLORS, isWater } from './world.js';
import { makeRng, hash2, clamp, lerp, dist } from './random.js';

export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255), g = clamp(((n >> 8) & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}

const FIELDS = [
  { x: 1480, y: 2420, w: 560, h: 320 }, { x: 2050, y: 2820, w: 520, h: 280 },
  { x: 1560, y: 2900, w: 430, h: 240 }, { x: 2280, y: 2400, w: 380, h: 260 },
];

function groundKind(x, y) {
  for (const t of TOWNS) {
    const d = ((x - t.x) / 165) ** 2 + ((y - t.y) / 122) ** 2;
    if (d < 1) return 'plaza';
  }
  const castle = LANDMARKS[1];
  if (((x - castle.x) / 210) ** 2 + ((y - castle.y + 30) / 160) ** 2 < 1) return 'plaza';
  const market = LANDMARKS[6];
  if (((x - market.x) / 190) ** 2 + ((y - market.y) / 145) ** 2 < 1) return 'plaza';
  for (const f of FIELDS) {
    if (x > f.x && x < f.x + f.w && y > f.y && y < f.y + f.h) {
      return ((y / 34) | 0) % 2 ? 'field' : 'fieldGreen';
    }
  }
  return biomeAt(x, y);
}

// Paint the whole vale at half scale: 67k biome cells, speckles, roads.
export function makeTerrainCanvas() {
  const scale = 0.5, cell = 16;
  const canvas = document.createElement('canvas');
  canvas.width = WORLD.w * scale; canvas.height = WORLD.h * scale;
  const c = canvas.getContext('2d');
  c.scale(scale, scale);
  for (let y = 0; y < WORLD.h; y += cell) {
    for (let x = 0; x < WORLD.w; x += cell) {
      const kind = groundKind(x + cell / 2, y + cell / 2);
      const vary = (hash2(x >> 4, y >> 4, 9) - 0.5) * 22 + (hash2(x >> 6, y >> 6, 4) - 0.5) * 16;
      c.fillStyle = shade(BIOME_COLORS[kind], vary);
      c.fillRect(x, y, cell + 1, cell + 1);
    }
  }
  // Speckle: grass tufts, meadow flowers, sand grains, water glints.
  const rng = makeRng(1234);
  for (let i = 0; i < 15000; i++) {
    const x = rng() * WORLD.w, y = rng() * WORLD.h;
    const kind = groundKind(x, y);
    if (kind === 'meadow' && rng() > 0.45) {
      c.fillStyle = ['#f7d154', '#f28bb4', '#ffffff', '#b48ce8'][(rng() * 4) | 0];
      c.beginPath(); c.arc(x, y, 2.6, 0, 7); c.fill();
    } else if (kind === 'grass' || kind === 'forest' || kind === 'meadow') {
      c.strokeStyle = 'rgba(46,94,40,0.5)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x - 3, y - 8); c.moveTo(x + 3, y); c.lineTo(x + 6, y - 7); c.stroke();
    } else if (isWater(kind) && rng() > 0.55) {
      c.strokeStyle = 'rgba(205,238,242,0.55)'; c.lineWidth = 2.4;
      c.beginPath(); c.moveTo(x - 9, y); c.quadraticCurveTo(x, y - 4, x + 9, y); c.stroke();
    } else if (kind === 'sand' || kind === 'desert' || kind === 'snow') {
      c.fillStyle = kind === 'snow' ? 'rgba(255,255,255,0.9)' : 'rgba(160,120,60,0.35)';
      c.beginPath(); c.arc(x, y, 2, 0, 7); c.fill();
    }
  }
  // Roads: dark edge, warm centre, pale dashed spine. Drawn over water
  // they read as bridges; plank lines sell the crossing.
  for (const road of ROADS) {
    for (const [width, color] of [[58, '#a98d5f'], [48, '#d9bd85'], [40, '#e3c893']]) {
      c.strokeStyle = color; c.lineWidth = width; c.lineJoin = 'round'; c.lineCap = 'round';
      c.beginPath(); c.moveTo(road[0][0], road[0][1]);
      for (let i = 1; i < road.length; i++) c.lineTo(road[i][0], road[i][1]);
      c.stroke();
    }
    c.strokeStyle = 'rgba(255,246,220,0.65)'; c.lineWidth = 4; c.setLineDash([26, 30]);
    c.beginPath(); c.moveTo(road[0][0], road[0][1]);
    for (let i = 1; i < road.length; i++) c.lineTo(road[i][0], road[i][1]);
    c.stroke(); c.setLineDash([]);
  }
  // Plaza rings and a compass rose in each town square.
  for (const t of TOWNS) {
    c.strokeStyle = 'rgba(146,116,72,0.8)'; c.lineWidth = 7;
    c.beginPath(); c.ellipse(t.x, t.y, 150, 110, 0, 0, 7); c.stroke();
    c.strokeStyle = 'rgba(255,246,220,0.5)'; c.lineWidth = 3;
    c.beginPath(); c.ellipse(t.x, t.y, 92, 66, 0, 0, 7); c.stroke();
  }
  return canvas;
}

// Daylight and tint for an hour of day (0-24).
export function lightAt(hour) {
  const stops = [
    [0, 0, 18, 26, 66, 0.56], [5.2, 0, 18, 26, 66, 0.56], [7, 0.55, 255, 166, 88, 0.20],
    [9, 1, 255, 240, 200, 0], [16.6, 1, 255, 240, 200, 0], [18.6, 0.5, 255, 128, 66, 0.24],
    [20, 0, 18, 26, 66, 0.56], [24, 0, 18, 26, 66, 0.56],
  ];
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i], b = stops[i + 1];
    if (hour >= a[0] && hour <= b[0]) {
      const t = (hour - a[0]) / (b[0] - a[0] || 1);
      return {
        day: lerp(a[1], b[1], t),
        tint: `rgba(${lerp(a[2], b[2], t) | 0},${lerp(a[3], b[3], t) | 0},${lerp(a[4], b[4], t) | 0},${lerp(a[5], b[5], t)})`,
      };
    }
  }
  return { day: 1, tint: 'rgba(0,0,0,0)' };
}

function ellipse(c, x, y, rx, ry, color) {
  c.fillStyle = color; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill();
}
function shadow(c, x, y, rx, ry, sunDx) { ellipse(c, x + sunDx, y + 4, rx, ry, 'rgba(30,50,35,0.28)'); }
function rr(c, x, y, w, h, r, color) {
  c.fillStyle = color; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill();
}
function namePlate(c, x, y, text) {
  c.font = '700 21px Georgia, serif';
  const w = c.measureText(text).width + 30;
  rr(c, x - w / 2, y - 17, w, 34, 17, 'rgba(24,34,44,0.78)');
  c.strokeStyle = PALETTE.panelEdge; c.lineWidth = 2;
  c.beginPath(); c.roundRect(x - w / 2, y - 17, w, 34, 17); c.stroke();
  c.fillStyle = PALETTE.parchment; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text, x, y + 1);
}

// ---- decor -------------------------------------------------------------
function drawTree(c, d, t, sunDx) {
  const { x, y, s } = d;
  shadow(c, x, y, 34 * s, 12 * s, sunDx);
  if (d.kind === 'pine') {
    const snow = d.biome === 'snow';
    c.fillStyle = '#6a4a3a'; c.fillRect(x - 5 * s, y - 26 * s, 10 * s, 28 * s);
    const greens = snow ? ['#2e6b5e', '#357a68', '#3f8a74'] : ['#2f7a44', '#37914f', '#43a85c'];
    for (let i = 0; i < 3; i++) {
      const w = (52 - i * 13) * s, top = y - (96 - i * 26) * s;
      c.fillStyle = greens[i];
      c.beginPath(); c.moveTo(x - w / 2, top + 44 * s); c.lineTo(x, top); c.lineTo(x + w / 2, top + 44 * s); c.closePath(); c.fill();
      if (snow) { c.fillStyle = 'rgba(240,248,252,0.85)'; c.beginPath(); c.moveTo(x - w / 5, top + 17 * s); c.lineTo(x, top); c.lineTo(x + w / 5, top + 17 * s); c.closePath(); c.fill(); }
    }
  } else if (d.kind === 'palm') {
    c.strokeStyle = '#8a6a4a'; c.lineWidth = 9 * s; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 10 * s, y - 44 * s, x + 22 * s, y - 74 * s); c.stroke();
    c.strokeStyle = '#3f9a54'; c.lineWidth = 7 * s;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.sin(t * 0.7 + d.seed) * 0.05;
      c.beginPath(); c.moveTo(x + 22 * s, y - 74 * s);
      c.quadraticCurveTo(x + 22 * s + Math.cos(a) * 34 * s, y - 74 * s + Math.sin(a) * 16 * s - 14 * s,
        x + 22 * s + Math.cos(a) * 52 * s, y - 74 * s + Math.sin(a) * 26 * s + 8 * s);
      c.stroke();
    }
  } else if (d.kind === 'cactus') {
    c.fillStyle = '#4e9a6a';
    rr(c, x - 10 * s, y - 58 * s, 20 * s, 60 * s, 10 * s, '#4e9a6a');
    rr(c, x - 26 * s, y - 44 * s, 12 * s, 30 * s, 6 * s, '#57ab76');
    rr(c, x + 14 * s, y - 52 * s, 12 * s, 34 * s, 6 * s, '#57ab76');
    ellipse(c, x, y - 60 * s, 6 * s, 5 * s, '#f28bb4');
  } else if (d.kind === 'rock') {
    c.fillStyle = '#8f8a80';
    c.beginPath(); c.moveTo(x - 26 * s, y); c.lineTo(x - 14 * s, y - 30 * s); c.lineTo(x + 6 * s, y - 40 * s);
    c.lineTo(x + 26 * s, y - 14 * s); c.lineTo(x + 22 * s, y); c.closePath(); c.fill();
    c.fillStyle = '#a8a29a';
    c.beginPath(); c.moveTo(x - 14 * s, y - 30 * s); c.lineTo(x + 6 * s, y - 40 * s); c.lineTo(x + 10 * s, y - 12 * s); c.lineTo(x - 6 * s, y - 8 * s); c.closePath(); c.fill();
    if (d.biome === 'snow') ellipse(c, x, y - 36 * s, 14 * s, 6 * s, '#f2f8fc');
  } else if (d.kind === 'crystal') {
    for (const [dx, h, col] of [[-12, 40, '#7fd4e8'], [2, 58, '#a8e8f5'], [15, 34, '#5fb8d8']]) {
      c.fillStyle = col;
      c.beginPath(); c.moveTo(x + (dx - 8) * s, y); c.lineTo(x + dx * s, y - h * s); c.lineTo(x + (dx + 8) * s, y); c.closePath(); c.fill();
    }
  } else if (d.kind === 'bush') {
    for (const [dx, dy, r] of [[-16, -12, 20], [14, -14, 22], [0, -26, 24]]) {
      ellipse(c, x + dx * s, y + dy * s, r * s, r * 0.8 * s, '#4e9a54');
    }
    ellipse(c, x - 8 * s, y - 30 * s, 4 * s, 4 * s, '#f28bb4');
    ellipse(c, x + 12 * s, y - 20 * s, 4 * s, 4 * s, '#f7d154');
  } else if (d.kind === 'flowers') {
    for (let i = 0; i < 7; i++) {
      const fx = x + (hash2(i, d.seed | 0, 2) - 0.5) * 56 * s;
      const fy = y + (hash2(i, d.seed | 0, 6) - 0.5) * 30 * s;
      ellipse(c, fx, fy, 5 * s, 5 * s, ['#f28bb4', '#f7d154', '#ffffff', '#b48ce8'][i % 4]);
      ellipse(c, fx, fy, 2 * s, 2 * s, '#e8833a');
    }
  } else { // oak
    c.fillStyle = '#7a5540';
    c.beginPath(); c.moveTo(x - 8 * s, y); c.lineTo(x - 4 * s, y - 44 * s); c.lineTo(x + 5 * s, y - 44 * s); c.lineTo(x + 9 * s, y); c.closePath(); c.fill();
    const sway = Math.sin(t * 0.8 + d.seed) * 2;
    const blobs = [[-30, -62, 34], [28, -66, 36], [0, -92, 42], [-8, -52, 30], [16, -48, 28]];
    const greens = ['#4e9a44', '#5cab4c', '#6cbc56', '#57a84e', '#64b352'];
    blobs.forEach(([dx, dy, r], i) => ellipse(c, x + (dx + sway) * s, y + dy * s, r * s, r * 0.86 * s, greens[i % greens.length]));
    ellipse(c, x - 14 * s + sway, y - 104 * s, 18 * s, 11 * s, 'rgba(190,235,150,0.55)');
    for (let i = 0; i < 4; i++) {
      ellipse(c, x + (hash2(i, d.seed | 0, 11) - 0.5) * 70 * s, y - (50 + hash2(i, d.seed | 0, 12) * 46) * s, 4 * s, 4 * s, '#ef5d6a');
    }
  }
}

// ---- buildings ---------------------------------------------------------
function drawHouse(c, b, t, sunDx) {
  const { x, y, w, h } = b;
  shadow(c, x, y + h * 0.32, w * 0.58, 16, sunDx);
  rr(c, x - w / 2, y - h * 0.18, w, h * 0.55, 5, b.wall);            // front wall
  rr(c, x - w / 2, y - h * 0.18, w, 8, 4, shade(b.wall.startsWith('#') ? b.wall : '#f3e2c2', -26));
  // Roof: two slopes meeting at a ridge, with shingle rows.
  c.fillStyle = shade(b.roof, -34);
  c.beginPath(); c.moveTo(x - w / 2 - 9, y - h * 0.14); c.lineTo(x - w * 0.30, y - h * 0.86);
  c.lineTo(x + w * 0.30, y - h * 0.86); c.lineTo(x + w / 2 + 9, y - h * 0.14); c.closePath(); c.fill();
  c.fillStyle = b.roof;
  c.beginPath(); c.moveTo(x - w / 2 - 9, y - h * 0.14); c.lineTo(x - w * 0.30, y - h * 0.86);
  c.lineTo(x, y - h * 0.86); c.lineTo(x, y - h * 0.14); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.16)'; c.lineWidth = 2;
  for (let i = 1; i < 4; i++) {
    const yy = y - h * 0.14 - i * h * 0.18;
    c.beginPath(); c.moveTo(x - w / 2 - 9 + i * w * 0.055, yy); c.lineTo(x + w / 2 + 9 - i * w * 0.055, yy); c.stroke();
  }
  rr(c, x - w * 0.32, y - h * 0.92, w * 0.64, 9, 4, shade(b.roof, -52)); // ridge cap
  rr(c, x + w * 0.22, y - h * 0.98, 13, 24, 3, '#9a7a68');               // chimney
  // Door, windows, flower box.
  rr(c, x - 10, y + h * 0.02, 20, h * 0.35, 8, '#7a4a34');
  ellipse(c, x + 5, y + h * 0.2, 2.6, 2.6, PALETTE.gold);
  for (const dx of [-w * 0.32, w * 0.32]) {
    rr(c, x + dx - 10, y - h * 0.02, 20, 20, 4, '#ffe9a8');
    c.strokeStyle = '#8a6a4a'; c.lineWidth = 2.4;
    c.beginPath(); c.roundRect(x + dx - 10, y - h * 0.02, 20, 20, 4); c.stroke();
    c.beginPath(); c.moveTo(x + dx, y - h * 0.02); c.lineTo(x + dx, y - h * 0.02 + 20); c.stroke();
    rr(c, x + dx - 12, y - h * 0.02 + 21, 24, 7, 3, '#c65b8a');
  }
}

function drawFountain(c, x, y, t) {
  ellipse(c, x, y + 6, 52, 20, 'rgba(30,50,35,0.25)');
  ellipse(c, x, y, 50, 30, '#b8c4cc');
  ellipse(c, x, y - 3, 42, 24, '#57b6c9');
  ellipse(c, x, y - 5, 30, 16, '#7fd4e8');
  c.fillStyle = '#9aa8b2'; c.fillRect(x - 5, y - 40, 10, 38);
  ellipse(c, x, y - 42, 17, 9, '#b8c4cc');
  c.strokeStyle = 'rgba(220,245,252,0.9)'; c.lineWidth = 3; c.lineCap = 'round';
  for (let i = -2; i <= 2; i++) {
    const wob = Math.sin(t * 6 + i * 2) * 3;
    c.beginPath(); c.moveTo(x, y - 48);
    c.quadraticCurveTo(x + i * 15, y - 66 + wob, x + i * 22, y - 18);
    c.stroke();
  }
}

function drawLampPost(c, l) {
  ellipse(c, l.x, l.y + 3, 12, 5, 'rgba(30,50,35,0.3)');
  c.fillStyle = '#3c4a56'; c.fillRect(l.x - 2.5, l.y - 52, 5, 52);
  rr(c, l.x - 8, l.y - 68, 16, 18, 5, '#ffe9a8');
  c.fillStyle = '#3c4a56';
  c.beginPath(); c.moveTo(l.x - 11, l.y - 68); c.lineTo(l.x, l.y - 78); c.lineTo(l.x + 11, l.y - 68); c.closePath(); c.fill();
}

// ---- landmarks ---------------------------------------------------------
function flag(c, x, y, color, t, s = 1) {
  c.strokeStyle = '#5a4632'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 44 * s); c.stroke();
  const wave = Math.sin(t * 5 + x) * 4;
  c.fillStyle = color;
  c.beginPath(); c.moveTo(x, y - 44 * s);
  c.quadraticCurveTo(x + 20 * s, y - 40 * s + wave, x + 36 * s, y - 34 * s + wave);
  c.quadraticCurveTo(x + 18 * s, y - 30 * s, x, y - 27 * s);
  c.closePath(); c.fill();
}

function tower(c, x, y, w, h, stone, roofColor) {
  c.fillStyle = stone; c.fillRect(x - w / 2, y - h, w, h);
  c.fillStyle = 'rgba(0,0,0,0.14)'; c.fillRect(x + w * 0.12, y - h, w * 0.38, h);
  c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = 2;
  for (let yy = y - h + 22; yy < y - 8; yy += 24) {
    c.beginPath(); c.moveTo(x - w / 2, yy); c.lineTo(x + w / 2, yy); c.stroke();
  }
  if (roofColor) {
    c.fillStyle = roofColor;
    c.beginPath(); c.moveTo(x - w / 2 - 10, y - h); c.lineTo(x, y - h - w * 0.95); c.lineTo(x + w / 2 + 10, y - h); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.18)';
    c.beginPath(); c.moveTo(x - w / 2 - 10, y - h); c.lineTo(x, y - h - w * 0.95); c.lineTo(x, y - h); c.closePath(); c.fill();
  }
}

function drawLandmark(c, l, t, sunDx) {
  const { x, y } = l;
  shadow(c, x, y + 8, l.r * 0.72, 22, sunDx);
  if (l.kind === 'lighthouse') {
    for (const [dx, dy, s] of [[-70, 26, 1.1], [64, 34, 0.9], [-30, 48, 0.8], [96, 8, 0.7]]) {
      drawTree(c, { kind: 'rock', x: x + dx, y: y + dy, s, seed: dx, biome: 'sand' }, t, sunDx);
    }
    // Striped tapered tower.
    for (let i = 0; i < 6; i++) {
      const yy = y - i * 34, w = 58 - i * 4.5;
      c.fillStyle = i % 2 ? '#f3ead8' : '#d84f4f';
      c.beginPath(); c.moveTo(x - w / 2, yy); c.lineTo(x - (w - 4.5) / 2, yy - 34);
      c.lineTo(x + (w - 4.5) / 2, yy - 34); c.lineTo(x + w / 2, yy); c.closePath(); c.fill();
    }
    rr(c, x - 30, y - 222, 60, 14, 5, '#3c4a56');                    // gallery
    rr(c, x - 17, y - 252, 34, 32, 6, '#ffe9a8');                    // lamp room
    c.strokeStyle = '#3c4a56'; c.lineWidth = 3;
    c.beginPath(); c.roundRect(x - 17, y - 252, 34, 32, 6); c.stroke();
    c.fillStyle = '#b83a3a';
    c.beginPath(); c.moveTo(x - 24, y - 252); c.lineTo(x, y - 282); c.lineTo(x + 24, y - 252); c.closePath(); c.fill();
    rr(c, x - 11, y - 42, 22, 42, 10, '#5a3a2a');                    // door
    drawHouse(c, { x: x + 108, y: y + 44, w: 76, h: 62, roof: '#d84f4f', wall: '#f7ecd2', seed: 3 }, t, sunDx);
  } else if (l.kind === 'castle') {
    rr(c, x - 150, y - 66, 300, 92, 10, '#a89e90');                  // curtain wall
    c.fillStyle = '#978c7c';
    for (let dx = -150; dx < 150; dx += 30) c.fillRect(x + dx, y - 84, 18, 20);
    tower(c, x - 150, y + 30, 62, 190, '#b3a894', '#5f7fb8');
    tower(c, x + 150, y + 30, 62, 190, '#b3a894', '#5f7fb8');
    tower(c, x, y - 30, 118, 252, '#bfb4a0', '#7a5aa8');             // keep
    for (const dx of [-150, 150]) flag(c, x + dx, y - 160 - 59, '#f2c14e', t, 0.9);
    flag(c, x, y - 282 - 112, '#ef5d6a', t, 1.25);
    rr(c, x - 26, y - 58, 52, 84, 24, '#4a3828');                    // gate
    c.strokeStyle = '#2e2118'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(x, y - 58); c.lineTo(x, y + 26); c.stroke();
    for (const dx of [-92, 92]) {                                    // banners
      rr(c, x + dx - 13, y - 60, 26, 58, 4, '#7a5aa8');
      ellipse(c, x + dx, y - 38, 8, 8, PALETTE.gold);
    }
    for (const dx of [-34, 0, 34]) rr(c, x + dx - 8, y - 218, 16, 26, 8, '#ffe9a8');
    for (const dx of [-150, 150]) rr(c, x + dx - 7, y - 128, 14, 22, 7, '#ffe9a8');
  } else if (l.kind === 'mill') {
    c.fillStyle = '#e8dcc2';
    c.beginPath(); c.moveTo(x - 46, y); c.lineTo(x - 30, y - 168); c.lineTo(x + 30, y - 168); c.lineTo(x + 46, y); c.closePath(); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.10)';
    c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 168); c.lineTo(x + 30, y - 168); c.lineTo(x + 46, y); c.closePath(); c.fill();
    c.fillStyle = '#b84a52';
    c.beginPath(); c.moveTo(x - 42, y - 164); c.lineTo(x, y - 214); c.lineTo(x + 42, y - 164); c.closePath(); c.fill();
    // Rotating sails.
    const a0 = t * 0.45;
    for (let i = 0; i < 4; i++) {
      const a = a0 + (i * Math.PI) / 2;
      const ex = x + Math.cos(a) * 104, ey = y - 178 + Math.sin(a) * 104;
      c.strokeStyle = '#7a5a3e'; c.lineWidth = 6; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x, y - 178); c.lineTo(ex, ey); c.stroke();
      const px = -Math.sin(a), py = Math.cos(a);
      c.fillStyle = 'rgba(247,236,210,0.95)';
      c.beginPath();
      c.moveTo(x + Math.cos(a) * 34, y - 178 + Math.sin(a) * 34);
      c.lineTo(ex, ey); c.lineTo(ex + px * 30, ey + py * 30);
      c.lineTo(x + Math.cos(a) * 34 + px * 30, y - 178 + Math.sin(a) * 34 + py * 30);
      c.closePath(); c.fill();
      c.strokeStyle = 'rgba(122,90,62,0.5)'; c.lineWidth = 2; c.stroke();
    }
    ellipse(c, x, y - 178, 11, 11, '#5a4632');
    rr(c, x - 13, y - 48, 26, 48, 12, '#7a4a34');
    rr(c, x - 9, y - 118, 18, 22, 8, '#ffe9a8');
    for (const [dx, col] of [[-72, '#c9a94e'], [70, '#b48ce8'], [92, '#e8833a']]) {
      ellipse(c, x + dx, y + 14, 20, 15, col); ellipse(c, x + dx, y + 4, 13, 9, shade(col, 24));
    }
  } else if (l.kind === 'tower') {
    tower(c, x, y, 76, 218, '#a39a8a', null);
    c.fillStyle = '#8f8676';
    for (let dx = -38; dx < 38; dx += 19) c.fillRect(x + dx, y - 240, 12, 24);
    rr(c, x - 44, y - 222, 88, 12, 4, '#7d7466');
    flag(c, x, y - 240, '#4e9a8a', t, 1.1);
    rr(c, x - 10, y - 150, 20, 30, 9, '#ffe9a8');
    rr(c, x - 12, y - 46, 24, 46, 11, '#5a3a2a');
    drawTree(c, { kind: 'pine', x: x - 84, y: y + 22, s: 1.1, seed: 4, biome: 'forest' }, t, sunDx);
    drawTree(c, { kind: 'pine', x: x + 88, y: y + 30, s: 0.9, seed: 8, biome: 'forest' }, t, sunDx);
  } else if (l.kind === 'shrine') {
    ellipse(c, x, y + 10, 120, 34, 'rgba(210,228,240,0.8)');
    for (const dx of [-86, 86]) {
      drawTree(c, { kind: 'crystal', x: x + dx, y: y + 18, s: 1.5, seed: dx, biome: 'snow' }, t, sunDx);
      drawTree(c, { kind: 'pine', x: x + dx * 1.5, y: y + 6, s: 1.15, seed: dx, biome: 'snow' }, t, sunDx);
    }
    // Stone arch with a winter bell.
    c.fillStyle = '#8f9aa6';
    c.fillRect(x - 58, y - 128, 20, 128); c.fillRect(x + 38, y - 128, 20, 128);
    rr(c, x - 76, y - 152, 152, 28, 8, '#7d8a96');
    rr(c, x - 76, y - 158, 152, 12, 6, '#f2f8fc');
    const sway = Math.sin(t * 1.4) * 5;
    c.strokeStyle = '#5a4632'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(x, y - 124); c.lineTo(x + sway, y - 92); c.stroke();
    c.fillStyle = PALETTE.gold;
    c.beginPath(); c.moveTo(x + sway - 17, y - 58); c.quadraticCurveTo(x + sway - 14, y - 92, x + sway, y - 94);
    c.quadraticCurveTo(x + sway + 14, y - 92, x + sway + 17, y - 58); c.closePath(); c.fill();
    ellipse(c, x + sway, y - 54, 6, 6, '#c98f2d');
    for (const dx of [-48, 48]) { rr(c, x + dx - 8, y - 34, 16, 34, 4, '#6a7a88'); rr(c, x + dx - 6, y - 30, 12, 16, 3, '#ffe9a8'); }
  } else if (l.kind === 'eldertree') {
    c.fillStyle = '#6a4a34';
    c.beginPath(); c.moveTo(x - 30, y); c.quadraticCurveTo(x - 16, y - 90, x - 34, y - 150);
    c.lineTo(x + 30, y - 150); c.quadraticCurveTo(x + 18, y - 80, x + 34, y); c.closePath(); c.fill();
    c.strokeStyle = '#5a3e2c'; c.lineWidth = 5;
    c.beginPath(); c.moveTo(x - 6, y - 10); c.quadraticCurveTo(x - 2, y - 80, x - 10, y - 140); c.stroke();
    const sway = Math.sin(t * 0.6) * 3;
    const blobs = [[-95, -185, 72], [95, -190, 76], [0, -248, 92], [-48, -150, 58], [54, -148, 60], [0, -180, 78]];
    const greens = ['#3f8a4c', '#4e9a54', '#5cab5c', '#57a84e', '#4e9a54', '#64b864'];
    blobs.forEach(([dx, dy, r], i) => ellipse(c, x + dx + sway, y + dy, r, r * 0.84, greens[i]));
    for (let i = 0; i < 26; i++) {
      const fx = x + (hash2(i, 7, 21) - 0.5) * 250 + sway, fy = y - 130 - hash2(i, 7, 22) * 170;
      ellipse(c, fx, fy, 6, 6, i % 3 ? '#f2a8c4' : '#f7d154');
    }
    for (let i = 0; i < 5; i++) { // hanging lanterns
      const lx = x - 90 + i * 45, ly = y - 118 - Math.abs(i - 2) * -8 + Math.sin(t * 1.6 + i) * 3;
      c.strokeStyle = 'rgba(90,70,50,0.7)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(lx, ly - 26); c.lineTo(lx, ly); c.stroke();
      rr(c, lx - 7, ly, 14, 17, 6, '#ffd95e');
    }
    rr(c, x - 14, y - 52, 28, 52, 13, '#4a3222');
  } else if (l.kind === 'market') {
    const awnings = ['#c65b8a', '#e8833a', '#4e9a8a', '#7a5aa8', '#c65b4e', '#5f7fb8'];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.35;
      const sx = x + Math.cos(a) * 128, sy = y + Math.sin(a) * 92;
      shadow(c, sx, sy + 22, 52, 13, sunDx);
      rr(c, sx - 42, sy - 6, 84, 34, 5, '#a8764e');
      for (let sIdx = 0; sIdx < 5; sIdx++) {
        c.fillStyle = sIdx % 2 ? '#f7ecd2' : awnings[i];
        c.beginPath();
        c.moveTo(sx - 52 + sIdx * 21, sy - 8); c.lineTo(sx - 34 + sIdx * 12, sy - 52);
        c.lineTo(sx - 22 + sIdx * 12, sy - 52); c.lineTo(sx - 31 + sIdx * 21, sy - 8);
        c.closePath(); c.fill();
      }
      for (let gIdx = 0; gIdx < 4; gIdx++) {
        ellipse(c, sx - 28 + gIdx * 19, sy + 8, 8, 7, ['#ef5d6a', '#f7d154', '#7ed491', '#b48ce8'][(i + gIdx) % 4]);
      }
    }
    drawTree(c, { kind: 'palm', x: x - 40, y: y - 60, s: 1.25, seed: 2, biome: 'desert' }, t, sunDx);
    drawTree(c, { kind: 'palm', x: x + 70, y: y - 40, s: 1.05, seed: 6, biome: 'desert' }, t, sunDx);
    flag(c, x, y - 40, '#e8833a', t, 1.3);
    ellipse(c, x, y + 26, 46, 17, '#c65b8a'); ellipse(c, x, y + 26, 32, 11, '#f2c14e');
  } else if (l.kind === 'port') {
    c.fillStyle = '#9a7350';
    for (let i = 0; i < 3; i++) {
      const dx = -120 + i * 105;
      c.fillRect(x + dx - 16, y - 30, 32, 128);
      c.strokeStyle = 'rgba(90,60,35,0.6)'; c.lineWidth = 3;
      for (let yy = y - 22; yy < y + 94; yy += 16) { c.beginPath(); c.moveTo(x + dx - 16, yy); c.lineTo(x + dx + 16, yy); c.stroke(); }
    }
    const boat = (bx, by, hull, sail) => {
      const bob = Math.sin(t * 1.5 + bx) * 3;
      ellipse(c, bx, by + 16 + bob, 46, 11, 'rgba(20,60,80,0.35)');
      c.fillStyle = hull;
      c.beginPath(); c.moveTo(bx - 46, by + bob); c.lineTo(bx + 46, by + bob); c.lineTo(bx + 30, by + 20 + bob); c.lineTo(bx - 30, by + 20 + bob); c.closePath(); c.fill();
      c.strokeStyle = '#6a4a34'; c.lineWidth = 4;
      c.beginPath(); c.moveTo(bx, by + bob); c.lineTo(bx, by - 74 + bob); c.stroke();
      c.fillStyle = sail;
      c.beginPath(); c.moveTo(bx + 3, by - 72 + bob); c.lineTo(bx + 3, by - 8 + bob); c.lineTo(bx + 40, by - 10 + bob); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.85)';
      c.beginPath(); c.moveTo(bx - 3, by - 64 + bob); c.lineTo(bx - 3, by - 10 + bob); c.lineTo(bx - 30, by - 12 + bob); c.closePath(); c.fill();
    };
    boat(x - 168, y + 58, '#c65b4e', '#f7ecd2');
    boat(x + 6, y + 92, '#5f7fb8', '#f2c14e');
    boat(x + 150, y + 44, '#4e9a8a', '#ffffff');
    for (const [dx, dy] of [[-60, -44], [44, -52], [96, -30]]) {
      rr(c, x + dx, y + dy, 30, 30, 4, '#b8895a');
      c.strokeStyle = '#8a6238'; c.lineWidth = 3;
      c.beginPath(); c.roundRect(x + dx, y + dy, 30, 30, 4); c.stroke();
      c.beginPath(); c.moveTo(x + dx, y + dy); c.lineTo(x + dx + 30, y + dy + 30); c.stroke();
    }
  }
  namePlate(c, x, y - (l.kind === 'castle' ? 430 : l.kind === 'eldertree' ? 368 : l.kind === 'lighthouse' ? 318 : 272), l.name);
}

// ---- people and animals --------------------------------------------------
export function drawPerson(c, p, t, opts = {}) {
  const { x, y } = p;
  const moving = p.moving, face = p.face || 1;
  const bob = moving ? Math.abs(Math.sin(p.walkCycle)) * 4 : Math.sin(t * 2 + (p.seed || 0)) * 1.2;
  const coat = opts.coat || p.color || '#3f8a8a';
  shadow(c, x, y + 2, 17, 6, 4);
  if (p.swimming) {
    ellipse(c, x, y + 4, 24 + Math.sin(t * 5) * 3, 9, 'rgba(205,238,242,0.65)');
  }
  const legSwing = moving ? Math.sin(p.walkCycle) * 9 : 0;
  c.strokeStyle = '#4a3a5e'; c.lineWidth = 8; c.lineCap = 'round';
  if (!p.swimming) {
    c.beginPath(); c.moveTo(x - 5, y - 16 - bob); c.lineTo(x - 5 + legSwing, y - 1); c.stroke();
    c.beginPath(); c.moveTo(x + 5, y - 16 - bob); c.lineTo(x + 5 - legSwing, y - 1); c.stroke();
  }
  rr(c, x - 14, y - 44 - bob, 28, 30, 11, coat);                       // coat
  rr(c, x - 14, y - 44 - bob, 28, 9, 5, shade(coat.startsWith('#') ? coat : '#3f8a8a', 26));
  if (opts.backpack) rr(c, x - face * 17 - 7, y - 42 - bob, 14, 22, 6, '#c98f2d');
  const armSwing = moving ? Math.sin(p.walkCycle) * 7 : Math.sin(t * 2 + (p.seed || 0)) * 2;
  c.strokeStyle = shade(coat.startsWith('#') ? coat : '#3f8a8a', -22); c.lineWidth = 7;
  c.beginPath(); c.moveTo(x - 13, y - 38 - bob); c.lineTo(x - 17, y - 20 - bob + armSwing * 0.4); c.stroke();
  c.beginPath(); c.moveTo(x + 13, y - 38 - bob); c.lineTo(x + 17, y - 20 - bob - armSwing * 0.4); c.stroke();
  ellipse(c, x, y - 56 - bob, 13.5, 13.5, '#f2c49b');                  // head
  if (opts.hat) {                                                       // explorer hat
    ellipse(c, x, y - 64 - bob, 20, 6, '#c98f2d');
    rr(c, x - 11, y - 78 - bob, 22, 15, 7, '#e0aa4e');
    rr(c, x - 11, y - 66 - bob, 22, 5, 2, '#b84a52');
  } else {
    c.fillStyle = opts.hair || '#5a3a2a';
    c.beginPath(); c.ellipse(x, y - 61 - bob, 13.5, 9, 0, Math.PI, 0); c.fill();
    ellipse(c, x - 12, y - 52 - bob, 5, 9, opts.hair || '#5a3a2a');
    ellipse(c, x + 12, y - 52 - bob, 5, 9, opts.hair || '#5a3a2a');
  }
  ellipse(c, x + face * 5, y - 55 - bob, 2.1, 2.8, '#22303c');         // eye
  ellipse(c, x + face * 9, y - 50 - bob, 3.4, 2.4, 'rgba(242,139,180,0.75)');
  if (opts.scarf) {
    const flutter = Math.sin(t * 7 + x * 0.05) * 4;
    c.fillStyle = '#ef5d6a';
    c.beginPath(); c.moveTo(x - face * 8, y - 46 - bob);
    c.quadraticCurveTo(x - face * 26, y - 42 - bob + flutter, x - face * 32, y - 30 - bob + flutter);
    c.lineTo(x - face * 18, y - 28 - bob); c.quadraticCurveTo(x - face * 12, y - 36 - bob, x - face * 6, y - 38 - bob);
    c.closePath(); c.fill();
    rr(c, x - 11, y - 48 - bob, 22, 8, 4, '#d84f63');
  }
  if (p.name) {
    c.font = '600 15px system-ui, sans-serif'; c.textAlign = 'center';
    c.fillStyle = 'rgba(24,34,44,0.65)';
    const w = c.measureText(p.name).width + 16;
    rr(c, x - w / 2, y - 98 - bob, w, 21, 10, 'rgba(24,34,44,0.62)');
    c.fillStyle = '#f7ecd2'; c.textBaseline = 'middle';
    c.fillText(p.name, x, y - 87 - bob);
  }
}

function drawSheep(c, s, t) {
  shadow(c, s.x, s.y + 4, 24, 8, 4);
  const graze = s.graze > 0.72 ? 7 : 0;
  c.strokeStyle = '#6a5a6a'; c.lineWidth = 5; c.lineCap = 'round';
  for (const dx of [-13, 11]) { c.beginPath(); c.moveTo(s.x + dx, s.y - 8); c.lineTo(s.x + dx, s.y + 4); c.stroke(); }
  for (const [dx, dy, r] of [[-16, -18, 17], [0, -25, 21], [16, -18, 17], [0, -13, 19]]) {
    ellipse(c, s.x + dx, s.y + dy, r, r * 0.85, '#f5f0e6');
  }
  ellipse(c, s.x + 27, s.y - 20 + graze, 9, 8, '#6a5a6a');
  ellipse(c, s.x + 23, s.y - 27 + graze, 6, 5, '#f5f0e6');
  ellipse(c, s.x + 30, s.y - 21 + graze, 1.8, 1.8, '#22303c');
}

function drawDuck(c, d, t) {
  const bob = Math.sin(t * 3 + d.seed) * 2;
  ellipse(c, d.x, d.y + 6, 20, 6, 'rgba(205,238,242,0.5)');
  ellipse(c, d.x, d.y + bob, 17, 11, '#ffffff');
  ellipse(c, d.x + 13, d.y - 9 + bob, 8, 8, '#ffffff');
  c.fillStyle = '#f2a83a';
  c.beginPath(); c.moveTo(d.x + 19, d.y - 9 + bob); c.lineTo(d.x + 29, d.y - 6 + bob); c.lineTo(d.x + 19, d.y - 4 + bob); c.closePath(); c.fill();
  ellipse(c, d.x + 15, d.y - 11 + bob, 1.8, 1.8, '#22303c');
  ellipse(c, d.x - 3, d.y - 2 + bob, 10, 6, '#e8e2d2');
}

// ---- the buggy -----------------------------------------------------------
export function drawBuggy(c, v, t, occupied) {
  c.save();
  c.translate(v.x, v.y);
  ellipse(c, 6, 14, 58, 20, 'rgba(30,50,35,0.32)');
  c.rotate(v.angle);
  const bounce = occupied && Math.abs(v.speed) > 30 ? Math.sin(t * 22) * 1.1 : 0;
  c.translate(0, bounce);
  for (const [wx, wy] of [[-34, -27], [34, -27], [-34, 27], [34, 27]]) {
    ellipse(c, wx, wy, 15, 11, '#2c343c');
    ellipse(c, wx, wy, 7, 5.5, '#8a97a3');
  }
  rr(c, -52, -27, 104, 54, 20, v.color);                                // body
  rr(c, -52, -27, 104, 20, 18, shade(v.color, 30));
  rr(c, -30, -22, 46, 44, 14, '#33424f');                               // cabin
  rr(c, -24, -18, 34, 36, 10, '#a8d8e8');
  rr(c, -24, -18, 15, 36, 8, 'rgba(255,255,255,0.45)');
  if (occupied) {
    ellipse(c, -6, 0, 11, 11, '#f2c49b');
    ellipse(c, -6, 0, 16, 6, '#c98f2d');
    rr(c, -15, -9, 18, 12, 6, '#e0aa4e');
  }
  rr(c, 22, -20, 26, 40, 10, shade(v.color, -18));                      // bonnet
  rr(c, -50, -8, 14, 16, 5, v.accent);                                  // crate
  ellipse(c, 50, -16, 6, 6, '#fff3b0'); ellipse(c, 50, 16, 6, 6, '#fff3b0');
  rr(c, -56, -24, 8, 48, 4, '#33424f');
  c.restore();
}

// ---- collectibles, route, particles --------------------------------------
function drawCollectibles(c, world, t, view) {
  const inView = (x, y) => x > view.x - 60 && x < view.x + view.w + 60 && y > view.y - 60 && y < view.y + view.h + 60;
  for (const coin of world.coins) {
    if (coin.taken || !inView(coin.x, coin.y)) continue;
    const bob = Math.sin(t * 3 + coin.x * 0.05) * 3;
    const squish = Math.abs(Math.cos(t * 2.6 + coin.x * 0.04)) * 0.75 + 0.25;
    ellipse(c, coin.x, coin.y + 12, 11, 4, 'rgba(30,50,35,0.25)');
    ellipse(c, coin.x, coin.y + bob, 12 * squish, 12, PALETTE.coin);
    ellipse(c, coin.x, coin.y + bob, 8 * squish, 8, '#ffe98a');
    c.fillStyle = '#c98f2d'; c.font = '700 12px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    if (squish > 0.55) c.fillText('A', coin.x, coin.y + bob + 1);
  }
  for (const a of world.apples) {
    if (a.taken || !inView(a.x, a.y)) continue;
    const bob = Math.sin(t * 2.4 + a.x) * 2.5;
    ellipse(c, a.x, a.y + 10, 10, 4, 'rgba(30,50,35,0.25)');
    ellipse(c, a.x - 5, a.y + bob, 8, 8.5, '#e84a52');
    ellipse(c, a.x + 5, a.y + bob, 8, 8.5, '#ef5d6a');
    ellipse(c, a.x - 6, a.y - 3 + bob, 3, 4, 'rgba(255,255,255,0.65)');
    c.strokeStyle = '#6a4a34'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(a.x, a.y - 6 + bob); c.quadraticCurveTo(a.x + 2, a.y - 13 + bob, a.x + 7, a.y - 14 + bob); c.stroke();
    ellipse(c, a.x + 9, a.y - 13 + bob, 6, 3.4, '#57a84e');
  }
  for (const g of world.gems) {
    if (g.taken || !inView(g.x, g.y)) continue;
    drawTree(c, { kind: 'crystal', x: g.x, y: g.y + 8, s: 0.75, seed: g.x, biome: 'snow' }, t, 4);
  }
  for (const p of world.petals) {
    if (p.taken || !inView(p.x, p.y)) continue;
    const pulse = 1 + Math.sin(t * 4 + p.x * 0.05) * 0.16;
    const glow = c.createRadialGradient(p.x, p.y - 12, 2, p.x, p.y - 12, 42 * pulse);
    glow.addColorStop(0, 'rgba(255,180,220,0.75)'); glow.addColorStop(1, 'rgba(255,180,220,0)');
    c.fillStyle = glow; c.beginPath(); c.arc(p.x, p.y - 12, 42 * pulse, 0, 7); c.fill();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + t * 0.8;
      ellipse(c, p.x + Math.cos(a) * 10 * pulse, p.y - 12 + Math.sin(a) * 8 * pulse, 8 * pulse, 6 * pulse, '#f7a8cc');
    }
    ellipse(c, p.x, p.y - 12, 6, 6, '#ffd95e');
    c.strokeStyle = '#4e9a54'; c.lineWidth = 3.4;
    c.beginPath(); c.moveTo(p.x, p.y - 6); c.lineTo(p.x, p.y + 12); c.stroke();
  }
}

function drawRoute(c, from, target, t) {
  if (!target) return;
  const d = dist(from.x, from.y, target.x, target.y);
  const steps = Math.floor(d / 52);
  for (let i = 1; i < steps; i++) {
    const f = (i + ((t * 0.55) % 1)) / (steps + 1);
    const x = lerp(from.x, target.x, f), y = lerp(from.y, target.y, f) + Math.sin(f * Math.PI) * -18;
    ellipse(c, x, y, 8.5, 8.5, 'rgba(24,34,44,0.55)');
    ellipse(c, x, y, 6, 6, PALETTE.gold);
    ellipse(c, x - 1.6, y - 1.6, 2.2, 2.2, '#fff3b0');
  }
  // Beacon pillar and bouncing diamond over the objective.
  const pulse = 1 + Math.sin(t * 3.4) * 0.12;
  const grad = c.createLinearGradient(0, target.y - 260, 0, target.y);
  grad.addColorStop(0, 'rgba(242,193,78,0)'); grad.addColorStop(1, 'rgba(242,193,78,0.4)');
  c.fillStyle = grad; c.fillRect(target.x - 13, target.y - 260, 26, 260);
  c.strokeStyle = 'rgba(242,193,78,0.9)'; c.lineWidth = 4;
  c.beginPath(); c.ellipse(target.x, target.y, 44 * pulse, 19 * pulse, 0, 0, 7); c.stroke();
  const dy = target.y - 118 + Math.sin(t * 3) * 9;
  c.fillStyle = PALETTE.gold;
  c.beginPath(); c.moveTo(target.x, dy - 24); c.lineTo(target.x + 16, dy); c.lineTo(target.x, dy + 24); c.lineTo(target.x - 16, dy); c.closePath(); c.fill();
  c.strokeStyle = '#8a5f14'; c.lineWidth = 3; c.stroke();
  ellipse(c, target.x, dy, 5, 5, '#fff8dc');
}

function drawParticles(c, pool) {
  for (const p of pool) {
    const fade = 1 - p.life / p.maxLife;
    c.globalAlpha = clamp(fade * 1.4, 0, 1);
    if (p.kind === 'leaf') {
      c.save(); c.translate(p.x, p.y); c.rotate(p.life * 4 + p.seed);
      ellipse(c, 0, 0, p.size, p.size * 0.55, p.color); c.restore();
    } else if (p.kind === 'smoke') {
      ellipse(c, p.x, p.y, p.size, p.size * 0.8, 'rgba(240,240,240,0.5)');
    } else if (p.kind === 'dust') {
      ellipse(c, p.x, p.y, p.size, p.size * 0.7, 'rgba(216,190,150,0.55)');
    } else if (p.kind === 'confetti') {
      c.save(); c.translate(p.x, p.y); c.rotate(p.life * 9 + p.seed);
      c.fillStyle = p.color; c.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); c.restore();
    } else if (p.kind === 'firefly') {
      const glow = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, 11);
      glow.addColorStop(0, 'rgba(255,240,160,0.8)'); glow.addColorStop(1, 'rgba(255,240,160,0)');
      c.fillStyle = glow; c.beginPath(); c.arc(p.x, p.y, 11, 0, 7); c.fill();
    } else {
      ellipse(c, p.x, p.y, p.size, p.size, p.color);
    }
  }
  c.globalAlpha = 1;
}

// ---- the frame -------------------------------------------------------------
export function drawWorld(c, game) {
  const { view, t } = game;
  const light = lightAt(game.hour);
  const sunDx = clamp((game.hour - 12) * 4, -26, 26);
  c.save();
  c.scale(view.zoom, view.zoom);
  c.translate(-view.x, -view.y);
  // Terrain slice.
  c.drawImage(game.terrain, view.x * 0.5, view.y * 0.5, view.w * 0.5, view.h * 0.5, view.x, view.y, view.w, view.h);
  // Animated water glints over the painted sea, lake and river.
  c.strokeStyle = `rgba(230,250,252,${0.35 + light.day * 0.3})`; c.lineWidth = 2.6; c.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const gx = view.x + hash2(i, (t * 0.5) | 0, 31) * view.w;
    const gy = view.y + hash2(i, (t * 0.5) | 0, 47) * view.h;
    if (isWater(biomeAt(gx, gy))) {
      const w = 12 + hash2(i, 3, 5) * 22;
      c.beginPath(); c.moveTo(gx - w / 2, gy); c.quadraticCurveTo(gx, gy - 4, gx + w / 2, gy); c.stroke();
    }
  }
  drawRoute(c, game.focus, game.target, t);
  drawCollectibles(c, game.world, t, view);
  if (game.player.clickTarget) {
    const ct = game.player.clickTarget;
    c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 3;
    c.beginPath(); c.ellipse(ct.x, ct.y, 16 + Math.sin(t * 6) * 3, 8, 0, 0, 7); c.stroke();
  }

  // Y-sorted drawables so trees, houses and people overlap correctly.
  const items = [];
  const inView = (x, y, pad = 190) => x > view.x - pad && x < view.x + view.w + pad && y > view.y - pad && y < view.y + view.h + pad;
  for (const d of game.world.decor) if (inView(d.x, d.y)) items.push({ y: d.y, draw: () => drawTree(c, d, t, sunDx) });
  for (const b of game.world.buildings) if (inView(b.x, b.y, 240)) items.push({ y: b.y + 26, draw: () => drawHouse(c, b, t, sunDx) });
  for (const l of game.world.lamps) if (inView(l.x, l.y, 90)) items.push({ y: l.y, draw: () => drawLampPost(c, l) });
  for (const town of TOWNS) if (inView(town.x, town.y, 320)) {
    items.push({ y: town.y + 4, draw: () => drawFountain(c, town.x, town.y, t) });
    items.push({ y: town.y - 400, draw: () => namePlate(c, town.x, town.y - 212, town.name) });
  }
  for (const lm of LANDMARKS) if (inView(lm.x, lm.y, 460)) items.push({ y: lm.y + 30, draw: () => drawLandmark(c, lm, t, sunDx) });
  for (const s of game.animals.sheep) if (inView(s.x, s.y, 80)) items.push({ y: s.y, draw: () => drawSheep(c, s, t) });
  for (const d of game.animals.ducks) if (inView(d.x, d.y, 80)) items.push({ y: d.y, draw: () => drawDuck(c, d, t) });
  for (const n of game.folk) if (inView(n.x, n.y, 90)) {
    const near = dist(n.x, n.y, game.focus.x, game.focus.y) < 300;
    items.push({ y: n.y, draw: () => drawPerson(c, near ? n : { ...n, name: null }, t, { coat: n.color }) });
  }
  for (const v of game.world.vehicles) if (inView(v.x, v.y, 160)) {
    items.push({ y: v.y + 16, draw: () => drawBuggy(c, v, t, game.player.vehicle === v) });
  }
  if (!game.player.vehicle) {
    items.push({
      y: game.player.y + 2,
      draw: () => drawPerson(c, game.player, t, { coat: '#2e8a8a', hat: true, scarf: true, backpack: true }),
    });
  }
  items.sort((a, b) => a.y - b.y);
  for (const item of items) item.draw();
  drawParticles(c, game.particles.filter((p) => p.kind !== 'firefly'));

  // Butterflies and birds fly above everything, shadows on the ground.
  for (const f of game.animals.butterflies) {
    if (!inView(f.x, f.y, 60) || light.day < 0.25) continue;
    const flap = Math.abs(Math.sin(t * 14 + f.seed)) * 7 + 2;
    ellipse(c, f.x - flap * 0.6, f.y - 26, flap, 5, f.seed % 2 ? '#f28bb4' : '#7fb8e8');
    ellipse(c, f.x + flap * 0.6, f.y - 26, flap, 5, f.seed % 2 ? '#f7a8cc' : '#a8d0f0');
  }
  for (const b of game.animals.birds) {
    if (!inView(b.x, b.y, 80)) continue;
    const flap = Math.sin(t * 9 + b.seed) * 9;
    ellipse(c, b.x + 26, b.y + 44, 15, 5, 'rgba(30,50,35,0.2)');
    c.strokeStyle = '#33424f'; c.lineWidth = 3.6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(b.x - 17, b.y - flap); c.quadraticCurveTo(b.x - 6, b.y + 3, b.x, b.y);
    c.quadraticCurveTo(b.x + 6, b.y + 3, b.x + 17, b.y - flap); c.stroke();
  }
  c.restore();

  // Day/night tint, then the lights that shine through it.
  c.fillStyle = light.tint; c.fillRect(0, 0, view.screenW, view.screenH);
  if (light.day < 0.92) drawNightLights(c, game, 1 - light.day);
  // Gentle vignette for a finished, storybook frame.
  const vg = c.createRadialGradient(view.screenW / 2, view.screenH / 2, view.screenH * 0.52, view.screenW / 2, view.screenH / 2, view.screenH * 0.98);
  vg.addColorStop(0, 'rgba(10,16,24,0)'); vg.addColorStop(1, 'rgba(10,16,24,0.30)');
  c.fillStyle = vg; c.fillRect(0, 0, view.screenW, view.screenH);
  return light;
}

function glowDot(c, x, y, r, color) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color); g.addColorStop(1, 'rgba(255,210,110,0)');
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
}

function drawNightLights(c, game, darkness) {
  const { view, t } = game;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.scale(view.zoom, view.zoom);
  c.translate(-view.x, -view.y);
  const inView = (x, y, pad = 260) => x > view.x - pad && x < view.x + view.w + pad && y > view.y - pad && y < view.y + view.h + pad;
  for (const l of game.world.lamps) {
    if (inView(l.x, l.y)) glowDot(c, l.x, l.y - 58, 92 * darkness + 20, `rgba(255,205,105,${0.5 * darkness})`);
  }
  for (const b of game.world.buildings) {
    if (!inView(b.x, b.y)) continue;
    for (const dx of [-b.w * 0.32, b.w * 0.32]) {
      glowDot(c, b.x + dx, b.y + 8, 46 * darkness + 8, `rgba(255,215,130,${0.42 * darkness})`);
    }
  }
  // The lighthouse beam sweeps the coast.
  const lh = LANDMARKS[0];
  if (inView(lh.x, lh.y, 900)) {
    const a = t * 0.32;
    for (const dir of [0, Math.PI]) {
      const grad = c.createLinearGradient(lh.x, lh.y - 236, lh.x + Math.cos(a + dir) * 760, lh.y - 236 + Math.sin(a + dir) * 760);
      grad.addColorStop(0, `rgba(255,240,180,${0.5 * darkness})`); grad.addColorStop(1, 'rgba(255,240,180,0)');
      c.fillStyle = grad;
      c.beginPath(); c.moveTo(lh.x, lh.y - 236);
      c.lineTo(lh.x + Math.cos(a + dir - 0.09) * 760, lh.y - 236 + Math.sin(a + dir - 0.09) * 760);
      c.lineTo(lh.x + Math.cos(a + dir + 0.09) * 760, lh.y - 236 + Math.sin(a + dir + 0.09) * 760);
      c.closePath(); c.fill();
    }
    glowDot(c, lh.x, lh.y - 236, 130 * darkness + 30, `rgba(255,240,180,${0.65 * darkness})`);
  }
  // Buggy headlights.
  const v = game.player.vehicle;
  if (v) {
    for (const side of [-16, 16]) {
      const hx = v.x + Math.cos(v.angle) * 52 - Math.sin(v.angle) * side;
      const hy = v.y + Math.sin(v.angle) * 52 + Math.cos(v.angle) * side;
      const ex = hx + Math.cos(v.angle) * 330, ey = hy + Math.sin(v.angle) * 330;
      const grad = c.createLinearGradient(hx, hy, ex, ey);
      grad.addColorStop(0, `rgba(255,244,190,${0.55 * darkness})`); grad.addColorStop(1, 'rgba(255,244,190,0)');
      c.fillStyle = grad;
      c.beginPath(); c.moveTo(hx, hy);
      c.lineTo(ex - Math.sin(v.angle) * 74, ey + Math.cos(v.angle) * 74);
      c.lineTo(ex + Math.sin(v.angle) * 74, ey - Math.cos(v.angle) * 74);
      c.closePath(); c.fill();
    }
  }
  drawParticles(c, game.particles.filter((p) => p.kind === 'firefly'));
  c.restore();
  // Stars.
  if (darkness > 0.45) {
    for (let i = 0; i < 130; i++) {
      const sx = hash2(i, 3, 71) * view.screenW, sy = hash2(i, 9, 73) * view.screenH * 0.72;
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(game.t * 1.6 + i));
      c.fillStyle = `rgba(255,250,225,${(darkness - 0.4) * tw})`;
      c.beginPath(); c.arc(sx, sy, hash2(i, 5, 79) * 1.7 + 0.7, 0, 7); c.fill();
    }
    // A crescent moon.
    const mx = view.screenW * 0.70, my = 96;
    glowDot(c, mx, my, 86, `rgba(240,244,255,${0.35 * darkness})`);
    c.fillStyle = `rgba(247,243,220,${darkness})`;
    c.beginPath();
    c.arc(mx, my, 27, Math.PI * 0.35, Math.PI * 1.65);
    c.arc(mx + 14, my - 4, 22, Math.PI * 1.55, Math.PI * 0.45, true);
    c.closePath(); c.fill();
  }
}
