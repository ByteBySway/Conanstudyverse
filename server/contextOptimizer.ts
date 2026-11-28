import crypto from 'node:crypto';
import type { GeminiExecutionModelId } from './pricingAndModels.ts';

export interface HistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface OptimizedContextResult {
  turns: HistoryTurn[];
  summaryPrefix: string | null;
  trimmedTurnsCount: number;
  estimatedInputTokens: number;
  budgetAppliedTokens: number;
}

export function estimateTokens(text: string): number {
  if (!text) return 0;
  // Mixed English, Hinglish, Hindi Devanagari & LaTeX averages ~3.8 chars per token
  return Math.max(1, Math.ceil(text.length / 3.8));
}

function normalizeSentenceSnippet(raw: string, maxLen: number): string {
  const collapsed = raw.replace(/\s+/g, ' ').trim();
  if (collapsed.length <= maxLen) return collapsed;
  return `${collapsed.slice(0, Math.max(0, maxLen - 3))}...`;
}

export function buildRollingConversationSummary(
  droppedTurns: HistoryTurn[],
  maxSummaryChars = 950,
): string {
  if (droppedTurns.length === 0) return '';

  const bullets: string[] = [];
  for (let i = 0; i < droppedTurns.length; i++) {
    const turn = droppedTurns[i];
    const speaker = turn.role === 'user' ? 'Student' : 'CONAN';
    const snippetMax = turn.role === 'user' ? 110 : 140;
    // Extract first meaningful line or sentence to preserve topic, formulas, or conclusions
    const firstNonEmpty =
      turn.content
        .split('\n')
        .map((line) => line.trim())
        .find((line) => line.length > 0) || turn.content;
    bullets.push(`- ${speaker}: ${normalizeSentenceSnippet(firstNonEmpty, snippetMax)}`);
  }

  const header = 'Earlier study session summary (preserve continuity, avoid repeating verbatim):\n';
  let summary = header;
  for (const bullet of bullets) {
    if (summary.length + bullet.length + 1 > maxSummaryChars) {
      break;
    }
    summary += `${bullet}\n`;
  }
  return summary.trim();
}

export function optimizeConversationContext(
  messages: HistoryTurn[],
  options?: {
    maxContextTurns?: number;
    maxHistoryTokenBudget?: number;
    maxHistoricalTurnChars?: number;
    hasAttachment?: boolean;
  },
): OptimizedContextResult {
  const maxContextTurns = Math.max(2, options?.maxContextTurns ?? 10);
  const maxHistoryTokenBudget = Math.max(800, options?.maxHistoryTokenBudget ?? 4200);
  const maxHistoricalTurnChars = Math.max(400, options?.maxHistoricalTurnChars ?? 1800);
  const attachmentTokenAllowance = options?.hasAttachment ? 320 : 0;

  if (messages.length === 0) {
    return {
      turns: [],
      summaryPrefix: null,
      trimmedTurnsCount: 0,
      estimatedInputTokens: attachmentTokenAllowance,
      budgetAppliedTokens: maxHistoryTokenBudget,
    };
  }

  const latestTurn = messages[messages.length - 1];
  const earlier = messages.slice(0, -1);

  let usedTokens = estimateTokens(latestTurn.content) + attachmentTokenAllowance;
  const keptEarlier: HistoryTurn[] = [];
  let droppedStartCount = 0;

  // Walk backwards from most recent historical turn, keeping turns within turn & token caps
  for (let i = earlier.length - 1; i >= 0; i--) {
    if (keptEarlier.length + 1 >= maxContextTurns) {
      droppedStartCount = i + 1;
      break;
    }

    const rawTurn = earlier[i];
    const compactContent =
      rawTurn.content.length > maxHistoricalTurnChars
        ? `${rawTurn.content.slice(0, maxHistoricalTurnChars - 18)} ...[truncated]`
        : rawTurn.content;
    const turnTokens = estimateTokens(compactContent);

    if (usedTokens + turnTokens > maxHistoryTokenBudget && keptEarlier.length >= 2) {
      droppedStartCount = i + 1;
      break;
    }

    usedTokens += turnTokens;
    keptEarlier.unshift({ role: rawTurn.role, content: compactContent });
  }

  const droppedTurns = droppedStartCount > 0 ? earlier.slice(0, droppedStartCount) : [];
  const summaryPrefix =
    droppedTurns.length > 0 ? buildRollingConversationSummary(droppedTurns) : null;

  const summaryTokens = summaryPrefix ? estimateTokens(summaryPrefix) : 0;

  return {
    turns: [...keptEarlier, latestTurn],
    summaryPrefix,
    trimmedTurnsCount: droppedTurns.length,
    estimatedInputTokens: usedTokens + summaryTokens,
    budgetAppliedTokens: maxHistoryTokenBudget,
  };
}

interface CachedResponseEntry {
  text: string;
  modelUsed: GeminiExecutionModelId;
  promptTokensEstimate: number;
  outputTokensEstimate: number;
  createdAtMs: number;
  hits: number;
}

export class ConanResponseCache {
  private readonly store = new Map<string, CachedResponseEntry>();
  private readonly maxEntries: number;
  private readonly ttlMs: number;

  constructor(maxEntries = 300, ttlMs = 30 * 60 * 1000) {
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
  }

  public isCacheEligible(params: {
    turnsCount: number;
    hasAttachment: boolean;
    needsWebSearch: boolean;
    prompt: string;
  }): boolean {
    if (params.hasAttachment || params.needsWebSearch || params.turnsCount !== 1) {
      return false;
    }
    const trimmed = params.prompt.trim();
    if (trimmed.length < 12 || trimmed.length > 480) {
      return false;
    }
    // Skip personal/conversational prompts so only reusable educational doubts are cached
    if (/\b(my |i am|i'm|remember|previous|above|earlier|hello|hi|hey|thanks|thank you)\b/i.test(trimmed)) {
      return false;
    }
    return true;
  }

  public buildKey(params: {
    selectedClass: string;
    board: string;
    modelId: GeminiExecutionModelId;
    thinkingLevel: string;
    prompt: string;
  }): string {
    const normalizedPrompt = params.prompt
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
    return crypto
      .createHash('sha256')
      .update(
        `${params.selectedClass}|${params.board}|${params.modelId}|${params.thinkingLevel}|${normalizedPrompt}`,
      )
      .digest('hex');
  }

  public get(key: string): CachedResponseEntry | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() - entry.createdAtMs > this.ttlMs) {
      this.store.delete(key);
      return null;
    }
    // Refresh LRU order
    this.store.delete(key);
    entry.hits += 1;
    this.store.set(key, entry);
    return entry;
  }

  public set(
    key: string,
    value: Omit<CachedResponseEntry, 'createdAtMs' | 'hits'>,
  ): void {
    if (!value.text || value.text.length < 24 || value.text.length > 12_000) {
      return;
    }
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, {
      ...value,
      createdAtMs: Date.now(),
      hits: 0,
    });
  }

  public getStats(): { entries: number; maxEntries: number; ttlMinutes: number } {
    return {
      entries: this.store.size,
      maxEntries: this.maxEntries,
      ttlMinutes: Math.round(this.ttlMs / 60_000),
    };
  }
}

export class DuplicateRequestGuard {
  private readonly inFlight = new Map<string, number>();
  private readonly recentCompleted = new Map<string, number>();
  private readonly cooldownMs: number;
  private readonly staleInFlightMs: number;

  constructor(cooldownMs = 2500, staleInFlightMs = 90_000) {
    this.cooldownMs = cooldownMs;
    this.staleInFlightMs = staleInFlightMs;
  }

  private makeKey(userId: string, prompt: string, hasAttachment: boolean): string {
    const normalized = `${userId}:${hasAttachment ? 'att' : 'txt'}:${prompt
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase()}`;
    return crypto.createHash('sha256').update(normalized).digest('hex');
  }

  public acquire(
    userId: string,
    prompt: string,
    hasAttachment: boolean,
  ): { allowed: true; lockKey: string } | { allowed: false; reason: 'in_flight' | 'rapid_repeat'; message: string } {
    const now = Date.now();
    this.prune(now);

    const lockKey = this.makeKey(userId, prompt, hasAttachment);
    const activeStartedAt = this.inFlight.get(lockKey);
    if (activeStartedAt !== undefined && now - activeStartedAt < this.staleInFlightMs) {
      return {
        allowed: false,
        reason: 'in_flight',
        message: 'CONAN AI is already answering this exact question. Please wait a moment.',
      };
    }

    const lastFinishedAt = this.recentCompleted.get(lockKey);
    if (lastFinishedAt !== undefined && now - lastFinishedAt < this.cooldownMs) {
      return {
        allowed: false,
        reason: 'rapid_repeat',
        message: 'Duplicate request detected. Please wait a couple of seconds before resending.',
      };
    }

    this.inFlight.set(lockKey, now);
    return { allowed: true, lockKey };
  }

  public release(lockKey: string, markCooldown: boolean): void {
    this.inFlight.delete(lockKey);
    if (markCooldown) {
      this.recentCompleted.set(lockKey, Date.now());
    }
  }

  private prune(now: number): void {
    if (this.inFlight.size > 1000) {
      for (const [k, ts] of this.inFlight.entries()) {
        if (now - ts >= this.staleInFlightMs) this.inFlight.delete(k);
      }
    }
    if (this.recentCompleted.size > 1500) {
      for (const [k, ts] of this.recentCompleted.entries()) {
        if (now - ts >= this.cooldownMs) this.recentCompleted.delete(k);
      }
    }
  }
}
