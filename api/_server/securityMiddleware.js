/**
 * CONAN AI — Shared Backend Security Middleware
 *
 * Provides:
 *  1. Deep request sanitization (XSS/script/event-handler/dangerous-URI stripping,
 *     control-char cleanup, and prototype-pollution key blocking) while preserving
 *     legitimate math/science/code/LaTeX syntax and skipping binary/signature fields.
 *  2. Unified 5 requests/minute sliding-window rate limiter for ALL AI generation
 *     endpoints, enforced simultaneously per authenticated user UID AND per client IP.
 */

import { getAdminAuth } from './firebaseAdmin.js';

export const AI_RATE_LIMIT_MAX = 5;
export const AI_RATE_LIMIT_WINDOW_MS = 60_000;

const BLOCKED_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const SKIP_SANITIZE_KEYS = new Set([
  'data',
  'dataurl',
  'imagebase64',
  'audiobase64',
  'pdfbase64',
  'rawdata',
  'signature',
  'razorpay_signature',
  'razorpay_order_id',
  'razorpay_payment_id',
  'entitlementtoken',
  'badgesignature',
  'customizationstatetoken',
  'password',
  'token',
  'idtoken',
]);

const MAX_SANITIZE_DEPTH = 10;
const MAX_ARRAY_ITEMS = 200;

const DANGEROUS_TAG_BLOCK_RE =
  /<\s*(script|iframe|object|embed|applet|style|link|meta|base|form)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi;
const DANGEROUS_SINGLE_TAG_RE =
  /<\s*\/?\s*(script|iframe|object|embed|applet|meta|base|link|form)\b[^>]*>/gi;
const INLINE_EVENT_ATTR_RE =
  /(<\s*[a-zA-Z][^>]*?)\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const DANGEROUS_URI_RE = /\b(?:javascript|vbscript)\s*:/gi;
const DATA_HTML_URI_RE = /\bdata\s*:\s*(?:text\/html|application\/xhtml\+xml|image\/svg\+xml)/gi;
const NULL_AND_CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/**
 * Removes executable markup, dangerous URI schemes, and null/control characters
 * while preserving normal math (<, >, &, ^), LaTeX, and source-code characters.
 */
export function sanitizeStringInput(input, maxLength = 20_000) {
  if (typeof input !== 'string') return '';
  let out = input.replace(NULL_AND_CONTROL_RE, '');
  if (out.length > maxLength) {
    out = out.slice(0, maxLength);
  }
  out = out.replace(DANGEROUS_TAG_BLOCK_RE, ' ');
  out = out.replace(DANGEROUS_SINGLE_TAG_RE, ' ');
  // Repeatedly strip inline event attributes in case of nested patterns
  let prev;
  let guard = 0;
  do {
    prev = out;
    out = out.replace(INLINE_EVENT_ATTR_RE, '$1');
    guard += 1;
  } while (out !== prev && guard < 4);
  out = out.replace(DANGEROUS_URI_RE, '');
  out = out.replace(DATA_HTML_URI_RE, 'data:text/plain');
  return out;
}

/**
 * Strictly escapes plain-text values for safe storage/display when HTML is never expected.
 */
export function escapeHtml(input) {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizePlainText(input, maxLength = 500) {
  return sanitizeStringInput(input, maxLength).replace(/[<>]/g, '').trim();
}

export function sanitizeSafeUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return '';
  } catch {
    return '';
  }
}

export function sanitizeValueDeep(value, depth = 0, keyName = '') {
  if (depth > MAX_SANITIZE_DEPTH || value === null || value === undefined) {
    return value;
  }
  const lowerKey = String(keyName || '').toLowerCase();
  if (typeof value === 'string') {
    if (SKIP_SANITIZE_KEYS.has(lowerKey)) {
      // Still strip null bytes so binary/signature validators see clean strings
      return value.replace(/\u0000/g, '');
    }
    return sanitizeStringInput(value, 50_000);
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    const slice = value.length > MAX_ARRAY_ITEMS ? value.slice(0, MAX_ARRAY_ITEMS) : value;
    return slice.map((item) => sanitizeValueDeep(item, depth + 1, ''));
  }
  if (typeof value === 'object') {
    const cleanObj = {};
    for (const [k, v] of Object.entries(value)) {
      if (BLOCKED_OBJECT_KEYS.has(k)) continue;
      cleanObj[k] = sanitizeValueDeep(v, depth + 1, k);
    }
    return cleanObj;
  }
  return undefined;
}

/**
 * Global Express middleware: sanitizes req.body and req.query against XSS,
 * control-character injection, and prototype pollution before route handlers run.
 */
export function sanitizeIncomingRequest(req, _res, next) {
  try {
    if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
      req.body = sanitizeValueDeep(req.body, 0, '');
    }
    if (req.query && typeof req.query === 'object') {
      const cleanQuery = {};
      for (const [k, v] of Object.entries(req.query)) {
        if (BLOCKED_OBJECT_KEYS.has(k)) continue;
        cleanQuery[k] = sanitizeValueDeep(v, 1, k);
      }
      // Express 5 defines req.query as a getter; update properties safely only if writable
      const desc = Object.getOwnPropertyDescriptor(req, 'query');
      if (!desc || desc.writable || desc.set) {
        req.query = cleanQuery;
      } else {
        for (const k of Object.keys(req.query)) {
          if (BLOCKED_OBJECT_KEYS.has(k)) continue;
          if (typeof req.query[k] === 'string') {
            try {
              req.query[k] = cleanQuery[k];
            } catch {
              // Ignore read-only query object
            }
          }
        }
      }
    }
  } catch {
    // Do not block valid requests if sanitization hits an unexpected getter
  }
  next();
}

export function getNormalizedClientIp(req) {
  const raw = req.ip || req.socket?.remoteAddress || 'unknown';
  return String(raw)
    .replace(/^::ffff:/, '')
    .trim()
    .slice(0, 64) || 'unknown';
}

const aiHitsByKey = new Map();
const MAX_TRACKED_KEYS = 5000;

function pruneRateMap(map, windowMs, nowMs) {
  if (map.size <= MAX_TRACKED_KEYS) return;
  for (const [k, list] of map.entries()) {
    const active = list.filter((ts) => nowMs - ts < windowMs);
    if (active.length === 0) {
      map.delete(k);
    } else if (active.length !== list.length) {
      map.set(k, active);
    }
  }
}

export function getAiRateLimitKeys(req) {
  const keys = [`ip:${getNormalizedClientIp(req)}`];
  const uid = req.authUid || req.authUser?.uid || '';
  if (typeof uid === 'string' && uid.trim()) {
    keys.push(`uid:${uid.trim().slice(0, 128)}`);
  }
  return keys;
}

/**
 * Shared sliding-window rate limiter for ALL AI generation endpoints.
 * Guarantees neither a single user UID nor a single IP address can send
 * more than 5 AI generation requests per minute.
 */
export function createSharedAiRateLimiter({
  maxPerWindow = AI_RATE_LIMIT_MAX,
  windowMs = AI_RATE_LIMIT_WINDOW_MS,
  message = 'Rate limit reached: max 5 AI requests per minute. Please wait a moment and try again.',
} = {}) {
  return function aiRateLimitMiddleware(req, res, next) {
    const now = Date.now();
    const keys = getAiRateLimitKeys(req);

    let maxUsed = 0;
    let oldestActiveTs = now;

    for (const key of keys) {
      const recent = (aiHitsByKey.get(key) || []).filter((ts) => now - ts < windowMs);
      aiHitsByKey.set(key, recent);
      if (recent.length > maxUsed) {
        maxUsed = recent.length;
        oldestActiveTs = recent[0] || now;
      }
      if (recent.length >= maxPerWindow) {
        const retryAfterSec = Math.max(
          1,
          Math.ceil((windowMs - (now - oldestActiveTs)) / 1000),
        );
        res.setHeader('Retry-After', String(retryAfterSec));
        res.setHeader('X-RateLimit-Limit', String(maxPerWindow));
        res.setHeader('X-RateLimit-Remaining', '0');
        res.status(429).json({
          ok: false,
          code: 'AI_RATE_LIMIT_EXCEEDED',
          retryAfterSec,
          error: message,
        });
        return;
      }
    }

    for (const key of keys) {
      const list = aiHitsByKey.get(key) || [];
      list.push(now);
      aiHitsByKey.set(key, list);
    }

    pruneRateMap(aiHitsByKey, windowMs, now);

    const remaining = Math.max(0, maxPerWindow - (maxUsed + 1));
    res.setHeader('X-RateLimit-Limit', String(maxPerWindow));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    next();
  };
}

export const aiGenerationRateLimiter = createSharedAiRateLimiter();

/**
 * Helper to reset AI rate limiter buckets in isolated tests.
 */
export function _resetAiRateLimiterForTests() {
  aiHitsByKey.clear();
}

/**
 * Optional helper for routes that only need req.authUid when a Bearer token is supplied.
 */
export async function attachVerifiedUserIfPresent(req, _res, next) {
  if (req.authUid) {
    next();
    return;
  }
  const authHeader = req.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    next();
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token || token.length > 4096) {
    next();
    return;
  }
  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    if (decoded?.uid) {
      req.authUid = decoded.uid;
      req.authEmail = typeof decoded.email === 'string' ? decoded.email : '';
      req.authEmailVerified = Boolean(decoded.email_verified);
    }
  } catch {
    // Route-level auth middleware decides whether auth is mandatory
  }
  next();
}
