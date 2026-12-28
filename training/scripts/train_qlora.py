#!/usr/bin/env python3
"""
CONAN NEURO — Modular 4-bit QLoRA Fine-Tuning Script (PEFT + TRL).

Run on external GPU compute (RTX 3090/4090 24 GB, A10G, L4, A6000, or Colab/Kaggle GPU).
Supports `--dry-run` on CPU without installing torch/peft/trl.
"""

from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path


def load_yaml_minimal(path: Path) -> dict:
    try:
        import yaml  # type: ignore
        return yaml.safe_load(path.read_text(encoding="utf-8"))
    except ImportError:
        return {"raw_path": str(path), "note": "Install pyyaml for full config parsing."}


def count_module_examples(dataset_path: Path, module_filter: str | None) -> int:
    count = 0
    with dataset_path.open("r", encoding="utf-8") as fh:
        for line in fh:
            raw = line.strip()
            if not raw:
                continue
            rec = json.loads(raw)
            if rec.get("human_reviewed") is not True or rec.get("approved_for_training") is not True:
                continue
            if module_filter and module_filter != "all" and rec.get("module") != module_filter:
                continue
            count += 1
    return count


def main() -> int:
    parser = argparse.ArgumentParser(description="Fine-tune a versioned CONAN NEURO QLoRA adapter.")
    parser.add_argument("--config", required=True, help="Path to QLoRA YAML config")
    parser.add_argument("--dataset", required=True, help="Curated JSONL dataset path")
    parser.add_argument("--module", default="all", help="Target module name or 'all'")
    parser.add_argument("--version", default="v0.1.0", help="Adapter version tag")
    parser.add_argument("--dry-run", action="store_true", help="Validate inputs without GPU training")
    args = parser.parse_args()

    cfg_path = Path(args.config)
    ds_path = Path(args.dataset)
    if not cfg_path.is_file():
        raise SystemExit(f"Config not found: {cfg_path}")
    if not ds_path.is_file():
        raise SystemExit(f"Dataset not found: {ds_path}")

    cfg = load_yaml_minimal(cfg_path)
    matched = count_module_examples(ds_path, args.module)
    if matched == 0:
        raise SystemExit("Zero approved training examples matched the selected module.")

    if args.dry_run:
        print(
            json.dumps(
                {
                    "dry_run": True,
                    "base_model": cfg.get("base_model", "Qwen/Qwen3-8B"),
                    "module": args.module,
                    "version": args.version,
                    "approved_examples": matched,
                    "status": "ready_for_gpu",
                },
                indent=2,
            )
        )
        return 0

    import torch  # type: ignore
    from datasets import load_dataset  # type: ignore
    from peft import LoraConfig, prepare_model_for_kbit_training  # type: ignore
    from transformers import (  # type: ignore
        AutoModelForCausalLM,
        AutoTokenizer,
        BitsAndBytesConfig,
        TrainingArguments,
    )
    from trl import SFTTrainer  # type: ignore

    if not torch.cuda.is_available():
        raise SystemExit("CUDA GPU is required for QLoRA training. Use --dry-run on CPU.")

    base_model = cfg["base_model"]
    quant = cfg["quantization"]
    lora_cfg = cfg["lora"]
    train_cfg = cfg["training"]

    out_dir = Path(cfg.get("output_root", "training/artifacts")) / args.module / args.version
    out_dir.mkdir(parents=True, exist_ok=True)

    bnb_config = BitsAndBytesConfig(
        load_in_4bit=quant["load_in_4bit"],
        bnb_4bit_quant_type=quant["bnb_4bit_quant_type"],
        bnb_4bit_use_double_quant=quant["bnb_4bit_use_double_quant"],
        bnb_4bit_compute_dtype=getattr(torch, quant["bnb_4bit_compute_dtype"]),
    )

    tokenizer = AutoTokenizer.from_pretrained(base_model, trust_remote_code=False)
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token

    model = AutoModelForCausalLM.from_pretrained(
        base_model,
        quantization_config=bnb_config,
        device_map="auto",
        trust_remote_code=False,
    )
    model = prepare_model_for_kbit_training(model)

    peft_config = LoraConfig(
        r=lora_cfg["r"],
        lora_alpha=lora_cfg["lora_alpha"],
        lora_dropout=lora_cfg["lora_dropout"],
        bias=lora_cfg["bias"],
        task_type=lora_cfg["task_type"],
        target_modules=lora_cfg["target_modules"],
    )

    raw_ds = load_dataset("json", data_files=str(ds_path), split="train")
    raw_ds = raw_ds.filter(
        lambda r: r.get("human_reviewed") is True
        and r.get("approved_for_training") is True
        and (args.module == "all" or r.get("module") == args.module)
    )

    def format_chat(row: dict) -> dict:
        text = tokenizer.apply_chat_template(row["messages"], tokenize=False, add_generation_prompt=False)
        return {"text": text}

    formatted_ds = raw_ds.map(format_chat)

    training_args = TrainingArguments(
        output_dir=str(out_dir / "checkpoints"),
        num_train_epochs=train_cfg["num_train_epochs"],
        per_device_train_batch_size=train_cfg["per_device_train_batch_size"],
        gradient_accumulation_steps=train_cfg["gradient_accumulation_steps"],
        learning_rate=float(train_cfg["learning_rate"]),
        lr_scheduler_type=train_cfg["lr_scheduler_type"],
        warmup_ratio=train_cfg["warmup_ratio"],
        weight_decay=train_cfg["weight_decay"],
        bf16=train_cfg["bf16"],
        gradient_checkpointing=train_cfg["gradient_checkpointing"],
        optim=train_cfg["optim"],
        logging_steps=train_cfg["logging_steps"],
        save_strategy=train_cfg["save_strategy"],
        seed=train_cfg["seed"],
        report_to="none",
    )

    trainer = SFTTrainer(
        model=model,
        args=training_args,
        train_dataset=formatted_ds,
        peft_config=peft_config,
        dataset_text_field="text",
        max_seq_length=train_cfg["max_seq_length"],
        tokenizer=tokenizer,
    )

    trainer.train()
    adapter_dir = out_dir / "adapter"
    trainer.model.save_pretrained(str(adapter_dir))
    tokenizer.save_pretrained(str(adapter_dir))

    manifest = {
        "base_model": base_model,
        "module": args.module,
        "version": args.version,
        "examples_used": len(formatted_ds),
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "adapter_path": str(adapter_dir),
        "approved_for_production": False,
        "note": "Run evaluate_model.py and approve manually before promoting in model_registry.json.",
    }
    (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(manifest, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
