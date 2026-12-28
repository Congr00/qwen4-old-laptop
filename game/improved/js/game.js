// The game: state, the window.game interface and the main loop.
"use strict";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

let state = null;

function freshState() {
  return {
    screen: "play",
    seed: 0,
    floor: 1,
    turn: 0,
    map: [],
    player: { x: 1, y: 1, hp: 20, maxHp: 20, attack: 3, gold: 0, potions: 0 },
    monsters: [],
    items: [],
    log: [],
    visible: [],
    seen: [],
    muted: false,
    kingAnnounced: false,
  };
}

// The best gold ever carried at the end of a run (dead or won), stored in
// localStorage under "hollowkeep.best" as a number. Reading never throws.
function readBest() {
  try {
    const v = Number(localStorage.getItem("hollowkeep.best"));
    return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
  } catch (e) {
    return 0;
  }
}

// Remember the gold of a finished run: the best is the largest gold ever
// carried, so a poorer run never replaces a richer one.
function recordBest(state) {
  const best = Math.max(readBest(), state.player.gold);
  try {
    localStorage.setItem("hollowkeep.best", String(best));
  } catch (e) {
    // storage not available (e.g. file:// restrictions): keep playing anyway
  }
}

// Update `visible` from the player's position and fold it into `seen`
// (seen is remembered for the whole floor; visible is only right now).
function updateLight(state) {
  const vis = computeVisibility(state.map, state.player.x, state.player.y, 6);
  state.visible = vis;
  markSeen(state.seen, vis);
  announceKing(state);
}

// The first time the Slime King comes into sight, tell the player that the
// end of the dungeon is close instead of letting him appear out of nowhere.
// He is announced only once per run, so `kingAnnounced` remembers it.
function announceKing(state) {
  if (state.kingAnnounced) return;
  const vis = state.visible || [];
  for (const m of state.monsters) {
    if (m.type === "king" && m.hp > 0 && vis[m.y] && vis[m.y][m.x] === 1) {
      state.kingAnnounced = true;
      state.log.push("A royal slime oozes deeper in.");
      return;
    }
  }
}

// A new floor means a new memory of what has been seen.
function resetSeen(state) {
  state.seen = blankGrids().seen;
}

// Build a floor for `floor` (1..5) from a per-floor seed derived from the
// run seed, so the same run always gives the same dungeons. Floors 1..4 get
// exactly one `>` at least 10 walking steps from the player; floor 5 none.
function buildFloor(runSeed, floor) {
  const floorSeed = ((runSeed + floor * 2654435761) ^ 0x9e3779b9) >>> 0;
  const f = generateFloor(floorSeed);
  if (floor < 5) {
    const at = placeStairs(f.grid, floor, f.player.x, f.player.y, 10);
    if (at) f.stairs = at;
  }
  return f;
}

// Show the title screen (the state the page opens with).
function toTitle() {
  state = freshState();
  state.screen = "title";
  render(ctx, state);
  return state;
}

// Start a new run on floor 1 with the given seed.
function start(seed) {
  state = freshState();
  clearEffects();
  state.seed = seed >>> 0;
  state.floor = 1;
  state.turn = 0;

  const f = buildFloor(state.seed, 1);
  state.map = gridToMap(f.grid);
  state.player.x = f.player.x;
  state.player.y = f.player.y;
  state.player.hp = 20;
  state.player.maxHp = 20;
  state.player.attack = 3;
  state.player.gold = 0;
  state.player.potions = 0;
  spawnFloor(state, f);
  state.log = ["You enter floor 1."];
  state.seen = blankGrids().seen;
  updateLight(state);

  render(ctx, state);
  return state;
}

// Put monsters and items on the current floor using a seeded generator that
// depends only on the run seed and the floor, so the same run always gives
// the same monsters and items.
function spawnFloor(state, f) {
  const rng = mulberry32(((state.seed ^ 0x5bf03635) + state.floor * 7919) >>> 0);
  state.monsters = spawnMonsters(f.grid, state.player.x, state.player.y, rng, state.floor);
  if (state.floor === 5) {
    // floor 5: exactly one Slime King, far from the player
    const king = spawnKing(f.grid, state.player.x, state.player.y, rng);
    if (king) state.monsters.push(king);
  }
  const taken = state.monsters.map((m) => m.x + "," + m.y);
  state.items = spawnItems(f.grid, state.player.x, state.player.y, taken, rng, state.floor);
}

// Descend to the next floor: new map, new monsters and items, but hp,
// gold, potions, attack and turn are kept. Floor 5 has no stairs below it.
function descend(state) {
  if (state.floor >= 5) return;
  state.floor += 1;
  const f = buildFloor(state.seed, state.floor);
  state.map = gridToMap(f.grid);
  state.player.x = f.player.x;
  state.player.y = f.player.y;
  spawnFloor(state, f);
  resetSeen(state); // a new floor, a new memory
  state.log.push("You go down to floor " + state.floor + ".");
}

// Replace the current run with a state of the same shape.
// Missing fields get sensible defaults.
function load(s) {
  const next = freshState();
  clearEffects();
  if (s) {
    if (typeof s.screen === "string") next.screen = s.screen;
    if (typeof s.seed === "number") next.seed = s.seed >>> 0;
    if (typeof s.floor === "number") next.floor = s.floor;
    if (typeof s.turn === "number") next.turn = s.turn;
    if (typeof s.muted === "boolean") next.muted = s.muted;
    if (typeof s.kingAnnounced === "boolean") next.kingAnnounced = s.kingAnnounced;
    if (Array.isArray(s.map) && s.map.length === H) next.map = s.map.slice();
    if (s.player) {
      const p = next.player;
      if (typeof s.player.x === "number") p.x = s.player.x;
      if (typeof s.player.y === "number") p.y = s.player.y;
      if (typeof s.player.hp === "number") p.hp = s.player.hp;
      if (typeof s.player.maxHp === "number") p.maxHp = s.player.maxHp;
      if (typeof s.player.attack === "number") p.attack = s.player.attack;
      if (typeof s.player.gold === "number") p.gold = s.player.gold;
      if (typeof s.player.potions === "number") p.potions = s.player.potions;
    }
    if (Array.isArray(s.monsters)) {
      next.monsters = s.monsters.map(function (m) {
        const def = MONSTER_TYPES[m.type];
        const hp = typeof m.hp === "number" ? m.hp : def ? def.hp : 1;
        const maxHp = typeof m.maxHp === "number" ? m.maxHp : hp;
        const out = {
          type: m.type,
          x: m.x,
          y: m.y,
          hp: hp,
          maxHp: maxHp,
          attack: typeof m.attack === "number" ? m.attack : def ? def.attack : 1,
        };
        // A king loaded with 20 hp or less has already called for help.
        if (m.type === "king") out.called = hp <= 20;
        return out;
      });
    }
    if (Array.isArray(s.items)) next.items = s.items.slice();
    if (Array.isArray(s.log)) next.log = s.log.slice();
    if (Array.isArray(s.seen) && s.seen.length === H) next.seen = parseGrid(s.seen);
  }
  if (next.map.length === 0) {
    // no map given: generate one for floor `next.floor`
    const f = buildFloor(next.seed || 1, next.floor || 1);
    next.map = gridToMap(f.grid);
    if (!s || !s.player || typeof s.player.x !== "number") {
      next.player.x = f.player.x;
      next.player.y = f.player.y;
    }
  }
  if (next.seen.length === 0) {
    // no memory given: start empty, then remember what is visible now
    next.seen = blankGrids().seen;
  }
  updateLight(next); // visible is always recomputed from the player's place
  state = next;
  render(ctx, state);
  return state;
}

// Movement directions per key.
const DIRS = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  w: [0, -1],
  s: [0, 1],
  a: [-1, 0],
  d: [1, 0],
};

// Handle a key press.
// Enter starts a run with a random seed from the title screen, and returns
// from the death/victory screens to the title. On the play screen it does
// nothing.
// Movement keys move the player one tile (one turn) unless a wall blocks.
// Walking into a monster attacks it instead of moving (one turn).
// Space waits: one turn without moving.
// p drinks a potion: heals 8 hp up to maxHp and uses a turn, or does
// nothing at all (no turn) without a potion or with full hp.
// After the player's turn every monster acts.
function press(key) {
  if (key === "Enter") {
    if (!state || state.screen === "title") {
      start((Math.random() * 0xffffffff) >>> 0);
    } else if (state.screen === "dead" || state.screen === "won") {
      toTitle();
    }
    return state;
  }
  if (key === "m") {
    // toggle sound on and off; this never uses a turn
    if (state) {
      state.muted = !state.muted;
      render(ctx, state);
    }
    return state;
  }
  if (!state || state.screen !== "play") return state;
  let acted = false;
  if (key === " ") {
    acted = true;
  } else if (key === "p") {
    acted = drinkPotion(state);
  } else {
    const dir = DIRS[key];
    if (dir) {
      const nx = state.player.x + dir[0];
      const ny = state.player.y + dir[1];
      if (nx >= 0 && nx < W && ny >= 0 && ny < H) {
        const monster = state.monsters.find(
          (m) => m.x === nx && m.y === ny
        );
        if (monster) {
          // attack: the monster loses hp equal to the player's attack
          monster.hp -= state.player.attack;
          state.log.push("You hit the " + monster.type + " for " + state.player.attack + ".");
          // show the hit: a flash on the monster and a floating number
          fx("flash", monster.x, monster.y, { hit: true });
          fx("float", monster.x, monster.y, { text: "-" + state.player.attack, color: "#ffe08a" });
          play("hit");
          if (monster.hp <= 0) {
            state.monsters = state.monsters.filter((m) => m !== monster);
            state.log.push("The " + monster.type + " dies.");
            if (monster.type === "king") {
              state.screen = "won";
              state.log.push("The Slime King is defeated! You win.");
              play("victory");
            }
          } else if (monster.type === "king" && monster.hp <= 20 && !monster.called) {
            // his hp fell to 20 or less for the first time: he calls for help
            callSlimes(state, monster);
          }
          acted = true;
          // the player does not move into the monster
        } else if (state.map[ny][nx] !== "#") {
          const onStairs = state.map[ny][nx] === ">";
          state.player.x = nx;
          state.player.y = ny;
          acted = true;
          play("step");
          if (pickUpItem(state)) play("pickup");
          if (onStairs) {
            play("stairs");
            descend(state);
          }
        }
        // walking into a wall does nothing and uses no turn
      }
    }
  }
  if (acted) {
    state.turn++;
    if (state.screen === "play") monsterTurn(state);
    updateLight(state);
    // the run has ended: remember the gold it ended with
    if (state.screen === "dead" || state.screen === "won") recordBest(state);
  }
  render(ctx, state);
  return state;
}

// A fresh plain object, safe to pass to JSON.
// The light grids are handed out as 15 strings of 25 "1"/"0" characters.
function gameState() {
  const s = JSON.parse(JSON.stringify(state));
  s.visible = gridsToStrings(state.visible);
  s.seen = gridsToStrings(state.seen);
  return s;
}

window.game = { start, load, press, state: gameState };

// Real keyboard input. Arrow keys, space and Enter are kept from the
// browser's default behaviour (scrolling, re-submission).
const PREVENT_KEYS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "w", "a", "s", "d", "Enter"];
window.addEventListener("keydown", function (e) {
  if (PREVENT_KEYS.indexOf(e.key) !== -1) e.preventDefault();
  press(e.key);
});

// Opening the page shows the title screen.
toTitle();