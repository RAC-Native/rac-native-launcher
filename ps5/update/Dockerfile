# The Linux machine of update.sh: what builds a PS5 program, and what the fake PS5 (rac-engine's tools/ps5/fake) runs on
FROM ubuntu:24.04
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
        ca-certificates curl git python3 python3-pil pkg-config make gcc g++ libc6-dev cmake ninja-build glslc unzip wget rsync \
        clang-18 lld-18 llvm-18 \
        xvfb libxcb1-dev libvulkan-dev mesa-vulkan-drivers libgl-dev \
    && rm -rf /var/lib/apt/lists/*
ENV PATH=/usr/lib/llvm-18/bin:$PATH LLVM_CONFIG=/usr/lib/llvm-18/bin/llvm-config
