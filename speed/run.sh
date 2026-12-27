#!/bin/bash
# run a test under a memory cap; only this scope can be killed
exec systemd-run --user --scope -q -p MemoryMax=14600M -p MemorySwapMax=0 "$@"
