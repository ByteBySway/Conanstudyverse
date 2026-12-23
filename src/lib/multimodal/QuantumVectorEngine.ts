/**
 * QuantumVectorEngine — High-Performance Real-Time Frame & Intent Vector Accelerator
 * Inspired by Freefall's split-core architecture (walidboulanouar/freefall).
 *
 * Designed for zero-GC hot paths in live multimodal streaming:
 * - L2-normalized 64-D spatial-frequency frame embeddings (luminance, Gx/Gy gradients,
 *   histogram, quadrant energy peaks, and local contrast/variance)
 * - Branch-minimal 64-bit perceptual difference hash (dHash) using dual Uint32 words
 *   for ~10ns Hamming pre-filtering
 * - Shannon entropy + blank/fade-frame suppression to avoid wasting bandwidth & tokens
 * - Fixed-capacity contiguous Float32Array ring-buffer semantic cache for tab-revisit
 *   and duplicate-burst detection
 * - Adaptive interval & resolution recommendations based on live visual density/motion
 * - Local 64-D character-trigram + token vector matcher for typo-resilient voice intents
 */

import type { NeuroPerformanceProfile } from './RealtimeVoiceEngine';

export const VECTOR_DIM = 64;
export const SIG_GRID_SIZE = 16;
export const SIG_PIXEL_COUNT = SIG_GRID_SIZE * SIG_GRID_SIZE; // 256

export type ScreenQuadrant =
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'full'
  | 'none';

export interface QuantumFrameVector {
  /** L2-normalized 64-D feature vector (view or copy) */
  vector: Float32Array;
  /** Compact 64-bit perceptual dHash split across two 32-bit unsigned ints */
  hashHi: number;
  hashLo: number;
  /** Stable compact hex key suitable for wire deduplication */
  hashKey: string;
  /** Edge/gradient density in [0..1] (high for code, equations, PDFs, tables) */
  edgeDensity: number;
  /** Normalized Shannon luminance entropy in [0..1] */
  entropyScore: number;
  /** Normalized luminance variance in [0..1] */
  contrastScore: number;
}

export interface QuantumFrameAnalysis {
  shouldEmit: boolean;
  reason: 'initial' | 'novel' | 'quadrant_spike' | 'forced' | 'heartbeat' | 'blank_skipped' | 'cache_duplicate' | 'low_novelty';
  noveltyScore: number;
  cosineSimilarity: number;
  hammingDistance: number;
  edgeDensity: number;
  entropyScore: number;
  contrastScore: number;
  isBlankOrLowInfo: boolean;
  activeQuadrant: ScreenQuadrant;
  cacheHit: boolean;
  cacheMatchAgeMs: number | null;
  hashKey: string;
  recommendedMaxWidth: number;
  recommendedQuality: number;
  recommendedNextIntervalMs: number;
  computeTimeUs: number;
}

export interface QuantumVectorTelemetry {
  framesEvaluated: number;
  framesEmitted: number;
  framesSkipped: number;
  blankFramesFiltered: number;
  cacheHits: number;
  skipRatio: number;
  avgComputeUs: number;
  lastComputeUs: number;
  adaptiveIntervalMs: number;
  lastActiveQuadrant: ScreenQuadrant;
  ringSize: number;
  ringCapacity: number;
}

export interface QuantumInferenceCacheEntry<T = unknown> {
  queryVector: Float32Array;
  frameVector: Float32Array;
  value: T;
  ts: number;
}

interface ProfileCadence {
  baseIntervalMs: number;
  fastIntervalMs: number;
  idleMaxIntervalMs: number;
  bgMaxWidth: number;
  bgQuality: number;
  denseMaxWidth: number;
  denseQuality: number;
  forcedMaxWidth: number;
  forcedQuality: number;
  noveltyThreshold: number;
}

const QUANTUM_PROFILES: Record<NeuroPerformanceProfile, ProfileCadence> = {
  turbo: {
    baseIntervalMs: 780,
    fastIntervalMs: 420,
    idleMaxIntervalMs: 1850,
    bgMaxWidth: 768,
    bgQuality: 0.58,
    denseMaxWidth: 1024,
    denseQuality: 0.7,
    forcedMaxWidth: 1280,
    forcedQuality: 0.76,
    noveltyThreshold: 0.032,
  },
  balanced: {
    baseIntervalMs: 950,
    fastIntervalMs: 560,
    idleMaxIntervalMs: 2100,
    bgMaxWidth: 896,
    bgQuality: 0.66,
    denseMaxWidth: 1152,
    denseQuality: 0.74,
    forcedMaxWidth: 1280,
    forcedQuality: 0.78,
    noveltyThreshold: 0.028,
  },
  detail: {
    baseIntervalMs: 1050,
    fastIntervalMs: 650,
    idleMaxIntervalMs: 2200,
    bgMaxWidth: 1280,
    bgQuality: 0.8,
    denseMaxWidth: 1360,
    denseQuality: 0.83,
    forcedMaxWidth: 1440,
    forcedQuality: 0.85,
    noveltyThreshold: 0.022,
  },
};

function nowUs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now() * 1000;
  }
  return Date.now() * 1000;
}

/** Fast 32-bit Hamming weight (SWAR popcount, zero lookup tables) */
export function popcount32(x: number): number {
  let v = x >>> 0;
  v -= (v >>> 1) & 0x55555555;
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

export function hammingDistance64(aHi: number, aLo: number, bHi: number, bLo: number): number {
  return popcount32((aHi ^ bHi) >>> 0) + popcount32((aLo ^ bLo) >>> 0);
}

/** Unrolled-friendly cosine similarity for equal-length L2-normalized Float32Arrays */
export function cosineDot(a: Float32Array, b: Float32Array, bOffset = 0): number {
  let dot = 0;
  const len = a.length;
  let i = 0;
  for (; i + 3 < len; i += 4) {
    dot +=
      a[i] * b[bOffset + i] +
      a[i + 1] * b[bOffset + i + 1] +
      a[i + 2] * b[bOffset + i + 2] +
      a[i + 3] * b[bOffset + i + 3];
  }
  for (; i < len; i += 1) {
    dot += a[i] * b[bOffset + i];
  }
  return Math.max(-1, Math.min(1, dot));
}

function l2Normalize(vec: Float32Array): Float32Array {
  let normSq = 0;
  for (let i = 0; i < vec.length; i += 1) {
    normSq += vec[i] * vec[i];
  }
  if (normSq <= 1e-12) {
    return vec;
  }
  const inv = 1 / Math.sqrt(normSq);
  for (let i = 0; i < vec.length; i += 1) {
    vec[i] *= inv;
  }
  return vec;
}

function toHex8(n: number): string {
  return (n >>> 0).toString(16).padStart(8, '0');
}

/**
 * Pure FNV-1a 32-bit string hash helper for deterministic local text embeddings.
 */
function fnv1a(str: string, start: number, end: number): number {
  let h = 0x811c9dc5;
  for (let i = start; i < end; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Produces a deterministic, L2-normalized 64-D embedding of a short text utterance
 * using normalized tokens + character trigrams (supports English, Hindi & Hinglish typos).
 */
export function embedTextQuery(text: string, out?: Float32Array): Float32Array {
  const vec = out ?? new Float32Array(VECTOR_DIM);
  vec.fill(0);

  const normalized = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) return vec;

  const tokens = normalized.split(' ');
  for (let t = 0; t < tokens.length; t += 1) {
    const tok = tokens[t];
    if (!tok) continue;
    // Word-level feature (stronger weight)
    const wh = fnv1a(tok, 0, tok.length);
    const wSign = wh & 1 ? 1 : -1;
    vec[wh % VECTOR_DIM] += 1.75 * wSign;
    vec[(wh >>> 8) % VECTOR_DIM] += 0.9 * (wh & 2 ? 1 : -1);

    // Character trigram features for typo tolerance ("expln", "hilight", "samjao")
    if (tok.length >= 3) {
      for (let i = 0; i <= tok.length - 3; i += 1) {
        const th = fnv1a(tok, i, i + 3);
        vec[th % VECTOR_DIM] += 0.9 * (th & 1 ? 1 : -1);
      }
    }
  }
  return l2Normalize(vec);
}

/**
 * Computes a 64-D L2-normalized spatial-frequency vector + 64-bit dHash
 * from a 16×16 8-bit grayscale luminance grid (256 bytes).
 */
export function computeFrameVector(
  gray256: Uint8Array,
  targetVec?: Float32Array,
  histScratch?: Uint16Array,
): QuantumFrameVector {
  const vec = targetVec ?? new Float32Array(VECTOR_DIM);
  vec.fill(0);
  const hist = histScratch ?? new Uint16Array(8);
  hist.fill(0);

  if (gray256.length !== SIG_PIXEL_COUNT) {
    return {
      vector: vec,
      hashHi: 0,
      hashLo: 0,
      hashKey: '0000000000000000',
      edgeDensity: 0,
      entropyScore: 0,
      contrastScore: 0,
    };
  }

  let totalLum = 0;
  let totalEdge = 0;
  const quadSum = [0, 0, 0, 0];
  const quadSq = [0, 0, 0, 0];
  const quadEdge = [0, 0, 0, 0];

  for (let y = 0; y < 16; y += 1) {
    const row = y * 16;
    const cellY = y >> 2; // 0..3
    const qy = y < 8 ? 0 : 2;
    for (let x = 0; x < 16; x += 1) {
      const idx = row + x;
      const lum = gray256[idx];
      const cellX = x >> 2; // 0..3
      const cellIdx = cellY * 4 + cellX;
      const qIdx = qy + (x < 8 ? 0 : 1);

      totalLum += lum;
      hist[lum >> 5] += 1;

      const lumNorm = lum / 255;
      // 0..15: 4x4 pooled luminance
      vec[cellIdx] += lumNorm * 0.0625; // / 16 pixels per cell

      const right = x < 15 ? gray256[idx + 1] : lum;
      const down = y < 15 ? gray256[idx + 16] : lum;
      const gx = Math.abs(right - lum) / 255;
      const gy = Math.abs(down - lum) / 255;
      const edgeMag = (gx + gy) * 0.5;

      // 16..31: 4x4 horizontal gradient energy
      vec[16 + cellIdx] += gx * 0.125;
      // 32..47: 4x4 vertical gradient energy
      vec[32 + cellIdx] += gy * 0.125;

      totalEdge += edgeMag;
      quadSum[qIdx] += lumNorm;
      quadSq[qIdx] += lumNorm * lumNorm;
      quadEdge[qIdx] += edgeMag;
    }
  }

  // 48..55: 8-bin luminance histogram + Shannon entropy
  let entropy = 0;
  for (let b = 0; b < 8; b += 1) {
    const p = hist[b] / SIG_PIXEL_COUNT;
    vec[48 + b] = p * 1.4;
    if (p > 0) {
      entropy -= p * Math.log2(p);
    }
  }
  const entropyScore = Math.max(0, Math.min(1, entropy / 3)); // log2(8) = 3

  // 56..59: 4-quadrant localized edge peak, 60..63: 4-quadrant contrast (std dev)
  let totalContrast = 0;
  for (let q = 0; q < 4; q += 1) {
    const mean = quadSum[q] / 64;
    const variance = Math.max(0, quadSq[q] / 64 - mean * mean);
    const std = Math.sqrt(variance);
    vec[56 + q] = (quadEdge[q] / 64) * 2.2;
    vec[60 + q] = std * 1.8;
    totalContrast += std;
  }

  // Slight zero-centering on luminance block keeps cosine sensitive to content shifts,
  // not just uniform brightness
  const globalMean = totalLum / (SIG_PIXEL_COUNT * 255);
  for (let c = 0; c < 16; c += 1) {
    vec[c] = (vec[c] - globalMean) * 1.65;
  }

  l2Normalize(vec);

  // 64-bit perceptual dHash: compare 8 horizontal macro-cell transitions across 8 rows (9x8 grid)
  let hashHi = 0;
  let hashLo = 0;
  let bit = 0;
  for (let gy = 0; gy < 8; gy += 1) {
    const y0 = gy * 2;
    const y1 = y0 + 1;
    for (let gx = 0; gx < 8; gx += 1) {
      const cLeft = Math.floor((gx * 16) / 9);
      const cMid = Math.floor(((gx + 1) * 16) / 9);
      const cRight = Math.min(16, Math.floor(((gx + 2) * 16) / 9));

      let leftSum = 0;
      let leftCount = 0;
      for (let x = cLeft; x < cMid; x += 1) {
        leftSum += gray256[y0 * 16 + x] + gray256[y1 * 16 + x];
        leftCount += 2;
      }
      let rightSum = 0;
      let rightCount = 0;
      for (let x = cMid; x < cRight; x += 1) {
        rightSum += gray256[y0 * 16 + x] + gray256[y1 * 16 + x];
        rightCount += 2;
      }
      const leftAvg = leftCount > 0 ? leftSum / leftCount : 0;
      const rightAvg = rightCount > 0 ? rightSum / rightCount : 0;

      if (leftAvg > rightAvg) {
        if (bit < 32) {
          hashHi = (hashHi | (1 << bit)) >>> 0;
        } else {
          hashLo = (hashLo | (1 << (bit - 32))) >>> 0;
        }
      }
      bit += 1;
    }
  }

  const edgeDensity = Math.max(0, Math.min(1, (totalEdge / SIG_PIXEL_COUNT) * 3.4));
  const contrastScore = Math.max(0, Math.min(1, (totalContrast / 4) * 2.4));

  return {
    vector: vec,
    hashHi: hashHi >>> 0,
    hashLo: hashLo >>> 0,
    hashKey: `${toHex8(hashHi)}${toHex8(hashLo)}`,
    edgeDensity,
    entropyScore,
    contrastScore,
  };
}

export interface FastIntentPrototype {
  label: string;
  intent:
    | 'visual_explain'
    | 'annotate_region'
    | 'screen_question'
    | 'interrupt_steer'
    | 'sensitive_action'
    | 'casual_chat';
  samplePhrases: string[];
}

const FAST_INTENT_PROTOTYPES: FastIntentPrototype[] = [
  {
    intent: 'visual_explain',
    label: 'Visual Explanation',
    samplePhrases: [
      'explain this diagram step by step',
      'draw flowchart workflow pipeline',
      'mind map graph chart plot',
      'samjhao samjao ye diagram batao',
      'teach me how this works visually',
      'derive equation formula compare table',
    ],
  },
  {
    intent: 'annotate_region',
    label: 'Point / Highlight',
    samplePhrases: [
      'highlight point arrow circle box',
      'show me where error button kahan kidhar',
      'mark important section region on page',
      'highlight the error button',
    ],
  },
  {
    intent: 'screen_question',
    label: 'Screen Question',
    samplePhrases: [
      'what is written on my screen pdf slide',
      'read this code bug error visible here',
      'summarize this page video website ye kya hai',
    ],
  },
  {
    intent: 'interrupt_steer',
    label: 'Interrupt / Steer',
    samplePhrases: [
      'wait stop hold on ruko no not that',
      'skip change topic focus on instead galat',
    ],
  },
  {
    intent: 'sensitive_action',
    label: 'Sensitive Action',
    samplePhrases: [
      'delete remove all drop table format wipe',
      'pay transfer money send email publish deploy password',
    ],
  },
];

interface CompiledPrototype {
  intent: FastIntentPrototype['intent'];
  label: string;
  vectors: Float32Array[];
}

let cachedPrototypes: CompiledPrototype[] | null = null;

function getCompiledPrototypes(): CompiledPrototype[] {
  if (cachedPrototypes) return cachedPrototypes;
  cachedPrototypes = FAST_INTENT_PROTOTYPES.map((proto) => ({
    intent: proto.intent,
    label: proto.label,
    vectors: proto.samplePhrases.map((phrase) => embedTextQuery(phrase)),
  }));
  return cachedPrototypes;
}

export class QuantumVectorEngine {
  private profile: NeuroPerformanceProfile;
  private readonly ringCapacity: number;
  private readonly ringVectors: Float32Array;
  private readonly ringHashHi: Uint32Array;
  private readonly ringHashLo: Uint32Array;
  private readonly ringTs: Float64Array;
  private ringHead = 0;
  private ringSize = 0;

  private readonly heartbeatMs: number;
  private readonly cacheDuplicateThreshold: number;
  private readonly cacheWindowMs: number;

  // Reusable zero-GC scratch buffers
  private readonly scratchGray = new Uint8Array(SIG_PIXEL_COUNT);
  private readonly scratchVec = new Float32Array(VECTOR_DIM);
  private readonly scratchHist = new Uint16Array(8);
  private readonly lastEmittedVec = new Float32Array(VECTOR_DIM);
  private lastEmittedGray: Uint8Array | null = null;
  private lastEmittedHashHi = 0;
  private lastEmittedHashLo = 0;
  private lastEmittedAt = 0;

  // Semantic inference cache
  private readonly inferenceCache: QuantumInferenceCacheEntry[] = [];
  private readonly maxInferenceCache = 24;
  private readonly inferenceCacheTtlMs = 90_000;

  // Real telemetry counters (zero mock numbers)
  private framesEvaluated = 0;
  private framesEmitted = 0;
  private framesSkipped = 0;
  private blankFramesFiltered = 0;
  private cacheHits = 0;
  private totalComputeUs = 0;
  private lastComputeUs = 0;
  private adaptiveIntervalMs: number;
  private lastActiveQuadrant: ScreenQuadrant = 'none';
  private staticStreak = 0;

  constructor(options?: {
    profile?: NeuroPerformanceProfile;
    ringCapacity?: number;
    heartbeatMs?: number;
    cacheDuplicateThreshold?: number;
    cacheWindowMs?: number;
  }) {
    this.profile = options?.profile ?? 'turbo';
    this.ringCapacity = Math.max(8, Math.min(256, options?.ringCapacity ?? 64));
    this.ringVectors = new Float32Array(this.ringCapacity * VECTOR_DIM);
    this.ringHashHi = new Uint32Array(this.ringCapacity);
    this.ringHashLo = new Uint32Array(this.ringCapacity);
    this.ringTs = new Float64Array(this.ringCapacity);
    this.heartbeatMs = options?.heartbeatMs ?? 6000;
    this.cacheDuplicateThreshold = options?.cacheDuplicateThreshold ?? 0.992;
    this.cacheWindowMs = options?.cacheWindowMs ?? 4500;
    this.adaptiveIntervalMs = QUANTUM_PROFILES[this.profile].baseIntervalMs;
  }

  setPerformanceProfile(profile: NeuroPerformanceProfile): void {
    this.profile = profile;
    this.adaptiveIntervalMs = QUANTUM_PROFILES[profile].baseIntervalMs;
  }

  getPerformanceProfile(): NeuroPerformanceProfile {
    return this.profile;
  }

  getCurrentIntervalMs(): number {
    return this.adaptiveIntervalMs;
  }

  reset(): void {
    this.ringHead = 0;
    this.ringSize = 0;
    this.lastEmittedGray = null;
    this.lastEmittedVec.fill(0);
    this.lastEmittedHashHi = 0;
    this.lastEmittedHashLo = 0;
    this.lastEmittedAt = 0;
    this.staticStreak = 0;
    this.lastActiveQuadrant = 'none';
    this.inferenceCache.length = 0;
    this.adaptiveIntervalMs = QUANTUM_PROFILES[this.profile].baseIntervalMs;
  }

  /**
   * Evaluates an RGBA 16×16 pixel buffer directly (avoids allocating intermediate grayscale arrays).
   */
  analyzeRgbaFrame(
    rgba: Uint8ClampedArray | Uint8Array,
    options?: { force?: boolean; ts?: number },
  ): QuantumFrameAnalysis {
    const t0 = nowUs();
    const len = Math.min(SIG_PIXEL_COUNT, Math.floor(rgba.length / 4));
    for (let i = 0; i < len; i += 1) {
      const o = i * 4;
      // Integer approximation of Rec.601 luminance: (77R + 150G + 29B) >> 8
      this.scratchGray[i] = (rgba[o] * 77 + rgba[o + 1] * 150 + rgba[o + 2] * 29) >> 8;
    }
    for (let i = len; i < SIG_PIXEL_COUNT; i += 1) {
      this.scratchGray[i] = 0;
    }
    return this.evaluateGrayInternal(this.scratchGray, Boolean(options?.force), options?.ts ?? Date.now(), t0);
  }

  /**
   * Evaluates a 16×16 8-bit grayscale buffer (256 bytes).
   */
  analyzeGrayFrame(
    gray256: Uint8Array,
    options?: { force?: boolean; ts?: number },
  ): QuantumFrameAnalysis {
    const t0 = nowUs();
    return this.evaluateGrayInternal(gray256, Boolean(options?.force), options?.ts ?? Date.now(), t0);
  }

  private evaluateGrayInternal(
    gray: Uint8Array,
    force: boolean,
    now: number,
    startUs: number,
  ): QuantumFrameAnalysis {
    const cadence = QUANTUM_PROFILES[this.profile];
    const fv = computeFrameVector(gray, this.scratchVec, this.scratchHist);
    this.framesEvaluated += 1;

    const isBlankOrLowInfo = fv.entropyScore < 0.08 && fv.contrastScore < 0.045 && fv.edgeDensity < 0.03;

    // First frame or uninitialized state
    if (!this.lastEmittedGray) {
      const elapsedUs = Math.max(1, nowUs() - startUs);
      this.recordComputeUs(elapsedUs);
      this.commitEmittedFrame(gray, fv, now);
      this.lastActiveQuadrant = 'full';
      this.adaptiveIntervalMs = cadence.baseIntervalMs;
      return {
        shouldEmit: true,
        reason: force ? 'forced' : 'initial',
        noveltyScore: 1,
        cosineSimilarity: 0,
        hammingDistance: 64,
        edgeDensity: fv.edgeDensity,
        entropyScore: fv.entropyScore,
        contrastScore: fv.contrastScore,
        isBlankOrLowInfo,
        activeQuadrant: 'full',
        cacheHit: false,
        cacheMatchAgeMs: null,
        hashKey: fv.hashKey,
        recommendedMaxWidth: force
          ? cadence.forcedMaxWidth
          : fv.edgeDensity >= 0.24
            ? cadence.denseMaxWidth
            : cadence.bgMaxWidth,
        recommendedQuality: force
          ? cadence.forcedQuality
          : fv.edgeDensity >= 0.24
            ? cadence.denseQuality
            : cadence.bgQuality,
        recommendedNextIntervalMs: this.adaptiveIntervalMs,
        computeTimeUs: elapsedUs,
      };
    }

    // Exact cosine similarity + 64-bit Hamming distance against last emitted frame
    const cosSim = cosineDot(fv.vector, this.lastEmittedVec);
    const hamming = hammingDistance64(
      fv.hashHi,
      fv.hashLo,
      this.lastEmittedHashHi,
      this.lastEmittedHashLo,
    );

    // Quadrant-localized absolute diff detects corner popups/toasts even if global cosine is high
    const { globalDiff, maxQuadDiff, activeQuadrant } = this.computeQuadrantMetrics(
      this.lastEmittedGray,
      gray,
    );
    const cosNovelty = Math.max(0, 1 - cosSim) * 0.5;
    const hammingNovelty = hamming / 64;
    const noveltyScore = Math.max(
      0,
      Math.min(1, Math.max(globalDiff, maxQuadDiff * 0.78, cosNovelty * 0.85, hammingNovelty * 0.45)),
    );

    // Check semantic ring buffer for recent tab-revisit / duplicate frame
    const cacheMatch = this.lookupRing(fv, now);
    const heartbeatDue = now - this.lastEmittedAt >= this.heartbeatMs;

    let shouldEmit = false;
    let reason: QuantumFrameAnalysis['reason'] = 'low_novelty';

    if (force) {
      shouldEmit = true;
      reason = 'forced';
    } else if (isBlankOrLowInfo && !heartbeatDue) {
      shouldEmit = false;
      reason = 'blank_skipped';
      this.blankFramesFiltered += 1;
    } else if (
      cacheMatch &&
      cacheMatch.ageMs <= this.cacheWindowMs &&
      cacheMatch.similarity >= this.cacheDuplicateThreshold &&
      maxQuadDiff < cadence.noveltyThreshold * 1.35 &&
      !heartbeatDue
    ) {
      shouldEmit = false;
      reason = 'cache_duplicate';
      this.cacheHits += 1;
    } else if (maxQuadDiff >= Math.max(0.055, cadence.noveltyThreshold * 2.1)) {
      shouldEmit = true;
      reason = 'quadrant_spike';
    } else if (noveltyScore >= cadence.noveltyThreshold) {
      shouldEmit = true;
      reason = 'novel';
    } else if (heartbeatDue) {
      shouldEmit = true;
      reason = 'heartbeat';
    }

    if (shouldEmit) {
      this.commitEmittedFrame(gray, fv, now);
      this.lastActiveQuadrant = activeQuadrant;
      this.staticStreak = 0;
      // High-motion / major change snaps cadence down for rapid follow-up clarity
      this.adaptiveIntervalMs =
        noveltyScore >= 0.2 ? cadence.fastIntervalMs : cadence.baseIntervalMs;
    } else {
      this.framesSkipped += 1;
      this.staticStreak = Math.min(8, this.staticStreak + 1);
      // Gradually relax polling on idle static screens to reduce CPU/battery load
      const backoff = Math.min(
        cadence.idleMaxIntervalMs,
        Math.round(cadence.baseIntervalMs + this.staticStreak * 180),
      );
      this.adaptiveIntervalMs = backoff;
    }

    // Automatically upgrade resolution/quality for dense text/code/equations
    const isDenseText = fv.edgeDensity >= 0.24;
    const recommendedMaxWidth = force
      ? cadence.forcedMaxWidth
      : isDenseText
        ? cadence.denseMaxWidth
        : cadence.bgMaxWidth;
    const recommendedQuality = force
      ? cadence.forcedQuality
      : isDenseText
        ? cadence.denseQuality
        : cadence.bgQuality;

    const elapsedUs = Math.max(1, nowUs() - startUs);
    this.recordComputeUs(elapsedUs);

    return {
      shouldEmit,
      reason,
      noveltyScore,
      cosineSimilarity: cosSim,
      hammingDistance: hamming,
      edgeDensity: fv.edgeDensity,
      entropyScore: fv.entropyScore,
      contrastScore: fv.contrastScore,
      isBlankOrLowInfo,
      activeQuadrant: shouldEmit ? activeQuadrant : this.lastActiveQuadrant,
      cacheHit: Boolean(cacheMatch && cacheMatch.similarity >= 0.96),
      cacheMatchAgeMs: cacheMatch ? cacheMatch.ageMs : null,
      hashKey: fv.hashKey,
      recommendedMaxWidth,
      recommendedQuality,
      recommendedNextIntervalMs: this.adaptiveIntervalMs,
      computeTimeUs: elapsedUs,
    };
  }

  private computeQuadrantMetrics(
    prev: Uint8Array,
    next: Uint8Array,
  ): { globalDiff: number; maxQuadDiff: number; activeQuadrant: ScreenQuadrant } {
    let total = 0;
    let q0 = 0;
    let q1 = 0;
    let q2 = 0;
    let q3 = 0;

    for (let y = 0; y < 16; y += 1) {
      const row = y * 16;
      const top = y < 8;
      for (let x = 0; x < 16; x += 1) {
        const d = Math.abs(next[row + x] - prev[row + x]);
        total += d;
        if (top) {
          if (x < 8) q0 += d;
          else q1 += d;
        } else {
          if (x < 8) q2 += d;
          else q3 += d;
        }
      }
    }

    const qNorm0 = q0 / (64 * 255);
    const qNorm1 = q1 / (64 * 255);
    const qNorm2 = q2 / (64 * 255);
    const qNorm3 = q3 / (64 * 255);
    const globalDiff = total / (256 * 255);

    const vals = [qNorm0, qNorm1, qNorm2, qNorm3];
    let maxVal = vals[0];
    let maxIdx = 0;
    let activeCount = 0;
    for (let i = 0; i < 4; i += 1) {
      if (vals[i] > 0.03) activeCount += 1;
      if (vals[i] > maxVal) {
        maxVal = vals[i];
        maxIdx = i;
      }
    }

    let activeQuadrant: ScreenQuadrant = 'none';
    if (activeCount >= 3) {
      activeQuadrant = 'full';
    } else if (maxVal >= 0.02) {
      activeQuadrant =
        maxIdx === 0
          ? 'top-left'
          : maxIdx === 1
            ? 'top-right'
            : maxIdx === 2
              ? 'bottom-left'
              : 'bottom-right';
    }

    return { globalDiff, maxQuadDiff: maxVal, activeQuadrant };
  }

  private commitEmittedFrame(gray: Uint8Array, fv: QuantumFrameVector, now: number): void {
    this.framesEmitted += 1;
    if (!this.lastEmittedGray) {
      this.lastEmittedGray = new Uint8Array(SIG_PIXEL_COUNT);
    }
    this.lastEmittedGray.set(gray);
    this.lastEmittedVec.set(fv.vector);
    this.lastEmittedHashHi = fv.hashHi;
    this.lastEmittedHashLo = fv.hashLo;
    this.lastEmittedAt = now;

    // Store in zero-GC contiguous ring buffer
    const slot = this.ringHead;
    this.ringVectors.set(fv.vector, slot * VECTOR_DIM);
    this.ringHashHi[slot] = fv.hashHi;
    this.ringHashLo[slot] = fv.hashLo;
    this.ringTs[slot] = now;
    this.ringHead = (slot + 1) % this.ringCapacity;
    if (this.ringSize < this.ringCapacity) {
      this.ringSize += 1;
    }
  }

  private lookupRing(
    fv: QuantumFrameVector,
    now: number,
  ): { slot: number; similarity: number; ageMs: number } | null {
    if (this.ringSize === 0) return null;
    let bestSim = -1;
    let bestSlot = -1;

    for (let i = 0; i < this.ringSize; i += 1) {
      // Ultra-fast dHash pre-filter skips clearly dissimilar slots
      const hDist = hammingDistance64(
        fv.hashHi,
        fv.hashLo,
        this.ringHashHi[i],
        this.ringHashLo[i],
      );
      if (hDist > 10) continue;

      const sim = cosineDot(fv.vector, this.ringVectors, i * VECTOR_DIM);
      if (sim > bestSim) {
        bestSim = sim;
        bestSlot = i;
      }
    }

    if (bestSlot === -1) return null;
    return {
      slot: bestSlot,
      similarity: bestSim,
      ageMs: Math.max(0, now - this.ringTs[bestSlot]),
    };
  }

  /**
   * Local fuzzy vector intent matcher for ASR-typo-tolerant routing (English/Hindi/Hinglish).
   * Returns null if similarity is below threshold so callers keep safe defaults.
   */
  matchFastIntent(
    query: string,
    minSimilarity = 0.42,
  ): { intent: FastIntentPrototype['intent']; label: string; similarity: number } | null {
    const clean = query.trim();
    if (!clean) return null;
    const qVec = embedTextQuery(clean);
    const protos = getCompiledPrototypes();

    let bestIntent: FastIntentPrototype['intent'] | null = null;
    let bestLabel = '';
    let bestSim = 0;

    for (let p = 0; p < protos.length; p += 1) {
      const proto = protos[p];
      for (let v = 0; v < proto.vectors.length; v += 1) {
        const sim = cosineDot(qVec, proto.vectors[v]);
        if (sim > bestSim) {
          bestSim = sim;
          bestIntent = proto.intent;
          bestLabel = proto.label;
        }
      }
    }

    if (!bestIntent || bestSim < minSimilarity) return null;
    return { intent: bestIntent, label: bestLabel, similarity: bestSim };
  }

  /**
   * Stores a lightweight semantic response record keyed by query + current frame vector
   * so identical repeated turns on unchanged screens can hit instant local memory.
   */
  storeCachedInference<T>(query: string, value: T, now = Date.now()): void {
    const clean = query.trim();
    if (!clean) return;
    const entry: QuantumInferenceCacheEntry<T> = {
      queryVector: embedTextQuery(clean),
      frameVector: new Float32Array(this.lastEmittedVec),
      value,
      ts: now,
    };
    this.inferenceCache.unshift(entry);
    if (this.inferenceCache.length > this.maxInferenceCache) {
      this.inferenceCache.length = this.maxInferenceCache;
    }
  }

  lookupCachedInference<T>(
    query: string,
    options?: { minQuerySim?: number; minFrameSim?: number; now?: number },
  ): { value: T; querySim: number; frameSim: number; ageMs: number } | null {
    const clean = query.trim();
    if (!clean || this.inferenceCache.length === 0) return null;
    const now = options?.now ?? Date.now();
    const minQuerySim = options?.minQuerySim ?? 0.94;
    const minFrameSim = options?.minFrameSim ?? 0.975;
    const qVec = embedTextQuery(clean);

    for (let i = 0; i < this.inferenceCache.length; i += 1) {
      const entry = this.inferenceCache[i];
      const ageMs = now - entry.ts;
      if (ageMs > this.inferenceCacheTtlMs) continue;
      const querySim = cosineDot(qVec, entry.queryVector);
      if (querySim < minQuerySim) continue;
      const frameSim = cosineDot(this.lastEmittedVec, entry.frameVector);
      if (frameSim < minFrameSim) continue;
      this.cacheHits += 1;
      return { value: entry.value as T, querySim, frameSim, ageMs };
    }
    return null;
  }

  private recordComputeUs(us: number): void {
    this.lastComputeUs = us;
    this.totalComputeUs += us;
  }

  getTelemetry(): QuantumVectorTelemetry {
    const skipRatio =
      this.framesEvaluated > 0 ? this.framesSkipped / this.framesEvaluated : 0;
    const avgComputeUs =
      this.framesEvaluated > 0 ? this.totalComputeUs / this.framesEvaluated : 0;
    return {
      framesEvaluated: this.framesEvaluated,
      framesEmitted: this.framesEmitted,
      framesSkipped: this.framesSkipped,
      blankFramesFiltered: this.blankFramesFiltered,
      cacheHits: this.cacheHits,
      skipRatio,
      avgComputeUs,
      lastComputeUs: this.lastComputeUs,
      adaptiveIntervalMs: this.adaptiveIntervalMs,
      lastActiveQuadrant: this.lastActiveQuadrant,
      ringSize: this.ringSize,
      ringCapacity: this.ringCapacity,
    };
  }
}
