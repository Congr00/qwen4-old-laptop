# Hollow Keep

A small turn-based dungeon crawler that runs in a browser. You go down five floors, fight monsters, and beat the Slime King.

The game is built in ten stages. Each stage is done in a separate session, so leave the code clean for the next one. **Do only the stage you are asked to do.** Everything from earlier stages must keep working.

## Technical rules

- Plain JavaScript, no libraries, no network, no build step. It must work when `index.html` is opened as a file, so use ordinary `<script src="js/...">` tags, not modules.
- Several small files in `js/` are better than one big one.
- One `<canvas id="game" width="800" height="600">`. The map is 25 x 15 tiles of 32 px, drawn at the top left (800 x 480). The 120 px below it are for the player's stats and messages.
- Up to stage 10 all graphics are drawn by code; stage 11 changes that. All text on screen is in English.
- Game logic happens at once when a key is pressed. Animations are only visual and take at most 500 ms.
- Randomness in a run comes from a seeded generator, so the same seed gives the same dungeon.

## The interface used by the checks: `window.game`

- `game.start(seed)` starts a new run on floor 1 at once.
- `game.press(key)` does exactly what the keyboard does. `key` is the browser's `event.key`, for example `"ArrowUp"` or `"p"`.
- `game.state()` returns a fresh plain object (safe to pass to JSON) with these fields:
  - `screen`: `"title"`, `"play"`, `"dead"` or `"won"`
  - `seed`, `floor` (1 to 5), `turn` (turns used in this run)
  - `map`: 15 strings of 25 characters: `#` wall, `.` floor, `>` stairs down
  - `player`: `{x, y, hp, maxHp, attack, gold, potions}`
  - `monsters`: list of `{type, x, y, hp, maxHp}`
  - `items`: list of `{type, x, y}`
  - `log`: list of messages, newest last
- `game.load(state)` replaces the current run with a state of that same shape. Fields that are missing get a sensible default. The checks use it to set up situations.

`x` is the column (0 to 24) and `y` is the row (0 to 14).

## Stages

### Stage 1: the dungeon
- `index.html`, the canvas and the `window.game` interface (`press` may do nothing yet; `monsters` and `items` are empty).
- Generate floor 1 from the seed: several rooms joined by corridors. The outer border is always wall. At least 80 floor tiles. Every floor tile can be reached from the player by moving up, down, left and right.
- The player starts on a floor tile with 20 hp, maxHp 20, attack 3, no gold, no potions.
- Draw walls, floor and the player so they are easy to tell apart. Below the map, show hp, gold, potions and floor.
- Opening the page starts a run (until stage 8 adds a title screen).

### Stage 2: movement
- Arrow keys and `w` `a` `s` `d` move the player one tile. Each step is one turn.
- Walking into a wall does nothing and uses no turn.
- Space (`" "`) waits: it uses a turn without moving.
- The real keyboard works, and the page does not scroll when the arrow keys are used.

### Stage 3: monsters and fighting
- Types: `slime` (6 hp, attack 2, one step per turn) and `bat` (3 hp, attack 1, up to two steps per turn).
- `start` puts 3 to 6 monsters on floor 1. Each is on its own floor tile, at least 5 walking steps from the player.
- Walking into a monster attacks it: it loses hp equal to the player's attack, and the player does not move. At 0 hp it is removed.
- After the player's turn, each monster acts. If it is next to the player (up, down, left, right) at the start of its action, it attacks, and the player loses hp equal to its attack. Otherwise, if it is at most 8 walking steps away, it walks towards the player by the shortest path. Otherwise it stays or wanders. A monster never enters a wall, another monster or the player.
- At 0 hp the player dies: `screen` becomes `"dead"`, and movement keys no longer change anything.
- Fights write short messages to `log`. The last few are shown below the map. Damaged monsters show a small health bar.

### Stage 4: items
- `gold` (+10 gold), `potion` (+1 potion), `sword` (+2 attack). Walking onto an item picks it up and writes a message.
- `p` drinks a potion: heals 8 hp, never above maxHp, and uses a turn. Without a potion, or with full hp, nothing happens and no turn is used.
- `start` puts 2 to 4 gold and 1 or 2 potions on floor tiles, never two things on one tile.

### Stage 5: going down
- Floors 1 to 4 each have exactly one `>`, at least 10 walking steps from where the player arrives. Every other rule about maps still holds. Floor 5 has no stairs.
- Stepping on `>` moves the player to a new random floor, `floor` goes up by 1, and hp, gold, potions, attack and `turn` are kept.
- Every floor has new monsters and items. Deeper floors are harder. From floor 3 on there is a new type, `skeleton` (12 hp, attack 3, one step per turn). Floors 2 and 4 have one `sword` each.

### Stage 6: darkness
- `state()` gets two new fields, `visible` and `seen`: 15 strings of 25 characters, `1` or `0`.
- A tile is visible if it is at most 6 tiles away in a straight line and no wall blocks the line from the player to it. A wall itself is visible if nothing in front of it blocks the line. The player's own tile is always visible.
- `seen` marks every tile that has been visible on this floor. When `load` gets no `seen`, it starts empty and then adds what is visible.
- Draw tiles never seen as black. Draw tiles seen but not visible now much darker. Draw monsters and items only on visible tiles.

### Stage 7: the Slime King
- Floor 5 has exactly one `king` (40 hp, attack 5), larger or clearly different from a slime. He takes an action only every second turn.
- The first time his hp is 20 or less while he is alive, two slimes appear on free floor tiles near him. He calls them only once: a king loaded by `game.load` with 20 hp or less has already called them.
- When the king dies, `screen` becomes `"won"`.
- While he is visible, show his name and a wide health bar.

### Stage 8: screens
- Opening the page shows `screen` `"title"`: the game's name, the controls, the best result, and "Press Enter". Enter starts a run with a random seed.
- `dead` and `won` show a clear screen with floor, gold and turns. Enter goes back to the title.
- The most gold ever carried at the end of a run (dead or won) is saved in `localStorage` under `hollowkeep.best` as a number. The title shows it.
- `game.start` and `game.load` still work at any time and skip the title.

### Stage 9: looks and sound
- Draw a real little picture, not just a plain shape, for the player, every monster type, every item and the stairs. Each uses at least three colours and is easy to recognise.
- When something is hit, show it: a flash and a number that floats up.
- Short sound effects made with WebAudio for steps, hits, pickups, stairs, death and victory. `m` turns sound off and on (`state().muted`, true or false) and uses no turn. The game must not fail when audio is not allowed.

### Stage 10: play it and finish it
- Repair the light of stage 6 first: in an open room the player must see every tile up to 6 tiles away (straight distance, any angle, not only rows, columns and diagonals), unless a wall is on the line between them.
- Play the game yourself with `shot` and `game.press`, look at the pictures on several floors and on every screen, and fix what looks wrong or plays badly.
- Check that a careful player can win, but not always.
- Write a short `README.md` for players.

### Stage 11: new pictures
- An image model on another computer can now make pictures for you, with the command `art`. Replace the graphics drawn by code with pictures from it. The game must look like one finished game in one style.
- Needed at least: player, slime, bat, skeleton, king, gold, potion, sword, stairs, wall and floor. A background for the title screen is welcome. The pictures are in `art/`, loaded with `new Image()` and drawn with `drawImage`.
- Creatures and items must be easy to recognise at 32 x 32 on the dark and the lit floor, so ask for simple shapes, strong outlines and clear colours. Look at the overview and order again what does not fit.
- The game rules do not change. Darkness, health bars, the hit flash and the floating numbers keep working. Every tile, wall, floor and stairs included, is still 32 x 32.
- If a picture is not loaded yet, draw the old graphics, and draw again when it is loaded. Do not use `getImageData` or `toDataURL`: the browser blocks them for pictures from files.
