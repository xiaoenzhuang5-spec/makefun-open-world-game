// HUD and screens: hearts, stamina, coins, compass, minimap, the quest
// panel, banners for discoveries, the parchment big map, and the title.
// Everything is drawn large and high-contrast so the game reads at a glance.

import { WORLD, LANDMARKS, TOWNS, PALETTE } from './config.js';
import { clamp, dist } from './random.js';
import { currentQuest, questText } from './quests.js';

function panel(c, x, y, w, h, r = 16) {
  c.fillStyle = PALETTE.panel;
  c.beginPath(); c.roundRect(x, y, w, h, r); c.fill();
  c.strokeStyle = PALETTE.panelEdge; c.lineWidth = 2;
  c.beginPath(); c.roundRect(x, y, w, h, r); c.stroke();
}
function text(c, str, x, y, font, color = PALETTE.parchment, align = 'left') {
  c.font = font; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle';
  c.fillText(str, x, y);
}
function heart(c, x, y, s, filled) {
  c.fillStyle = filled ? PALETTE.heart : 'rgba(255,255,255,0.22)';
  c.beginPath();
  c.moveTo(x, y + s * 0.85);
  c.bezierCurveTo(x - s * 1.25, y, x - s * 0.62, y - s * 0.95, x, y - s * 0.3);
  c.bezierCurveTo(x + s * 0.62, y - s * 0.95, x + s * 1.25, y, x, y + s * 0.85);
  c.fill();
  if (filled) { c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.arc(x - s * 0.38, y - s * 0.32, s * 0.2, 0, 7); c.fill(); }
}
export function phaseName(hour) {
  if (hour < 5 || hour >= 20.5) return 'Night';
  if (hour < 7.5) return 'Dawn';
  if (hour < 11.5) return 'Morning';
  if (hour < 14.5) return 'Midday';
  if (hour < 17.5) return 'Afternoon';
  return 'Golden hour';
}

function drawStatus(c, game) {
  const p = game.player;
  panel(c, 18, 18, 318, 104);
  text(c, 'AUREL VALE', 38, 44, '700 25px Georgia, serif', PALETTE.gold);
  text(c, `Lv ${p.level}`, 312, 44, '700 20px system-ui, sans-serif', PALETTE.parchment, 'right');
  for (let i = 0; i < p.maxHearts; i++) heart(c, 52 + i * 34, 82, 13, i < Math.ceil(p.hearts));
  // Stamina bar.
  c.fillStyle = 'rgba(255,255,255,0.16)';
  c.beginPath(); c.roundRect(38, 100, 150, 11, 6); c.fill();
  c.fillStyle = PALETTE.stamina;
  c.beginPath(); c.roundRect(38, 100, 150 * clamp(p.stamina, 0, 1), 11, 6); c.fill();
  // Coins.
  c.fillStyle = PALETTE.coin; c.beginPath(); c.arc(222, 104, 12, 0, 7); c.fill();
  c.fillStyle = '#ffe98a'; c.beginPath(); c.arc(222, 104, 8, 0, 7); c.fill();
  text(c, 'A', 222, 105, '700 11px Georgia, serif', '#c98f2d', 'center');
  text(c, String(p.coins), 244, 105, '700 22px system-ui, sans-serif');
}

function drawCompass(c, game) {
  const { screenW } = game.view;
  const cx = screenW / 2;
  panel(c, cx - 190, 16, 380, 46, 23);
  const heading = game.heading; // radians, 0 = east
  const dirs = [['E', 0], ['SE', Math.PI / 4], ['S', Math.PI / 2], ['SW', 3 * Math.PI / 4],
    ['W', Math.PI], ['NW', -3 * Math.PI / 4], ['N', -Math.PI / 2], ['NE', -Math.PI / 4]];
  for (const [label, ang] of dirs) {
    let rel = ang - heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    if (Math.abs(rel) > 1.15) continue;
    const x = cx + rel * 150;
    const main = label.length === 1;
    text(c, label, x, 39, main ? '700 21px Georgia, serif' : '600 15px system-ui, sans-serif',
      label === 'N' ? '#ef5d6a' : main ? PALETTE.parchment : 'rgba(247,236,210,0.6)', 'center');
  }
  c.fillStyle = PALETTE.gold;
  c.beginPath(); c.moveTo(cx - 7, 64); c.lineTo(cx + 7, 64); c.lineTo(cx, 74); c.closePath(); c.fill();
}

function drawMinimap(c, game) {
  const { screenW } = game.view;
  const cx = screenW - 128, cy = 128, r = 104;
  const range = 980; // world units from centre to rim
  const scale = r / range;
  c.save();
  c.beginPath(); c.arc(cx, cy, r, 0, 7); c.clip();
  const fx = game.focus.x, fy = game.focus.y;
  c.drawImage(game.terrain,
    (fx - range) * 0.5, (fy - range) * 0.5, range, range,
    cx - r, cy - r, r * 2, r * 2);
  const toMini = (x, y) => [cx + (x - fx) * scale, cy + (y - fy) * scale];
  if (game.target) {
    const [tx, ty] = toMini(game.target.x, game.target.y);
    c.strokeStyle = 'rgba(242,193,78,0.9)'; c.lineWidth = 3; c.setLineDash([2, 7]); c.lineCap = 'round';
    c.beginPath(); c.moveTo(cx, cy); c.lineTo(clamp(tx, cx - r, cx + r), clamp(ty, cy - r, cy + r)); c.stroke();
    c.setLineDash([]);
    const mx = clamp(tx, cx - r + 14, cx + r - 14), my = clamp(ty, cy - r + 14, cy + r - 14);
    c.fillStyle = PALETTE.gold;
    c.beginPath(); c.moveTo(mx, my - 11); c.lineTo(mx + 8, my); c.lineTo(mx, my + 11); c.lineTo(mx - 8, my); c.closePath(); c.fill();
    c.strokeStyle = '#8a5f14'; c.lineWidth = 2; c.stroke();
  }
  for (const lm of LANDMARKS) {
    const [x, y] = toMini(lm.x, lm.y);
    if (dist(x, y, cx, cy) > r - 8) continue;
    c.fillStyle = game.discovered.has(lm.id) ? '#ffffff' : 'rgba(255,255,255,0.45)';
    c.beginPath(); c.arc(x, y, 4.5, 0, 7); c.fill();
    c.strokeStyle = 'rgba(24,34,44,0.7)'; c.lineWidth = 1.6; c.stroke();
  }
  for (const town of TOWNS) {
    const [x, y] = toMini(town.x, town.y);
    if (dist(x, y, cx, cy) > r - 8) continue;
    c.fillStyle = '#f2c14e'; c.fillRect(x - 4, y - 4, 8, 8);
    c.strokeStyle = 'rgba(24,34,44,0.7)'; c.strokeRect(x - 4, y - 4, 8, 8);
  }
  // Player arrow.
  c.save(); c.translate(cx, cy); c.rotate(game.heading + Math.PI / 2);
  c.fillStyle = '#ffffff';
  c.beginPath(); c.moveTo(0, -13); c.lineTo(8, 9); c.lineTo(0, 4); c.lineTo(-8, 9); c.closePath(); c.fill();
  c.strokeStyle = '#22303c'; c.lineWidth = 2; c.stroke();
  c.restore();
  c.restore();
  c.strokeStyle = PALETTE.gold; c.lineWidth = 3.5;
  c.beginPath(); c.arc(cx, cy, r, 0, 7); c.stroke();
  c.strokeStyle = 'rgba(24,34,44,0.8)'; c.lineWidth = 7;
  c.beginPath(); c.arc(cx, cy, r + 5, 0, 7); c.stroke();
  text(c, 'N', cx, cy - r - 16, '700 19px Georgia, serif', '#ef5d6a', 'center');
  // Clock under the minimap.
  const hh = String(Math.floor(game.hour)).padStart(2, '0');
  const mm = String(Math.floor((game.hour % 1) * 60)).padStart(2, '0');
  panel(c, cx - 92, cy + r + 18, 184, 42, 21);
  const isDay = game.hour > 6 && game.hour < 19.5;
  c.fillStyle = isDay ? PALETTE.gold : '#e8ecf5';
  c.beginPath(); c.arc(cx - 62, cy + r + 39, 11, 0, 7); c.fill();
  if (!isDay) { c.fillStyle = 'rgba(24,34,44,0.92)'; c.beginPath(); c.arc(cx - 57, cy + r + 35, 9, 0, 7); c.fill(); }
  text(c, `${hh}:${mm} · ${phaseName(game.hour)}`, cx + 14, cy + r + 40, '600 17px system-ui, sans-serif', PALETTE.parchment, 'center');
}

function drawQuestPanel(c, game) {
  const { screenH } = game.view;
  const q = currentQuest(game.quest);
  const y = screenH - 148;
  panel(c, 18, y, 470, 130);
  c.fillStyle = PALETTE.gold;
  c.beginPath(); c.moveTo(52, y + 24); c.lineTo(63, y + 38); c.lineTo(52, y + 52); c.lineTo(41, y + 38); c.closePath(); c.fill();
  text(c, q ? `QUEST ${game.quest.index + 1} OF 6` : 'THE VALE IS YOURS', 78, y + 32, '700 15px system-ui, sans-serif', 'rgba(242,193,78,0.95)');
  text(c, q ? q.title : 'Free Roam', 78, y + 60, '700 27px Georgia, serif');
  // Wrap the objective text to two lines.
  const words = questText(game.quest).split(' ');
  let line = '', lines = [];
  c.font = '500 18px system-ui, sans-serif';
  for (const w of words) {
    if (c.measureText(`${line} ${w}`).width > 420 && line) { lines.push(line); line = w; } else line = line ? `${line} ${w}` : w;
  }
  lines.push(line);
  lines.slice(0, 2).forEach((l, i) => text(c, l, 38, y + 92 + i * 24, '500 18px system-ui, sans-serif', 'rgba(247,236,210,0.92)'));
  if (game.target) {
    const d = Math.round(dist(game.focus.x, game.focus.y, game.target.x, game.target.y) / 10);
    panel(c, 18, y - 52, 300, 42, 21);
    text(c, `◆ ${game.target.label} · ${d} m`, 168, y - 30, '700 17px system-ui, sans-serif', PALETTE.gold, 'center');
  }
}

function drawControlsHint(c, game) {
  const { screenW, screenH } = game.view;
  const driving = !!game.player.vehicle;
  panel(c, screenW - 372, screenH - 64, 354, 46, 23);
  text(c, driving ? 'W A S D drive · E step out · M map' : 'WASD walk · Shift sprint · E interact · M map',
    screenW - 195, screenH - 40, '600 16.5px system-ui, sans-serif', 'rgba(247,236,210,0.92)', 'center');
  if (driving) {
    const kmh = Math.round(Math.abs(game.player.vehicle.speed) * 0.16);
    panel(c, screenW - 240, screenH - 196, 222, 118);
    text(c, String(kmh), screenW - 150, screenH - 146, '700 54px Georgia, serif', PALETTE.parchment, 'center');
    text(c, 'km/h', screenW - 150, screenH - 106, '600 16px system-ui, sans-serif', 'rgba(247,236,210,0.75)', 'center');
    text(c, game.player.vehicle.name.toUpperCase(), screenW - 129, screenH - 182, '700 14px system-ui, sans-serif', PALETTE.gold, 'center');
  }
}

function drawBanner(c, game) {
  if (!game.banner) return;
  const { screenW } = game.view;
  const a = clamp(game.bannerT, 0, 1);
  c.globalAlpha = a;
  text(c, game.banner.kicker, screenW / 2, 118, '700 17px system-ui, sans-serif', PALETTE.gold, 'center');
  c.shadowColor = 'rgba(0,0,0,0.55)'; c.shadowBlur = 14;
  text(c, game.banner.title, screenW / 2, 156, '700 46px Georgia, serif', '#ffffff', 'center');
  c.shadowBlur = 0;
  if (game.banner.sub) text(c, game.banner.sub, screenW / 2, 192, '500 20px system-ui, sans-serif', PALETTE.parchment, 'center');
  c.globalAlpha = 1;
}

function drawPromptAndSpeech(c, game) {
  const { screenW, screenH } = game.view;
  if (game.prompt) {
    c.font = '700 19px system-ui, sans-serif';
    const w = c.measureText(game.prompt).width + 84;
    panel(c, screenW / 2 - w / 2, screenH - 118, w, 48, 24);
    c.fillStyle = PALETTE.gold;
    c.beginPath(); c.roundRect(screenW / 2 - w / 2 + 14, screenH - 108, 34, 28, 8); c.fill();
    text(c, 'E', screenW / 2 - w / 2 + 31, screenH - 93, '700 18px system-ui, sans-serif', '#22303c', 'center');
    text(c, game.prompt, screenW / 2 + 24, screenH - 93, '700 19px system-ui, sans-serif', PALETTE.parchment, 'center');
  }
  if (game.speech) {
    const s = game.speech;
    const sx = (s.x - game.view.x) * game.view.zoom;
    const sy = (s.y - game.view.y) * game.view.zoom - 128;
    c.font = '500 18px system-ui, sans-serif';
    const w = Math.min(580, c.measureText(s.line).width + 48);
    panel(c, sx - w / 2, sy - 58, w, 66, 16);
    c.fillStyle = PALETTE.panel;
    c.beginPath(); c.moveTo(sx - 10, sy + 8); c.lineTo(sx + 10, sy + 8); c.lineTo(sx, sy + 24); c.closePath(); c.fill();
    text(c, s.name, sx - w / 2 + 20, sy - 38, '700 16px system-ui, sans-serif', PALETTE.gold);
    text(c, s.line, sx, sy - 12, '500 17.5px system-ui, sans-serif', PALETTE.parchment, 'center');
  }
  // Edge arrow toward an off-screen objective.
  if (game.target && !game.mapOpen) {
    const tx = (game.target.x - game.view.x) * game.view.zoom;
    const ty = (game.target.y - game.view.y) * game.view.zoom;
    if (tx < 40 || tx > screenW - 40 || ty < 40 || ty > screenH - 40) {
      const cx = screenW / 2, cy = screenH / 2;
      const ang = Math.atan2(ty - cy, tx - cx);
      const ex = clamp(tx, 64, screenW - 64), ey = clamp(ty, 96, screenH - 96);
      c.save(); c.translate(ex, ey); c.rotate(ang);
      c.fillStyle = PALETTE.gold;
      c.beginPath(); c.moveTo(20, 0); c.lineTo(-12, -13); c.lineTo(-5, 0); c.lineTo(-12, 13); c.closePath(); c.fill();
      c.strokeStyle = '#8a5f14'; c.lineWidth = 2.5; c.stroke();
      c.restore();
    }
  }
}

export function drawHud(c, game) {
  if (game.titleOpen) { drawTitle(c, game); return; }
  if (game.mapOpen) { drawBigMap(c, game); return; }
  if (game.helpOpen) { drawHelp(c, game); return; }
  drawStatus(c, game);
  drawCompass(c, game);
  drawMinimap(c, game);
  drawQuestPanel(c, game);
  drawControlsHint(c, game);
  drawBanner(c, game);
  drawPromptAndSpeech(c, game);
}

// The parchment map: terrain, every named place, the route, and you.
export function drawBigMap(c, game) {
  const { screenW, screenH } = game.view;
  c.fillStyle = 'rgba(12,18,26,0.62)'; c.fillRect(0, 0, screenW, screenH);
  const mh = Math.min(screenH - 196, 760), mw = mh * (WORLD.w / WORLD.h);
  const mx = (screenW - mw) / 2, my = (screenH - mh) / 2 + 16;
  c.fillStyle = '#e9d9b4';
  c.beginPath(); c.roundRect(mx - 18, my - 64, mw + 36, mh + 110, 22); c.fill();
  c.strokeStyle = '#a98d5f'; c.lineWidth = 4;
  c.beginPath(); c.roundRect(mx - 18, my - 64, mw + 36, mh + 110, 22); c.stroke();
  text(c, 'Map of Aurel Vale', screenW / 2, my - 34, '700 34px Georgia, serif', '#4a3820', 'center');
  c.save();
  c.beginPath(); c.roundRect(mx, my, mw, mh, 12); c.clip();
  c.drawImage(game.terrain, 0, 0, WORLD.w * 0.5, WORLD.h * 0.5, mx, my, mw, mh);
  const px = (x) => mx + (x / WORLD.w) * mw;
  const py = (y) => my + (y / WORLD.h) * mh;
  if (game.target) {
    c.strokeStyle = '#b83a3a'; c.lineWidth = 4; c.setLineDash([3, 11]); c.lineCap = 'round';
    c.beginPath(); c.moveTo(px(game.focus.x), py(game.focus.y));
    c.quadraticCurveTo(px((game.focus.x + game.target.x) / 2), py((game.focus.y + game.target.y) / 2) - 26,
      px(game.target.x), py(game.target.y));
    c.stroke(); c.setLineDash([]);
    const tx = px(game.target.x), ty = py(game.target.y);
    c.fillStyle = '#b83a3a';
    c.beginPath(); c.moveTo(tx, ty - 17); c.lineTo(tx + 12, ty); c.lineTo(tx, ty + 17); c.lineTo(tx - 12, ty); c.closePath(); c.fill();
    c.strokeStyle = '#ffffff'; c.lineWidth = 2.5; c.stroke();
  }
  const label = (x, y, name, found, big) => {
    c.font = big ? '700 21px Georgia, serif' : '700 18px Georgia, serif';
    const w = c.measureText(name).width + 20;
    c.fillStyle = 'rgba(247,236,210,0.92)';
    c.beginPath(); c.roundRect(x - w / 2, y - 15, w, 30, 15); c.fill();
    c.strokeStyle = 'rgba(122,90,50,0.75)'; c.lineWidth = 2;
    c.beginPath(); c.roundRect(x - w / 2, y - 15, w, 30, 15); c.stroke();
    text(c, `${found ? '✓ ' : ''}${name}`, x, y + 1, c.font, '#4a3820', 'center');
  };
  for (const lm of LANDMARKS) {
    const x = px(lm.x), y = py(lm.y);
    c.fillStyle = game.discovered.has(lm.id) ? '#b83a3a' : '#7a6a52';
    c.beginPath(); c.arc(x, y, 7, 0, 7); c.fill();
    c.strokeStyle = '#ffffff'; c.lineWidth = 2.5; c.stroke();
    const off = { port: [-46, -34], shrine: [42, -38], market: [0, -34], lighthouse: [36, -34], mill: [92, -30], castle: [58, -16] }[lm.id] || [0, -30];
    label(x + off[0], y + off[1], lm.name, game.discovered.has(lm.id), false);
  }
  for (const town of TOWNS) {
    const x = px(town.x), y = py(town.y);
    c.fillStyle = '#c98f2d'; c.fillRect(x - 7, y - 7, 14, 14);
    c.strokeStyle = '#ffffff'; c.lineWidth = 2.5; c.strokeRect(x - 7, y - 7, 14, 14);
    const off = { lumenport: [26, 46], frosthaven: [-52, -40] }[town.id] || [0, 34];
    label(x + off[0], y + off[1], town.name, true, true);
  }
  // You are here.
  const ux = px(game.focus.x), uy = py(game.focus.y);
  c.save(); c.translate(ux, uy); c.rotate(game.heading + Math.PI / 2);
  c.fillStyle = '#22303c';
  c.beginPath(); c.moveTo(0, -17); c.lineTo(11, 12); c.lineTo(0, 5); c.lineTo(-11, 12); c.closePath(); c.fill();
  c.strokeStyle = '#ffffff'; c.lineWidth = 2.5; c.stroke();
  c.restore();
  text(c, 'YOU', ux, uy - 30, '700 15px system-ui, sans-serif', '#22303c', 'center');
  c.restore();
  const found = game.discovered.size;
  text(c, `Landmarks discovered ${found} of ${LANDMARKS.length}   ·   M or Esc to close   ·   ◆ quest route`,
    screenW / 2, my + mh + 26, '600 18px system-ui, sans-serif', '#5a4632', 'center');
}

function drawHelp(c, game) {
  const { screenW, screenH } = game.view;
  c.fillStyle = 'rgba(12,18,26,0.55)'; c.fillRect(0, 0, screenW, screenH);
  panel(c, screenW / 2 - 330, screenH / 2 - 262, 660, 524, 22);
  text(c, 'How to roam Aurel Vale', screenW / 2, screenH / 2 - 214, '700 32px Georgia, serif', PALETTE.gold, 'center');
  const rows = [
    ['W A S D / arrows', 'Walk, swim, and steer the buggy'],
    ['Shift', 'Sprint (watch your stamina)'],
    ['E', 'Drive / step out / talk to townsfolk'],
    ['M', 'Open the parchment map of the vale'],
    ['Mouse click', 'Walk to a spot · wheel zooms the camera'],
    ['Space', 'Hop (and honk, in the buggy)'],
    ['H', 'This help · Esc closes panels'],
    ['', 'Follow the gold dotted route to your quest.'],
    ['', 'Coins, apples, sunpetals and gems hide everywhere;'],
    ['', 'landmarks reward the curious. Night is for lamplight.'],
  ];
  rows.forEach(([k, v], i) => {
    const y = screenH / 2 - 158 + i * 42;
    if (k) text(c, k, screenW / 2 - 290, y, '700 19px system-ui, sans-serif', PALETTE.gold);
    text(c, v, screenW / 2 - 40, y, '500 19px system-ui, sans-serif');
  });
}

function drawTitle(c, game) {
  const { screenW, screenH } = game.view;
  const grad = c.createLinearGradient(0, 0, 0, screenH);
  grad.addColorStop(0, 'rgba(16,28,44,0.62)');
  grad.addColorStop(0.55, 'rgba(16,28,44,0.30)');
  grad.addColorStop(1, 'rgba(16,28,44,0.66)');
  c.fillStyle = grad; c.fillRect(0, 0, screenW, screenH);
  text(c, '✦  AN OPEN-WORLD ERRAND  ✦', screenW / 2, screenH * 0.20, '700 19px system-ui, sans-serif', PALETTE.gold, 'center');
  c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 22;
  text(c, 'AUREL VALE', screenW / 2, screenH * 0.20 + 78, '700 104px Georgia, serif', '#ffffff', 'center');
  c.shadowBlur = 0;
  text(c, 'One vale, three towns, eight landmarks — and a buggy with your name on it.',
    screenW / 2, screenH * 0.20 + 148, 'italic 500 24px Georgia, serif', PALETTE.parchment, 'center');
  const chips = ['🗺  Big parchment map', '🚙  Drive anywhere', '◆  Six-quest story', '☀  Day & night'];
  c.font = '600 18px system-ui, sans-serif';
  const widths = chips.map((s) => c.measureText(s).width + 40);
  let x = screenW / 2 - widths.reduce((a, b) => a + b + 14, -14) / 2;
  chips.forEach((s, i) => {
    panel(c, x, screenH * 0.20 + 186, widths[i], 46, 23);
    text(c, s, x + widths[i] / 2, screenH * 0.20 + 210, '600 18px system-ui, sans-serif', PALETTE.parchment, 'center');
    x += widths[i] + 14;
  });
  const pulse = 0.72 + Math.sin(game.t * 3.2) * 0.28;
  c.globalAlpha = pulse;
  text(c, 'Click or press Enter to begin', screenW / 2, screenH - 128, '700 27px Georgia, serif', '#ffffff', 'center');
  c.globalAlpha = 1;
  text(c, 'WASD walk · E drive & talk · M map · Shift sprint · H help',
    screenW / 2, screenH - 84, '500 18px system-ui, sans-serif', 'rgba(247,236,210,0.9)', 'center');
}
