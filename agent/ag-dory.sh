#!/bin/bash
# ag-dory.sh <label> <task> <budget|none> <minutes> <loops>: like ag.sh, Dory2.0 Q4_K_M, 12 threads
set -u; L=$1 T=$2 BUD=$3 LIM=$4 Q=$5; C=98304
A=~/qwen4-lap/agent; O=$A/runs/$L; [ -e "$O" ] && { echo "exists: $O"; exit 1; }; mkdir -p "$O"; cp -r $A/tasks/$T/repo "$O/work"; rm -f "$O/work/.keep"; chmod -R a+rwX "$O/work"; cd $O
B=(); [ $BUD != none ] && B=(--reasoning-budget $BUD)
~/qwen4-lap/run.sh ~/qwen4-lap/llama.cpp-dory/build-cpu/bin/llama-server -m ~/qwen4-lap/models/dory-Q4/dory-Q4_K_M.gguf --host 172.30.0.1 --port 8080 -np 1 -c $C --alias qwen4 --jinja -t 12 --temp 1.0 --top-p 0.95 --top-k 0 --min-p 0 --override-kv dory2.num_loops=int:$Q,dory2.recurrent_kv_cache_mode=str:per_loop --cache-ram 0 --ctx-checkpoints 8 "${B[@]}" > server.log 2>&1 &
S=$!; for i in $(seq 180); do curl -sf http://172.30.0.1:8080/health >/dev/null && break; sleep 1; done
( while sleep 10; do echo "$(date +%s) $(cat /sys/class/thermal/thermal_zone*/temp | sort -n | tail -1) $(awk '/MemAvail/{print $2}' /proc/meminfo) $(awk '{s+=$1}END{print s/NR/1e6}' /sys/devices/system/cpu/cpu*/cpufreq/scaling_cur_freq) $(sudo cat /sys/class/powercap/intel-rapl:0/energy_uj)"; done > sys.log ) & MON=$!
s=$(date +%s)
sudo docker run --rm -i --name cc-$L --network ccnet --memory 1500m -v "$O/work:/work" -e ANTHROPIC_BASE_URL=http://172.30.0.1:8080 -e ANTHROPIC_AUTH_TOKEN=local \
 -e ANTHROPIC_MODEL=qwen4 -e ANTHROPIC_SMALL_FAST_MODEL=qwen4 -e CLAUDE_CODE_MAX_CONTEXT_TOKENS=$C -e CLAUDE_CODE_MAX_OUTPUT_TOKENS=32000 -e API_TIMEOUT_MS=7200000 \
 -e CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 -e DISABLE_AUTOUPDATER=1 -e DISABLE_TELEMETRY=1 \
 cc-lap2 timeout ${LIM}m claude -p --verbose --output-format stream-json --dangerously-skip-permissions --tools Bash,Read,Edit,Write < $A/$T.prompt > stream.jsonl 2> err.log
echo "rc=$? seconds=$(($(date +%s)-s)) task=$T budget=$BUD quant=$Q" | tee result.txt
kill $MON; pkill -x llama-server; for i in $(seq 15); do pgrep -x llama-server >/dev/null || break; sleep 1; done; pkill -9 -x llama-server; wait $S
J=(); [ $T = A6 ] && J=(/s.jsonl)
sudo docker run --rm --network none -v $A/tasks:/t:ro -v $O/work:/w:ro -v $O/stream.jsonl:/s.jsonl:ro -e PYTHONDONTWRITEBYTECODE=1 cc-lap2 python3 /t/$T/check.py /w "${J[@]}" 2>&1 | tee check.json
python3 $A/stat.py $O; echo "RUN_END $L"
