#!/bin/bash
# dl.sh <quant>
cd ~/qwen4-lap; mkdir -p models/$1
for n in 1 2; do f=Qwen4-35B-A3B-UD-$1-0000$n-of-00002.gguf
 until curl -sfL -C - --retry 20 --retry-delay 5 -o models/$1/$f https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF/resolve/main/UD-$1/$f; do r=$?; [ $r = 33 ] && break; echo "retry $r"; sleep 5; done
done; echo DONE $1
