// Drawing: walls, floor, player, monsters, items, the stairs, the stats bar,
// hit effects and the sound. The sprites and tiles come from picture files in
// art/ when they have loaded; until then the old code-drawn graphics are used.
"use strict";

const TILE = 32;
const MAP_Y = 0;
const HUD_Y = 480; // the 120 px below the map

// ---- pictures from art/ --------------------------------------------------
// Every picture is loaded once with `new Image()`. While one is still
// loading its slot is null, so the drawing functions fall back to the old
// code graphics; when it loads we simply redraw the whole screen.
const ART_NAMES = [
  "player", "slime", "bat", "skeleton", "king",
  "gold", "potion", "sword", "stairs", "wall", "floor", "title",
];
const ART = {}; // name -> Image or null while loading

function artImg(name) {
  const img = ART[name];
  return img && img.complete && img.naturalWidth > 0 ? img : null;
}

function loadArt() {
  for (const name of ART_NAMES) {
    const img = new Image();
    img.onload = function () {
      redraw(); // the picture just became available: show it now
    };
    img.onerror = function () {
      // leave it null so the fallback graphics are used
    };
    img.src = "art/" + name + ".png";
    ART[name] = img;
  }
}

// Redraw the whole canvas, but only once the game state exists.
function redraw() {
  try {
    if (typeof state !== "undefined" && state) render(ctx, state);
  } catch (e) {
    // not ready yet: nothing to draw
  }
}

// Draw a 64x64 cutout sprite into a 32x32 tile (or into any box given), or
// return false when the picture is not loaded yet so the caller can use the
// fallback. `inset` shrinks the sprite a little so it fits inside a tile.
function drawSprite(ctx, name, px, py, inset) {
  const img = artImg(name);
  if (!img) return false;
  const off = inset || 0;
  ctx.drawImage(img, px + off, py + off, TILE - off * 2, TILE - off * 2);
  return true;
}

// ---- effects that play after an action ----------------------------------
// Short-lived, visual only: they never change game state, they are drawn
// over the map and then disappear. `now()` is the shared clock.
let effects = []; // {kind, x, y, text?, t0, dur, color?}
let renderWanted = false;
let effectsRunning = false;
let lastFx = 0;

function now() {
  return performance.now();
}

// Queue an effect so it is drawn over the map for `dur` milliseconds.
function fx(kind, x, y, opts) {
  const e = Object.assign(
    { kind: kind, x: x, y: y, t0: now(), dur: kind === "float" ? 520 : 300 },
    opts || {}
  );
  effects.push(e);
  renderWanted = true; // a redraw is needed (animation loop will take it)
  ensureAnim();
}

// Drop finished effects.
function pruneEffects() {
  const t = now();
  effects = effects.filter((e) => t - e.t0 < e.dur);
}

// Throw away every effect (used when a new run or state is loaded).
function clearEffects() {
  effects = [];
}

// ---- sound ---------------------------------------------------------------
// Tiny synthesized effects with WebAudio. Everything is guarded: if audio is
// not allowed or the AudioContext cannot be made, the game keeps working.
let actx = null;

function audio() {
  if (actx) return actx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    actx = new AC();
    if (actx.state === "suspended" && actx.resume) {
      const p = actx.resume();
      if (p && p.catch) p.catch(function () {});
    }
    return actx;
  } catch (e) {
    return null;
  }
}

// One short oscillator note, frequency sweeping from `f0` to `f1` over
// `dur` seconds. Fails silently when there is no audio.
function beep(f0, f1, dur, type, vol, when) {
  const a = audio();
  if (!a) return;
  try {
    const t = a.currentTime + (when || 0);
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type || "square";
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.12, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(a.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  } catch (e) {
    // audio failed: ignore it
  }
}

// Sound effects for the events of the game.
const SOUNDS = {
  step: function () {
    beep(170, 130, 0.05, "triangle", 0.06);
  },
  hit: function () {
    beep(420, 90, 0.16, "square", 0.16);
    beep(160, 60, 0.16, "sawtooth", 0.1);
  },
  hurt: function () {
    beep(300, 70, 0.2, "sawtooth", 0.16);
  },
  pickup: function () {
    beep(660, 660, 0.07, "square", 0.1);
    beep(990, 990, 0.1, "square", 0.1, 0.07);
  },
  stairs: function () {
    beep(220, 70, 0.5, "triangle", 0.14);
    beep(110, 45, 0.5, "sine", 0.12, 0.05);
  },
  death: function () {
    beep(330, 40, 0.9, "sawtooth", 0.18);
    beep(165, 30, 1.0, "square", 0.1, 0.08);
  },
  victory: function () {
    const notes = [523, 659, 784, 1047];
    for (let i = 0; i < notes.length; i++) {
      beep(notes[i], notes[i], 0.22, "square", 0.12, i * 0.16);
    }
    beep(1047, 1047, 0.5, "triangle", 0.1, 0.64);
  },
};

function play(name) {
  if (typeof state === "undefined" || !state || state.muted) return;
  const fn = SOUNDS[name];
  if (fn) fn();
}

const COLORS = {
  wall: "#5a5a66",
  wallLine: "#41414b",
  floor: "#c9a06a",
  floorAlt: "#bd9460",
  player: "#3aa3ff",
  playerDark: "#1d6fb8",
  hudBg: "#14141c",
  hudText: "#e8e8f0",
  hudDim: "#a0a0b4",
};

function drawWallTile(ctx, x, y) {
  const px = x * TILE;
  const py = y * TILE + MAP_Y;
  if (artImg("wall")) {
    ctx.drawImage(artImg("wall"), px, py, TILE, TILE);
    return;
  }
  ctx.fillStyle = COLORS.wall;
  ctx.fillRect(px, py, TILE, TILE);
  // brick lines
  ctx.fillStyle = COLORS.wallLine;
  ctx.fillRect(px, py + 15, TILE, 2);
  const off = (y % 2) * 8;
  ctx.fillRect(px + off + 8, py, 2, 15);
  ctx.fillRect(px + ((off + 16) % TILE), py + 17, 2, 15);
}

function drawFloorTile(ctx, x, y) {
  const px = x * TILE;
  const py = y * TILE + MAP_Y;
  if (artImg("floor")) {
    ctx.drawImage(artImg("floor"), px, py, TILE, TILE);
    return;
  }
  ctx.fillStyle = (x + y) % 2 === 0 ? COLORS.floor : COLORS.floorAlt;
  ctx.fillRect(px, py, TILE, TILE);
  // a few specks so the floor is not flat
  ctx.fillStyle = "rgba(0,0,0,0.12)";
  ctx.fillRect(px + 6 + ((x * 7 + y * 13) % 20), py + 5 + ((x * 11 + y * 3) % 22), 2, 2);
  ctx.fillRect(px + 20 + ((x * 5 + y * 9) % 8), py + 22 + ((x * 3 + y * 17) % 6), 2, 2);
}

// The player: a small hooded adventurer with a bright face, a blue tunic,
// a dark cloak and a little sword held out to the side.
function drawPlayer(ctx, x, y) {
  const px = x * TILE;
  const py = y * TILE + MAP_Y;
  if (artImg("player")) {
    ctx.drawImage(artImg("player"), px, py, TILE, TILE);
    return;
  }
  const cx = px + TILE / 2;
  const cy = py + TILE / 2;
  // cloak behind the body
  ctx.fillStyle = COLORS.playerDark;
  ctx.beginPath();
  ctx.moveTo(cx - 9, cy - 4);
  ctx.lineTo(cx - 4, cy - 8);
  ctx.lineTo(cx + 4, cy - 8);
  ctx.lineTo(cx + 9, cy - 4);
  ctx.lineTo(cx + 7, cy + 10);
  ctx.lineTo(cx - 7, cy + 10);
  ctx.closePath();
  ctx.fill();
  // tunic
  ctx.fillStyle = COLORS.player;
  ctx.beginPath();
  ctx.moveTo(cx - 6, cy - 5);
  ctx.lineTo(cx + 6, cy - 5);
  ctx.lineTo(cx + 5, cy + 9);
  ctx.lineTo(cx - 5, cy + 9);
  ctx.closePath();
  ctx.fill();
  // hood / head
  ctx.fillStyle = COLORS.playerDark;
  ctx.beginPath();
  ctx.arc(cx, cy - 6, 6, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(cx - 6, cy - 6, 12, 3);
  // face
  ctx.fillStyle = "#f2d3ab";
  ctx.fillRect(cx - 4, cy - 7, 8, 6);
  // eyes
  ctx.fillStyle = "#123";
  ctx.fillRect(cx - 3, cy - 6, 2, 2);
  ctx.fillRect(cx + 1, cy - 6, 2, 2);
  // sword arm: hilt and blade
  ctx.fillStyle = "#8a5a2b";
  ctx.fillRect(cx + 8, cy - 2, 3, 4);
  ctx.fillStyle = "#cfd6e0";
  ctx.beginPath();
  ctx.moveTo(cx + 11, cy - 8);
  ctx.lineTo(cx + 13, cy - 5);
  ctx.lineTo(cx + 13, cy + 6);
  ctx.lineTo(cx + 11, cy + 6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#8f98a8";
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawSlime(ctx, x, y) {
  const px = x * TILE;
  const py = y * TILE + MAP_Y;
  if (artImg("slime")) {
    ctx.drawImage(artImg("slime"), px, py, TILE, TILE);
    return;
  }
  const cx = px + TILE / 2;
  // squishy body
  ctx.fillStyle = "#4fbf5f";
  ctx.beginPath();
  ctx.ellipse(cx, py + 20, 11, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, py + 15, 8, Math.PI, 0);
  ctx.fill();
  // highlight and eyes
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.beginPath();
  ctx.arc(cx - 4, py + 12, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(cx - 5, py + 13, 3, 3);
  ctx.fillRect(cx + 2, py + 13, 3, 3);
  ctx.fillStyle = "#1c3a24";
  ctx.fillRect(cx - 4, py + 14, 2, 2);
  ctx.fillRect(cx + 3, py + 14, 2, 2);
  // dark rim
  ctx.strokeStyle = "#2c7a3c";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(cx, py + 20, 11, 8, 0, 0, Math.PI * 2);
  ctx.stroke();
}

function drawBat(ctx, x, y) {
  const px = x * TILE;
  const py = y * TILE + MAP_Y;
  if (artImg("bat")) {
    ctx.drawImage(artImg("bat"), px, py, TILE, TILE);
    return;
  }
  const cx = px + TILE / 2;
  const cy = py + TILE / 2;
  // wings
  ctx.fillStyle = "#6b3fa0";
  ctx.beginPath();
  ctx.moveTo(cx - 3, cy);
  ctx.lineTo(cx - 13, cy - 7);
  ctx.lineTo(cx - 9, cy);
  ctx.lineTo(cx - 13, cy + 3);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx + 3, cy);
  ctx.lineTo(cx + 13, cy - 7);
  ctx.lineTo(cx + 9, cy);
  ctx.lineTo(cx + 13, cy + 3);
  ctx.closePath();
  ctx.fill();
  // body
  ctx.fillStyle = "#3d2352";
  ctx.beginPath();
  ctx.ellipse(cx, cy, 6, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // ears
  ctx.fillStyle = "#3d2352";
  ctx.beginPath();
  ctx.moveTo(cx - 4, cy - 3);
  ctx.lineTo(cx - 2, cy - 8);
  ctx.lineTo(cx - 1, cy - 3);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx + 4, cy - 3);
  ctx.lineTo(cx + 2, cy - 8);
  ctx.lineTo(cx + 1, cy - 3);
  ctx.closePath();
  ctx.fill();
  // eyes
  ctx.fillStyle = "#ffd23a";
  ctx.fillRect(cx - 3, cy - 2, 2, 2);
  ctx.fillRect(cx + 1, cy - 2, 2, 2);
}

// The skeleton: a pale bony figure with a round skull, dark eye sockets,
// a ribcage and thin leg bones. Clearly different from fleshed monsters.
function drawSkeleton(ctx, x, y) {
  const px = x * TILE;
  const py = y * TILE + MAP_Y;
  if (artImg("skeleton")) {
    ctx.drawImage(artImg("skeleton"), px, py, TILE, TILE);
    return;
  }
  const cx = px + TILE / 2;
  const cy = py + TILE / 2;
  const bone = "#e6e2d4";
  const boneDark = "#b9b3a0";
  const dark = "#20202a";
  // skull
  ctx.fillStyle = bone;
  ctx.beginPath();
  ctx.arc(cx, cy - 6, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(cx - 2, cy - 3, 4, 4); // jaw / neck stub
  // eye sockets
  ctx.fillStyle = dark;
  ctx.fillRect(cx - 4, cy - 8, 3, 3);
  ctx.fillRect(cx + 1, cy - 8, 3, 3);
  // a tiny nose slit
  ctx.fillRect(cx - 1, cy - 4, 2, 1);
  // spine
  ctx.fillStyle = boneDark;
  ctx.fillRect(cx - 1, cy - 2, 2, 8);
  // ribcage: three pairs of short bones
  ctx.fillStyle = bone;
  for (let i = 0; i < 3; i++) {
    const ry = cy + i * 2 - 1;
    ctx.fillRect(cx - 6, ry, 5, 1);
    ctx.fillRect(cx + 1, ry, 5, 1);
  }
  // pelvis
  ctx.fillStyle = boneDark;
  ctx.fillRect(cx - 4, cy + 6, 8, 2);
  // leg bones
  ctx.fillStyle = bone;
  ctx.fillRect(cx - 4, cy + 8, 2, 5);
  ctx.fillRect(cx + 2, cy + 8, 2, 5);
  // arm bones reaching down
  ctx.fillRect(cx - 7, cy + 1, 2, 6);
  ctx.fillRect(cx + 5, cy + 1, 2, 6);
}

// The Slime King: a much bigger slime with a golden crown and angry eyes,
// clearly distinct from the ordinary slimes.
function drawKing(ctx, x, y) {
  const px = x * TILE;
  const py = y * TILE + MAP_Y;
  if (artImg("king")) {
    ctx.drawImage(artImg("king"), px, py, TILE, TILE);
    return;
  }
  const cx = px + TILE / 2;
  const cy = py + TILE / 2;
  // big body, wider and taller than a slime
  ctx.fillStyle = "#2f9e46";
  ctx.beginPath();
  ctx.ellipse(cx, cy + 3, 15, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy - 4, 11, Math.PI, 0);
  ctx.fill();
  // dark rim
  ctx.strokeStyle = "#175c2b";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 3, 15, 12, 0, 0, Math.PI * 2);
  ctx.stroke();
  // golden crown
  ctx.fillStyle = "#f2c230";
  ctx.beginPath();
  ctx.moveTo(cx - 9, cy - 12);
  ctx.lineTo(cx - 6, cy - 19);
  ctx.lineTo(cx - 3, cy - 13);
  ctx.lineTo(cx, cy - 20);
  ctx.lineTo(cx + 3, cy - 13);
  ctx.lineTo(cx + 6, cy - 19);
  ctx.lineTo(cx + 9, cy - 12);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#a87d14";
  ctx.lineWidth = 1;
  ctx.stroke();
  // eyes with red pupils: angry look
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(cx - 7, cy - 3, 5, 5);
  ctx.fillRect(cx + 2, cy - 3, 5, 5);
  ctx.fillStyle = "#c22a2a";
  ctx.fillRect(cx - 6, cy - 2, 3, 3);
  ctx.fillRect(cx + 3, cy - 2, 3, 3);
  // highlight
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.beginPath();
  ctx.arc(cx - 5, cy - 7, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

// While the king is visible, show his name and a wide health bar on top of
// the map.
function drawKingBanner(ctx, state) {
  const king = state.monsters.find((m) => m.type === "king");
  if (!king) return;
  const vis = state.visible || [];
  if (!vis[king.y] || vis[king.y][king.x] !== 1) return;
  const bw = 300;
  const bx = (800 - bw) / 2;
  const by = 6;
  ctx.fillStyle = "rgba(10,10,16,0.85)";
  ctx.fillRect(bx - 8, by - 4, bw + 16, 34);
  ctx.strokeStyle = "#f2c230";
  ctx.lineWidth = 1;
  ctx.strokeRect(bx - 8, by - 4, bw + 16, 34);
  ctx.fillStyle = "#ffd94a";
  ctx.font = "bold 13px monospace";
  ctx.textBaseline = "top";
  ctx.fillText("Slime King", bx, by - 1);
  const barX = bx + 100;
  const barY = by + 10;
  const barW = 190;
  const barH = 12;
  ctx.fillStyle = "#3a0d0d";
  ctx.fillRect(barX, barY, barW, barH);
  const frac = Math.max(0, Math.min(1, king.hp / king.maxHp));
  ctx.fillStyle = frac > 0.5 ? "#57d85c" : "#d84343";
  ctx.fillRect(barX, barY, Math.max(1, Math.round(barW * frac)), barH);
  ctx.strokeStyle = "#000000";
  ctx.strokeRect(barX, barY, barW, barH);
}

// While the king is visible, show a health bar three tiles wide directly
// above his tile, so his condition is read at the spot he stands. This is
// on top of the wide "Slime King" banner at the top of the map.
function drawKingTileBar(ctx, state) {
  const king = state.monsters.find((m) => m.type === "king" && m.hp > 0);
  if (!king) return;
  const vis = state.visible || [];
  if (!vis[king.y] || vis[king.y][king.x] !== 1) return;
  const bw = TILE * 3; // three tiles wide
  const bh = 6;
  let bx = Math.round(king.x * TILE + TILE / 2 - bw / 2);
  bx = Math.max(2, Math.min(800 - bw - 2, bx)); // keep it on the canvas
  const by = king.y * TILE + MAP_Y - bh - 5; // just above his tile
  // dark backing so the bar reads over any tile
  ctx.fillStyle = "rgba(10,10,16,0.85)";
  ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
  ctx.fillStyle = "#3a0d0d";
  ctx.fillRect(bx, by, bw, bh);
  const frac = Math.max(0, Math.min(1, king.hp / king.maxHp));
  ctx.fillStyle = frac > 0.5 ? "#57d85c" : "#d84343";
  ctx.fillRect(bx, by, Math.max(1, Math.round(bw * frac)), bh);
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 1;
  ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
}

function drawMonster(ctx, m) {
  if (m.type === "bat") drawBat(ctx, m.x, m.y);
  else if (m.type === "king") drawKing(ctx, m.x, m.y);
  else if (m.type === "skeleton") drawSkeleton(ctx, m.x, m.y);
  else drawSlime(ctx, m.x, m.y);
  // small health bar when the monster is damaged (the king has the wide bar)
  if (m.type !== "king" && m.hp < m.maxHp) {
    const px = m.x * TILE;
    const py = m.y * TILE + MAP_Y;
    const bw = 24;
    const bx = px + (TILE - bw) / 2;
    const by = py + 2;
    ctx.fillStyle = "#3a0d0d";
    ctx.fillRect(bx, by, bw, 4);
    ctx.fillStyle = m.hp / m.maxHp > 0.5 ? "#57d85c" : "#d84343";
    ctx.fillRect(bx, by, Math.max(1, Math.round((bw * m.hp) / m.maxHp)), 4);
  }
}

function drawGold(ctx, x, y) {
  const px = x * TILE;
  const py = y * TILE + MAP_Y;
  if (artImg("gold")) {
    ctx.drawImage(artImg("gold"), px + 4, py + 4, TILE - 8, TILE - 8);
    return;
  }
  const cx = px + TILE / 2;
  const cy = py + TILE / 2;
  ctx.fillStyle = "#f2c230";
  ctx.beginPath();
  ctx.arc(cx, cy, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#a87d14";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.fillRect(cx - 4, cy - 4, 3, 2);
}

function drawPotion(ctx, x, y) {
  if (artImg("potion")) {
    ctx.drawImage(artImg("potion"), x * TILE + 4, y * TILE + MAP_Y + 3, 24, 24);
    return;
  }
  const px = x * TILE + TILE / 2;
  const py = y * TILE + MAP_Y + TILE / 2;
  // bottle
  ctx.fillStyle = "#d8435c";
  ctx.beginPath();
  ctx.arc(px, py + 3, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(px - 2, py - 9, 4, 8);
  // cork and shine
  ctx.fillStyle = "#8a5a2b";
  ctx.fillRect(px - 3, py - 11, 6, 3);
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.fillRect(px + 2, py, 2, 4);
}

function drawSword(ctx, x, y) {
  if (artImg("sword")) {
    ctx.drawImage(artImg("sword"), x * TILE + 4, y * TILE + MAP_Y + 4, 24, 24);
    return;
  }
  const px = x * TILE + TILE / 2;
  const py = y * TILE + MAP_Y + TILE / 2;
  // blade
  ctx.fillStyle = "#cfd6e0";
  ctx.beginPath();
  ctx.moveTo(px, py - 11);
  ctx.lineTo(px + 3, py - 5);
  ctx.lineTo(px + 3, py + 5);
  ctx.lineTo(px - 3, py + 5);
  ctx.lineTo(px - 3, py - 5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#8f98a8";
  ctx.lineWidth = 1;
  ctx.stroke();
  // guard and grip
  ctx.fillStyle = "#f2c230";
  ctx.fillRect(px - 6, py + 5, 12, 3);
  ctx.fillStyle = "#8a5a2b";
  ctx.fillRect(px - 2, py + 8, 4, 4);
}

// The shrine: a small stone altar with a glowing green heart above it.
// Easy to recognise as "healing" at 32 x 32. Drawn by code: the picture
// service was unavailable when the shrine was added, so if art/shrine.png
// appears later, add "shrine" to ART_NAMES and an artImg check here.
function drawShrine(ctx, x, y) {
  const px = x * TILE;
  const py = y * TILE + MAP_Y;
  const cx = px + TILE / 2;
  // stone base and slab
  ctx.fillStyle = "#7a7a8a";
  ctx.fillRect(cx - 10, py + 20, 20, 6);
  ctx.fillStyle = "#9a9aa8";
  ctx.fillRect(cx - 7, py + 16, 14, 5);
  ctx.strokeStyle = "#4a4a56";
  ctx.lineWidth = 1;
  ctx.strokeRect(cx - 10.5, py + 19.5, 21, 7);
  // a soft glow behind the heart
  ctx.fillStyle = "rgba(87,216,92,0.35)";
  ctx.beginPath();
  ctx.arc(cx, py + 9, 8, 0, Math.PI * 2);
  ctx.fill();
  // the heart: two lobes and a point
  ctx.fillStyle = "#57d85c";
  ctx.beginPath();
  ctx.arc(cx - 3.5, py + 7, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + 3.5, py + 7, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - 7, py + 9);
  ctx.lineTo(cx, py + 15);
  ctx.lineTo(cx + 7, py + 9);
  ctx.closePath();
  ctx.fill();
  // outline and a highlight
  ctx.strokeStyle = "#2c7a3c";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx - 3.5, py + 7, 4, Math.PI * 0.9, Math.PI * 1.9);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.fillRect(cx - 4, py + 5, 2, 2);
}

const ITEM_DRAW = {
  gold: drawGold,
  potion: drawPotion,
  sword: drawSword,
  shrine: drawShrine,
};

function drawStairs(ctx, x, y) {
  const px = x * TILE;
  const py = y * TILE + MAP_Y;
  if (artImg("stairs")) {
    ctx.drawImage(artImg("stairs"), px, py, TILE, TILE);
    return;
  }
  // a dark recessed pit
  ctx.fillStyle = "#241a12";
  ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
  ctx.fillStyle = "#120d09";
  ctx.fillRect(px + 5, py + 5, TILE - 10, TILE - 12);
  // steps descending into the dark
  ctx.fillStyle = "#8a6f4e";
  for (let i = 0; i < 3; i++) {
    const sw = 18 - i * 5;
    ctx.fillRect(px + (TILE - sw) / 2, py + 7 + i * 6, sw, 3);
  }
  // a bright down-arrow so it reads as "go down"
  ctx.fillStyle = "#f2c230";
  ctx.beginPath();
  ctx.moveTo(px + TILE / 2 - 5, py + 6);
  ctx.lineTo(px + TILE / 2 + 5, py + 6);
  ctx.lineTo(px + TILE / 2, py + 14);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#a87d14";
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawMap(ctx, state) {
  const map = state.map;
  const vis = state.visible || [];
  const seen = state.seen || [];
  const visAt = (x, y) => vis[y] !== undefined && vis[y][x] === 1;
  const seenAt = (x, y) => seen[y] !== undefined && seen[y][x] === 1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!seenAt(x, y)) {
        // never seen: black
        continue;
      }
      const c = map[y][x];
      if (c === "#") drawWallTile(ctx, x, y);
      else {
        drawFloorTile(ctx, x, y);
        if (c === ">") drawStairs(ctx, x, y);
      }
      if (!visAt(x, y)) {
        // seen but not visible now: dim it
        ctx.fillStyle = "rgba(0,0,0,0.72)";
        ctx.fillRect(x * TILE, y * TILE + MAP_Y, TILE, TILE);
      }
    }
  }
  for (const it of state.items) {
    // items are drawn only on tiles that are visible now
    if (!visAt(it.x, it.y)) continue;
    const draw = ITEM_DRAW[it.type];
    if (draw) draw(ctx, it.x, it.y);
  }
  for (const m of state.monsters) {
    // monsters are drawn only on tiles that are visible now
    if (!visAt(m.x, m.y)) continue;
    drawMonster(ctx, m);
  }
  drawPlayer(ctx, state.player.x, state.player.y);
  drawKingBanner(ctx, state);
  drawKingTileBar(ctx, state);
}

function drawHud(ctx, state) {
  ctx.fillStyle = COLORS.hudBg;
  ctx.fillRect(0, HUD_Y, 800, 120);
  ctx.textBaseline = "top";
  const p = state.player;

  ctx.fillStyle = COLORS.hudText;
  ctx.font = "bold 20px monospace";
  ctx.fillText("Hollow Keep", 16, HUD_Y + 14);

  ctx.font = "16px monospace";
  ctx.fillStyle = COLORS.hudDim;
  ctx.fillText("Floor " + state.floor, 16, HUD_Y + 48);
  ctx.fillStyle = COLORS.hudText;
  ctx.fillText("HP " + p.hp + " / " + p.maxHp, 120, HUD_Y + 48);
  ctx.fillText("Gold " + p.gold, 280, HUD_Y + 48);
  ctx.fillText("Potions " + p.potions, 400, HUD_Y + 48);
  ctx.fillText("Attack " + p.attack, 560, HUD_Y + 48);

  if (state.log && state.log.length > 0) {
    ctx.fillStyle = COLORS.hudDim;
    ctx.font = "14px monospace";
    const lines = state.log.slice(-3);
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], 16, HUD_Y + 72 + i * 16);
    }
  }

  drawMinimap(ctx, state);
}

// The minimap of the explored dungeon, drawn on the right of the status
// panel: one pixel per tile from the remembered `seen` grid and the map.
// Walls are grey, floor is tan, stairs are yellow, the player a white dot.
// Tiles never seen stay black, so the explored area grows as you walk.
// This only draws; it never changes the game state.
function drawMinimap(ctx, state) {
  const scale = 5; // px per tile
  const w = W * scale;
  const h = H * scale;
  const mx = 800 - w - 16; // right edge of the panel, with a margin
  const my = HUD_Y + 20; // top of the panel, leaving room below for the frame
  // dark frame so the map reads as its own picture
  ctx.fillStyle = "#0a0a10";
  ctx.fillRect(mx - 3, my - 3, w + 6, h + 6);
  ctx.strokeStyle = "#3a3a48";
  ctx.lineWidth = 1;
  ctx.strokeRect(mx - 3.5, my - 3.5, w + 7, h + 7);
  const seen = state.seen || [];
  const map = state.map || [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!(seen[y] && seen[y][x])) continue; // never seen: stay black
      const c = map[y] ? map[y][x] : "#";
      if (c === "#") ctx.fillStyle = COLORS.wall;
      else if (c === ">") ctx.fillStyle = "#ffd94a";
      else ctx.fillStyle = COLORS.floor;
      ctx.fillRect(mx + x * scale, my + y * scale, scale, scale);
    }
  }
  // the player: a white dot, always shown on top of the map
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(mx + state.player.x * scale, my + state.player.y * scale, scale, scale);
}

// Small helper: centered text.
function centerText(ctx, text, y, font, color) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText(text, 400, y);
  ctx.textAlign = "left";
}

function screenBackdrop(ctx) {
  ctx.fillStyle = "#0a0a10";
  ctx.fillRect(0, 0, 800, 600);
  // a few stars so it does not look flat
  ctx.fillStyle = "#2a2a3a";
  for (let i = 0; i < 60; i++) {
    const x = (i * 137 + 31) % 800;
    const y = (i * 211 + 53) % 600;
    ctx.fillRect(x, y, 2, 2);
  }
}

// The title screen: name, controls, best result and "Press Enter".
function drawTitle(ctx, best) {
  if (artImg("title")) {
    ctx.drawImage(artImg("title"), 0, 0, 800, 600);
    // a soft dark wash so the text stays readable over the picture
    ctx.fillStyle = "rgba(6,6,12,0.55)";
    ctx.fillRect(0, 0, 800, 600);
  } else {
    screenBackdrop(ctx);
  }
  centerText(ctx, "HOLLOW KEEP", 90, "bold 52px monospace", "#e8e8f0");
  centerText(ctx, "A dungeon crawler in five floors", 160, "18px monospace", "#a0a0b4");

  const controls = [
    "Arrows / W A S D  move",
    "Space  wait a turn",
    "Walk into a monster  attack",
    "P  drink a potion",
    "Walk onto a shrine  heal fully",
  ];
  ctx.font = "16px monospace";
  ctx.fillStyle = "#c9c9d8";
  ctx.textBaseline = "top";
  for (let i = 0; i < controls.length; i++) {
    ctx.fillText(controls[i], 300, 220 + i * 26);
  }

  centerText(ctx, "Best gold ever carried: " + best, 390, "bold 22px monospace", "#f2c230");
  centerText(ctx, "Press Enter", 470, "bold 26px monospace", "#e8e8f0");
}

// The screen shown after death or victory: floor, gold and turns.
function drawGameOver(ctx, state, won) {
  screenBackdrop(ctx);
  const p = state.player;
  centerText(ctx, won ? "YOU WIN!" : "YOU DIED", 110, "bold 52px monospace", won ? "#57d85c" : "#d84343");
  centerText(
    ctx,
    won ? "The Slime King is defeated." : "The keep claims another adventurer.",
    190,
    "18px monospace",
    "#a0a0b4"
  );
  centerText(ctx, "Floor " + state.floor, 260, "bold 24px monospace", "#e8e8f0");
  centerText(ctx, "Gold " + p.gold, 300, "bold 24px monospace", "#f2c230");
  centerText(ctx, "Turns " + state.turn, 340, "bold 24px monospace", "#e8e8f0");
  centerText(ctx, "Press Enter to return to the title", 440, "bold 22px monospace", "#a0a0b4");
}

// Draw every live effect over the map: a tile flash and a floating number.
// Effects are pure decoration; they never touch the game state.
function drawEffects(ctx) {
  const t = now();
  for (const e of effects) {
    const age = (t - e.t0) / e.dur; // 0..1
    const px = e.x * TILE;
    const py = e.y * TILE + MAP_Y;
    const cx = px + TILE / 2;
    if (e.kind === "flash") {
      // a quick white/red wash on the tile that fades out
      const a = Math.max(0, 1 - age) * (e.color || 0.85);
      ctx.fillStyle = e.hit ? "rgba(255,255,255," + a + ")" : "rgba(255,120,120," + a + ")";
      ctx.fillRect(px, py, TILE, TILE);
    } else if (e.kind === "float") {
      // a damage/heal number that rises and fades
      const rise = age * 18;
      const a = Math.max(0, 1 - age);
      ctx.font = "bold 13px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      // dark outline so the number reads over any tile
      ctx.fillStyle = "rgba(0,0,0," + a + ")";
      ctx.fillText(e.text, cx + 1, py + 10 - rise + 1);
      ctx.fillStyle = e.color || "#ffe08a";
      ctx.globalAlpha = Math.max(0, a);
      ctx.fillText(e.text, cx, py + 10 - rise);
      ctx.globalAlpha = 1;
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
    }
  }
}

// The animation loop: redraws while any effect is still alive, then stops.
// It never runs forever, so the game stays quiet between actions.
function ensureAnim() {
  if (effectsRunning) return;
  effectsRunning = true;
  requestAnimationFrame(tick);
}

function tick() {
  pruneEffects();
  if (effects.length) {
    render(ctx, state);
    requestAnimationFrame(tick);
  } else {
    effectsRunning = false;
    if (renderWanted) {
      renderWanted = false;
      render(ctx, state);
    }
  }
}

function render(ctx, state) {
  ctx.clearRect(0, 0, 800, 600);
  if (state.screen === "title") {
    drawTitle(ctx, readBest());
  } else if (state.screen === "dead") {
    drawGameOver(ctx, state, false);
  } else if (state.screen === "won") {
    drawGameOver(ctx, state, true);
  } else {
    drawMap(ctx, state);
    drawEffects(ctx);
    drawHud(ctx, state);
  }
}

// Start loading every picture. Each one redraws the screen when it arrives,
// so the game upgrades from code graphics to pictures on its own.
loadArt();