# Exporting & Serving CONAN NEURO

After `train_qlora.py` finishes and `evaluate_model.py` confirms the candidate beats the previous checkpoint, you can serve the model over any OpenAI-compatible HTTP endpoint and wire it directly into CONAN AI's `.env` / hosting environment.

## Option 1 — vLLM (Recommended for 24 GB–48 GB GPU Production)

```bash
# Serve base model + versioned LoRA adapter hot-loaded at runtime
vllm serve Qwen/Qwen3-8B \
  --enable-lora \
  --lora-modules conan-qwen3-8b=training/artifacts/tutoring/v0.1.0/adapter \
  --max-model-len 8192 \
  --gpu-memory-utilization 0.90 \
  --port 8000
```

## Option 2 — Ollama (Easy Local Prototype)

Create a `Modelfile` pointing to a merged GGUF export (`llama.cpp` `convert_hf_to_gguf.py` + `Q4_K_M` quantization):

```dockerfile
FROM ./conan-qwen3-8b-v0.1.0-q4_k_m.gguf
PARAMETER temperature 0.6
```

```bash
ollama create conan-qwen3-8b -f Modelfile
ollama serve
```

## Connect to CONAN AI (Zero Code Changes Needed)

Set these **server-only** environment variables in your production deployment:

```bash
CONAN_PRIMARY_PROVIDER=conan-neuro
CONAN_INFERENCE_BASE_URL=https://your-gpu-endpoint.example.com
CONAN_INFERENCE_API_KEY=your-endpoint-bearer-token
CONAN_ACTIVE_MODEL_ID=conan-qwen3-8b
CONAN_MODEL_VERSION=v0.1.0
CONAN_TRAFFIC_PERCENT=10          # Start at 10%, then 50%, then 100%
CONAN_ALLOW_GEMINI_FALLBACK=true  # Honest fallback labeled providerUsed: 'gemini'
```

Verify readiness anytime:

```bash
curl https://your-conan-server/api/conan/neuro/status
curl -X POST https://your-conan-server/api/conan/neuro/health-check
```
