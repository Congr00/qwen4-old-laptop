// Light: which tiles are visible now, and which have been seen on this floor.
// Internally the grids are arrays of 0/1 numbers; they are converted to
// strings of "1"/"0" characters only when the state is handed out.
"use strict";

// Compute visibility around the player. A tile is visible if it is at most
// `radius` tiles away in a straight line (Euclidean distance) and no wall
// blocks the line from the player to it — at any angle, not only along rows,
// columns and diagonals. A wall itself is visible when nothing in front of it
// blocks the line, so walls next to lit ground get drawn too. The player's
// own tile is always visible. Returns a grid of 0/1 numbers.
function computeVisibility(map, px, py, radius) {
  const vis = Array.from({ length: H }, () => Array(W).fill(0));
  vis[py][px] = 1;
  const r2 = radius * radius;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (x === px && y === py) continue;
      const dx = x - px, dy = y - py;
      if (dx * dx + dy * dy > r2) continue; // beyond the light radius
      if (!clearLine(map, px, py, x, y)) continue;
      vis[y][x] = 1;
    }
  }
  return vis;
}

// True when the straight line from (px, py) to (tx, ty) crosses no wall.
// The line is sampled at eighths of a tile so every angle is handled, not
// only rows, columns and diagonals. The target tile itself never blocks: a
// wall is visible when nothing in front of it blocks the line, so walls next
// to lit ground get drawn too.
function clearLine(map, px, py, tx, ty) {
  const steps = Math.max(Math.abs(tx - px), Math.abs(ty - py)) * 8;
  if (steps <= 0) return true;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const sx = Math.round(px + (tx - px) * t);
    const sy = Math.round(py + (ty - py) * t);
    if (sx === tx && sy === ty) break; // the target tile may be a wall
    if (sx < 0 || sx >= W || sy < 0 || sy >= H) return true; // left the map
    if (map[sy][sx] === "#") return false; // a wall in the way
  }
  return true;
}

// Every visible tile becomes seen.
function markSeen(seen, vis) {
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (vis[y][x]) seen[y][x] = 1;
    }
  }
}

// Fresh empty grids of 0s.
function blankGrids() {
  return {
    seen: Array.from({ length: H }, () => Array(W).fill(0)),
    visible: Array.from({ length: H }, () => Array(W).fill(0)),
  };
}

// Parse a loaded grid of strings into 0/1 numbers; bad rows become all 0s.
function parseGrid(rows) {
  return Array.from({ length: H }, (_, y) =>
    Array.from({ length: W }, (_, x) => {
      const row = rows[y];
      return row && row[x] === "1" ? 1 : 0;
    })
  );
}

// Turn a grid of 0/1 numbers into 15 strings of 25 "1"/"0" characters.
function gridsToStrings(g) {
  return g.map((row) => row.map((v) => (v ? "1" : "0")).join(""));
}