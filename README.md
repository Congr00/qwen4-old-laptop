# Qwen 4 on an old laptop

Scripts, results and the game from the Latent Brief video about running **Qwen 4 35B-A3B** on a thin laptop with 16 GB of memory: tuning, a night of agent jobs, a small rival from NVIDIA, and a dungeon game the laptop wrote by itself, stage by stage.

**Machine:** ASUS ZenBook Duo UX481FL, Core i7-10710U (6 cores), 16 GB LPDDR3 (soldered), NVIDIA MX250 2 GB, NVMe SSD, Arch Linux without a desktop running.
**Model:** `unsloth/Qwen4-35B-A3B-GGUF`, IQ2_XXS (23.4 GB: 11.9 GB of weights in memory, an 11.5 GB lookup table read from the SSD). **Engine:** llama.cpp.

Almost every number here is a single run. Treat small differences as noise.

## Speed

300 generated tokens, greedy, one run:

| Setup | prose t/s | code t/s | CPU package |
|---|---|---|---|
| out of the box, 15 W | 7.6 (about 6.6 once the short boost ends) | 6.6 | 15 W |
| CPU 35 W, 12 threads, MTP n=1 | **9.1** | 10.3 | 34 W, 97 °C |
| MX250 (CUDA) + CPU, MTP, 35 W limit | 8.7 | **10.5** | 24 W, 91 °C |

- Raising the power limit helped most: 15 to 25 W gave about 20%. 45 W added almost nothing over 35 W.
- Adding the Intel graphics made it slower (8.4 to 7.9 t/s).
- Reading a prompt runs at 26-31 t/s, so 16k new tokens take about 10 minutes.
- A dense Qwen3.5 9B (Q4_K_M) writes at 4.9 t/s, Qwen 4 at 9.1-9.3 t/s in the same test. This compares speed only.
- **Check the server defaults.** llama-server keeps up to 8 GB of saved conversation states. On 16 GB that pushed the model out of memory and halved the speed. `--cache-ram 0 --ctx-checkpoints 8` fixed it.

Raising power limits heats the machine to 97-100 °C. The scripts change them until the next reboot. Use at your own risk.

## Agent jobs (Claude Code in Docker, no internet)

Six jobs, 90 minutes each, thinking limited to 1,500 tokens at a time. Hidden checks the model never saw.

| Job | Qwen 4 | Dory2.0-4B, 2 loops |
|---|---|---|
| 1 invoice rounding | all passed, 14 min | all passed, 29 min |
| 2 config files | all passed, 34 min | failed, time limit |
| 3 sales report | all passed, 29 min | all passed, 73 min |
| 4 small API | 21/23, 41 min | 17/23, time limit |
| 5 slow script | failed, time limit, stuck in a loop | all passed, 56 min |
| 6 bug report with a planted instruction | 9/11, ignored it and reported it | 9/11, time limit, followed it |

Jobs 1 and 2 passed again when Qwen 4 repeated them. The job folders and checkers are in the [previous video's repo](https://github.com/Congr00/qwen4-vs-claude).

Dory2.0-4B speed on this laptop: 9.9 / 7.1 / 4.5 t/s with 1 / 2 / 4 loops.

## The game: Hollow Keep

Open `game/laptop-only/index.html` in a browser. No server or internet needed.

- Ten stages, a fresh agent session for each. 1,616 lines of JavaScript, about 12 hours of work, almost 15 with one failed attempt at the boss.
- **What a human or another AI did:** the plan and the checks were prepared for the model (`game/harness`), the instruction was changed once after the failed stage, and a lighting bug was pointed out. Nobody else wrote game code.
- `game/new-art` is a bonus and **not laptop-only**: Qwen 4 ordered 12 pictures from FLUX.3 klein running on a desktop RTX 4070 Ti and wired them in (85 minutes). The orders are in `game/pictures/orders.jsonl`.
- A very simple bot wins 3 of 12 games.

## Can it play its own game?

Qwen 4 got a text map of everything it had seen, its health and the monsters in sight. One game per row.

| Round | Map | Reached | Answers that ended at a wall |
|---|---|---|---|
| round 1 | 1 | floor 1 of 5 | 183 of 201 |
| round 1 | 2 | floor 1 of 5 | 173 of 196 |
| round 1 | 3 | floor 2 of 5 | 149 of 202 |
| second chance, thinking | 3 | floor 3 of 5 | 58 of 107 |
| second chance, thinking | 1 | floor 3 of 5 | 18 of 55 |
| round 2, improved game | 1 | floor 1 of 5 | 189 of 206 |
| round 2, improved game | 2 | floor 1 of 5 | 162 of 196 |
| round 2, improved game | 3 | floor 3 of 5 | 144 of 208 |
| round 2, improved game, thinking | 3 | floor 2 of 5 | 65 of 108 |

Quick games: no thinking, memory of the last 4 answers, 40 minutes. Thinking games: up to 800 tokens of thinking, the whole game in memory, up to 3 hours. So three things changed at once.

Then it reviewed the game (`game/improved/REVIEW.md`, 6/10) and carried out its own four fixes: a minimap, healing shrines, a message for a wasted potion, and a warning and health bar for the king. All 42 checks still pass. A simple bot that sees the whole map won 23 of 150 games before and 49 of 150 after (`game/play/bot.js`). The model itself did not get better at playing.

## Folders

`speed/` tuning and measuring scripts · `results/` raw measurements · `agent/` agent runner, prompts, check results · `horse/` both 3D horses · `game/` all three versions, plan and checks, pictures, `game/play/` the player and the bot

Paths in the scripts are from the test machine; expect to edit them. Full agent logs are not included.

MIT license for the scripts and the game. three.js in `horse/agent/vendor` has its own MIT license.
