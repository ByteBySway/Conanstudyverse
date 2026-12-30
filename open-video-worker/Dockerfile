# Optional GPU Worker Container for CONAN AI Open-Source Video
# Deploy ONLY on a CUDA GPU machine (8-24 GB VRAM) — never inside the 4 GB CPU web server.
FROM nvidia/cuda:12.4.1-runtime-ubuntu22.04

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
    git python3 python3-pip ffmpeg libgl1 libglib2.0-0 curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /opt
RUN git clone --depth 1 https://github.com/Comfy-Org/ComfyUI.git \
    && pip3 install --no-cache-dir -r ComfyUI/requirements.txt

# Core open-source video wrappers
WORKDIR /opt/ComfyUI/custom_nodes
RUN git clone --depth 1 https://github.com/city96/ComfyUI-GGUF.git \
    && git clone --depth 1 https://github.com/Kijai/ComfyUI-WanVideoWrapper.git \
    && git clone --depth 1 https://github.com/Lightricks/ComfyUI-LTXVideo.git

WORKDIR /opt/ComfyUI
EXPOSE 8188
CMD ["python3", "main.py", "--listen", "0.0.0.0", "--port", "8188"]
