#!/bin/bash
Q=$HOME/qwen4-lap; R=$Q/cuda12/root
exec bwrap --bind $R / --dev-bind /dev /dev --proc /proc --ro-bind /sys /sys --tmpfs /tmp --bind $Q $Q --die-with-parent \
 --setenv LD_LIBRARY_PATH /app:$Q/hostnv:/usr/local/cuda/lib64 --setenv CUDA_CACHE_PATH $Q/nvcache --setenv CUDA_CACHE_MAXSIZE 4294967296 --chdir /app /app/llama-server "$@"
