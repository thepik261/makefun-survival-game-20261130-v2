// player.js — Wren the forager: walking, gathering, eating, hunger and health.
// One job: what the player is and what happens to her body each tick.

import { nearestNodeInReach, nodeLabel, insidePond } from './world.js';

export const PLAYER_SPEED = 175;
export const PLAYER_RADIUS = 14;
export const GATHER_REACH = 62;
export const GATHER_SECONDS = 0.55;

export function createForager(x, y) {
  return {
    x, y,
    facing: 1,           // -1 left, 1 right (for the sprite and the swing arc)
    faceY: 0,            // vertical facing for attacks (-1 up, 1 down, 0 level)
    hp: 100,
    maxHp: 100,
    hunger: 100,
    maxHunger: 100,
    pack: { wood: 0, stone: 0, berry: 0, flint: 0, roast: 0 },
    torch: false,
    spear: false,
    gatherTarget: null,
    gatherProgress: 0,
    swingTimer: 0,
    swingArc: 0,
    hurtTimer: 0,
    moving: false,
    walkCycle: 0,
    moveTarget: null,
    kills: 0,
    gathered: 0,
    craftedCount: 0,
  };
}

export function packTotal(player) {
  return Object.values(player.pack).reduce((a, b) => a + b, 0);
}

// Walk with keys, or toward a clicked point; the pond is too deep to wade.
export function moveForager(G, dt, dir) {
  const p = G.player;
  let dx = dir.dx;
  let dy = dir.dy;
  if (dx === 0 && dy === 0 && p.moveTarget) {
    const ddx = p.moveTarget.x - p.x;
    const ddy = p.moveTarget.y - p.y;
    const dist = Math.hypot(ddx, ddy);
    if (dist < 8) {
      p.moveTarget = null;
    } else {
      dx = ddx / dist;
      dy = ddy / dist;
    }
  }
  if (dx !== 0 || dy !== 0) {
    const speed = PLAYER_SPEED * (G.raining > 0.4 ? 0.94 : 1);
    // Click-to-move around the pond: when the straight step would wade in,
    // steer along the pond's edge instead of pushing against the water.
    if (p.moveTarget) {
      const stepX = p.x + dx * speed * dt;
      const stepY = p.y + dy * speed * dt;
      if (insidePond(G.vale, stepX, stepY)) {
        const pond = G.vale.pond;
        // Outward normal of the pond ellipse at the player's position.
        const nx = (p.x - pond.x) / (pond.rx * pond.rx);
        const ny = (p.y - pond.y) / (pond.ry * pond.ry);
        const nLen = Math.hypot(nx, ny) || 1;
        const tx = -ny / nLen;
        const ty = nx / nLen;
        const dPlus = Math.hypot(p.x + tx * 10 - p.moveTarget.x, p.y + ty * 10 - p.moveTarget.y);
        const dMinus = Math.hypot(p.x - tx * 10 - p.moveTarget.x, p.y - ty * 10 - p.moveTarget.y);
        const s = dPlus < dMinus ? 1 : -1;
        dx = tx * s;
        dy = ty * s;
      }
    }
    const nx = p.x + dx * speed * dt;
    const ny = p.y + dy * speed * dt;
    if (!insidePond(G.vale, nx, p.y)) p.x = nx;
    if (!insidePond(G.vale, p.x, ny)) p.y = ny;
    p.x = Math.max(24, Math.min(G.vale.width - 24, p.x));
    p.y = Math.max(24, Math.min(G.vale.height - 24, p.y));
    if (dx !== 0) p.facing = dx > 0 ? 1 : -1;
    if (dy !== 0) p.faceY = dy > 0 ? 1 : -1;
    else p.faceY = 0;
    p.moving = true;
    p.walkCycle += dt * 9;
    p.gatherTarget = null;
    p.gatherProgress = 0;
  } else {
    p.moving = false;
  }
}

// Hunger falls all day; faster at night and in the rain, slower by a warm fire.
// Health falls when starving, and creeps back when fed and safe.
export function tickNeeds(G, dt) {
  const p = G.player;
  if (p.hp <= 0) return; // the dead do not heal; the game-over check handles the rest
  const nearFire = G.nearFire;
  const night = G.phase === 'night';
  let drain = 0.55;
  if (night) drain += 0.18;
  if (G.raining > 0.4) drain += 0.12;
  if (nearFire) drain *= 0.55;
  p.hunger = Math.max(0, p.hunger - drain * dt);
  if (p.hunger <= 0) {
    p.hp = Math.max(0, p.hp - 2.2 * dt);
  } else if (p.hunger > 55 && (nearFire || G.phase === 'day')) {
    p.hp = Math.min(p.maxHp, p.hp + 1.1 * dt);
  }
  if (p.hurtTimer > 0) p.hurtTimer -= dt;
  if (p.swingTimer > 0) p.swingTimer -= dt;
}

// Hold still by a node and press E (or click it): after a short gather the
// node gives one item. Returns the gathered item's name, or null.
export function gatherTick(G, dt, sfx) {
  const p = G.player;
  if (!p.gatherTarget) return null;
  const node = p.gatherTarget;
  if (node.amount <= 0 || Math.hypot(node.x - p.x, node.y - p.y) > GATHER_REACH + 14) {
    p.gatherTarget = null;
    p.gatherProgress = 0;
    return null;
  }
  p.gatherProgress += dt / GATHER_SECONDS;
  if (p.gatherProgress >= 1) {
    p.gatherProgress = 0;
    node.amount -= 1;
    if (node.amount <= 0) node.goneAt = G.elapsed;
    p.pack[node.item] += 1;
    p.gathered += 1;
    // One press gathers one item: Wren stops and waits for the next press.
    p.gatherTarget = null;
    G.burst(node.x, node.y - 10, node.item === 'wood' ? '#c98f4e' : node.item === 'stone' ? '#9aa3ad' : node.item === 'berry' ? '#e0566e' : '#cfd6dd', 8);
    G.toast(`+1 ${itemName(node.item)}  ·  ${nodeLabel(node)}`);
    if (sfx) sfx.chop();
    if (node.amount <= 0) {
      G.toast(`${nodeLabel(node)} is picked clean — it will grow back.`);
    }
    return node.item;
  }
  return null;
}

export function startGather(G) {
  const p = G.player;
  const node = nearestNodeInReach(G.vale, p.x, p.y, GATHER_REACH);
  if (node) {
    p.gatherTarget = node;
    p.gatherProgress = 0;
    p.moveTarget = null;
    return node;
  }
  return null;
}

export function itemName(item) {
  return { wood: 'Wood', stone: 'Stone', berry: 'Berry', flint: 'Flint', roast: 'Roast berries' }[item] || item;
}

export function eatFromPack(G, item, sfx) {
  const p = G.player;
  if (p.pack[item] <= 0) return false;
  if (item === 'berry') {
    p.pack.berry -= 1;
    p.hunger = Math.min(p.maxHunger, p.hunger + 18);
    G.toast('Ate a berry. +18 hunger');
  } else if (item === 'roast') {
    p.pack.roast -= 1;
    p.hunger = Math.min(p.maxHunger, p.hunger + 45);
    p.hp = Math.min(p.maxHp, p.hp + 12);
    G.toast('Ate roast berries. +45 hunger, +12 health');
  } else {
    return false;
  }
  G.burst(p.x, p.y - 18, '#e0566e', 6);
  if (sfx) sfx.eat();
  return true;
}

export function hurtPlayer(G, amount, fromX, fromY, sfx) {
  const p = G.player;
  if (p.hp <= 0) return;
  p.hp = Math.max(0, p.hp - amount);
  p.hurtTimer = 0.5;
  const dx = p.x - fromX;
  const dy = p.y - fromY;
  const d = Math.hypot(dx, dy) || 1;
  p.x = Math.max(24, Math.min(G.vale.width - 24, p.x + (dx / d) * 26));
  p.y = Math.max(24, Math.min(G.vale.height - 24, p.y + (dy / d) * 26));
  G.burst(p.x, p.y - 10, '#e23b3b', 10);
  G.toast(`Ouch! −${amount} health`);
  if (sfx) sfx.hurt();
}

// Space: swing the spear (or a fist) in the facing direction.
export function swingWeapon(G, sfx) {
  const p = G.player;
  if (p.swingTimer > 0) return false;
  p.swingTimer = 0.28;
  p.swingArc = p.facing >= 0 ? 0 : Math.PI;
  if (sfx) sfx.swing();
  const reach = p.spear ? 58 : 36;
  const damage = p.spear ? 2 : 1;
  let hitAny = false;
  for (const c of G.creatures) {
    if (c.hp <= 0) continue;
    const dx = c.x - p.x;
    const dy = c.y - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist > reach + c.radius) continue;
    const angle = Math.atan2(dy, dx);
    const facing = Math.atan2(p.faceY * 0.9, p.facing);
    let diff = Math.abs(angle - facing);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff > 1.25) continue;
    c.hp -= damage;
    c.flash = 0.18;
    c.x += (dx / (dist || 1)) * 18;
    c.y += (dy / (dist || 1)) * 18;
    G.burst(c.x, c.y - 8, '#ffd166', 8);
    G.floatText(c.x, c.y - 26, `−${damage}`, '#ffd166');
    hitAny = true;
    if (c.hp <= 0) {
      p.kills += 1;
      G.toast(c.kind === 'wolf' ? 'Wolf driven off!' : 'Spore bat scattered!');
      G.burst(c.x, c.y, c.kind === 'wolf' ? '#8a94a6' : '#b678e0', 16);
      if (sfx) sfx.kill();
    }
  }
  return hitAny;
}
