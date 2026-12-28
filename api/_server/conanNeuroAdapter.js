/**
 * CONAN AI — Independent Model Provider Adapter (CONAN NEURO)
 *
 * Speaks standard OpenAI-compatible `/v1/chat/completions` SSE so any
 * self-hosted or cloud open-weight inference engine works out of the box:
 *   - vLLM (`vllm serve Qwen/Qwen3-8B ...`)
 *   - SGLang
 *   - llama.cpp (`llama-server -m ...`)
 *   - Ollama (`http://localhost:11434`)
 *
 * Honest provenance invariant:
 * - Never disguises Gemini output as CONAN NEURO.
 * - Reports exact provider, modelId, modelVersion, and latency.
 */

import crypto from 'node:crypto';
import { estimateTokens } from './contextOptimizer.js';

const DEFAULT_OVERALL_TIMEOUT_MS = 45_000;
const DEFAULT_IDLE_TIMEOUT_MS = 18_000;
const HEALTH_TIMEOUT_MS = 4_000;

function isBlockedMetadataHost(hostname) {
  const host = String(hostname || '').toLowerCase();
  return (
    host === '169.254.169.254' ||
    host === 'metadata.google.internal' ||
    host === 'metadata.goog' ||
    host.endsWith('.internal')
  );
}

function normalizeBaseUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    if (isBlockedMetadataHost(parsed.hostname)) {
      return '';
    }
    // Strip trailing /v1 so we can consistently append /v1/chat/completions or /v1/models
    return trimmed.replace(/\/v1$/i, '');
  } catch {
    return '';
  }
}

export function getConanNeuroConfig() {
  const rawProvider = String(process.env.CONAN_PRIMARY_PROVIDER || 'gemini')
    .trim()
    .toLowerCase();
  const primaryProvider = rawProvider === 'conan-neuro' || rawProvider === 'conan'
    ? 'conan-neuro'
    : 'gemini';

  const baseUrl = normalizeBaseUrl(process.env.CONAN_INFERENCE_BASE_URL || '');
  const apiKey = String(process.env.CONAN_INFERENCE_API_KEY || '').trim();
  const activeModelId = String(process.env.CONAN_ACTIVE_MODEL_ID || 'conan-qwen3-8b')
    .trim()
    .slice(0, 128);
  const modelVersion = String(process.env.CONAN_MODEL_VERSION || 'base-untrained')
    .trim()
    .slice(0, 64);

  const rawPercent = Number(process.env.CONAN_TRAFFIC_PERCENT);
  const trafficPercent = Number.isFinite(rawPercent)
    ? Math.max(0, Math.min(100, Math.round(rawPercent)))
    : primaryProvider === 'conan-neuro'
      ? 100
      : 0;

  const rawFallback = String(process.env.CONAN_ALLOW_GEMINI_FALLBACK || 'true')
    .trim()
    .toLowerCase();
  const allowGeminiFallback = rawFallback !== 'false' && rawFallback !== '0';

  const rawTimeout = Number(process.env.CONAN_INFERENCE_TIMEOUT_MS);
  const timeoutMs = Number.isFinite(rawTimeout) && rawTimeout >= 5_000 && rawTimeout <= 120_000
    ? Math.round(rawTimeout)
    : DEFAULT_OVERALL_TIMEOUT_MS;

  return {
    primaryProvider,
    baseUrl,
    apiKey,
    configured: Boolean(baseUrl),
    activeModelId,
    modelVersion,
    trafficPercent,
    allowGeminiFallback,
    timeoutMs,
  };
}

/**
 * Safe public snapshot for status endpoints (NEVER includes baseUrl or apiKey).
 */
export function getPublicConanNeuroStatus() {
  const cfg = getConanNeuroConfig();
  return {
    primaryProvider: cfg.primaryProvider,
    endpointConfigured: cfg.configured,
    activeModelId: cfg.activeModelId,
    modelVersion: cfg.modelVersion,
    trafficPercent: cfg.trafficPercent,
    allowGeminiFallback: cfg.allowGeminiFallback,
    protocol: 'openai-compatible-sse',
    supportedRuntimes: ['vllm', 'sglang', 'llama.cpp', 'ollama'],
  };
}

/**
 * Deterministic rollout bucketing for progressive traffic shifts (e.g. 10% -> 50% -> 100%).
 */
export function shouldRouteToConanNeuro(requestKey, hasImageAttachment = false) {
  const cfg = getConanNeuroConfig();
  if (!cfg.configured) return false;
  if (cfg.primaryProvider !== 'conan-neuro' && cfg.trafficPercent <= 0) return false;
  if (cfg.trafficPercent <= 0) return false;
  // Text-only open-weight models cannot process raw image bytes directly without a VLM
  const supportsVision = String(process.env.CONAN_INFERENCE_SUPPORTS_VISION || 'false')
    .trim()
    .toLowerCase() === 'true';
  if (hasImageAttachment && !supportsVision) return false;
  if (cfg.trafficPercent >= 100) return true;

  const digest = crypto.createHash('sha256').update(String(requestKey || '')).digest();
  const bucket = digest.readUInt16BE(0) % 100;
  return bucket < cfg.trafficPercent;
}

/**
 * Converts Gemini `contents` + `systemInstruction` into OpenAI chat `messages[]`.
 */
export function convertGeminiContentsToOpenAiMessages(systemInstruction, contents) {
  const messages = [];
  const sys = String(systemInstruction || '').trim();
  if (sys) {
    messages.push({ role: 'system', content: sys });
  }

  const supportsVision = String(process.env.CONAN_INFERENCE_SUPPORTS_VISION || 'false')
    .trim()
    .toLowerCase() === 'true';

  if (Array.isArray(contents)) {
    for (const item of contents) {
      if (!item || typeof item !== 'object') continue;
      const role = item.role === 'model' || item.role === 'assistant' ? 'assistant' : 'user';
      const parts = Array.isArray(item.parts) ? item.parts : [];

      if (supportsVision && parts.some((p) => p?.inlineData?.data)) {
        const multiContent = [];
        for (const p of parts) {
          if (typeof p?.text === 'string' && p.text) {
            multiContent.push({ type: 'text', text: p.text });
          } else if (p?.inlineData?.data && p?.inlineData?.mimeType) {
            multiContent.push({
              type: 'image_url',
              image_url: {
                url: `data:${p.inlineData.mimeType};base64,${p.inlineData.data}`,
              },
            });
          }
        }
        if (multiContent.length > 0) {
          messages.push({ role, content: multiContent });
        }
        continue;
      }

      const textChunks = [];
      for (const p of parts) {
        if (typeof p?.text === 'string' && p.text) {
          textChunks.push(p.text);
        }
      }
      const joined = textChunks.join('\n').trim();
      if (joined) {
        messages.push({ role, content: joined });
      }
    }
  }

  return messages;
}

export class ConanNeuroProviderAdapter {
  constructor() {
    this.providerName = 'conan-neuro';
  }

  isAvailable() {
    return getConanNeuroConfig().configured;
  }

  async generateStream(params) {
    const cfg = getConanNeuroConfig();
    if (!cfg.configured) {
      throw new Error('CONAN NEURO inference endpoint is not configured.');
    }

    const startMs = Date.now();
    const attemptAbort = new AbortController();
    let timeoutReason = null;

    const onExternalAbort = () => {
      timeoutReason = 'client_abort';
      attemptAbort.abort();
    };
    if (params.externalSignal) {
      if (params.externalSignal.aborted) {
        throw new Error('Request cancelled by user.');
      }
      params.externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }

    const overallTimer = setTimeout(() => {
      timeoutReason = 'overall_timeout';
      attemptAbort.abort();
    }, cfg.timeoutMs);

    let idleTimer = null;
    const resetIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        timeoutReason = 'idle_timeout';
        attemptAbort.abort();
      }, DEFAULT_IDLE_TIMEOUT_MS);
    };
    resetIdleTimer();

    const messages = convertGeminiContentsToOpenAiMessages(
      params.systemInstruction,
      params.contents,
    );

    const headers = {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    };
    if (cfg.apiKey) {
      headers.Authorization = `Bearer ${cfg.apiKey}`;
    }

    const maxTokens = params.maxOutputTokens || 2048;
    const requestBody = {
      model: cfg.activeModelId,
      messages,
      stream: true,
      stream_options: { include_usage: true },
      max_tokens: maxTokens,
      temperature: params.temperature ?? 0.6,
    };

    let fullText = '';
    let finishReason = 'STOP';
    let promptTokens = 0;
    let candidatesTokens = 0;

    try {
      const response = await fetch(`${cfg.baseUrl}/v1/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify(requestBody),
        signal: attemptAbort.signal,
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        throw new Error(
          `CONAN NEURO HTTP ${response.status}: ${errBody.slice(0, 220)}`,
        );
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('CONAN NEURO streaming response body unavailable.');
      }

      const decoder = new TextDecoder();
      let sseBuffer = '';

      const processLine = (rawLine) => {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) return;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') return;

        let parsed;
        try {
          parsed = JSON.parse(payload);
        } catch {
          return;
        }

        if (parsed.usage && typeof parsed.usage === 'object') {
          if (typeof parsed.usage.prompt_tokens === 'number') {
            promptTokens = parsed.usage.prompt_tokens;
          }
          if (typeof parsed.usage.completion_tokens === 'number') {
            candidatesTokens = parsed.usage.completion_tokens;
          }
        }

        const choice = parsed.choices?.[0];
        if (!choice) return;
        if (choice.finish_reason) {
          finishReason = String(choice.finish_reason).toUpperCase();
        }
        const delta = choice.delta?.content;
        if (typeof delta === 'string' && delta.length > 0) {
          fullText += delta;
          params.onDelta(delta);
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        resetIdleTimer();
        if (done || attemptAbort.signal.aborted) {
          sseBuffer += decoder.decode();
          if (sseBuffer.trim()) {
            for (const l of sseBuffer.split('\n')) processLine(l);
          }
          break;
        }
        sseBuffer += decoder.decode(value, { stream: true });
        const lines = sseBuffer.split('\n');
        sseBuffer = lines.pop() || '';
        for (const l of lines) processLine(l);
      }

      if (timeoutReason === 'overall_timeout' || timeoutReason === 'idle_timeout') {
        if (fullText.length === 0) {
          throw new Error('CONAN NEURO timed out before producing a response.');
        }
        finishReason = 'TIMEOUT_PARTIAL';
      }

      if (fullText.length === 0) {
        throw new Error('CONAN NEURO returned an empty response.');
      }

      if (promptTokens === 0) {
        promptTokens = estimateTokens(JSON.stringify(messages));
      }
      if (candidatesTokens === 0) {
        candidatesTokens = estimateTokens(fullText);
      }

      console.log(
        `[CONAN NEURO] model=${cfg.activeModelId} version=${cfg.modelVersion} finish=${finishReason} tokens=${promptTokens}+${candidatesTokens} (${Date.now() - startMs}ms)`,
      );

      return {
        fullText,
        providerUsed: 'conan-neuro',
        modelUsed: cfg.activeModelId,
        modelVersion: cfg.modelVersion,
        thinkingTierUsed: params.thinkingTier || 'BALANCED',
        finishReason,
        promptTokens,
        cachedInputTokens: 0,
        candidatesTokens,
        thoughtsTokens: 0,
        sources: [],
        searchFallback: false,
      };
    } finally {
      clearTimeout(overallTimer);
      if (idleTimer) clearTimeout(idleTimer);
      if (params.externalSignal) {
        params.externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  }
}

export async function probeConanNeuroHealth() {
  const cfg = getConanNeuroConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      reachable: false,
      error: 'CONAN_INFERENCE_BASE_URL is not configured.',
      ...getPublicConanNeuroStatus(),
    };
  }

  const startMs = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);

  try {
    const headers = {};
    if (cfg.apiKey) {
      headers.Authorization = `Bearer ${cfg.apiKey}`;
    }
    const res = await fetch(`${cfg.baseUrl}/v1/models`, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    const latencyMs = Date.now() - startMs;
    if (!res.ok) {
      return {
        ok: false,
        reachable: false,
        status: res.status,
        latencyMs,
        error: `Inference endpoint responded with HTTP ${res.status}.`,
        ...getPublicConanNeuroStatus(),
      };
    }
    const data = await res.json().catch(() => ({}));
    const models = Array.isArray(data?.data)
      ? data.data.map((m) => String(m?.id || '')).filter(Boolean).slice(0, 20)
      : [];
    return {
      ok: true,
      reachable: true,
      latencyMs,
      loadedModels: models,
      ...getPublicConanNeuroStatus(),
    };
  } catch (err) {
    return {
      ok: false,
      reachable: false,
      latencyMs: Date.now() - startMs,
      error: err instanceof Error ? err.message : 'Unable to reach CONAN NEURO endpoint.',
      ...getPublicConanNeuroStatus(),
    };
  } finally {
    clearTimeout(timer);
  }
}
