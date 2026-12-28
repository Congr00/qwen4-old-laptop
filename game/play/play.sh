#!/bin/bash
# play.sh <seed...>  (env: MT turns, MM minutes, THINK=1 with BUDGET thinking tokens and the whole game as context): starts the server (CPU, 35 W, the film's setup, no thinking) and plays the seeds one after another; restores 15/25 W at the end
[ -n "${AFTER:-}" ] && while systemctl --user is-active -q $AFTER; do sleep 20; done
cd ~/qwen4-lap/play; ../pl.sh 35 35
systemd-run --user --unit=play-llm -q -p MemoryMax=14600M -p MemorySwapMax=0 ~/qwen4-lap/llama.cpp/build-cpu/bin/llama-server -m $(ls ~/qwen4-lap/models/IQ2_XXS/*00001-of*) --host 127.0.0.1 --port 8081 -np 1 -c ${CTX:-8192} --reasoning-budget ${BUDGET:--1} --jinja -t 12 --cache-ram 0 --ctx-checkpoints 8
for i in $(seq 180); do curl -sf http://127.0.0.1:8081/health >/dev/null && break; sleep 1; done
for s in "$@"; do node play.js $s ${MT:-500} ${MM:-60}; done; systemctl --user stop play-llm; ../pl.sh 15 25; echo PLAY_END
