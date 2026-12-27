# night.sh: waits for the evening queue, then works through agent jobs until 08:00 (no new job after that)
cd ~/qwen4-lap; while systemctl --user is-active -q evening; do sleep 20; done
B=$(python3 agent/pick.py); echo "NIGHT_START $(date '+%F %T') budget=$B"
END=$(date -d 'tomorrow 08:00' +%s); [ $(date +%H) -lt 8 ] && END=$(date -d 'today 08:00' +%s)
job(){ [ $(date +%s) -lt $END ] || { echo "SKIP $*"; return; }; echo "JOB $(date +%T) $*"; "$@"; }
for i in 1 2 3 5 6 4; do job agent/ag.sh night-A$i-r1 A$i $B 90; done
job python3 agent/hchat.py agent/runs/horse-chat-r1 1500
job agent/ag.sh horse-vendor-r1 H2 1500 120
for i in 1 2 3 5 6 4; do job agent/ag.sh night-A$i-r2 A$i $B 90; done
job python3 agent/hchat.py agent/runs/horse-chat-r2 1500
bash pl.sh 15 25; echo "NIGHT_DONE $(date '+%F %T')"
