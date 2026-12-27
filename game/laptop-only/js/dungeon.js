// Dungeon generation: rooms joined by corridors.
// The map is W x H tiles; the outer border is always wall.
"use strict";

const W = 25;
const H = 15;

function makeGrid() {
  const g = [];
  for (let y = 0; y < H; y++) {
    const row = [];
    for (let x = 0; x < W; x++) row.push("#");
    g.push(row);
  }
  return g;
}

function carveRoom(g, x, y, w, h) {
  for (let j = y; j < y + h; j++) {
    for (let i = x; i < x + w; i++) g[j][i] = ".";
  }
}

function carveH(g, x1, x2, y) {
  for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) g[y][x] = ".";
}

function carveV(g, y1, y2, x) {
  for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) g[y][x] = ".";
}

// Generate a floor: several rooms joined by corridors.
// Returns { grid, rooms, player: {x, y} }.
function generateFloor(seed) {
  const rng = mulberry32(seed);
  const g = makeGrid();
  const rooms = [];

  // Room sizes 4..6 wide, 3..5 tall; keep at least one tile of wall between rooms.
  const nRooms = 4 + randInt(rng, 3); // 4..6 rooms
  let attempts = 0;
  while (rooms.length < nRooms && attempts < 200) {
    attempts++;
    const w = 4 + randInt(rng, 3);
    const h = 3 + randInt(rng, 3);
    const x = 1 + randInt(rng, W - w - 2); // stay inside the border
    const y = 1 + randInt(rng, H - h - 2);
    // reject rooms that touch another room (so corridors do the joining)
    const tooClose = rooms.some((r) =>
      x < r.x + r.w + 1 && x + w + 1 > r.x && y < r.y + r.h + 1 && y + h + 1 > r.y
    );
    if (tooClose) continue;
    carveRoom(g, x, y, w, h);
    rooms.push({ x, y, w, h, cx: x + Math.floor(w / 2), cy: y + Math.floor(h / 2) });
  }

  // Join rooms in order with L-shaped corridors (guarantees full connectivity).
  for (let i = 1; i < rooms.length; i++) {
    const a = rooms[i - 1];
    const b = rooms[i];
    if (rng() < 0.5) {
      carveH(g, a.cx, b.cx, a.cy);
      carveV(g, a.cy, b.cy, b.cx);
    } else {
      carveV(g, a.cy, b.cy, a.cx);
      carveH(g, a.cx, b.cx, b.cy);
    }
  }

  // Make sure the floor count is big enough: add small rooms connected by
  // L-shaped corridors to a random existing floor tile.
  let floorTiles = countFloor(g);
  let guard = 0;
  while (floorTiles < 95 && guard < 400) {
    guard++;
    const x = 1 + randInt(rng, W - 3);
    const y = 1 + randInt(rng, H - 3);
    if (g[y][x] !== "#") continue;
    carveRoom(g, x, y, 2, 2);
    const cx = x + (rng() < 0.5 ? 0 : 1);
    const cy = y + (rng() < 0.5 ? 0 : 1);
    // find any floor tile to connect to
    const spots = [];
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) if (g[j][i] === ".") spots.push([i, j]);
    }
    const [tx, ty] = spots[randInt(rng, spots.length)];
    // L-shaped corridor from the new room to the existing floor tile
    carveH(g, cx, tx, cy);
    carveV(g, cy, ty, tx);
    floorTiles = countFloor(g);
  }

  // Repair pass: make sure every floor tile is reachable from the player.
  // Any pocket that ended up isolated gets an L-shaped corridor to the
  // nearest reachable floor tile.
  repairConnectivity(g, rooms[0].cx, rooms[0].cy);

  // Player starts at the centre of the first room.
  const r0 = rooms[0];
  const player = { x: r0.cx, y: r0.cy };
  return { grid: g, rooms, player };
}

// Place the single stairs-down tile `>` on the grid.
// `floor` 1..4 get exactly one `>`, at least `minSteps` walking steps from
// (px, py); floor 5 gets none. The tile is a floor tile, never the player's
// tile, and nothing else is ever written to it.
function placeStairs(g, floor, px, py, minSteps) {
  if (floor >= 5) return null;
  const d = distanceField(g, px, py);
  const candidates = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (g[y][x] !== ".") continue;
      if (x === px && y === py) continue;
      const dd = d[y][x];
      if (dd < 0) continue;
      candidates.push({ x, y, d: dd });
    }
  }
  if (!candidates.length) return null;
  // prefer tiles at least minSteps away; if none, take the farthest one
  const good = candidates.filter((c) => c.d >= minSteps);
  const pool = good.length ? good : candidates;
  // choose deterministically: the farthest tile, breaking ties by position
  const chosen = pool.reduce(
    (a, b) =>
      b.d > a.d || (b.d === a.d && (b.y < a.y || (b.y === a.y && b.x < a.x)))
        ? b
        : a,
    pool[0]
  );
  g[chosen.y][chosen.x] = ">";
  return { x: chosen.x, y: chosen.y };
}

// Connect every floor tile to the component containing (px, py).
function repairConnectivity(g, px, py) {
  const reach = bfs(g, px, py);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (g[y][x] === "." && !reach.has(y * W + x)) {
        // find the closest reachable tile and tunnel to it
        let best = null;
        let bestD = Infinity;
        for (const key of reach) {
          const tx = key % W;
          const ty = Math.floor(key / W);
          const d = Math.abs(tx - x) + Math.abs(ty - y);
          if (d < bestD) {
            bestD = d;
            best = [tx, ty];
          }
        }
        if (best) {
          carveH(g, x, best[0], y);
          carveV(g, best[1], y, best[0]);
          // mark every tile of the new corridor as reachable
          for (let i = Math.min(x, best[0]); i <= Math.max(x, best[0]); i++) reach.add(y * W + i);
          for (let j = Math.min(best[1], y); j <= Math.max(best[1], y); j++) reach.add(j * W + best[0]);
        }
      }
    }
  }
}

// BFS over floor tiles; returns a Set of y * W + x.
function bfs(g, px, py) {
  const reach = new Set();
  const q = [[px, py]];
  while (q.length) {
    const [x, y] = q.shift();
    if (x < 0 || x >= W || y < 0 || y >= H || g[y][x] === "#") continue;
    if (reach.has(y * W + x)) continue;
    reach.add(y * W + x);
    q.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return reach;
}

function countFloor(g) {
  let n = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g[y][x] !== "#") n++;
  return n;
}

// Convert the grid to 15 strings of 25 characters.
function gridToMap(g) {
  return g.map((row) => row.join(""));
}