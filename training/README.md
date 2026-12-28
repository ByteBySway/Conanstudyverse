# CONAN AI — Offline Training & Evaluation Pipeline (`training/`)

This folder implements the controlled, open-source training and evaluation pipeline for evolving **CONAN NEURO** from a permissively licensed open-weight foundation model (`Qwen/Qwen3-8B`, Apache 2.0) using **4-bit QLoRA** adapters.

> **Important Honesty Note**: No model weights have been trained inside the AI Studio web container (it has 2 vCPU, 4 GiB RAM, and no GPU). Run `train_qlora.py` on external GPU compute (Google Colab / Kaggle free GPU quotas for small experiments, or RunPod / Vast.ai 24 GB GPU at ~$0.22–$0.75/hr).

## Controlled Learning Loop

```
Collect opt-in data -> curate_and_validate.py (PII scrub + dedup + human review gate)
  -> train_qlora.py (versioned LoRA adapter on external GPU)
  -> evaluate_model.py (fixed benchmark vs. previous version)
  -> Manual approval -> update model_registry.json -> deploy to vLLM / llama.cpp
  -> Set CONAN_INFERENCE_BASE_URL + CONAN_TRAFFIC_PERCENT (gradual rollout & rollback)
```

Unverified user feedback is **rejected** by `curate_and_validate.py` (`human_reviewed: true` is required).

## Directory Layout

- `requirements.txt` — Open-source ML stack (`transformers`, `peft`, `trl`, `bitsandbytes`, `datasets`, `accelerate`, `pyyaml`)
- `configs/qwen3_8b_qlora.yaml` — Realistic 24 GB GPU QLoRA configuration
- `configs/model_registry.json` — Version tracking (`active`, `candidate`, `previous`) for safe rollback
- `schemas/dataset_schema.json` — Schema covering Intelligence Modules A–H
- `scripts/curate_and_validate.py` — Stdlib PII scrubber, deduplicator, schema & human-review gate
- `scripts/train_qlora.py` — Modular PEFT/TRL SFTTrainer script (`--dry-run` works on CPU)
- `scripts/evaluate_model.py` — Stdlib OpenAI-compatible benchmark evaluator (JSON validity, math check, language check, latency)
- `eval/benchmark_prompts.jsonl` — Starter regression benchmark across Modules A–G
- `scripts/export_and_serve.md` — Exact merge, quantize, and vLLM / llama.cpp / Ollama serving commands

## Quick Start

```bash
# 1. Validate & curate raw dataset JSONL (works locally on CPU, zero extra deps)
python3 training/scripts/curate_and_validate.py \
  --input data/raw_examples.jsonl \
  --output data/curated_train.jsonl \
  --report data/curation_report.json

# 2. Dry-run training config check (works on CPU)
python3 training/scripts/train_qlora.py \
  --config training/configs/qwen3_8b_qlora.yaml \
  --dataset data/curated_train.jsonl \
  --module tutoring \
  --dry-run

# 3. On a 24 GB GPU (RunPod / Vast.ai / Colab Pro / Kaggle)
pip install -r training/requirements.txt
python3 training/scripts/train_qlora.py \
  --config training/configs/qwen3_8b_qlora.yaml \
  --dataset data/curated_train.jsonl \
  --module tutoring \
  --version v0.1.0

# 4. Evaluate a live served checkpoint (vLLM / llama.cpp / Ollama)
python3 training/scripts/evaluate_model.py \
  --base-url http://localhost:8000 \
  --model conan-qwen3-8b \
  --benchmark training/eval/benchmark_prompts.jsonl \
  --output eval/results_v0.1.0.json
```
