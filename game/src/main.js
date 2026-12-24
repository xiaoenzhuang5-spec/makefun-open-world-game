// Aurel Vale — an original open-world errand across one hand-placed vale.
// Walk or drive between three towns and eight landmarks, follow the gold
// route through a six-quest story, and roam free under a turning sky.
// This file wires the world, people, quests, input, sound and rendering
// together and runs the game loop.

import { WORLD, LANDMARKS, TOWNS, DAY_LENGTH } from './config.js';
import { generateWorld, biomeAt, isWater, roadDistance, resolveCollisions } from './world.js';
import { makePlayer, makeTownsfolk, updateTownsfolk, makeAnimals, updateAnimals, makeParticles, spawnParticle, updateParticles, burstConfetti } from './entities.js';
import { makeQuestState, currentQuest, questTarget } from './quests.js';
import { makeTerrainCanvas, drawWorld } from './render.js';
import { drawHud } from './hud.js';
import { makeInput } from './input.js';
import { initAudio, setEngine, sfxCoin, sfxPickup, sfxQuest, sfxDiscover, sfxDoor, sfxBird } from './audio.js';
import { clamp, lerp, dist } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);

const game = {
  world: generateWorld(),
  terrain: makeTerrainCanvas(),
  player: makePlayer(),
  folk: makeTownsfolk(),
  animals: makeAnimals(),
  particles: makeParticles(),
  quest: makeQuestState(),
  discovered: new Set(),
  townsSeen: new Set(['lumenport']),
  hour: 9.2, t: 0, heading: -Math.PI / 2,
  view: { x: 0, y: 0, w: 1600, h: 900, zoom: 1, screenW: 1600, screenH: 900 },
  camX: 1030, camY: 2340, zoomTarget: 1,
  target: null, prompt: null, speech: null, banner: null, bannerT: 0,
  mapOpen: false, helpOpen: false, titleOpen: true, frozenTime: false, staged: false,
  focus: { x: 1030, y: 2340 },
};
game.quest.px = game.player.x; game.quest.py = game.player.y;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  canvas.style.width = `${innerWidth}px`;
  canvas.style.height = `${innerHeight}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  game.view.screenW = innerWidth;
  game.view.screenH = innerHeight;
  if (!params.has('shot')) game.zoomTarget = clamp(innerWidth / 1600, 0.68, 1.12);
}
window.addEventListener('resize', resize);
resize();

function showBanner(kicker, title, sub) {
  game.banner = { kicker, title, sub };
  game.bannerT = 4.2;
}

function gainXp(amount) {
  const p = game.player;
  p.xp += amount;
  while (p.xp >= p.level * 100) {
    p.xp -= p.level * 100;
    p.level += 1;
    p.maxHearts = Math.min(8, p.maxHearts + (p.level % 2 ? 1 : 0));
    p.hearts = p.maxHearts;
    showBanner('LEVEL UP', `Explorer level ${p.level}`, 'Hearts refilled — the vale feels smaller already.');
  }
}

const input = makeInput(canvas, {
  onKey(k) {
    initAudio();
    if (game.titleOpen) {
      if (k === 'enter' || k === ' ' || 'wasd'.includes(k)) { game.titleOpen = false; sfxDiscover(); }
      return;
    }
    if (k === 'm') { game.mapOpen = !game.mapOpen; sfxDoor(); }
    else if (k === 'h') game.helpOpen = !game.helpOpen;
    else if (k === 'escape') { game.mapOpen = false; game.helpOpen = false; }
    else if (k === 'e') interact();
    else if (k === ' ') { if (game.player.vehicle) sfxBird(); else hop(); }
  },
  onPointer(sx, sy) {
    initAudio();
    if (game.titleOpen) { game.titleOpen = false; sfxDiscover(); return; }
    if (game.mapOpen || game.helpOpen) return;
    if (game.player.vehicle) return;
    game.player.clickTarget = {
      x: game.view.x + sx / game.view.zoom,
      y: game.view.y + sy / game.view.zoom,
    };
  },
  onZoom(delta) {
    game.zoomTarget = clamp(game.zoomTarget * (delta > 0 ? 0.9 : 1.11), 0.55, 1.6);
  },
});

let hopT = 0;
function hop() { hopT = 0.42; sfxPickup(); }

function nearest(list, x, y, maxD) {
  let best = null, bestD = maxD;
  for (const item of list) {
    const d = dist(x, y, item.x, item.y);
    if (d < bestD) { bestD = d; best = item; }
  }
  return best;
}

function interact() {
  const p = game.player;
  if (p.vehicle) {
    const v = p.vehicle;
    p.x = v.x - Math.sin(v.angle) * 62;
    p.y = v.y + Math.cos(v.angle) * 62;
    p.vehicle = null;
    setEngine(null);
    sfxDoor();
    return;
  }
  const vehicle = nearest(game.world.vehicles, p.x, p.y, 105);
  if (vehicle) {
    p.vehicle = vehicle;
    p.clickTarget = null;
    sfxDoor();
    showBanner('NOW DRIVING', vehicle.name, 'W A S D to drive · E to step out · roads are faster.');
    return;
  }
  const npc = nearest(game.folk, p.x, p.y, 95);
  if (npc) {
    game.speech = { name: npc.name, line: npc.line, x: npc.x, y: npc.y, t: 5 };
    npc.face = p.x >= npc.x ? 1 : -1;
    sfxPickup();
  }
}

function updatePlayer(dt) {
  const p = game.player;
  if (p.vehicle) return updateDriving(dt);
  const axis = input.axis();
  let mx = axis.x, my = axis.y;
  if (!axis.active && p.clickTarget) {
    const d = dist(p.x, p.y, p.clickTarget.x, p.clickTarget.y);
    if (d < 16) p.clickTarget = null;
    else { mx = (p.clickTarget.x - p.x) / d; my = (p.clickTarget.y - p.y) / d; }
  } else if (axis.active) p.clickTarget = null;
  const moving = mx !== 0 || my !== 0;
  p.swimming = isWater(biomeAt(p.x, p.y));
  p.sprinting = moving && input.sprint() && p.stamina > 0.02 && !p.swimming;
  const speed = (p.sprinting ? 400 : 262) * (p.swimming ? 0.48 : 1);
  p.stamina = clamp(p.stamina + (p.sprinting ? -dt * 0.34 : dt * 0.22), 0, 1);
  p.vx = lerp(p.vx, mx * speed, 1 - Math.exp(-dt * 10));
  p.vy = lerp(p.vy, my * speed, 1 - Math.exp(-dt * 10));
  p.x += p.vx * dt; p.y += p.vy * dt;
  resolveCollisions(p, 17, game.world.colliders);
  p.moving = Math.hypot(p.vx, p.vy) > 24;
  if (p.moving) {
    p.walkCycle += dt * (p.sprinting ? 13 : 9.5);
    if (Math.abs(p.vx) > 18) p.face = p.vx > 0 ? 1 : -1;
    game.heading = Math.atan2(p.vy, p.vx);
  }
  if (hopT > 0) { hopT -= dt; p.y -= Math.sin((0.42 - hopT) / 0.42 * Math.PI) * 90 * dt; }
}

function updateDriving(dt) {
  const p = game.player, v = p.vehicle;
  const axis = input.axis();
  const throttle = -axis.y; // W drives forward
  const onRoad = roadDistance(v.x, v.y) < 46;
  const maxSpeed = onRoad ? 660 : 400;
  if (throttle !== 0) v.speed += throttle * 540 * dt;
  v.speed -= v.speed * (onRoad ? 0.55 : 1.15) * dt;
  if (input.keys.has(' ')) v.speed -= v.speed * 3.2 * dt;
  v.speed = clamp(v.speed, -230, maxSpeed);
  if (Math.abs(v.speed) < 4 && throttle === 0) v.speed = 0;
  const steer = axis.x * clamp(Math.abs(v.speed) / 260, 0, 1) * Math.sign(v.speed || 1);
  v.angle += steer * 1.85 * dt;
  const nx = v.x + Math.cos(v.angle) * v.speed * dt;
  const ny = v.y + Math.sin(v.angle) * v.speed * dt;
  if (isWater(biomeAt(nx, ny))) {
    v.speed *= 0.25; // buggies do not swim
  } else {
    v.x = nx; v.y = ny;
  }
  if (resolveCollisions(v, 34, game.world.colliders)) v.speed *= 0.45;
  p.x = v.x; p.y = v.y;
  p.face = Math.cos(v.angle) >= 0 ? 1 : -1;
  game.heading = v.angle;
  setEngine(v.speed / 660);
  if (Math.abs(v.speed) > 210 && Math.random() < 0.65) {
    spawnParticle(game.particles, {
      kind: 'dust', x: v.x - Math.cos(v.angle) * 46 + (Math.random() - 0.5) * 26,
      y: v.y - Math.sin(v.angle) * 46 + (Math.random() - 0.5) * 26 + 10,
      vx: -Math.cos(v.angle) * 40, vy: -14, size: 9 + Math.random() * 9, maxLife: 0.9,
    });
  }
}

function collectAt(list, radius, onTake) {
  const p = game.player;
  for (const item of list) {
    if (!item.taken && dist(p.x, p.y, item.x, item.y) < radius) {
      item.taken = true;
      onTake(item);
    }
  }
}

function updatePickupsAndQuests() {
  const p = game.player;
  const radius = p.vehicle ? 62 : 44;
  collectAt(game.world.coins, radius, (coin) => {
    p.coins += 5; sfxCoin();
    spawnParticle(game.particles, { kind: 'spark', x: coin.x, y: coin.y - 14, vy: -52, size: 5, maxLife: 0.6, color: '#ffd95e' });
  });
  collectAt(game.world.apples, radius, () => {
    if (p.hearts < p.maxHearts) p.hearts = Math.min(p.maxHearts, p.hearts + 1);
    else p.coins += 10;
    sfxPickup();
  });
  collectAt(game.world.gems, radius, (gem) => {
    p.coins += 50; gainXp(30); sfxQuest();
    burstConfetti(game.particles, gem.x, gem.y - 20);
    showBanner('TREASURE', 'Frost gem +50 coins', 'The snowfields keep their secrets well.');
  });
  const q = currentQuest(game.quest);
  collectAt(game.world.petals, radius, (petal) => {
    if (q && q.collect === 'petals' && game.quest.collected < q.need) {
      game.quest.collected += 1;
      sfxPickup();
      burstConfetti(game.particles, petal.x, petal.y - 16);
      if (game.quest.collected >= q.need) showBanner('QUEST UPDATED', 'Petals gathered', 'Bring them to Windrose Mill.');
    } else p.coins += 15;
  });
  // Quest arrival.
  game.quest.px = p.x; game.quest.py = p.y;
  game.target = questTarget(game.quest, game.world);
  if (q && game.target && !(q.collect && game.quest.collected < q.need)) {
    if (dist(p.x, p.y, game.target.x, game.target.y) < (game.target.r || 120) + 46) {
      p.coins += q.reward;
      gainXp(60);
      sfxQuest();
      burstConfetti(game.particles, p.x, p.y - 40);
      const finished = q.title;
      game.quest.index += 1;
      game.quest.collected = 0;
      if (game.quest.index >= 6) {
        game.quest.done = true;
        showBanner('STORY COMPLETE', 'The Vale is Yours', `+${q.reward} coins · free roam — every road is open.`);
        for (let i = 0; i < 4; i++) burstConfetti(game.particles, p.x + (i - 1.5) * 130, p.y - 130);
      } else {
        const next = currentQuest(game.quest);
        showBanner('QUEST COMPLETE', finished, `+${q.reward} coins · next: ${next.title}`);
      }
      game.target = questTarget(game.quest, game.world);
    }
  }
  // Landmark and town discovery.
  for (const lm of LANDMARKS) {
    if (!game.discovered.has(lm.id) && dist(p.x, p.y, lm.x, lm.y) < lm.r + 150) {
      game.discovered.add(lm.id);
      p.coins += 25; gainXp(25); sfxDiscover();
      showBanner('LANDMARK DISCOVERED', lm.name, `+25 coins · ${game.discovered.size} of ${LANDMARKS.length} found`);
    }
  }
  for (const town of TOWNS) {
    if (!game.townsSeen.has(town.id) && dist(p.x, p.y, town.x, town.y) < town.r) {
      game.townsSeen.add(town.id);
      showBanner('WELCOME TO', town.name, 'Talk to the townsfolk with E — buggies wait by the plaza.');
      sfxDiscover();
    }
  }
}

function updateAmbient(dt) {
  const { view } = game;
  const isNight = game.hour < 6 || game.hour > 19.4;
  if (Math.random() < dt * 7) { // drifting leaves by day
    spawnParticle(game.particles, {
      kind: 'leaf', x: view.x + Math.random() * view.w, y: view.y - 20,
      vx: 26 + Math.random() * 30, vy: 24, size: 5 + Math.random() * 4,
      maxLife: 7, seed: Math.random() * 9,
      color: ['#8fc45e', '#f2c14e', '#e8a04e', '#f2a8c4'][(Math.random() * 4) | 0],
    });
  }
  if (isNight && Math.random() < dt * 9) { // fireflies after dark
    spawnParticle(game.particles, {
      kind: 'firefly', x: game.focus.x + (Math.random() - 0.5) * 900,
      y: game.focus.y + (Math.random() - 0.5) * 560,
      vx: (Math.random() - 0.5) * 26, vy: (Math.random() - 0.5) * 18,
      size: 3, maxLife: 3.4, seed: Math.random() * 9,
    });
  }
  if (Math.random() < dt * 5) { // chimney smoke
    const visible = game.world.buildings.filter((b) =>
      b.x > view.x && b.x < view.x + view.w && b.y > view.y && b.y < view.y + view.h);
    if (visible.length) {
      const b = visible[(Math.random() * visible.length) | 0];
      spawnParticle(game.particles, {
        kind: 'smoke', x: b.x + b.w * 0.22 + 6, y: b.y - b.h * 0.98,
        vx: 12, vy: -30, size: 7, maxLife: 2.6,
      });
    }
  }
  if (!isNight && Math.random() < dt * 0.14) sfxBird();
}

function updatePrompt() {
  const p = game.player;
  if (game.titleOpen || game.mapOpen) { game.prompt = null; return; }
  if (p.vehicle) { game.prompt = `Step out of the ${p.vehicle.name}`; return; }
  const vehicle = nearest(game.world.vehicles, p.x, p.y, 105);
  if (vehicle) { game.prompt = `Drive the ${vehicle.name}`; return; }
  const npc = nearest(game.folk, p.x, p.y, 95);
  game.prompt = npc ? `Talk to ${npc.name}` : null;
}

function update(dt) {
  game.t += dt;
  if (!game.frozenTime) game.hour = (game.hour + (dt / DAY_LENGTH) * 24) % 24;
  if (!game.titleOpen && !game.mapOpen && !game.helpOpen && !game.staged) updatePlayer(dt);
  updateTownsfolk(game.folk, dt, game.t);
  updateAnimals(game.animals, dt, game.t);
  updateParticles(game.particles, dt);
  if (!game.staged) updatePickupsAndQuests();
  updateAmbient(dt);
  updatePrompt();
  if (game.bannerT > 0) game.bannerT -= dt;
  if (game.bannerT <= 0) game.banner = null;
  if (game.speech) { game.speech.t -= dt; if (game.speech.t <= 0) game.speech = null; }
  // Camera: follow with a little look-ahead, zoom eases.
  const p = game.player;
  game.focus = p.vehicle ? p.vehicle : p;
  const lookX = p.vehicle ? Math.cos(p.vehicle.angle) * clamp(Math.abs(p.vehicle.speed) * 0.34, 0, 190) : p.vx * 0.22;
  const lookY = p.vehicle ? Math.sin(p.vehicle.angle) * clamp(Math.abs(p.vehicle.speed) * 0.34, 0, 190) : p.vy * 0.22;
  const sway = game.titleOpen ? Math.sin(game.t * 0.16) * 130 : 0;
  const k = 1 - Math.exp(-dt * 3.4);
  if (!game.staged) {
    game.camX = lerp(game.camX, game.focus.x + lookX + sway, k);
    game.camY = lerp(game.camY, game.focus.y + lookY, k);
  }
  game.view.zoom = lerp(game.view.zoom, game.zoomTarget, 1 - Math.exp(-dt * 5));
  game.view.w = game.view.screenW / game.view.zoom;
  game.view.h = game.view.screenH / game.view.zoom;
  game.view.x = clamp(game.camX - game.view.w / 2, -80, WORLD.w - game.view.w + 80);
  game.view.y = clamp(game.camY - game.view.h / 2, -80, WORLD.h - game.view.h + 80);
  const status = document.getElementById('status');
  if (status && (game.t * 2 | 0) !== update.lastStatus) {
    update.lastStatus = game.t * 2 | 0;
    const q = currentQuest(game.quest);
    status.textContent = q ? `Quest: ${q.title}. Coins ${p.coins}.` : 'Free roam in Aurel Vale.';
  }
}

// Screenshot staging (?shot=cover|drive|map|night): the same game,
// posed at its best moments. Without the parameter it plays normally.
function stageShot(name) {
  const p = game.player;
  game.titleOpen = false;
  game.frozenTime = true;
  game.staged = true;
  game.zoomTarget = 1; game.view.zoom = 1;
  const place = (x, y, camX, camY) => {
    p.x = x; p.y = y; game.camX = camX; game.camY = camY;
    game.quest.px = x; game.quest.py = y;
  };
  if (name === 'cover') {
    game.hour = 17.65;
    place(982, 2298, 902, 2078);
    p.face = -1; p.coins = 128; p.level = 3; game.heading = Math.PI;
    const buggy = game.world.vehicles[0];
    buggy.x = 764; buggy.y = 2358; buggy.angle = 0.18;
    game.discovered.add('port');
    const pin = (n, x, y) => { n.x = x; n.y = y; n.tx = x; n.ty = y; n.wait = 99; };
    const mara = game.folk[0]; pin(mara, 910, 2260); mara.face = 1;
    pin(game.folk[1], 1172, 2332);
    pin(game.folk[2], 1132, 2224);
    game.speech = { name: 'Mara', line: 'The lighthouse keeper is waiting for that lantern, love.', x: mara.x, y: mara.y, t: 999 };
  } else if (name === 'drive') {
    game.hour = 10.4;
    game.quest.index = 2;
    const buggy = game.world.vehicles[0];
    buggy.x = 2858; buggy.y = 1478; buggy.angle = -0.72; buggy.speed = 472;
    p.vehicle = buggy; p.x = buggy.x; p.y = buggy.y;
    game.world.decor = game.world.decor.filter((d) => dist(d.x, d.y, buggy.x, buggy.y) > 195);
    p.coins = 246; p.level = 5; game.heading = buggy.angle;
    game.camX = 3084; game.camY = 1246;
    game.zoomTarget = 0.9; game.view.zoom = 0.9;
    game.discovered = new Set(['lighthouse', 'port', 'mill', 'tower', 'castle']);
    game.banner = { kicker: 'LANDMARK DISCOVERED', title: 'Emberfall Castle', sub: '+25 coins · 5 of 8 found' };
    game.bannerT = 999;
    game.townsSeen = new Set(['lumenport', 'brindle']);
    for (let i = 0; i < 26; i++) {
      spawnParticle(game.particles, {
        kind: 'dust', x: buggy.x - Math.cos(buggy.angle) * (40 + i * 9) + (Math.random() - 0.5) * 30,
        y: buggy.y - Math.sin(buggy.angle) * (40 + i * 9) + (Math.random() - 0.5) * 30 + 12,
        size: 8 + i * 0.7, maxLife: 30,
      });
    }
  } else if (name === 'map') {
    game.hour = 12.1;
    game.quest.index = 2;
    place(2380, 1930, 2380, 1930);
    p.coins = 246; p.level = 5; game.heading = -0.72;
    game.mapOpen = true;
    game.discovered = new Set(['lighthouse', 'port', 'mill', 'tower', 'eldertree']);
    game.townsSeen = new Set(['lumenport', 'brindle']);
  } else if (name === 'night') {
    game.hour = 21.6;
    game.quest.index = 1;
    game.quest.collected = 3;
    const buggy = game.world.vehicles[0];
    buggy.x = 1742; buggy.y = 2848; buggy.angle = -0.56; buggy.speed = 238;
    p.vehicle = buggy; p.x = buggy.x; p.y = buggy.y;
    p.coins = 183; p.level = 4; game.heading = buggy.angle;
    game.camX = 1924; game.camY = 2638;
    game.discovered = new Set(['lighthouse', 'port', 'mill']);
    game.banner = { kicker: 'LANDMARK DISCOVERED', title: 'Windrose Mill', sub: '+25 coins · 3 of 8 found' };
    game.bannerT = 999;
    for (let i = 0; i < 24; i++) {
      spawnParticle(game.particles, {
        kind: 'firefly', x: 1500 + Math.random() * 950, y: 2380 + Math.random() * 620,
        vx: (Math.random() - 0.5) * 20, vy: (Math.random() - 0.5) * 14,
        size: 3, maxLife: 30, seed: Math.random() * 9,
      });
    }
  }
  game.target = questTarget(game.quest, game.world);
}
if (params.has('shot')) stageShot(params.get('shot'));

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  update(dt);
  drawWorld(ctx, game);
  drawHud(ctx, game);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__aurel = game;
