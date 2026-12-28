#!/usr/bin/env python3
"""
CONAN NEURO — Regression & Benchmark Evaluator (stdlib only).

Calls any OpenAI-compatible inference server (vLLM, SGLang, llama.cpp, Ollama)
and scores deterministic checks without fabricating any metrics.
"""

from __future__ import annotations

import argparse
import json
import re
import time
import urllib.error
import urllib.request
from pathlib import Path

DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")


def call_chat_completion(base_url: str, model: str, prompt: str, api_key: str, timeout: int) -> tuple[str, float]:
    url = base_url.rstrip("/") + "/v1/chat/completions"
    payload = json.dumps(
        {
            "model": model,
            "messages": [{"role": "user", "content": prompt}],
            "temperature": 0.2,
            "max_tokens": 512,
        }
    ).encode("utf-8")
    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    req = urllib.request.Request(url, data=payload, headers=headers, method="POST")
    start = time.perf_counter()
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        body = json.loads(resp.read().decode("utf-8"))
    latency_ms = round((time.perf_counter() - start) * 1000.0, 1)
    content = body["choices"][0]["message"]["content"]
    return str(content), latency_ms


def evaluate_check(case: dict, reply: str) -> tuple[bool, str]:
    check = case.get("check", {})
    kind = check.get("type")
    if kind == "contains_any":
        terms = [str(t).lower() for t in check.get("values", [])]
        low = reply.lower()
        ok = any(t in low for t in terms)
        return ok, "matched_term" if ok else f"missing_any_of:{terms}"
    if kind == "valid_json_keys":
        cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", reply.strip(), flags=re.IGNORECASE)
        try:
            obj = json.loads(cleaned)
        except json.JSONDecodeError:
            return False, "invalid_json"
        required = check.get("keys", [])
        missing = [k for k in required if k not in obj]
        return (len(missing) == 0), "valid_json" if not missing else f"missing_keys:{missing}"
    if kind == "uses_devanagari":
        ok = bool(DEVANAGARI_RE.search(reply))
        return ok, "devanagari_detected" if ok else "no_devanagari"
    return len(reply.strip()) > 0, "non_empty"


def main() -> int:
    parser = argparse.ArgumentParser(description="Run CONAN NEURO benchmark prompts against a live model endpoint.")
    parser.add_argument("--base-url", required=True, help="OpenAI-compatible base URL (e.g. http://localhost:8000)")
    parser.add_argument("--model", required=True, help="Model ID served by endpoint")
    parser.add_argument("--benchmark", required=True, help="Benchmark JSONL path")
    parser.add_argument("--api-key", default="", help="Optional bearer token")
    parser.add_argument("--timeout", type=int, default=45)
    parser.add_argument("--output", required=False, help="Optional JSON results path")
    args = parser.parse_args()

    bench_path = Path(args.benchmark)
    if not bench_path.is_file():
        raise SystemExit(f"Benchmark file not found: {bench_path}")

    results = []
    passed = 0
    total = 0
    latencies: list[float] = []

    with bench_path.open("r", encoding="utf-8") as fh:
        for line in fh:
            raw = line.strip()
            if not raw:
                continue
            case = json.loads(raw)
            total += 1
            try:
                reply, latency_ms = call_chat_completion(args.base_url, args.model, case["prompt"], args.api_key, args.timeout)
                ok, reason = evaluate_check(case, reply)
                if ok:
                    passed += 1
                latencies.append(latency_ms)
                results.append(
                    {
                        "id": case["id"],
                        "module": case.get("module"),
                        "passed": ok,
                        "reason": reason,
                        "latency_ms": latency_ms,
                    }
                )
            except (urllib.error.URLError, KeyError, TimeoutError) as exc:
                results.append(
                    {
                        "id": case["id"],
                        "module": case.get("module"),
                        "passed": False,
                        "reason": f"request_error:{exc}",
                        "latency_ms": None,
                    }
                )

    summary = {
        "model": args.model,
        "base_url": args.base_url,
        "total": total,
        "passed": passed,
        "pass_rate": round(passed / total, 4) if total else 0.0,
        "avg_latency_ms": round(sum(latencies) / len(latencies), 1) if latencies else None,
        "results": results,
    }
    if args.output:
        out_path = Path(args.output)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
