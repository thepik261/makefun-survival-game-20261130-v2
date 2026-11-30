// main.js — Emberfall Vale's heartbeat: the clock, the screens, the loop.
// One job: own the game state, advance time, route input, and paint frames.

import { createVale, nearestNodeInReach, nearestCampfire, addCampfire, regrowNodes, makeSeededRandom } from './world.js';
import { createInput, consumePress, clearPresses, moveDirection } from './input.js';
import { createValeAudio } from './audio.js';
import { createForager, moveForager, tickNeeds, gatherTick, startGather, eatFromPack, hurtPlayer, swingWeapon } from './player.js';
import { spawnWolf, spawnBat, scheduleCreatures, updateCreatures } from './creatures.js';
import { RECIPES, craft, canAfford, costText } from './crafting.js';
import { drawFrame, darknessAt } from './render.js';

const DAY_SECONDS = 150;      // one full day/night cycle, in real seconds
const MINUTES_PER_SECOND = 1440 / DAY_SECONDS;
const DAYS_TO_SURVIVE = 3;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const sfx = createValeAudio();

const G = {
  screen: 'title',            // title | playing | over | win
  vale: null,
  player: null,
  creatures: [],
  particles: [],
  toasts: [],
  camera: { x: 0, y: 0 },
  clockMinutes: 8 * 60,       // Day 1 starts at 8:00 AM
  day: 1,
  phase: 'day',               // day | dusk | night | dawn
  elapsed: 0,                 // seconds since this run began (drives animation)
  playSeconds: 0,
  raining: 0,
  rainTimer: 24,
  nearFire: false,
  nearNode: null,
  craftOpen: false,
  spawnedWolves: false,
  spawnedBats: false,
  ui: { slotRects: [], craftButtons: [] },
  recipes: RECIPES,
  canAfford: (recipe) => canAfford(G.player, recipe),
  costText,
  rng: makeSeededRandom(20261130),
  duskPlayed: false,
};

function newRun() {
  G.vale = createVale(20261130);
  G.player = createForager(G.vale.clearing.x, G.vale.clearing.y);
  G.creatures = [];
  G.particles = [];
  G.toasts = [];
  G.clockMinutes = 8 * 60;
  G.day = 1;
  G.phase = 'day';
  G.playSeconds = 0;
  G.raining = 0;
  G.rainTimer = 24;
  G.nearFire = false;
  G.nearNode = null;
  G.craftOpen = false;
  G.spawnedWolves = false;
  G.spawnedBats = false;
  G.duskPlayed = false;
  G.camera.x = clampCamera(G.player.x - 640);
  G.camera.y = clampCameraY(G.player.y - 360);
  G.screen = 'playing';
  clearPresses(input);
}

function clampCamera(x) {
  return Math.max(0, Math.min(G.vale.width - 1280, x));
}
function clampCameraY(y) {
  return Math.max(0, Math.min(G.vale.height - 720, y));
}

G.toast = (text) => {
  G.toasts.push({ text, life: 4 });
  if (G.toasts.length > 3) G.toasts.shift();
};

G.burst = (x, y, color, n) => {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 30 + Math.random() * 70;
    G.particles.push({
      x, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20,
      life: 0.5 + Math.random() * 0.4, size: 2 + Math.random() * 3, color,
    });
  }
};

G.floatText = (x, y, text, color) => {
  G.particles.push({ x, y, vx: 0, vy: -34, life: 0.9, size: 0, color, text });
};

G.addCampfireHere = (x, y) => addCampfire(G.vale, x, y);

G.nearestFire = (x, y, maxDist) => nearestCampfire(G.vale, x, y, maxDist);

G.hurtPlayer = (amount, fromX, fromY) => hurtPlayer(G, amount, fromX, fromY, sfx);

G.statsText = () => {
  const p = G.player;
  return `${p.gathered} gathered · ${p.craftedCount} crafted · ${p.kills} creature${p.kills === 1 ? '' : 's'} driven off`;
};

function phaseFor(clockMinutes) {
  const h = clockMinutes / 60;
  if (h >= 17.5 && h < 20) return 'dusk';
  if (h >= 20 || h < 5) return 'night';
  if (h >= 5 && h < 6) return 'dawn';
  return 'day';
}

function advanceClock(dt) {
  const before = G.phase;
  G.clockMinutes += MINUTES_PER_SECOND * dt;
  if (G.clockMinutes >= 1440) {
    G.clockMinutes -= 1440;
    G.day += 1;
    G.spawnedWolves = false;
    G.spawnedBats = false;
    if (G.day > DAYS_TO_SURVIVE) {
      if (G.screen !== 'playing') { G.day = 1; return; } // title screen ambience loops
      G.screen = 'win';
      sfx.win();
      G.toast('You survived Emberfall Vale!');
      return;
    }
    G.toast(`Day ${G.day} — the valley wakes again.`);
  }
  G.phase = phaseFor(G.clockMinutes);
  if (before !== 'dusk' && G.phase === 'dusk' && !G.duskPlayed) {
    G.duskPlayed = true;
    sfx.dusk();
  }
  if (G.phase === 'day') G.duskPlayed = false;
}

function updateWeather(dt) {
  G.rainTimer -= dt;
  if (G.rainTimer <= 0) {
    G.rainTimer = 22 + Math.random() * 30;
    if (G.raining > 0.4) {
      G.raining = 0;
      G.toast('The rain passes.');
    } else if (Math.random() < 0.45) {
      G.raining = 0.6 + Math.random() * 0.4;
      G.toast('Rain moves in over the vale.');
    }
  }
  // Campfire embers drift up while it burns.
  for (const fire of G.vale.campfires) {
    if (Math.random() < dt * 8) {
      G.particles.push({
        x: fire.x + (Math.random() - 0.5) * 14,
        y: fire.y - 10,
        vx: (Math.random() - 0.5) * 8, vy: -26 - Math.random() * 22,
        life: 0.9, size: 1.5 + Math.random() * 2,
        color: Math.random() < 0.5 ? '#ff9a3c' : '#ffd166',
      });
    }
  }
}

function updateParticles(dt) {
  for (const pt of G.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 26 * dt;
    pt.life -= dt;
  }
  G.particles = G.particles.filter((pt) => pt.life > 0);
  for (const t of G.toasts) t.life -= dt;
  G.toasts = G.toasts.filter((t) => t.life > 0);
}

function handleClick() {
  const click = input.click;
  if (!click) return;
  input.click = null;
  sfx.unlock();
  if (G.screen !== 'playing') return;
  // Craft panel buttons first.
  if (G.craftOpen) {
    for (const b of G.ui.craftButtons) {
      if (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) {
        const msg = craft(G, b.id, sfx);
        if (msg) G.toast(msg);
        return;
      }
    }
  }
  // Inventory slots: 3 eats a berry, 5 eats roast.
  for (const s of G.ui.slotRects) {
    if (click.x >= s.x && click.x <= s.x + s.w && click.y >= s.y && click.y <= s.y + s.h) {
      if (s.item === 'berry') eatFromPack(G, 'berry', sfx);
      else if (s.item === 'roast') eatFromPack(G, 'roast', sfx);
      else G.toast(`${s.item === 'wood' ? 'Wood' : s.item === 'stone' ? 'Stone' : 'Flint'} — open crafting (C) to use it.`);
      return;
    }
  }
  // World click: walk there, or gather / attack what is under the cursor.
  const wx = click.x + G.camera.x;
  const wy = click.y + G.camera.y;
  const node = nearestNodeInReach(G.vale, wx, wy, 70);
  if (node) {
    G.player.moveTarget = { x: node.x, y: node.y };
    return;
  }
  const foe = G.creatures.find((c) => c.hp > 0 && Math.hypot(c.x - wx, c.y - wy) < c.radius + 18);
  if (foe && Math.hypot(foe.x - G.player.x, foe.y - G.player.y) < 90) {
    G.player.facing = foe.x >= G.player.x ? 1 : -1;
    G.player.faceY = foe.y > G.player.y + 10 ? 1 : foe.y < G.player.y - 10 ? -1 : 0;
    swingWeapon(G, sfx);
    return;
  }
  G.player.moveTarget = { x: wx, y: wy };
}

function updatePlaying(dt) {
  const p = G.player;
  advanceClock(dt);
  if (G.screen !== 'playing') return;
  updateWeather(dt);
  regrowNodes(G.vale, G.playSeconds, G.rng);

  // Keyboard.
  if (consumePress(input, 'gather')) {
    const node = startGather(G);
    if (!node) G.toast('Nothing to gather here — walk up to a tree, rock, bush or flint.');
  }
  if (consumePress(input, 'craft')) {
    G.craftOpen = !G.craftOpen;
    sfx.click();
  }
  if (consumePress(input, 'close')) G.craftOpen = false;
  if (consumePress(input, 'attack')) swingWeapon(G, sfx);
  if (consumePress(input, 'mute')) {
    const muted = sfx.toggleMute();
    G.toast(muted ? 'Sound off.' : 'Sound on.');
  }
  // Digits mean different things with the craft menu open (craft) and closed
  // (eat): the menu's meaning wins while it is open, so one press never
  // both crafts and eats.
  if (G.craftOpen) {
    for (let i = 0; i < RECIPES.length; i++) {
      if (consumePress(input, `slot${i + 1}`)) {
        const msg = craft(G, RECIPES[i].id, sfx);
        if (msg) G.toast(msg);
      }
    }
  } else {
    if (consumePress(input, 'slot3')) eatFromPack(G, 'berry', sfx);
    if (consumePress(input, 'slot5')) eatFromPack(G, 'roast', sfx);
  }
  handleClick();

  moveForager(G, dt, moveDirection(input));
  gatherTick(G, dt, sfx);
  G.nearFire = nearestCampfire(G.vale, p.x, p.y, 240) !== null;
  G.nearNode = nearestNodeInReach(G.vale, p.x, p.y, 62);
  tickNeeds(G, dt);
  scheduleCreatures(G, sfx);
  updateCreatures(G, dt, sfx);
  updateParticles(dt);

  // Camera follows Wren, with a little look-ahead toward where she faces.
  const tx = clampCamera(p.x - 640 + p.facing * 36);
  const ty = clampCameraY(p.y - 360);
  G.camera.x += (tx - G.camera.x) * Math.min(1, dt * 5);
  G.camera.y += (ty - G.camera.y) * Math.min(1, dt * 5);

  if (p.hp <= 0) {
    G.screen = 'over';
    G.craftOpen = false;
    sfx.gameOver();
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  G.elapsed += dt;
  if (G.screen === 'playing') {
    G.playSeconds += dt;
    updatePlaying(dt);
  } else {
    // Title / end screens: the valley still breathes behind the panel.
    advanceClock(dt * 0.12);
    updateParticles(dt);
    if (consumePress(input, 'confirm')) {
      sfx.unlock();
      newRun();
    }
    if (input.anyKey) {
      sfx.unlock();
      input.anyKey = false;
    }
    clearPresses(input);
    input.click = null;
  }
  drawFrame(ctx, G);
  requestAnimationFrame(frame);
}

// ---------- screenshot presets (?shot=day|night|craft|threat) ----------
// Deterministic starting states for the maker's own screenshots. Real play
// never uses them: they only run when the page is opened with ?shot=.

function applyShotPreset(name) {
  const p = G.player;
  const give = (item, n) => { p.pack[item] = n; };
  if (name === 'day') {
    G.clockMinutes = 10 * 60 + 24;
    give('wood', 6); give('stone', 4); give('berry', 5); give('flint', 3);
    G.addCampfireHere(p.x + 90, p.y + 60);
    p.torch = true;
    G.toast('A bright morning in Emberfall Vale.');
  } else if (name === 'night') {
    G.clockMinutes = 23 * 60 + 10;
    give('wood', 6); give('stone', 4); give('berry', 5); give('flint', 3);
    G.addCampfireHere(p.x + 80, p.y + 50);
    p.torch = true;
    spawnBat(G, p.x + 260, p.y - 160);
    spawnBat(G, p.x - 300, p.y - 90);
    G.toast('Night — the bats are out, but the fire holds.');
  } else if (name === 'craft') {
    G.clockMinutes = 14 * 60 + 5;
    give('wood', 8); give('stone', 6); give('berry', 6); give('flint', 4);
    p.torch = true;
    G.addCampfireHere(p.x + 90, p.y + 60);
    G.craftOpen = true;
    G.toast('Crafting at the campfire.');
  } else if (name === 'threat') {
    G.clockMinutes = 18 * 60 + 40;
    give('wood', 4); give('stone', 3); give('berry', 2); give('flint', 2);
    p.spear = true;
    p.torch = true;
    spawnWolf(G, p.x + 230, p.y - 60);
    spawnWolf(G, p.x - 320, p.y + 140);
    G.toast('Dusk — wolves in the pines!');
  }
}

// ---------- debug hook for the maker's play-tests and screenshots ----------
// window.__game exposes live state and a few setup helpers. Gameplay itself
// never needs it: every action also works from keyboard and mouse.

window.__game = {
  get state() { return G; },
  get screen() { return G.screen; },
  start() { newRun(); },
  setClock(hours, minutes = 0) {
    G.clockMinutes = (hours % 24) * 60 + minutes;
    G.phase = phaseFor(G.clockMinutes);
  },
  setDay(n) { G.day = n; },
  give(item, n) { G.player.pack[item] = (G.player.pack[item] || 0) + n; },
  buildCampfireHere() { return G.addCampfireHere(G.player.x + 80, G.player.y + 50); },
  equip(item) { if (item === 'torch') G.player.torch = true; if (item === 'spear') G.player.spear = true; },
  spawnWolfNear(dx = 160, dy = -40) { return spawnWolf(G, G.player.x + dx, G.player.y + dy); },
  spawnBatNear(dx = 240, dy = -140) { return spawnBat(G, G.player.x + dx, G.player.y + dy); },
  openCraft() { G.craftOpen = true; },
  hurt(n) { hurtPlayer(G, n, G.player.x + 50, G.player.y, sfx); },
  heal(n) { G.player.hp = Math.min(G.player.maxHp, G.player.hp + n); G.player.hunger = Math.min(G.player.maxHunger, G.player.hunger + n); },
  snapshot() {
    const p = G.player;
    return {
      screen: G.screen, day: G.day, clock: G.clockMinutes, phase: G.phase,
      hp: Math.round(p.hp), hunger: Math.round(p.hunger),
      x: Math.round(p.x), y: Math.round(p.y),
      pack: { ...p.pack }, torch: p.torch, spear: p.spear,
      campfires: G.vale.campfires.length,
      creatures: G.creatures.filter((c) => c.hp > 0).map((c) => ({ kind: c.kind, hp: c.hp, x: Math.round(c.x), y: Math.round(c.y) })),
      gathered: p.gathered, crafted: p.craftedCount, kills: p.kills,
    };
  },
};

// Boot: a fresh valley behind the title screen.
G.vale = createVale(20261130);
G.player = createForager(G.vale.clearing.x, G.vale.clearing.y);
G.camera.x = clampCamera(G.player.x - 640);
G.camera.y = clampCameraY(G.player.y - 360);

const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  newRun();
  applyShotPreset(shot);
} else {
  const saved = new URLSearchParams(location.search).get('seed');
  if (saved) G.rng = makeSeededRandom(Number(saved) || 20261130);
}

requestAnimationFrame(frame);
