# Hollow Keep

A small turn-based dungeon crawler that runs in your browser. Open `index.html`
in a browser and play — no install, no internet needed.

## The goal

Go down five floors of the keep, fight what lives there, and defeat the
**Slime King** on floor 5 to win.

## Controls

| Key | Action |
| --- | --- |
| Arrow keys or `W A S D` | Move one tile (each step uses a turn) |
| `Space` | Wait one turn without moving |
| Walk into a monster | Attack it |
| `P` | Drink a potion (heals 8 hp) |
| `M` | Turn sound on / off |
| `Enter` | Start a run (from the title screen) |

## What you'll find

- **Monsters**: slimes, bats, and from floor 3 on skeletons. The deeper you
  go, the more and the tougher they get. The Slime King waits on floor 5 with
  40 hp and hits hard — and when his hp drops below half he calls for help.
- **Items**: gold (+10), potions (+1), and swords (+2 attack). Swords lie on
  floors 2 and 4. Pick things up by walking over them.
- **Shrines**: floors 2, 3 and 4 each hide one healing shrine. Walk onto it to
  be healed fully — it is used up, so it is a resource to plan your route
  around before the Slime King.
- **Stairs** (`>`) take you one floor down. Your hp, gold, potions, attack and
  turn count are kept.
- **Darkness**: you only see what is near you in a straight line, but tiles you
  have seen stay remembered, dimmed.

## Tips

- Monsters move and attack after every one of your turns. Sometimes waiting a
  turn lets a monster walk past you instead of attacking.
- Attack the weakest monster first; you only damage one monster per turn.
- Keep a potion for a fight you cannot win cleanly.
- Save the shrine for last: heal fully on floors 2, 3 and 4 before the fight
  with the Slime King, so you arrive at full hp.
- A run that ends — dead or won — records your gold as the best result, shown
  on the title screen.

The dungeon is generated from a seed: the same seed always gives the same
floors, monsters and items.