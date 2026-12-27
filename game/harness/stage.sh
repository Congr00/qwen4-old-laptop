#!/bin/bash
# stage.sh <first> <last>: builds the game stage by stage with Qwen4 in Claude Code. Each stage: a fresh session, checks, one repair session.
# Pass -> commit + screenshots. Fail after the repair -> the work is kept on a branch, the last good version is restored and the queue stops.
set -u; A=~/qwen4-lap/agent; K=$A/keep; W=$K/work; C=98304; LIM=${LIM:-90} FIX=${FIX:-60}; mkdir -p $K/shots $K/runs; cd $K
G(){ git --git-dir=$K/repo.git --work-tree=$W -c user.name=qwen4-laptop -c user.email=qwen4@localhost "$@"; }
say(){ echo "$(date +%F_%T) $*" | tee -a $K/progress.log; }
D(){ sudo docker run --rm --network none --memory 1500m -v "$W:/work:${M:-ro}" -v $K/shots:/shots cc-lap3 "$@"; }
[ -d repo.git ] || { cp -r $A/keep-start $W; git init -q --bare repo.git; G config core.bare false; G add -A; G commit --allow-empty -qm "Plan"; }
agent(){ # <label> <minutes>, prompt on stdin
 O=$K/runs/$1; [ -e $O ] && O=$O-$(date +%H%M); mkdir -p $O; cat > $O/prompt.txt
 ~/qwen4-lap/run.sh ~/qwen4-lap/llama.cpp/build-cpu/bin/llama-server -m $(ls ~/qwen4-lap/models/IQ2_XXS/*00001-of*) --mmproj ~/qwen4-lap/models/mmproj-BF16.gguf --host 172.30.0.1 --port 8080 -np 1 -c $C --alias qwen4 --jinja -t 12 --spec-type draft-mtp --spec-draft-n-max 1 --cache-ram 0 --ctx-checkpoints 8 --reasoning-budget 1500 > $O/server.log 2>&1 & S=$!
 for i in $(seq 180); do curl -sf http://172.30.0.1:8080/health >/dev/null && break; sleep 1; done
 ( while sleep 10; do echo "$(date +%s) $(cat /sys/class/thermal/thermal_zone*/temp | sort -n | tail -1) $(awk '/MemAvail/{print $2}' /proc/meminfo) $(awk '{s+=$1}END{print s/NR/1e6}' /sys/devices/system/cpu/cpu*/cpufreq/scaling_cur_freq) $(sudo cat /sys/class/powercap/intel-rapl:0/energy_uj)"; done > $O/sys.log ) & MON=$!
 s=$(date +%s)
 sudo docker run --rm -i --name keep-$1 --network ccnet --memory 2000m -v "$W:/work" -e ANTHROPIC_BASE_URL=http://172.30.0.1:8080 -e ANTHROPIC_AUTH_TOKEN=local -e ANTHROPIC_MODEL=qwen4 -e ANTHROPIC_SMALL_FAST_MODEL=qwen4 -e CLAUDE_CODE_MAX_CONTEXT_TOKENS=$C -e CLAUDE_CODE_MAX_OUTPUT_TOKENS=32000 -e API_TIMEOUT_MS=7200000 -e CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 -e DISABLE_AUTOUPDATER=1 -e DISABLE_TELEMETRY=1 \
  cc-lap3 timeout $2m claude -p --verbose --output-format stream-json --dangerously-skip-permissions --tools Bash,Read,Edit,Write < $O/prompt.txt > $O/stream.jsonl 2> $O/err.log
 say "$1 rc=$? seconds=$(($(date +%s)-s))"; kill $MON $S; for i in $(seq 15); do kill -0 $S 2>/dev/null || break; sleep 1; done; kill -9 $S 2>/dev/null; pkill -x llama-server; wait $S 2>/dev/null
 python3 $A/stat.py $O | tee $O/stat.txt; }
TOOLS='Tools you can run in Bash:
- `check N` runs the checks for stages 1 to N and says what fails.
- `shot out.png --js "game.start(3)" --keys "ArrowRight,d" --wait 300` opens the game, runs the code, presses the keys and saves a picture. Save pictures in /tmp and open them with Read to see how the game looks.
How to work: your time is limited. Write the code of the stage into the game early, run `check N`, then repair what fails. Do not build a separate simulation of the game; try things in the real game with `check` and `shot`.'
for n in $(seq $1 $2); do
 say "STAGE $n start"
 agent s$n $LIM <<P
Read PLAN.md. Do stage $n, and only stage $n. The code of the earlier stages is already in this folder.

$TOOLS

You are done when \`check $n\` passes and you have looked at one or two pictures of the game and fixed what looks wrong. Then reply with a short summary.
P
 D check $n > runs/s$n/check.txt 2>&1; r=$?; say "stage $n first try: $(tail -1 runs/s$n/check.txt)"
 if [ $r != 0 ]; then
  agent s$n-fix $FIX <<P
Read PLAN.md. Another session worked on stage $n of this game, but not all checks pass. Repair the game. Do not start the next stage.

$TOOLS

Output of \`check $n\`:
$(grep -A1 -E "^FAIL|could not|passed" runs/s$n/check.txt | head -40)

You are done when \`check $n\` passes. Then reply with a short summary.
P
  D check $n > runs/s$n-fix/check.txt 2>&1; r=$?; say "stage $n after repair: $(tail -1 runs/s$n-fix/check.txt)"
 fi
 G add -A; for t in "title:1" "start:game.start(3)"; do D shot /shots/s$n-${t%%:*}.png --js "${t#*:}" >> runs/s$n/shots.txt 2>&1; done
 if [ $r = 0 ]; then G commit --allow-empty -qm "Stage $n"; G tag -f stage-$n >/dev/null; say "STAGE_END $n PASS"
 else G commit --allow-empty -qm "Stage $n (failed)"; G branch -f failed-$n; G reset -q --hard HEAD~1; say "STAGE_END $n FAIL, restored the last good version"; exit 1; fi
done; say "QUEUE_END"
