// crafting.js — the recipes of Emberfall Vale: torch, campfire, spear, roast berries.
// One job: know what each recipe costs, whether Wren can afford it, and apply it.

export const RECIPES = [
  {
    id: 'torch',
    name: 'Torch',
    desc: 'Light for the dark hours. Bats keep their distance from its flame.',
    cost: { wood: 1, flint: 1 },
    needs: 'A little wood, a spark of flint.',
  },
  {
    id: 'campfire',
    name: 'Campfire',
    desc: 'A ring of stone and a crackling fire. Warmth, light, safety — and a place to roast.',
    cost: { wood: 3, stone: 2 },
    needs: 'Build it where you stand. Wolves will not cross its light.',
  },
  {
    id: 'spear',
    name: 'Spear',
    desc: 'A flint head lashed to a pine shaft. Longer reach, harder hits.',
    cost: { wood: 2, stone: 1, flint: 1 },
    needs: 'Without it, your fists barely bother a wolf.',
  },
  {
    id: 'roast',
    name: 'Roast berries',
    desc: 'Berries roasted over your campfire. Fills the belly and mends a little health.',
    cost: { berry: 2 },
    needs: 'Needs a campfire nearby.',
  },
];

export function recipeById(id) {
  return RECIPES.find((r) => r.id === id);
}

export function canAfford(player, recipe) {
  for (const [item, n] of Object.entries(recipe.cost)) {
    if ((player.pack[item] || 0) < n) return false;
  }
  if (recipe.id === 'torch' && player.torch) return false;
  if (recipe.id === 'spear' && player.spear) return false;
  if (recipe.id === 'roast') return true; // fire check happens in craft()
  return true;
}

export function missingFor(player, recipe) {
  const missing = [];
  for (const [item, n] of Object.entries(recipe.cost)) {
    const have = player.pack[item] || 0;
    if (have < n) missing.push(`${n - have} more ${item}`);
  }
  return missing;
}

// Craft a recipe. Returns a message for the toast line, or null when refused.
export function craft(G, id, sfx) {
  const p = G.player;
  const recipe = recipeById(id);
  if (!recipe) return null;
  if (id === 'roast' && !G.nearFire) {
    return 'Roasting needs a campfire nearby — build one first (C).';
  }
  if (!canAfford(p, recipe)) {
    const missing = missingFor(p, recipe);
    return missing.length > 0
      ? `Need ${missing.join(', ')} for ${recipe.name}.`
      : `You already have a ${recipe.name}.`;
  }
  for (const [item, n] of Object.entries(recipe.cost)) p.pack[item] -= n;
  p.craftedCount += 1;
  if (id === 'torch') {
    p.torch = true;
    G.toast('Crafted a Torch — the night feels less hungry now.');
  } else if (id === 'spear') {
    p.spear = true;
    G.toast('Crafted a Spear — wolves, take note.');
  } else if (id === 'campfire') {
    const fx = p.x + p.facing * 44;
    const fy = p.y + p.faceY * 30 + 26;
    const fire = G.addCampfireHere(fx, fy);
    G.toast('Campfire built! Warmth, light and a safe ring.');
    G.burst(fire.x, fire.y - 8, '#ff9a3c', 18);
    if (sfx) sfx.fire();
    return 'campfire';
  } else if (id === 'roast') {
    p.pack.roast += 1;
    G.toast('Roasted berries — ready to eat (press 5).');
  }
  if (sfx) sfx.craft();
  G.burst(p.x, p.y - 20, '#ffd166', 10);
  return recipe.id;
}

export function costText(recipe) {
  return Object.entries(recipe.cost)
    .map(([item, n]) => `${n} ${item}`)
    .join(' + ');
}
