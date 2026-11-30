// creatures.js — the valley's threats: dusk wolves and night spore bats.
// One job: spawn them when the light fails, move them toward Wren, and bite.

export function spawnWolf(G, x, y) {
  const wolf = {
    kind: 'wolf',
    x, y,
    hp: 3,
    radius: 18,
    speed: 118,
    biteTimer: 0,
    flash: 0,
    wobble: Math.random() * Math.PI * 2,
    growled: false,
  };
  G.creatures.push(wolf);
  return wolf;
}

export function spawnBat(G, x, y) {
  const bat = {
    kind: 'bat',
    x, y,
    hp: 1,
    radius: 13,
    speed: 138,
    biteTimer: 0,
    flash: 0,
    wobble: Math.random() * Math.PI * 2,
    flap: Math.random() * Math.PI * 2,
    growled: false,
  };
  G.creatures.push(bat);
  return bat;
}

function spawnAtEdge(G, kind) {
  const p = G.player;
  const angle = Math.random() * Math.PI * 2;
  const dist = 620 + Math.random() * 260;
  const x = Math.max(40, Math.min(G.vale.width - 40, p.x + Math.cos(angle) * dist));
  const y = Math.max(40, Math.min(G.vale.height - 40, p.y + Math.sin(angle) * dist));
  return kind === 'wolf' ? spawnWolf(G, x, y) : spawnBat(G, x, y);
}

// Dusk brings wolves, night brings bats; dawn sends them all home.
export function scheduleCreatures(G, sfx) {
  const hour = G.clockMinutes / 60;
  if (G.phase === 'dusk' && !G.spawnedWolves) {
    G.spawnedWolves = true;
    const count = G.day + 1;
    for (let i = 0; i < count; i++) spawnAtEdge(G, 'wolf');
    G.toast(`Dusk — ${count} ${count === 1 ? 'wolf' : 'wolves'} slip out of the pines.`);
    if (sfx) sfx.wolf();
  }
  if (G.phase === 'night' && !G.spawnedBats) {
    G.spawnedBats = true;
    const count = G.day + 2;
    for (let i = 0; i < count; i++) spawnAtEdge(G, 'bat');
    G.toast(`Night — ${count} spore bats drift down from the dark.`);
    if (sfx) sfx.bat();
  }
  if (G.phase === 'day' && (G.spawnedWolves || G.spawnedBats)) {
    G.spawnedWolves = false;
    G.spawnedBats = false;
    G.creatures.length = 0;
    G.toast('Dawn breaks. The valley is quiet again.');
    if (sfx) sfx.dawn();
  }
}

export function updateCreatures(G, dt, sfx) {
  const p = G.player;
  for (const c of G.creatures) {
    if (c.hp <= 0) continue;
    if (c.flash > 0) c.flash -= dt;
    if (c.biteTimer > 0) c.biteTimer -= dt;
    c.wobble += dt * 3;
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;

    // Fire keeps the valley's teeth at bay: wolves circle a campfire, bats
    // will not cross its light, and a torch holds the bats a little further off.
    let holdDist = 0;
    if (c.kind === 'wolf') {
      const fire = G.nearestFire(c.x, c.y, 170);
      if (fire) holdDist = 150;
    } else {
      const fire = G.nearestFire(c.x, c.y, 220);
      if (fire) holdDist = 205;
      else if (p.torch) holdDist = 84;
    }

    if (dist > holdDist + 6) {
      const wob = c.kind === 'bat' ? Math.sin(c.wobble) * 0.5 : 0;
      const px = ux + -uy * wob * 0.4;
      const py = uy + ux * wob * 0.4;
      const plen = Math.hypot(px, py) || 1;
      c.x += (px / plen) * c.speed * dt;
      c.y += (py / plen) * c.speed * dt;
    } else if (dist < holdDist - 26) {
      c.x -= ux * c.speed * 0.5 * dt;
      c.y -= uy * c.speed * 0.5 * dt;
    }
    c.x = Math.max(20, Math.min(G.vale.width - 20, c.x));
    c.y = Math.max(20, Math.min(G.vale.height - 20, c.y));
    if (c.kind === 'bat') c.flap += dt * 14;

    if (!c.growled && dist < 260) {
      c.growled = true;
      if (sfx) (c.kind === 'wolf' ? sfx.wolf() : sfx.bat());
    }

    // A bite, when close enough and the cooldown has passed.
    const biteRange = c.radius + 16;
    if (dist < biteRange && c.biteTimer <= 0 && p.hp > 0) {
      c.biteTimer = c.kind === 'wolf' ? 0.95 : 1.25;
      const dmg = c.kind === 'wolf' ? 12 : 6;
      G.hurtPlayer(dmg, c.x, c.y);
      if (c.kind === 'bat') {
        // A bat spends itself on the bite and flutters back out.
        c.x -= ux * 90;
        c.y -= uy * 90;
      }
    }
  }
  G.creatures = G.creatures.filter((c) => c.hp > 0);
}
