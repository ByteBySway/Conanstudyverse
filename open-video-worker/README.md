# CONAN AI — Free Open-Source Video Worker Kit

This folder lets you connect **Higgsfield / Grok-class free open-source GitHub video models** directly to Conan Motion Studio with **zero paid API fees**.

> **Why external worker?** The web app container runs on 2 vCPU / 4 GB RAM without a GPU. Diffusion video models need 6–16 GB GPU VRAM, so Conan sends video jobs cleanly to this worker (just like `conanNeuroAdapter.js` does for open-weight LLMs), then stitches voiceover, diagrams, music, and subtitles into final verified MP4s using local **FFmpeg 4.4.2**.

## Recommended Open-Source GitHub Models

| Model | GitHub Repo | License | Min VRAM | Role |
| :--- | :--- | :--- | :---: | :--- |
| **Wan 2.1 / 2.2** | `Wan-Video/Wan2.1` | Apache-2.0 | 8–16 GB | Best cinematic T2V / I2V |
| **LTX-Video** | `Lightricks/LTX-Video` | Community | 8–16 GB | Ultra-fast clips + audio pacing |
| **HunyuanVideo** | `Tencent-Hunyuan/HunyuanVideo` | Community | 10–12 GB | Cinematic lighting & human motion |
| **SkyReels-V2** | `SkyworkAI/SkyReels-V2` | Community | 12–16 GB | Multi-shot narrative & acting |
| **FramePack** | `lllyasviel/FramePack` | Apache-2.0 | **6–8 GB** | Long videos on modest/free T4 GPUs |
| **CogVideoX-5B** | `THUDM/CogVideo` | Apache-2.0 | 10–12 GB | Clean prompt-following storytelling |
| **Mochi-1** | `genmoai/mochi` | Apache-2.0 | 12+ GB | Fluid physics-accurate camera motion |
| **FLUX.1-schnell** | `black-forest-labs/flux` | Apache-2.0 | **6–8 GB** | Fast 4-step hero keyframe for I2V |
| **LivePortrait** | `KwaiVGI/LivePortrait` | MIT | 4–6 GB | Expressive blinks & head motion |
| **MuseTalk** | `TMElyralab/MuseTalk` | MIT | 4–8 GB | Real-time mouth lip-sync |
| **EchoMimic v3** | `antgroup/echomimic_v3` | Apache-2.0 | 12+ GB | Full diffusion talking avatar |
| **Kokoro-82M** | `hexgrad/Kokoro-82M` | Apache-2.0 | CPU/GPU | Fast open-weight TTS |

## Quick Free Launch Options

### Option 1: Free Kaggle (T4×2, ~30 hrs/week) or Google Colab (T4)
1. Install `Comfy-Org/ComfyUI` + `Kijai/ComfyUI-WanVideoWrapper` + `city96/ComfyUI-GGUF` (and optionally `ComfyUI-LTXVideo`, `ComfyUI-HunyuanVideoWrapper`, `ComfyUI-LivePortraitKJ`).
2. Download quantized weights (e.g., `wan2.1_t2v_1.3B_fp16.safetensors` or GGUF Q4/Q5 for 14B on 16 GB T4).
3. Start ComfyUI: `python main.py --listen 0.0.0.0 --port 8188`
4. Expose securely with Cloudflare Tunnel: `cloudflared tunnel --url http://localhost:8188`
5. Set in CONAN AI server env:
   ```env
   CONAN_OPEN_VIDEO_PROVIDER=comfyui
   CONAN_OPEN_VIDEO_BASE_URL=https://<your-tunnel>.trycloudflare.com
   CONAN_OPEN_VIDEO_MODEL=wan-2.1-t2v
   ```

### Option 2: Your Own RTX GPU PC (₹0 forever)
Run the same ComfyUI Docker/Python server locally, expose with Cloudflare Tunnel (or set `CONAN_OPEN_VIDEO_ALLOW_LOCAL=true` for local testing).

### Option 3: Production Scaling Later
Build & deploy `Dockerfile` in this folder to any pay-per-second serverless GPU host (Modal, RunPod, Vast.ai, Lightning.ai) with **zero changes** to the CONAN AI app code.

## Ready-to-Use ComfyUI Workflow Templates
- `workflows/wan21_t2v_gguf.json` — Wan 2.1 text-to-video API workflow
- `workflows/wan22_i2v.json` — Wan 2.2 image-to-video keyframe animation workflow
- `workflows/hunyuan_t2v_gguf.json` — HunyuanVideo FP8 cinematic text-to-video workflow
- `workflows/ltx_video_t2v.json` — LTX-Video fast text-to-video API workflow
- `workflows/flux_schnell_keyframe.json` — FLUX.1-schnell 4-step keyframe generator workflow
