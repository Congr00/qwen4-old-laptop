#!/bin/bash
# stage12.sh: Qwen4 reviews its own game after playing it, then carries out its own list, one fresh session per improvement.
# review: only REVIEW.md may change. Improvements: check 11 must still pass, one repair session, else back to the last good version and on to the next one.
set -u; A=~/qwen4-lap/agent; K=$A/keep; W=$K/work; C=98304; cd $K; N=${N:-4}
G(){ git --git-dir=$K/repo.git --work-tree=$W -c user.name=qwen4-laptop -c user.email=qwen4@localhost "$@"; }
say(){ echo "$(date +%F_%T) $*" | tee -a $K/progress.log; }
D(){ sudo docker run --rm --network none --memory 1500m -v "$W:/work:${M:-ro}" -v $K/shots:/shots cc-lap4 "$@"; }
eval "$(sed -n '/^agent(){/,/^ python3 .*; }$/p' $A/stage11.sh | sed 's/--tools Bash,Read,Edit,Write/--tools ${TL:-Bash,Read,Edit,Write}/;s/^agent(){/agent(){ local i;/')"
for u in play-run think-run; do while systemctl --user is-active -q $u; do sleep 20; done; done
[ -s ~/qwen4-lap/play/results.jsonl ] || { say "REVIEW not started, no played games"; exit 1; }
~/qwen4-lap/pl.sh 35 35; sudo systemctl start docker; sleep 3
trap '~/qwen4-lap/pl.sh 15 25; sudo systemctl stop docker docker.socket; say QUEUE_END 12' EXIT
SHOT='- `shot out.png --js "game.start(3)" --keys "ArrowRight,d" --wait 300` opens the game, runs the code, presses the keys and saves a picture. Save pictures in /tmp and open them with Read to see how the game looks.'
if [ ${FROM:-1} = 1 ]; then # FROM=2: skip the review and go on with improvement 2
python3 - > $W/PLAYED.md <<'P'
import json,glob,collections
print("# Notes from the games you played\n\nYou played this game yourself. You saw the map as text and answered with a short remark and up to six moves at a time.\n")
for f in sorted(glob.glob("/home/user/qwen4-lap/play/runs/seed[0-9].jsonl"))+sorted(glob.glob("/home/user/qwen4-lap/play/runs/think[0-9].jsonl")):
    L=[json.loads(x) for x in open(f)]; R=[x["result"] for x in L if "result" in x]; L=[x for x in L if "ask" in x]
    if not R: continue
    R=R[0]; print(f"## Game with seed {R['seed']}{', with time to think and the whole game in memory' if R.get('think') else ''}\nEnd: {'out of time' if R['end']=='limit' else R['end']} on floor {R['floor']}, turn {R['turns']}, hp {R['hp']}, gold {R['gold']}. {len(L)} answers.")
    c=collections.Counter(x["stop"].split(" going")[0] or "as planned" for x in L); print("How the moves ended: "+", ".join(f"{k} {v}x" for k,v in c.most_common())+".")
    fl=collections.OrderedDict()
    for x in L: fl.setdefault(x["floor"],[]).append(x)
    for k,v in fl.items(): print(f"Floor {k}: turns {v[0]['turn']} to {v[-1]['turn']}, hp {v[0]['hp']} -> {v[-1]['hp']}.")
    print("Some of your remarks:"); st=max(1,len(L)//14)
    for x in L[::st][-15:]: print(f"- turn {x['turn']}, floor {x['floor']}, hp {x['hp']}: {x['say']}")
    print()
print("""## What your own test bots measured
In an earlier session you wrote small programs that play the real game through window.game.
- A bot that walks the shortest way to the stairs and drinks when low: 80 games, 0 won, all dead (12 on floor 2, 45 on floor 3, 21 on floor 4, 2 on floor 5).
- The king fight alone, 12 tries each: with attack 3 and 2 potions 0 won; with attack 5 and 4 potions 1 won; with attack 7, 24 hp and 6 potions 10 won.""")
P
mkdir -p $W/pics; pic(){ n=$1; shift; D shot /shots/r-$n.png "$@" --wait 600 >/dev/null 2>&1; cp $K/shots/r-$n.png $W/pics/$n.png; }
pic title; pic floor1 --js "game.start(3)"; pic floor2 --js "start(3); descend(state); updateLight(state); render(ctx,state);"
pic king --js "start(11); for(let i=0;i<4;i++) descend(state); const k=state.monsters.find(m=>m.type==='king'); state.player.x=k.x-1; state.player.y=k.y; updateLight(state); render(ctx,state);"
G rev-parse -q --verify stage-11 >/dev/null || exit 1
say "REVIEW start"
TL=Read,Write,Edit agent review 75 <<P
You wrote the game in this folder (rules in PLAN.md) and then played it. PLAYED.md holds notes from your games.

Now review your own game as an honest, critical game reviewer. Read PLAYED.md, and the code. Do not change the game in this session.

You can only read and write files in this session, not run anything. Your time is short: about 40 minutes. Read PLAYED.md, js/game.js, js/monsters.js, js/items.js and the four pictures in pics/ (title.png, floor1.png, floor2.png, king.png), then write REVIEW.md. Write only one file, REVIEW.md, with exactly these parts:

# Review
A score from 1 to 10 and a review of at most 150 words: what is good, what is bad, what bored or annoyed you.

# Improvements
Exactly $N improvements, the most valuable first. They may be fixes, better rules, or new things in the game. Each one starts with a line like "## 1. Short title", then: what is wrong or missing now, what to change exactly, and how a player will notice it. Each must be small enough for one session of an hour and must work without the others.

Limits: the rules in PLAN.md are tested automatically and those tests must still pass, so add to them rather than change them. You cannot order new pictures; new things are drawn by code or reuse the pictures in art/.

Reply with a short summary when REVIEW.md is written.
P
rm -rf $W/pics; cp $W/REVIEW.md /tmp/REVIEW.md || { say "REVIEW failed, no file"; G reset -q --hard; exit 1; }
G status --short > runs/review/changed.txt; G checkout -q -- .; G add -A; G commit -qm "Review"; G tag -f review >/dev/null; say "REVIEW_END $(grep -c '^## [0-9]' $W/REVIEW.md) improvements"
fi
for i in $(seq ${FROM:-1} $N); do T=$(grep -m1 "^## $i" $W/REVIEW.md); [ -n "$T" ] || continue; say "IMPROVE $i start: $T"
 TOOLS="Tools you can run in Bash:
- \`check 11\` runs all checks of the game and says what fails.
$SHOT
How to work: your time is limited. Write the change into the game early, run \`check 11\`, then repair what fails. Try things in the real game; do not build a separate simulation."
 agent i$i 70 <<P
Read PLAN.md and REVIEW.md. REVIEW.md is your own review of this game. Carry out improvement $i from it, and only that one:

$T

The earlier rules and all earlier checks still hold. Do not edit PLAN.md, PLAYED.md or REVIEW.md. If the controls or rules for the player change, update README.md and the help text in the game.

$TOOLS

You are done when \`check 11\` passes, the improvement works in the real game, and you have looked at a picture that shows it. Then reply with a short summary.
P
 D check 11 > runs/i$i/check.txt 2>&1; r=$?; say "improvement $i first try: $(tail -1 runs/i$i/check.txt)"
 if [ $r != 0 ]; then agent i$i-fix 45 <<P
Read PLAN.md. Another session added an improvement to this game ($T, see REVIEW.md), but not all checks pass any more. Repair the game and keep the improvement.

$TOOLS

Output of \`check 11\`:
$(grep -A1 -E "^FAIL|could not|passed" runs/i$i/check.txt | head -40)

You are done when \`check 11\` passes. Then reply with a short summary.
P
  D check 11 > runs/i$i-fix/check.txt 2>&1; r=$?; say "improvement $i after repair: $(tail -1 runs/i$i-fix/check.txt)"; fi
 G add -A; if [ $r = 0 ]; then G commit --allow-empty -qm "Improvement $i"; G tag -f better-$i >/dev/null; D shot /shots/i$i-start.png --js "game.start(3)" --wait 800 >/dev/null 2>&1; say "IMPROVE_END $i PASS"
 else G commit --allow-empty -qm "Improvement $i (failed)"; G branch -f failed-i$i; G reset -q --hard HEAD~1; say "IMPROVE_END $i FAIL, restored the last good version"; fi
done
