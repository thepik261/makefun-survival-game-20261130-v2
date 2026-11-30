// render.js — everything Emberfall Vale shows: the valley, its creatures, the
// day-night light, the rain, and the HUD in the same hand-drawn art.
// One job: take the game state and paint one frame on the canvas.

const W = 1280;
const H = 720;

let lightCanvas = null;

export function darknessAt(clockMinutes) {
  const h = clockMinutes / 60;
  if (h >= 6 && h < 16.5) return 0;                    // bright day
  if (h >= 16.5 && h < 17.5) return (h - 16.5) * 0.35; // dusk settles
  if (h >= 17.5 && h < 20) return 0.35 + (h - 17.5) * 0.17; // dusk deepens
  if (h >= 20 || h < 4.5) return 0.78;                  // full night
  if (h >= 4.5 && h < 5.5) return 0.78 - (h - 4.5) * 0.6; // first light
  return 0.18 - (h - 5.5) * 0.36;                       // dawn clears
}

export function phaseName(clockMinutes) {
  const h = clockMinutes / 60;
  if (h >= 20 || h < 5) return 'Night';
  if (h >= 17.5) return 'Dusk';
  if (h >= 5 && h < 6) return 'Dawn';
  if (h < 9) return 'Morning';
  if (h < 15) return 'Midday';
  return 'Afternoon';
}

export function clockText(clockMinutes) {
  const h = Math.floor(clockMinutes / 60) % 24;
  const m = Math.floor(clockMinutes % 60);
  const hh = h % 12 === 0 ? 12 : h % 12;
  const ap = h < 12 ? 'AM' : 'PM';
  return `${hh}:${String(m).padStart(2, '0')} ${ap}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, fill, bg) {
  ctx.fillStyle = bg;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  if (frac > 0) {
    ctx.fillStyle = fill;
    roundRect(ctx, x + 2, y + 2, Math.max(4, (w - 4) * Math.min(1, frac)), h - 4, (h - 4) / 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(20,16,8,0.85)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.stroke();
}

// ---------- the world ----------

function drawGround(ctx, G) {
  const cam = G.camera;
  ctx.fillStyle = '#5d7a43';
  ctx.fillRect(0, 0, W, H);
  // Mown patches of lighter grass, anchored to the world so they scroll with it.
  ctx.fillStyle = '#68844c';
  const cell = 260;
  const x0 = Math.floor(cam.x / cell) * cell;
  const y0 = Math.floor(cam.y / cell) * cell;
  for (let x = x0; x < cam.x + W + cell; x += cell) {
    for (let y = y0; y < cam.y + H + cell; y += cell) {
      const s = Math.sin(x * 0.013 + y * 0.021) * 0.5 + 0.5;
      if (s > 0.55) {
        ctx.beginPath();
        ctx.ellipse(x - cam.x + 90, y - cam.y + 70, 150, 95, 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // The home clearing: worn earth where Wren makes camp.
  const c = G.vale.clearing;
  ctx.fillStyle = '#8a6f4a';
  ctx.beginPath();
  ctx.ellipse(c.x - cam.x, c.y - cam.y, c.r, c.r * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#937950';
  ctx.beginPath();
  ctx.ellipse(c.x - cam.x, c.y - cam.y, c.r * 0.62, c.r * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  // The still pond in the north-east.
  const p = G.vale.pond;
  ctx.fillStyle = '#3f6d8e';
  ctx.beginPath();
  ctx.ellipse(p.x - cam.x, p.y - cam.y, p.rx, p.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4d7f9f';
  ctx.beginPath();
  ctx.ellipse(p.x - cam.x, p.y - cam.y, p.rx * 0.82, p.ry * 0.7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(p.x - cam.x - 30, p.y - cam.y - 10, 60, 18, -0.2, 0.2, Math.PI - 0.4);
  ctx.stroke();
}

function drawDecor(ctx, G) {
  const cam = G.camera;
  for (const d of G.vale.decor) {
    const x = d.x - cam.x;
    const y = d.y - cam.y;
    if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;
    const s = d.size;
    if (d.kind === 'tuft') {
      ctx.strokeStyle = '#4c6b38';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x - 3 * s, y - 9 * s);
      ctx.moveTo(x, y); ctx.lineTo(x, y - 11 * s);
      ctx.moveTo(x, y); ctx.lineTo(x + 3 * s, y - 9 * s);
      ctx.stroke();
    } else if (d.kind === 'flower') {
      ctx.fillStyle = '#e8a33d';
      ctx.beginPath(); ctx.arc(x, y - 6 * s, 3.5 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f3e3b3';
      ctx.beginPath(); ctx.arc(x - 2 * s, y - 8 * s, 1.6 * s, 0, Math.PI * 2); ctx.fill();
    } else if (d.kind === 'mushroom') {
      ctx.fillStyle = '#e8e0cc';
      ctx.fillRect(x - 1.5 * s, y - 5 * s, 3 * s, 5 * s);
      ctx.fillStyle = '#c65b4e';
      ctx.beginPath(); ctx.arc(x, y - 5 * s, 5 * s, Math.PI, 0); ctx.fill();
    } else if (d.kind === 'log') {
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(x - 12 * s, y - 4 * s, 24 * s, 8 * s);
      ctx.fillStyle = '#8a6b46';
      ctx.beginPath(); ctx.arc(x + 12 * s, y, 4 * s, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#7d8a7a';
      ctx.beginPath(); ctx.arc(x, y, 3 * s, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawNode(ctx, G, node) {
  const cam = G.camera;
  const x = node.x - cam.x;
  const y = node.y - cam.y;
  if (x < -60 || x > W + 60 || y < -60 || y > H + 60) return;
  const sway = Math.sin(G.elapsed * 1.2 + node.sway) * 2;
  const depleted = node.amount <= 0;
  ctx.save();
  ctx.globalAlpha = depleted ? 0.45 : 1;
  if (node.kind === 'tree') {
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(x - 5, y - 6, 10, 26);
    ctx.fillStyle = '#2e5233';
    ctx.beginPath(); ctx.arc(x + sway, y - 34, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a6b40';
    ctx.beginPath(); ctx.arc(x + sway - 12, y - 22, 17, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + sway + 12, y - 22, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8a33d';
    for (let i = 0; i < node.amount; i++) {
      ctx.beginPath(); ctx.arc(x + sway - 10 + i * 10, y - 44, 2.5, 0, Math.PI * 2); ctx.fill();
    }
  } else if (node.kind === 'rock') {
    ctx.fillStyle = '#8d97a3';
    ctx.beginPath(); ctx.ellipse(x, y, 24, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#aab3bd';
    ctx.beginPath(); ctx.ellipse(x - 6, y - 6, 13, 8, -0.3, 0, Math.PI * 2); ctx.fill();
  } else if (node.kind === 'bush') {
    ctx.fillStyle = '#2f5d33';
    ctx.beginPath(); ctx.arc(x - 10, y - 4, 13, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 10, y - 4, 13, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y - 12, 14, 0, Math.PI * 2); ctx.fill();
    if (!depleted) {
      ctx.fillStyle = '#e0566e';
      for (let i = 0; i < node.amount; i++) {
        ctx.beginPath(); ctx.arc(x - 12 + i * 11, y - 8 - (i % 2) * 6, 4, 0, Math.PI * 2); ctx.fill();
      }
    }
  } else {
    ctx.fillStyle = '#cfd6dd';
    ctx.beginPath();
    ctx.moveTo(x - 10, y + 6); ctx.lineTo(x - 2, y - 12); ctx.lineTo(x + 8, y + 4); ctx.lineTo(x + 2, y + 8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#9aa3ad';
    ctx.beginPath(); ctx.moveTo(x + 8, y + 8); ctx.lineTo(x + 14, y - 4); ctx.lineTo(x + 18, y + 8); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  if (node.amount > 0 && node.amount < node.maxAmount) {
    ctx.fillStyle = 'rgba(243,227,179,0.9)';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${node.amount}/${node.maxAmount}`, x, y - 56);
  }
}

function drawCampfire(ctx, G, fire) {
  const cam = G.camera;
  const x = fire.x - cam.x;
  const y = fire.y - cam.y;
  if (x < -120 || x > W + 120 || y < -120 || y > H + 120) return;
  const flick = Math.sin(G.elapsed * 9 + fire.id * 2) * 0.5 + 0.5;
  // Warm light pool on the ground.
  const glow = ctx.createRadialGradient(x, y, 8, x, y, 130 + flick * 26);
  glow.addColorStop(0, 'rgba(255,170,60,0.30)');
  glow.addColorStop(1, 'rgba(255,170,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, 156, 0, Math.PI * 2); ctx.fill();
  // Stone ring.
  ctx.fillStyle = '#8d97a3';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(x + Math.cos(a) * 22, y + Math.sin(a) * 14, 6, 0, Math.PI * 2); ctx.fill();
  }
  // Crossed logs.
  ctx.strokeStyle = '#6b4a2f';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x - 13, y + 4); ctx.lineTo(x + 13, y - 6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 13, y + 4); ctx.lineTo(x - 13, y - 6); ctx.stroke();
  // Flame: three layered tongues that dance.
  const fh = 26 + flick * 10;
  ctx.fillStyle = '#ff7a1a';
  ctx.beginPath();
  ctx.moveTo(x - 10, y - 4);
  ctx.quadraticCurveTo(x - 12, y - fh * 0.7, x, y - fh);
  ctx.quadraticCurveTo(x + 12, y - fh * 0.7, x + 10, y - 4);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffc93c';
  ctx.beginPath();
  ctx.moveTo(x - 6, y - 4);
  ctx.quadraticCurveTo(x - 7, y - fh * 0.45, x, y - fh * 0.62);
  ctx.quadraticCurveTo(x + 7, y - fh * 0.45, x + 6, y - 4);
  ctx.closePath(); ctx.fill();
}

function drawForager(ctx, G) {
  const p = G.player;
  const cam = G.camera;
  const x = p.x - cam.x;
  const y = p.y - cam.y;
  const bob = p.moving ? Math.sin(p.walkCycle) * 2 : 0;
  const hurt = p.hurtTimer > 0 && Math.floor(G.elapsed * 16) % 2 === 0;
  ctx.save();
  if (hurt) ctx.globalAlpha = 0.55;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(x, y + 12, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
  // Cloak.
  ctx.fillStyle = '#7a5c2e';
  ctx.beginPath();
  ctx.moveTo(x - 11, y + 12);
  ctx.quadraticCurveTo(x - 13, y - 6 + bob, x, y - 10 + bob);
  ctx.quadraticCurveTo(x + 13, y - 6 + bob, x + 11, y + 12);
  ctx.closePath(); ctx.fill();
  // Belt and satchel.
  ctx.fillStyle = '#4a3419';
  ctx.fillRect(x - 11, y + 1, 22, 4);
  ctx.fillStyle = '#a97e3f';
  ctx.fillRect(x + (p.facing >= 0 ? 6 : -13), y + 2, 7, 9);
  // Hood and face.
  ctx.fillStyle = '#8a6b3a';
  ctx.beginPath(); ctx.arc(x, y - 16 + bob, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2c98a';
  ctx.beginPath(); ctx.arc(x + p.facing * 3, y - 15 + bob, 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2b2118';
  ctx.beginPath(); ctx.arc(x + p.facing * 5, y - 16 + bob, 1.6, 0, Math.PI * 2); ctx.fill();
  // Spear over the shoulder, torch in hand.
  if (p.spear) {
    ctx.strokeStyle = '#8a6b46';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x - p.facing * 14, y + 14); ctx.lineTo(x + p.facing * 16, y - 26 + bob); ctx.stroke();
    ctx.fillStyle = '#cfd6dd';
    ctx.beginPath(); ctx.moveTo(x + p.facing * 16, y - 26 + bob); ctx.lineTo(x + p.facing * 24, y - 20 + bob); ctx.lineTo(x + p.facing * 16, y - 18 + bob); ctx.closePath(); ctx.fill();
  }
  if (p.torch) {
    const tx = x - p.facing * 14;
    const ty = y - 2 + bob;
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(tx, ty + 8); ctx.lineTo(tx, ty - 6); ctx.stroke();
    const fl = 5 + Math.sin(G.elapsed * 11) * 1.5;
    ctx.fillStyle = '#ff9a3c';
    ctx.beginPath(); ctx.arc(tx, ty - 8, fl, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(tx, ty - 8, fl * 0.55, 0, Math.PI * 2); ctx.fill();
  }
  // Swing arc.
  if (p.swingTimer > 0) {
    const a0 = Math.atan2(p.faceY * 0.9, p.facing) - 0.9;
    const a1 = a0 + 1.8;
    ctx.strokeStyle = 'rgba(255,209,102,0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(x, y - 6, p.spear ? 52 : 34, a0, a1); ctx.stroke();
  }
  // Gather ring.
  if (p.gatherTarget && p.gatherProgress > 0) {
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(x, y - 22, 16, -Math.PI / 2, -Math.PI / 2 + p.gatherProgress * Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

function drawCreature(ctx, G, c) {
  const cam = G.camera;
  const x = c.x - cam.x;
  const y = c.y - cam.y;
  if (x < -60 || x > W + 60 || y < -60 || y > H + 60) return;
  ctx.save();
  if (c.flash > 0) ctx.globalAlpha = 0.6;
  if (c.kind === 'wolf') {
    const dir = G.player.x >= c.x ? 1 : -1;
    const run = Math.sin(G.elapsed * 10 + c.wobble) * 3;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(x, y + 12, 16, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6e7683';
    ctx.beginPath(); ctx.ellipse(x, y, 24, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#aab3bd';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Tail.
    ctx.strokeStyle = '#5a626e';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(x - dir * 22, y - 2); ctx.quadraticCurveTo(x - dir * 34, y - 10, x - dir * 30, y - 18 + run); ctx.stroke();
    // Head, ears, snout.
    ctx.fillStyle = '#7d8592';
    ctx.beginPath(); ctx.arc(x + dir * 20, y - 6, 11, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + dir * 14, y - 14); ctx.lineTo(x + dir * 12, y - 24); ctx.lineTo(x + dir * 20, y - 16); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + dir * 24, y - 15); ctx.lineTo(x + dir * 24, y - 25); ctx.lineTo(x + dir * 29, y - 16); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5a626e';
    ctx.beginPath(); ctx.ellipse(x + dir * 30, y - 3, 7, 5, 0, 0, Math.PI * 2); ctx.fill();
    // Legs.
    ctx.strokeStyle = '#5a626e';
    ctx.lineWidth = 4;
    for (let i = -1; i <= 1; i += 2) {
      ctx.beginPath(); ctx.moveTo(x + i * 12, y + 8); ctx.lineTo(x + i * 12 + run * i, y + 14); ctx.stroke();
    }
    // Eyes glow after dark.
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(x + dir * 23, y - 9, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,209,102,0.35)';
    ctx.beginPath(); ctx.arc(x + dir * 23, y - 9, 5.5, 0, Math.PI * 2); ctx.fill();
    // Health pips.
    if (c.hp < 3) {
      ctx.fillStyle = '#e23b3b';
      ctx.fillRect(x - 14, y - 34, 28 * (c.hp / 3), 4);
    }
  } else {
    const flap = Math.sin(c.flap) * 0.7;
    ctx.fillStyle = '#5b3a7a';
    ctx.beginPath(); ctx.ellipse(x, y, 12, 9, 0, 0, Math.PI * 2); ctx.fill();
    // Wings.
    ctx.fillStyle = '#7a4ba0';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + s * 18, y - 14 - flap * 14, x + s * 30, y - 2 - flap * 10);
      ctx.quadraticCurveTo(x + s * 16, y + 4, x, y + 4);
      ctx.closePath(); ctx.fill();
    }
    // Ears and glowing spore eyes.
    ctx.fillStyle = '#5b3a7a';
    ctx.beginPath(); ctx.moveTo(x - 6, y - 7); ctx.lineTo(x - 8, y - 15); ctx.lineTo(x - 2, y - 9); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + 6, y - 7); ctx.lineTo(x + 8, y - 15); ctx.lineTo(x + 2, y - 9); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c9f27a';
    ctx.beginPath(); ctx.arc(x - 4, y - 2, 2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 4, y - 2, 2, 0, Math.PI * 2); ctx.fill();
    // Drifting spores.
    ctx.fillStyle = 'rgba(201,242,122,0.7)';
    for (let i = 0; i < 3; i++) {
      const a = G.elapsed * 0.8 + i * 2.1;
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * 16, y + 8 + Math.sin(a) * 6, 1.8, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

function drawParticles(ctx, G) {
  const cam = G.camera;
  for (const pt of G.particles) {
    const x = pt.x - cam.x;
    const y = pt.y - cam.y;
    if (pt.text) {
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = Math.min(1, pt.life * 2);
      ctx.fillText(pt.text, x, y);
      ctx.globalAlpha = 1;
    } else {
      ctx.globalAlpha = Math.min(1, pt.life * 2.5);
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(x, y, pt.size, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

// ---------- light, weather ----------

function drawLighting(ctx, G) {
  const dark = darknessAt(G.clockMinutes);
  if (dark <= 0.01 && G.vale.campfires.length === 0 && !G.player.torch) return;
  if (!lightCanvas) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = W;
    lightCanvas.height = H;
  }
  const lctx = lightCanvas.getContext('2d');
  lctx.clearRect(0, 0, W, H);
  lctx.globalCompositeOperation = 'source-over';
  lctx.fillStyle = `rgba(5,9,26,${dark})`;
  lctx.fillRect(0, 0, W, H);
  lctx.globalCompositeOperation = 'destination-out';
  const cam = G.camera;
  const p = G.player;
  const px = p.x - cam.x;
  const py = p.y - cam.y;
  const sight = p.torch ? 190 : 120;
  punchLight(lctx, px, py, sight, 0.95);
  for (const fire of G.vale.campfires) {
    const flick = Math.sin(G.elapsed * 9 + fire.id * 2) * 0.5 + 0.5;
    punchLight(lctx, fire.x - cam.x, fire.y - cam.y, 250 + flick * 30, 0.98);
  }
  // Moon and stars show through the dark.
  if (dark > 0.3) {
    lctx.globalCompositeOperation = 'destination-out';
    const mx = W - 120;
    const my = 90;
    lctx.beginPath(); lctx.arc(mx, my, 26, 0, Math.PI * 2); lctx.fill();
    for (let i = 0; i < 40; i++) {
      const sx = (i * 173.3) % W;
      const sy = (i * 97.7) % 240;
      lctx.globalAlpha = 0.5 + 0.5 * Math.sin(G.elapsed * 2 + i);
      lctx.beginPath(); lctx.arc(sx, sy, 1.6, 0, Math.PI * 2); lctx.fill();
    }
    lctx.globalAlpha = 1;
  }
  ctx.drawImage(lightCanvas, 0, 0);
}

function punchLight(lctx, x, y, radius, strength) {
  const g = lctx.createRadialGradient(x, y, 8, x, y, radius);
  g.addColorStop(0, `rgba(0,0,0,${strength})`);
  g.addColorStop(0.7, `rgba(0,0,0,${strength * 0.55})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  lctx.fillStyle = g;
  lctx.beginPath(); lctx.arc(x, y, radius, 0, Math.PI * 2); lctx.fill();
}

function drawRain(ctx, G) {
  if (G.raining <= 0.02) return;
  ctx.strokeStyle = `rgba(174,194,224,${0.35 * G.raining})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 90; i++) {
    const x = ((i * 137.5 + G.elapsed * 520) % (W + 60)) - 30;
    const y = ((i * 89.3 + G.elapsed * 900) % (H + 40)) - 20;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 6, y + 16);
  }
  ctx.stroke();
}

// ---------- HUD ----------

const SLOT_ITEMS = ['wood', 'stone', 'berry', 'flint', 'roast'];
const SLOT_LABELS = { wood: 'Wood', stone: 'Stone', berry: 'Berry', flint: 'Flint', roast: 'Roast' };

function slotIcon(ctx, item, x, y, s) {
  if (item === 'wood') {
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(x - 9 * s, y - 3 * s, 18 * s, 6 * s);
    ctx.fillStyle = '#8a6b46';
    ctx.beginPath(); ctx.arc(x + 9 * s, y, 3.5 * s, 0, Math.PI * 2); ctx.fill();
  } else if (item === 'stone') {
    ctx.fillStyle = '#9aa3ad';
    ctx.beginPath(); ctx.ellipse(x, y, 10 * s, 7 * s, 0, 0, Math.PI * 2); ctx.fill();
  } else if (item === 'berry') {
    ctx.fillStyle = '#e0566e';
    ctx.beginPath(); ctx.arc(x - 4 * s, y, 4.5 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 4 * s, y + 2 * s, 4.5 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2f5d33';
    ctx.beginPath(); ctx.arc(x + 2 * s, y - 6 * s, 2.5 * s, 0, Math.PI * 2); ctx.fill();
  } else if (item === 'flint') {
    ctx.fillStyle = '#cfd6dd';
    ctx.beginPath(); ctx.moveTo(x - 8 * s, y + 6 * s); ctx.lineTo(x, y - 8 * s); ctx.lineTo(x + 8 * s, y + 6 * s); ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = '#b4632a';
    ctx.beginPath(); ctx.arc(x, y, 8 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e0566e';
    ctx.beginPath(); ctx.arc(x - 3 * s, y - 2 * s, 3 * s, 0, Math.PI * 2); ctx.fill();
  }
}

export function drawHUD(ctx, G) {
  const p = G.player;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  // Top-left vitals on a parchment strip.
  ctx.fillStyle = 'rgba(20,16,8,0.55)';
  roundRect(ctx, 14, 12, 250, 74, 10); ctx.fill();
  ctx.fillStyle = '#f3e3b3';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('♥  Health', 26, 32);
  bar(ctx, 96, 20, 152, 14, p.hp / p.maxHp, p.hp < 30 ? '#e23b3b' : '#5fae4e', 'rgba(0,0,0,0.5)');
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.ceil(p.hp)}`, 244, 32);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f3e3b3';
  ctx.fillText('🍖  Hunger', 26, 58);
  bar(ctx, 96, 46, 152, 14, p.hunger / p.maxHunger, p.hunger < 25 ? '#e8912d' : '#d9a441', 'rgba(0,0,0,0.5)');
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.ceil(p.hunger)}`, 244, 58);
  ctx.textAlign = 'left';
  ctx.font = '12px sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText(p.torch ? '🔥 Torch lit' : 'No torch — craft one (C)', 26, 78);

  // Top-center: day and clock.
  ctx.fillStyle = 'rgba(20,16,8,0.55)';
  roundRect(ctx, W / 2 - 150, 12, 300, 56, 10); ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f3e3b3';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText(`DAY ${G.day} / 3   ·   ${clockText(G.clockMinutes)}`, W / 2, 36);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText(`${phaseName(G.clockMinutes)} — survive until dawn of Day 4`, W / 2, 56);

  // Top-right: objective and threat watch.
  ctx.fillStyle = 'rgba(20,16,8,0.55)';
  roundRect(ctx, W - 284, 12, 270, 74, 10); ctx.fill();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f3e3b3';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('Objective', W - 272, 32);
  ctx.font = '12px sans-serif';
  ctx.fillText('Gather · Craft · Survive 3 days', W - 272, 52);
  const live = G.creatures.filter((c) => c.hp > 0).length;
  ctx.fillStyle = live > 0 ? '#ff9a7a' : '#b8d98a';
  ctx.fillText(live > 0 ? `⚠ ${live} threat${live > 1 ? 's' : ''} nearby` : 'The valley is quiet… for now', W - 272, 72);

  // Bottom: five inventory slots.
  const slotSize = 56;
  const gap = 8;
  const totalW = SLOT_ITEMS.length * slotSize + (SLOT_ITEMS.length - 1) * gap;
  const startX = (W - totalW) / 2;
  const slotY = H - slotSize - 16;
  G.ui.slotRects = [];
  SLOT_ITEMS.forEach((item, i) => {
    const x = startX + i * (slotSize + gap);
    const count = p.pack[item];
    ctx.fillStyle = 'rgba(20,16,8,0.6)';
    roundRect(ctx, x, slotY, slotSize, slotSize, 8); ctx.fill();
    ctx.strokeStyle = count > 0 ? '#ffd166' : 'rgba(243,227,179,0.4)';
    ctx.lineWidth = count > 0 ? 2.5 : 1.5;
    roundRect(ctx, x, slotY, slotSize, slotSize, 8); ctx.stroke();
    slotIcon(ctx, item, x + slotSize / 2, slotY + 22, 1);
    ctx.fillStyle = '#f3e3b3';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(count), x + slotSize / 2, slotY + 48);
    ctx.font = '10px sans-serif';
    ctx.fillStyle = 'rgba(243,227,179,0.75)';
    ctx.fillText(SLOT_LABELS[item], x + slotSize / 2, slotY + slotSize + 12);
    ctx.fillText(`[${i + 1}]`, x + slotSize / 2, slotY - 6);
    G.ui.slotRects.push({ item, x, y: slotY, w: slotSize, h: slotSize });
  });
  // Equipped badges beside the pack.
  const bx = startX + totalW + 14;
  ctx.fillStyle = 'rgba(20,16,8,0.6)';
  roundRect(ctx, bx, slotY, 92, slotSize, 8); ctx.fill();
  ctx.fillStyle = '#f3e3b3';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(p.spear ? '🗡 Spear' : '🗡 No spear', bx + 10, slotY + 22);
  ctx.fillText(p.torch ? '🔥 Torch' : '🔥 No torch', bx + 10, slotY + 42);

  // Controls hint, bottom-left.
  ctx.fillStyle = 'rgba(20,16,8,0.45)';
  roundRect(ctx, 14, H - 62, 330, 46, 8); ctx.fill();
  ctx.fillStyle = 'rgba(243,227,179,0.9)';
  ctx.font = '12px sans-serif';
  ctx.fillText('WASD / click — move · E — gather · Space — attack', 24, H - 44);
  ctx.fillText('C — craft · 3/5 — eat berry / roast · M — mute', 24, H - 26);

  // Toasts under the clock.
  ctx.textAlign = 'center';
  G.toasts.forEach((t, i) => {
    ctx.globalAlpha = Math.min(1, t.life);
    ctx.fillStyle = 'rgba(20,16,8,0.65)';
    const tw = ctx.measureText(t.text).width + 28;
    roundRect(ctx, W / 2 - tw / 2, 78 + i * 26, tw, 22, 11); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '13px sans-serif';
    ctx.fillText(t.text, W / 2, 78 + i * 26 + 15);
  });
  ctx.globalAlpha = 1;

  // Gather prompt when standing by a node.
  if (G.nearNode && !G.craftOpen) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(`Press E to gather ${G.nearNode.kind === 'tree' ? 'wood' : G.nearNode.kind === 'rock' ? 'stone' : G.nearNode.kind === 'bush' ? 'berries' : 'flint'}`, W / 2, H - 96);
  }

  if (G.craftOpen) drawCraftPanel(ctx, G);
}

function drawCraftPanel(ctx, G) {
  const p = G.player;
  const px = W - 330;
  const py = 100;
  const pw = 316;
  const ph = 96 + 92 * 4;
  ctx.fillStyle = 'rgba(24,18,10,0.92)';
  roundRect(ctx, px, py, pw, ph, 12); ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 2;
  roundRect(ctx, px, py, pw, ph, 12); ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('🔨 Crafting  (C to close)', px + 16, py + 28);
  ctx.font = '12px sans-serif';
  ctx.fillStyle = 'rgba(243,227,179,0.8)';
  ctx.fillText('Click a recipe, or press its number.', px + 16, py + 48);
  G.ui.craftButtons = [];
  // Lazy import avoided: recipes are passed through G.recipes by main.js.
  G.recipes.forEach((recipe, i) => {
    const y = py + 62 + i * 92;
    const owned = (recipe.id === 'torch' && p.torch) || (recipe.id === 'spear' && p.spear);
    const affordable = G.canAfford(recipe);
    ctx.fillStyle = owned ? 'rgba(95,174,78,0.25)' : affordable ? 'rgba(255,209,102,0.16)' : 'rgba(0,0,0,0.35)';
    roundRect(ctx, px + 12, y, pw - 24, 82, 8); ctx.fill();
    ctx.strokeStyle = affordable && !owned ? '#ffd166' : 'rgba(243,227,179,0.3)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, px + 12, y, pw - 24, 82, 8); ctx.stroke();
    ctx.fillStyle = '#f3e3b3';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(`${i + 1}. ${recipe.name}${owned ? '  ✓ owned' : ''}`, px + 24, y + 20);
    ctx.font = '12px sans-serif';
    ctx.fillStyle = 'rgba(243,227,179,0.85)';
    ctx.fillText(recipe.desc, px + 24, y + 38, pw - 48);
    ctx.fillStyle = affordable ? '#b8d98a' : '#ff9a7a';
    ctx.fillText(`Cost: ${G.costText(recipe)}${recipe.id === 'roast' ? '  (needs campfire)' : ''}`, px + 24, y + 58);
    ctx.fillStyle = 'rgba(243,227,179,0.6)';
    ctx.fillText(recipe.needs, px + 24, y + 74, pw - 48);
    G.ui.craftButtons.push({ id: recipe.id, x: px + 12, y, w: pw - 24, h: 82 });
  });
}

// ---------- overlays ----------

function overlay(ctx, alpha) {
  ctx.fillStyle = `rgba(8,12,10,${alpha})`;
  ctx.fillRect(0, 0, W, H);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(24,18,10,0.94)';
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 14); ctx.stroke();
}

export function drawTitle(ctx, G) {
  drawWorldFrame(ctx, G);
  overlay(ctx, 0.55);
  panel(ctx, W / 2 - 330, 110, 660, 500);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText('EMBERFALL VALE', W / 2, 180);
  ctx.fillStyle = '#f3e3b3';
  ctx.font = 'italic 17px Georgia, serif';
  ctx.fillText('A survival game in a haunted valley', W / 2, 212);
  ctx.font = '15px sans-serif';
  ctx.fillStyle = 'rgba(243,227,179,0.92)';
  const lines = [
    'You are Wren, a forager with an empty pack and three days to live through.',
    'Gather wood, stone, berries and flint by daylight.',
    'Craft a torch, a campfire and a spear — the wolves come at dusk,',
    'and the spore bats own the night. Eat to stay strong.',
    'Survive until the dawn of Day 4, and the vale lets you go.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 258 + i * 26));
  ctx.font = 'bold 14px sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('WASD / arrows or click — move      E — gather      Space — attack', W / 2, 420);
  ctx.fillText('C — craft      3 / 5 — eat berry / roast      M — mute', W / 2, 446);
  ctx.fillStyle = '#b8d98a';
  ctx.font = 'bold 20px sans-serif';
  const pulse = 0.7 + Math.sin(G.elapsed * 3) * 0.3;
  ctx.globalAlpha = pulse;
  ctx.fillText('— Press ENTER to begin —', W / 2, 510);
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(243,227,179,0.65)';
  ctx.font = '12px sans-serif';
  ctx.fillText('Emberfall Vale is an original game. No network, no accounts, just the valley.', W / 2, 566);
}

export function drawGameOver(ctx, G) {
  drawWorldFrame(ctx, G);
  overlay(ctx, 0.62);
  panel(ctx, W / 2 - 300, 170, 600, 360);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff9a7a';
  ctx.font = 'bold 38px Georgia, serif';
  ctx.fillText('THE VALE CLAIMS YOU', W / 2, 240);
  ctx.fillStyle = '#f3e3b3';
  ctx.font = '16px sans-serif';
  ctx.fillText(`Wren lasted ${G.day === 1 ? 'into' : 'until'} Day ${G.day}, ${clockText(G.clockMinutes)} — ${G.statsText()}`, W / 2, 288);
  ctx.fillText('The embers gutter out. The pines keep their secret.', W / 2, 320);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 19px sans-serif';
  const pulse = 0.7 + Math.sin(G.elapsed * 3) * 0.3;
  ctx.globalAlpha = pulse;
  ctx.fillText('— Press ENTER to try again —', W / 2, 400);
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(243,227,179,0.65)';
  ctx.font = '13px sans-serif';
  ctx.fillText('Tip: a campfire before dusk, a torch before night, a spear before the wolves.', W / 2, 470);
}

export function drawVictory(ctx, G) {
  drawWorldFrame(ctx, G);
  overlay(ctx, 0.45);
  panel(ctx, W / 2 - 300, 170, 600, 360);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 38px Georgia, serif';
  ctx.fillText('DAWN OF DAY 4', W / 2, 240);
  ctx.fillStyle = '#f3e3b3';
  ctx.font = '17px Georgia, serif';
  ctx.fillText('You survived Emberfall Vale.', W / 2, 284);
  ctx.font = '15px sans-serif';
  ctx.fillText(G.statsText(), W / 2, 318);
  ctx.fillText('Wren walks out of the valley with a full pack and all her fingers.', W / 2, 348);
  ctx.fillStyle = '#b8d98a';
  ctx.font = 'bold 19px sans-serif';
  const pulse = 0.7 + Math.sin(G.elapsed * 3) * 0.3;
  ctx.globalAlpha = pulse;
  ctx.fillText('— Press ENTER to play again —', W / 2, 420);
  ctx.globalAlpha = 1;
}

// The world keeps painting behind the overlays, dimmed.
export function drawWorldFrame(ctx, G) {
  drawGround(ctx, G);
  drawDecor(ctx, G);
  for (const node of G.vale.nodes) drawNode(ctx, G, node);
  for (const fire of G.vale.campfires) drawCampfire(ctx, G, fire);
  for (const c of G.creatures) drawCreature(ctx, G, c);
  drawForager(ctx, G);
  drawParticles(ctx, G);
  drawLighting(ctx, G);
  drawRain(ctx, G);
}

export function drawFrame(ctx, G) {
  drawWorldFrame(ctx, G);
  if (G.screen === 'playing') drawHUD(ctx, G);
  else if (G.screen === 'title') drawTitle(ctx, G);
  else if (G.screen === 'over') drawGameOver(ctx, G);
  else if (G.screen === 'win') drawVictory(ctx, G);
}
