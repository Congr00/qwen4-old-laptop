// Items: gold, potions, swords and shrines; spawning on a floor and
// picking up.
"use strict";

// Place 2..4 gold and 1..2 potions on free floor tiles, never two things
// on one tile and never on the player or a monster. Floors 2 and 4 each
// also get exactly one sword, and floors 2 to 4 each get exactly one
// healing shrine. The `>` stair tile is never used.
function spawnItems(grid, px, py, taken, rng, floor) {
  floor = floor || 1;
  const items = [];
  taken = new Set(taken || []);
  taken.add(px + "," + py);
  let attempts = 0;
  const free = (x, y) =>
    grid[y][x] === "." && !taken.has(x + "," + y) && x > 0 && x < W - 1 && y > 0 && y < H - 1;
  const place = (type, n) => {
    let placed = 0;
    while (placed < n && attempts < 900) {
      attempts++;
      const x = 1 + randInt(rng, W - 2);
      const y = 1 + randInt(rng, H - 2);
      if (!free(x, y)) continue;
      taken.add(x + "," + y);
      items.push({ type, x, y });
      placed++;
    }
  };
  place("gold", 2 + randInt(rng, 3)); // 2..4 gold
  place("potion", 1 + randInt(rng, 2)); // 1..2 potions
  if (floor === 2 || floor === 4) place("sword", 1); // one sword each
  if (floor >= 2 && floor <= 4) place("shrine", 1); // one shrine each
  return items;
}

// Walk over an item tile: pick the item up and write a message.
// Returns true if something was picked up.
function pickUpItem(state) {
  const x = state.player.x;
  const y = state.player.y;
  const i = state.items.findIndex((o) => o.x === x && o.y === y);
  if (i < 0) return false;
  const item = state.items[i];
  state.items.splice(i, 1);
  const p = state.player;
  if (item.type === "gold") {
    p.gold += 10;
    state.log.push("You pick up 10 gold.");
  } else if (item.type === "potion") {
    p.potions += 1;
    state.log.push("You pick up a potion.");
  } else if (item.type === "sword") {
    p.attack += 2;
    state.log.push("You pick up a sword. Attack +2.");
  } else if (item.type === "shrine") {
    p.hp = p.maxHp;
    state.log.push("The shrine mends you.");
  } else {
    state.log.push("You pick up a " + item.type + ".");
  }
  return true;
}

// Drink a potion: heal 8 hp up to maxHp, uses a turn.
// Without a potion or with full hp: a message says why, and no turn is used.
function drinkPotion(state) {
  const p = state.player;
  if (p.potions < 1) {
    state.log.push("No potions left.");
    return false;
  }
  if (p.hp >= p.maxHp) {
    state.log.push("Already at full health.");
    return false;
  }
  const before = p.hp;
  p.potions -= 1;
  p.hp = Math.min(p.maxHp, p.hp + 8);
  const healed = p.hp - before;
  state.log.push(
    p.hp >= p.maxHp ? "You drink a potion and heal to full." : "You drink a potion and heal " + healed + " hp."
  );
  return true; // the caller counts the turn
}