# Review

**6/10**

The title screen is moody and readable, the HUD and log are clear, the hit flash and floating damage numbers land well, and runs are fully seeded. But play is a grind. Seeds 1 and 2 spent 395–451 turns on floor 1 hunting a `>` the darkness never hints at, and I logged 183 and 173 blocked wall moves. Floor 5 opens as a 3x3 speck of light in the void with the king invisible until you blunder into him. The curve is worse than grindy: skeletons arrive at 50% by floor 5 against attack 3, and my own bots won 0 of 12 king fights at attack 3. The rules read as tuned for a hero with attack 7. Pressing P at full health gives no message at all. Solid skeleton of a dungeon, but the middle hours are tedium and the ending is unwinnable in practice.

# Improvements

## 1. Minimap of the explored dungeon

State has `seen` per floor, but the screen only shows what is visible now, so players navigate blind and bump walls hundreds of times. Draw a small minimap in the status panel: one pixel per tile from `state.seen` and `state.map`, walls grey, floor tan, `>` yellow, player white. Nothing else changes, so all existing checks keep passing. Players will stop wandering into black and watch their explored area grow turn by turn.

## 2. Fix the win with a healing shrine

My bots won 0/12 king fights at attack 3 and the notes show hp 20->0 on floor 3. Add a `shrine` item on floors 2, 3 and 4: stepping on it fully heals and logs "The shrine mends you." It is extra loot on top of the fixed spawns, so item checks still pass. Players will notice the fight changes from attrition to a race back to the shrine, and a careful route becomes winnable.

## 3. Answer a wasted potion press

Seed 3 logged "potion did nothing" 22 times: pressing P with no potion or at full hp gives no message and no turn, so the player keeps guessing. Log "No potions left." or "Already at full health." in those cases, still spending no turn. Players will trust the P key and stop wasting presses.

## 4. Show the king coming

Floor 5 opens as a lit speck with the boss invisible, so the climax arrives with no build-up. When the king first becomes visible, log "A royal slime oozes deeper in." and give him a 3x3 health bar above his tile while visible. Players will see the end of the dungeon approaching instead of stumbling into it.