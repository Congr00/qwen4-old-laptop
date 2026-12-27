// Monsters: types, spawning and their turn behaviour.
"use strict";

const MONSTER_TYPES = {
  slime: { hp: 6, attack: 2, steps: 1 },
  bat: { hp: 3, attack: 1, steps: 2 },
  skeleton: { hp: 12, attack: 3, steps: 1 },
  king: { hp: 40, attack: 5, steps: 1 },
};

// Pick a monster type for a given floor. Skeletons only appear from
// floor 3 on and become commoner the deeper you go; bats become commoner
// too. Returns one of "slime", "bat", "skeleton".
function pickMonsterType(rng, floor) {
  floor = floor || 1;
  let r = rng();
  if (floor >= 3) {
    const sk = Math.min(0.5, 0.2 + (floor - 3) * 0.15);
    if (r < sk) return "skeleton";
    r = (r - sk) / (1 - sk);
  }
  // slime / bat split; bats a little commoner on deeper floors
  const batP = Math.min(0.55, 0.4 + (floor - 1) * 0.05);
  return r < batP ? "bat" : "slime";
}

// Place 3..6 monsters on free floor tiles at least 5 walking steps
// away from the player, never two things on one tile. Deeper floors get
// more monsters. The `>` stair tile is never used.
function spawnMonsters(grid, px, py, rng, floor) {
  floor = floor || 1;
  // floor 1: 3..6 (stage 3 rule); deeper floors add more
  const extra = Math.min(3, Math.max(0, floor - 1));
  const n = 3 + randInt(rng, 4) + extra;
  const monsters = [];
  const taken = new Set([px + "," + py]);
  const dist = distanceField(grid, px, py);
  let attempts = 0;
  while (monsters.length < n && attempts < 900) {
    attempts++;
    const x = 1 + randInt(rng, W - 2);
    const y = 1 + randInt(rng, H - 2);
    if (grid[y][x] !== ".") continue;
    if (taken.has(x + "," + y)) continue;
    if (dist[y][x] < 5) continue;
    taken.add(x + "," + y);
    const type = pickMonsterType(rng, floor);
    const def = MONSTER_TYPES[type];
    monsters.push({ type, x, y, hp: def.hp, maxHp: def.hp, attack: def.attack });
  }
  return monsters;
}

// The Slime King: floor 5 gets exactly one, on a free floor tile at least
// 5 walking steps from the player. He is bigger and stronger than a slime:
// 40 hp, attack 5, and he takes an action only every second turn.
// `called` remembers whether he has already called for help (a king that
// is loaded with 20 hp or less has already called).
function spawnKing(grid, px, py, rng) {
  const d = distanceField(grid, px, py);
  const candidates = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (grid[y][x] !== ".") continue;
      if (x === px && y === py) continue;
      if (d[y][x] < 5) continue;
      candidates.push([x, y]);
    }
  }
  if (!candidates.length) return null;
  const [x, y] = candidates[rng() % candidates.length | 0];
  return { type: "king", x, y, hp: 40, maxHp: 40, attack: 5, called: false };
}

// When the king's hp first falls to 20 or less while he is alive, he calls
// two slimes onto free floor tiles near him (never on the player, on an item
// or on another monster). He calls only once: `called` remembers it, and a
// king loaded by game.load with 20 hp or less is already marked as called.
function callSlimes(state, king) {
  king.called = true;
  const d = distanceField(state.map, king.x, king.y);
  const busy = new Set();
  busy.add(state.player.x + "," + state.player.y);
  for (const m of state.monsters) busy.add(m.x + "," + m.y);
  for (const it of state.items) busy.add(it.x + "," + it.y);
  const spots = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dd = d[y][x];
      if (state.map[y][x] !== "." || dd < 1 || dd > 3) continue;
      if (busy.has(x + "," + y)) continue;
      spots.push([x, y, dd]);
    }
  }
  // The two slimes go onto the closest free spots near the king, so a run
  // stays deterministic like everything else.
  spots.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);
  let added = 0;
  for (const [x, y] of spots) {
    if (added >= 2) break;
    state.monsters.push({ type: "slime", x, y, hp: 6, maxHp: 6, attack: 2 });
    busy.add(x + "," + y);
    added++;
  }
  state.log.push("The Slime King calls for help!");
  return state;
}

// The king's turn: he only acts on odd-numbered turns, i.e. every second
// turn. On the turns he does act he behaves like any other monster.
function kingActs(state) {
  return state.turn % 2 === 1;
}

// BFS distances from (px, py) over floor tiles; -1 where unreachable/wall.
function distanceField(grid, px, py) {
  const d = Array.from({ length: H }, () => Array(W).fill(-1));
  if (px < 0 || px >= W || py < 0 || py >= H || grid[py][px] === "#") return d;
  d[py][px] = 0;
  const q = [[px, py]];
  while (q.length) {
    const [x, y] = q.shift();
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dy] of dirs) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
      if (grid[ny][nx] === "#" || d[ny][nx] >= 0) continue;
      d[ny][nx] = d[y][x] + 1;
      q.push([nx, ny]);
    }
  }
  return d;
}

// Occupied tiles: the player plus every monster.
function occupancy(state) {
  const taken = new Set();
  taken.add(state.player.x + "," + state.player.y);
  for (const m of state.monsters) taken.add(m.x + "," + m.y);
  return taken;
}

// Shortest step from (x,y) towards the player, or null if blocked.
// Never steps into a wall, another monster or the player.
function stepTowards(state, m, taken, dist, px, py) {
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let best = null;
  for (const [dx, dy] of dirs) {
    const nx = m.x + dx, ny = m.y + dy;
    if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
    if (state.map[ny][nx] === "#") continue;
    if (taken.has(nx + "," + ny)) continue;
    if (dist[ny][nx] < 0 || dist[ny][nx] >= dist[m.y][m.x]) continue;
    if (!best || dist[ny][nx] < dist[best.y][best.x]) best = { x: nx, y: ny };
  }
  return best;
}

// Wander: pick a random free neighbour that is not back where we came from.
function wanderStep(state, m, taken) {
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].sort(() => Math.random() - 0.5);
  for (const [dx, dy] of dirs) {
    const nx = m.x + dx, ny = m.y + dy;
    if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
    if (state.map[ny][nx] === "#") continue;
    if (taken.has(nx + "," + ny)) continue;
    return { x: nx, y: ny };
  }
  return null;
}

// Let every monster act after the player's turn.
// Adjacent at the start of its action: attack. Otherwise walk towards
// the player (at most 8 steps away) or stay/wander. The king only acts
// every second turn. Returns the state.
function monsterTurn(state) {
  const p = state.player;
  const dist = distanceField(state.map, p.x, p.y);
  for (const m of state.monsters) {
    if (state.screen !== "play") break;
    if (m.type === "king" && !kingActs(state)) continue; // waits a turn
    const manhattan = Math.abs(m.x - p.x) + Math.abs(m.y - p.y);
    if (manhattan === 1) {
      p.hp -= m.attack;
      state.log.push(m.type + " hits you for " + m.attack + ".");
      // show the hit: a red flash on the player and a floating number
      fx("flash", p.x, p.y, { hit: false });
      fx("float", p.x, p.y, { text: "-" + m.attack, color: "#ff7a7a" });
      play("hurt");
      if (p.hp <= 0) {
        p.hp = 0;
        state.screen = "dead";
        state.log.push("You died on floor " + state.floor + ".");
        play("death");
      }
    } else if (dist[m.y][m.x] >= 0 && dist[m.y][m.x] <= 8) {
      const taken = occupancy(state);
      const steps = MONSTER_TYPES[m.type].steps;
      for (let i = 0; i < steps; i++) {
        const nxt = stepTowards(state, m, taken, dist, p.x, p.y);
        if (!nxt) break;
        taken.delete(m.x + "," + m.y);
        m.x = nxt.x;
        m.y = nxt.y;
        taken.add(m.x + "," + m.y);
      }
    } else if (Math.random() < 0.5) {
      const taken = occupancy(state);
      const nxt = wanderStep(state, m, taken);
      if (nxt) {
        m.x = nxt.x;
        m.y = nxt.y;
      }
    }
  }
  return state;
}