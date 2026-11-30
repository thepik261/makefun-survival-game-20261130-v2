// world.js — Emberfall Vale's valley: seeded terrain, forage nodes, decor and campfires.
// One job: build the world the player walks in and answer "what is near this point?".
// The layout is deterministic: the same seed always grows the same valley.

export function makeSeededRandom(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NODE_DEFS = {
  tree:  { item: 'wood',  amount: 3, radius: 26, label: 'Ember pine' },
  rock:  { item: 'stone', amount: 3, radius: 22, label: 'Grey rock' },
  bush:  { item: 'berry', amount: 3, radius: 20, label: 'Berry bush' },
  flint: { item: 'flint', amount: 2, radius: 16, label: 'Flint shard' },
};

export function createVale(seed) {
  const rand = makeSeededRandom(seed);
  const vale = {
    width: 2600,
    height: 1800,
    seed,
    nodes: [],
    campfires: [],
    decor: [],
    pond: { x: 2050, y: 420, rx: 220, ry: 130 },
    clearing: { x: 1300, y: 900, r: 260 },
  };

  // Scatter forage nodes, kept out of the pond and the home clearing's heart.
  const plan = [
    ['tree', 14], ['rock', 10], ['bush', 10], ['flint', 7],
  ];
  for (const [kind, count] of plan) {
    for (let i = 0; i < count; i++) {
      const spot = findOpenSpot(rand, vale, 90);
      vale.nodes.push({
        id: vale.nodes.length,
        kind,
        item: NODE_DEFS[kind].item,
        x: spot.x,
        y: spot.y,
        amount: NODE_DEFS[kind].amount,
        maxAmount: NODE_DEFS[kind].amount,
        radius: NODE_DEFS[kind].radius,
        sway: rand() * Math.PI * 2,
        goneAt: 0,
      });
    }
  }

  // Grass tufts, ember-flowers, mushrooms and fallen logs: pure decoration.
  const decorKinds = ['tuft', 'tuft', 'tuft', 'flower', 'flower', 'mushroom', 'log', 'pebble'];
  for (let i = 0; i < 420; i++) {
    const spot = findOpenSpot(rand, vale, 40);
    vale.decor.push({
      kind: decorKinds[Math.floor(rand() * decorKinds.length)],
      x: spot.x,
      y: spot.y,
      phase: rand() * Math.PI * 2,
      size: 0.7 + rand() * 0.7,
    });
  }
  return vale;
}

function findOpenSpot(rand, vale, margin) {
  for (let tries = 0; tries < 60; tries++) {
    const x = margin + rand() * (vale.width - margin * 2);
    const y = margin + rand() * (vale.height - margin * 2);
    const inPond = ((x - vale.pond.x) / vale.pond.rx) ** 2 + ((y - vale.pond.y) / vale.pond.ry) ** 2 < 1.15;
    const inClearing = Math.hypot(x - vale.clearing.x, y - vale.clearing.y) < 120;
    if (!inPond && !inClearing) return { x, y };
  }
  return { x: vale.width / 2, y: vale.height / 2 };
}

export function nodeLabel(node) {
  return NODE_DEFS[node.kind].label;
}

export function nearestNodeInReach(vale, x, y, maxDist) {
  let best = null;
  let bestDist = maxDist;
  for (const node of vale.nodes) {
    if (node.amount <= 0) continue;
    const d = Math.hypot(node.x - x, node.y - y);
    if (d < bestDist) { best = node; bestDist = d; }
  }
  return best;
}

export function nodeAtPoint(vale, x, y, slack) {
  for (const node of vale.nodes) {
    if (node.amount <= 0) continue;
    if (Math.hypot(node.x - x, node.y - y) <= node.radius + slack) return node;
  }
  return null;
}

// A stripped node grows back elsewhere after a while, so the valley never runs dry.
export function regrowNodes(vale, nowSeconds, rand) {
  for (const node of vale.nodes) {
    if (node.amount > 0 || node.goneAt === 0) continue;
    if (nowSeconds - node.goneAt < 45) continue;
    const spot = findOpenSpot(rand, vale, 90);
    node.x = spot.x;
    node.y = spot.y;
    node.amount = node.maxAmount;
    node.goneAt = 0;
  }
}

export function addCampfire(vale, x, y) {
  const fire = { x, y, litAt: 0, radius: 250, id: vale.campfires.length };
  vale.campfires.push(fire);
  return fire;
}

export function nearestCampfire(vale, x, y, maxDist) {
  let best = null;
  let bestDist = maxDist;
  for (const fire of vale.campfires) {
    const d = Math.hypot(fire.x - x, fire.y - y);
    if (d < bestDist) { best = fire; bestDist = d; }
  }
  return best;
}

export function insidePond(vale, x, y) {
  return ((x - vale.pond.x) / vale.pond.rx) ** 2 + ((y - vale.pond.y) / vale.pond.ry) ** 2 < 1;
}
