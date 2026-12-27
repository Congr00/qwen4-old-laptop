#!/bin/bash
# first shard only; the second (engram) is identical for all quants up to 4 bits
cd ~/qwen4-lap/models/$1 && f=Qwen4-35B-A3B-UD-$1-00001-of-00002.gguf
until curl -sfL -C - --retry 20 --retry-delay 5 -o $f https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF/resolve/main/UD-$1/$f; do sleep 5; done
echo "$2  $f" | sha256sum -c && echo DL_DONE
