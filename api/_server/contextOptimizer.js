import crypto from 'node:crypto';

export function estimateTokens(text) {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 3.8));
}

function normalizeSentenceSnippet(raw, maxLen) {
  const collapsed = raw.replace(/\s+/g, ' ').trim();
  if (collapsed.length <= maxLen) return collapsed;
  return `${collapsed.slice(0, Math.max(0, maxLen - 3))}...`;
}

export function buildRollingConversationSummary(droppedTurns, maxSummaryChars = 1150) {
  if (droppedTurns.length === 0) return '';

  const keySignals = [];
  const signalSeen = new Set();
  const bullets = [];

  for (let i = 0; i < droppedTurns.length; i++) {
    const turn = droppedTurns[i];
    const speaker = turn.role === 'user' ? 'Student' : 'CONAN';
    const text = String(turn.content || '');

    // Preserve explicit student goals, constraints, and formulas/equations
    if (turn.role === 'user') {
      const goalMatch = text.match(
        /\b(?:i am studying|my exam|my goal|remember|always|don't|do not|keep it|explain in|in hindi|in hinglish|in english|class \d+|chapter \d+)[^.!?\n]{0,90}/i,
      );
      if (goalMatch) {
        const cleaned = normalizeSentenceSnippet(goalMatch[0], 95);
        const key = cleaned.toLowerCase();
        if (!signalSeen.has(key) && keySignals.length < 4) {
          signalSeen.add(key);
          keySignals.push(`• Constraint/Goal: ${cleaned}`);
        }
      }
    }

    const eqMatches = text.match(/\$[^$\n]{2,60}\$/g) || [];
    for (const eq of eqMatches.slice(0, 2)) {
      const key = eq.toLowerCase();
      if (!signalSeen.has(key) && keySignals.length < 6) {
        signalSeen.add(key);
        keySignals.push(`• Formula: ${eq}`);
      }
    }

    const snippetMax = turn.role === 'user' ? 105 : 130;
    const firstNonEmpty =
      text
        .split('\n')
        .map((line) => line.trim())
        .find((line) => line.length > 0) || text;
    bullets.push(`- ${speaker}: ${normalizeSentenceSnippet(firstNonEmpty, snippetMax)}`);
  }

  let summary = 'Earlier study session memory (preserve continuity, constraints & formulas):\n';
  if (keySignals.length > 0) {
    summary += `${keySignals.join('\n')}\n`;
  }
  for (const bullet of bullets) {
    if (summary.length + bullet.length + 1 > maxSummaryChars) {
      break;
    }
    summary += `${bullet}\n`;
  }
  return summary.trim();
}

export function optimizeConversationContext(messages, options) {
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
  const keptEarlier = [];
  let droppedStartCount = 0;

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

export class ConanResponseCache {
  constructor(maxEntries = 300, ttlMs = 30 * 60 * 1000) {
    this.store = new Map();
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
  }

  isCacheEligible(params) {
    if (params.hasAttachment || params.needsWebSearch || params.turnsCount !== 1) {
      return false;
    }
    const trimmed = params.prompt.trim();
    if (trimmed.length < 12 || trimmed.length > 480) {
      return false;
    }
    if (/\b(my |i am|i'm|remember|previous|above|earlier|hello|hi|hey|thanks|thank you)\b/i.test(trimmed)) {
      return false;
    }
    return true;
  }

  buildKey(params) {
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

  get(key) {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() - entry.createdAtMs > this.ttlMs) {
      this.store.delete(key);
      return null;
    }
    this.store.delete(key);
    entry.hits += 1;
    this.store.set(key, entry);
    return entry;
  }

  set(key, value) {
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

  getStats() {
    return {
      entries: this.store.size,
      maxEntries: this.maxEntries,
      ttlMinutes: Math.round(this.ttlMs / 60_000),
    };
  }
}

export class DuplicateRequestGuard {
  constructor(cooldownMs = 2500, staleInFlightMs = 90_000) {
    this.inFlight = new Map();
    this.recentCompleted = new Map();
    this.cooldownMs = cooldownMs;
    this.staleInFlightMs = staleInFlightMs;
  }

  makeKey(userId, prompt, hasAttachment) {
    const normalized = `${userId}:${hasAttachment ? 'att' : 'txt'}:${prompt
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase()}`;
    return crypto.createHash('sha256').update(normalized).digest('hex');
  }

  acquire(userId, prompt, hasAttachment, allowImmediateRepeat = false) {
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

    if (!allowImmediateRepeat) {
      const lastFinishedAt = this.recentCompleted.get(lockKey);
      if (lastFinishedAt !== undefined && now - lastFinishedAt < this.cooldownMs) {
        return {
          allowed: false,
          reason: 'rapid_repeat',
          message: 'Duplicate request detected. Please wait a couple of seconds before resending.',
        };
      }
    }

    this.inFlight.set(lockKey, now);
    return { allowed: true, lockKey };
  }

  release(lockKey, markCooldown) {
    this.inFlight.delete(lockKey);
    if (markCooldown) {
      this.recentCompleted.set(lockKey, Date.now());
    }
  }

  prune(now) {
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
