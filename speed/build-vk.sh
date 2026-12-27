#!/bin/bash
cd ~/qwen4-lap/llama.cpp
while pgrep -x build.sh >/dev/null; do sleep 5; done
V=$HOME/qwen4-lap/vk/usr
CXXFLAGS="-I$V/include" cmake -B build-vk -G Ninja -DCMAKE_BUILD_TYPE=Release -DGGML_NATIVE=ON -DLLAMA_CURL=OFF -DLLAMA_BUILD_TESTS=OFF -DGGML_VULKAN=ON -DCMAKE_PREFIX_PATH=$V -DVulkan_INCLUDE_DIR=$V/include && cmake --build build-vk -j 10 --target llama-server llama-bench && echo BUILD_OK
