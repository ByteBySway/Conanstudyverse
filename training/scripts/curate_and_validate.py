#!/usr/bin/env python3
"""
CONAN NEURO — Dataset Curation, PII Scrubbing & Quality Gate (stdlib only).

Safety invariants:
- Rejects unverified records (human_reviewed must be true AND approved_for_training must be true).
- Rejects synthetic records unless verifier_passed is explicitly true.
- Scrubs emails, phone numbers, and likely API keys/tokens before writing output.
- Deduplicates normalized user+assistant pairs.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
from collections import Counter
from pathlib import Path

ALLOWED_MODULES = {
    "reasoning",
    "memory",
    "creative",
    "motion_json",
    "coding",
    "tutoring",
    "hinglish",
    "multimodal_prep",
}
ALLOWED_LANGUAGES = {"english", "hindi", "hinglish"}
ALLOWED_SOURCES = {"human_authored", "ncert_curated", "verified_synthetic", "opted_in_feedback"}
ALLOWED_ROLES = {"system", "user", "assistant"}

EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
PHONE_RE = re.compile(r"(?<!\d)(?:\+?91[-\s]?)?[6-9]\d{9}(?!\d)")
SECRET_RE = re.compile(r"\b(?:AIza[0-9A-Za-z\-_]{20,}|sk-[0-9A-Za-z]{20,}|ghp_[0-9A-Za-z]{20,})\b")


def scrub_pii(text: str) -> tuple[str, int]:
    count = 0
    for pattern, token in (
        (EMAIL_RE, "[REDACTED_EMAIL]"),
        (PHONE_RE, "[REDACTED_PHONE]"),
        (SECRET_RE, "[REDACTED_SECRET]"),
    ):
        text, n = pattern.subn(token, text)
        count += n
    return text, count


def normalize_for_dedup(messages: list[dict]) -> str:
    joined = "\n".join(f"{m['role']}:{m['content']}" for m in messages if m["role"] in {"user", "assistant"})
    collapsed = re.sub(r"\s+", " ", joined.strip().lower())
    return hashlib.sha256(collapsed.encode("utf-8")).hexdigest()


def validate_record(record: object) -> tuple[bool, str]:
    if not isinstance(record, dict):
        return False, "not_an_object"
    for field in ("id", "module", "language", "messages", "source", "human_reviewed", "approved_for_training"):
        if field not in record:
            return False, f"missing_{field}"
    if not isinstance(record["id"], str) or len(record["id"].strip()) < 3:
        return False, "invalid_id"
    if record["module"] not in ALLOWED_MODULES:
        return False, "invalid_module"
    if record["language"] not in ALLOWED_LANGUAGES:
        return False, "invalid_language"
    if record["source"] not in ALLOWED_SOURCES:
        return False, "invalid_source"
    if record["human_reviewed"] is not True or record["approved_for_training"] is not True:
        return False, "unverified_feedback_blocked"
    if record["source"] == "verified_synthetic" and record.get("verifier_passed") is not True:
        return False, "synthetic_missing_verifier"
    messages = record["messages"]
    if not isinstance(messages, list) or len(messages) < 2:
        return False, "invalid_messages"
    has_user = False
    has_assistant = False
    for msg in messages:
        if not isinstance(msg, dict):
            return False, "invalid_message_item"
        role = msg.get("role")
        content = msg.get("content")
        if role not in ALLOWED_ROLES or not isinstance(content, str) or not content.strip():
            return False, "invalid_message_fields"
        if role == "user":
            has_user = True
        if role == "assistant":
            has_assistant = True
    if not (has_user and has_assistant):
        return False, "missing_user_or_assistant"
    return True, "ok"


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate, scrub PII, and deduplicate CONAN NEURO JSONL datasets.")
    parser.add_argument("--input", required=True, help="Input raw JSONL file")
    parser.add_argument("--output", required=True, help="Output curated JSONL file")
    parser.add_argument("--report", required=False, help="Optional JSON report path")
    args = parser.parse_args()

    in_path = Path(args.input)
    out_path = Path(args.output)
    if not in_path.is_file():
        raise SystemExit(f"Input file not found: {in_path}")

    seen_hashes: set[str] = set()
    kept_records: list[dict] = []
    reject_reasons: Counter[str] = Counter()
    modules: Counter[str] = Counter()
    languages: Counter[str] = Counter()
    pii_redactions = 0
    total_lines = 0

    with in_path.open("r", encoding="utf-8") as fh:
        for line in fh:
            raw = line.strip()
            if not raw:
                continue
            total_lines += 1
            try:
                rec = json.loads(raw)
            except json.JSONDecodeError:
                reject_reasons["json_parse_error"] += 1
                continue

            ok, reason = validate_record(rec)
            if not ok:
                reject_reasons[reason] += 1
                continue

            cleaned_messages = []
            for m in rec["messages"]:
                clean_text, n = scrub_pii(m["content"])
                pii_redactions += n
                cleaned_messages.append({"role": m["role"], "content": clean_text.strip()})

            dedup_key = normalize_for_dedup(cleaned_messages)
            if dedup_key in seen_hashes:
                reject_reasons["duplicate"] += 1
                continue
            seen_hashes.add(dedup_key)

            rec["messages"] = cleaned_messages
            kept_records.append(rec)
            modules[rec["module"]] += 1
            languages[rec["language"]] += 1

    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("w", encoding="utf-8") as out_fh:
        for rec in kept_records:
            out_fh.write(json.dumps(rec, ensure_ascii=False) + "\n")

    report = {
        "input": str(in_path),
        "output": str(out_path),
        "total_lines": total_lines,
        "kept": len(kept_records),
        "rejected": total_lines - len(kept_records),
        "pii_redactions": pii_redactions,
        "reject_reasons": dict(reject_reasons),
        "by_module": dict(modules),
        "by_language": dict(languages),
    }

    if args.report:
        report_path = Path(args.report)
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(json.dumps(report, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
