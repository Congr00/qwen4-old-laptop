cd ~/qwen4-lap; C="r1=;;r2=;;r3="
echo "# MoE 35B IQ2_XXS vs dense 9B Q4_K_M, no MTP, 35 W, 3 repeats, 120 tokens"
for t in 12 6; do
./run.sh python3 live.py moe-t$t IQ2_XXS build-cpu 120 "$C" -- -c 4096 -t $t
./run.sh python3 live.py d9b-t$t Q35-9B build-cpu 120 "$C" -- -c 4096 -t $t
done
./run.sh python3 live.py d9b-gpu Q35-9B build-cuda 120 "$C" -- -c 4096 -t 6 -ngl 8 -lm mmap
