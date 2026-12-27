#!/bin/bash
cd ~/qwen4-lap; [ -d llama.cpp ] || git clone -q --depth 1 https://github.com/ggml-org/llama.cpp
cd llama.cpp && git log --oneline -1
cmake -B build-cpu -G Ninja -DCMAKE_BUILD_TYPE=Release -DGGML_NATIVE=ON -DLLAMA_CURL=OFF -DLLAMA_BUILD_TESTS=OFF && cmake --build build-cpu -j 10 --target llama-server llama-bench llama-cli && echo BUILD_OK
