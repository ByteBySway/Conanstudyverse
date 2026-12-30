/**
 * CONAN AI — Persistent LRU + TTL Response Cache for Common Student Queries
 *
 * Caches ONLY non-personal, single-turn, attachment-free academic answers
 * (chapter summaries, popular definitions, NCERT formulas, Learn explanations,
 * and standard chapter quizzes) so repeated queries load instantly at ₹0 API cost.
 *
 * Never caches:
 *  - Private user data, billing, or profile info
 *  - Image/PDF attachment queries
 *  - Multi-turn conversation follow-ups or memory-dependent prompts
 *  - Partial, failed, or empty AI responses
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_MAX_ENTRIES = 500;
const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_PAYLOAD_BYTES = 24_000;
const CACHE_DIR = path.resolve(process.cwd(), 'server', 'data');
const CACHE_FILE = path.join(CACHE_DIR, 'ai_response_cache.json');

const PERSONAL_PROMPT_RE =
  /\b(my |mine|i am|i'm|i have|remember|previous|above|earlier|last message|my name|my score|my account|my plan|hello|hi|hey|thanks|thank you|bye|good morning|good night)\b/i;

function normalizePromptForCache(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[?.!,;:]+$/g, '')
    .trim();
}

export class SharedAiResponseCache {
  constructor({
    maxEntries = DEFAULT_MAX_ENTRIES,
    ttlMs = DEFAULT_TTL_MS,
    persistToDisk = true,
  } = {}) {
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
    this.persistToDisk = persistToDisk;
    this.store = new Map();
    this.hits = 0;
    this.misses = 0;
    this.flushTimer = null;
    this.diskWritable = true;

    if (this.persistToDisk) {
      this._loadFromDisk();
    }
  }

  _loadFromDisk() {
    try {
      if (!fs.existsSync(CACHE_FILE)) return;
      const raw = fs.readFileSync(CACHE_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.entries)) return;
      const now = Date.now();
      for (const item of parsed.entries) {
        if (
          !item ||
          typeof item.key !== 'string' ||
          !item.value ||
          typeof item.createdAtMs !== 'number'
        ) {
          continue;
        }
        if (now - item.createdAtMs > this.ttlMs) continue;
        this.store.set(item.key, {
          value: item.value,
          namespace: String(item.namespace || 'chat'),
          createdAtMs: item.createdAtMs,
          hits: typeof item.hits === 'number' ? item.hits : 0,
        });
        if (this.store.size >= this.maxEntries) break;
      }
    } catch {
      // Non-fatal: run purely in-memory if disk cache cannot be read
    }
  }

  _scheduleFlush() {
    if (!this.persistToDisk || !this.diskWritable || this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this._flushNow();
    }, 2500);
    if (typeof this.flushTimer.unref === 'function') {
      this.flushTimer.unref();
    }
  }

  _flushNow() {
    if (!this.persistToDisk || !this.diskWritable) return;
    try {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
      const entries = [];
      const now = Date.now();
      for (const [key, rec] of this.store.entries()) {
        if (now - rec.createdAtMs > this.ttlMs) continue;
        entries.push({
          key,
          namespace: rec.namespace,
          createdAtMs: rec.createdAtMs,
          hits: rec.hits,
          value: rec.value,
        });
      }
      const tmpPath = `${CACHE_FILE}.${process.pid}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify({ updatedAt: now, entries }), 'utf8');
      fs.renameSync(tmpPath, CACHE_FILE);
    } catch {
      // Read-only filesystem (e.g., serverless Vercel): stay safely in memory
      this.diskWritable = false;
    }
  }

  isEligibleChatQuery({ prompt, hasAttachment, needsWebSearch, turnsCount }) {
    if (hasAttachment || needsWebSearch || turnsCount !== 1) return false;
    const trimmed = String(prompt || '').trim();
    if (trimmed.length < 10 || trimmed.length > 500) return false;
    if (PERSONAL_PROMPT_RE.test(trimmed)) return false;
    return true;
  }

  isEligibleLearnQuery({
    hasImage,
    historyLength,
    action,
    extractedText,
    studentQuestion,
  }) {
    if (hasImage || historyLength > 0) return false;
    if (action !== 'teach_selection' && action !== 'ask_question' && action !== 'give_example') {
      return false;
    }
    const combined = `${String(extractedText || '').trim()} ${String(studentQuestion || '').trim()}`.trim();
    if (combined.length < 10 || combined.length > 2000) return false;
    if (PERSONAL_PROMPT_RE.test(String(studentQuestion || ''))) return false;
    return true;
  }

  isEligibleQuizQuery({ customFocus, avoidTitles, mode }) {
    if (mode === 'admin_draft') return false;
    if (String(customFocus || '').trim().length > 0) return false;
    if (Array.isArray(avoidTitles) && avoidTitles.length > 0) return false;
    return true;
  }

  buildKey(namespace, parts) {
    const serialized = Object.keys(parts)
      .sort()
      .map((k) => {
        const val = parts[k];
        if (k === 'prompt' || k === 'studentQuestion' || k === 'extractedText') {
          return `${k}=${normalizePromptForCache(val)}`;
        }
        return `${k}=${String(val ?? '').trim().toLowerCase()}`;
      })
      .join('|');
    return crypto
      .createHash('sha256')
      .update(`${namespace}::${serialized}`)
      .digest('hex');
  }

  get(key) {
    const rec = this.store.get(key);
    if (!rec) {
      this.misses += 1;
      return null;
    }
    if (Date.now() - rec.createdAtMs > this.ttlMs) {
      this.store.delete(key);
      this.misses += 1;
      return null;
    }
    // Promote to most-recently-used position
    this.store.delete(key);
    rec.hits += 1;
    this.store.set(key, rec);
    this.hits += 1;
    return rec.value;
  }

  set(key, value, namespace = 'chat') {
    if (!key || !value) return false;
    try {
      const encoded = JSON.stringify(value);
      if (encoded.length < 24 || encoded.length > MAX_PAYLOAD_BYTES) {
        return false;
      }
    } catch {
      return false;
    }
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey) this.store.delete(oldestKey);
    }
    this.store.set(key, {
      value,
      namespace,
      createdAtMs: Date.now(),
      hits: 0,
    });
    this._scheduleFlush();
    return true;
  }

  getStats() {
    return {
      entries: this.store.size,
      maxEntries: this.maxEntries,
      ttlHours: Math.round(this.ttlMs / 3_600_000),
      hits: this.hits,
      misses: this.misses,
      diskBacked: this.persistToDisk && this.diskWritable,
    };
  }
}

export const sharedAiResponseCache = new SharedAiResponseCache();
