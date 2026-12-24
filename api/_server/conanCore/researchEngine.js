const MAX_SOURCES = 10;
const MAX_TITLE_LEN = 140;
const MAX_URL_LEN = 1024;

const EXPLICIT_SEARCH_RE =
  /\b(latest|recent|current|currently|today|yesterday|news|2025|2026|live|score|weather|price|update|updates|announced|who is the prime minister|who is the president|search|look up|find sources?|with sources?|cite|citations?|references?|verify online|fact[\s-]*check|release date|current version|stock|exchange rate)\b/i;

const URL_RE = /\bhttps?:\/\/[^\s<>()]+/i;

export function sanitizeCitationUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > MAX_URL_LEN) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.href;
  } catch {
    return '';
  }
}

export function cleanSourceTitle(rawTitle, safeUrl) {
  const cleaned =
    typeof rawTitle === 'string'
      ? rawTitle.replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim()
      : '';
  if (cleaned) {
    return cleaned.slice(0, MAX_TITLE_LEN);
  }
  try {
    return new URL(safeUrl).hostname.replace(/^www\./i, '');
  } catch {
    return 'Source';
  }
}

export function hasUrlInPrompt(prompt) {
  return URL_RE.test(String(prompt || ''));
}

export function shouldRunResearch(prompt, mode = 'auto') {
  if (mode === 'research') return true;
  const text = String(prompt || '').trim();
  if (!text) return false;
  return EXPLICIT_SEARCH_RE.test(text) || hasUrlInPrompt(text);
}

/**
 * Extracts verified web grounding sources returned by Gemini Search Grounding.
 * Never fabricates or guesses URLs; strictly validates http/https schemes.
 */
export function extractGroundedSources(groundingMetadata, seenUrls = new Set()) {
  const collected = [];
  if (!groundingMetadata || typeof groundingMetadata !== 'object') {
    return collected;
  }

  const pushSource = (url, title) => {
    if (collected.length >= MAX_SOURCES) return;
    const safeUrl = sanitizeCitationUrl(url);
    if (!safeUrl || seenUrls.has(safeUrl)) return;
    seenUrls.add(safeUrl);
    collected.push({
      title: cleanSourceTitle(title, safeUrl),
      url: safeUrl,
    });
  };

  const chunks = groundingMetadata.groundingChunks;
  if (Array.isArray(chunks)) {
    for (const chunk of chunks) {
      const web = chunk?.web;
      if (web && typeof web === 'object') {
        pushSource(web.uri || web.url, web.title || web.domain);
      }
      const retrieved = chunk?.retrievedContext;
      if (retrieved && typeof retrieved === 'object') {
        pushSource(retrieved.uri || retrieved.url, retrieved.title);
      }
    }
  }

  const annotations = groundingMetadata.annotations;
  if (Array.isArray(annotations)) {
    for (const ann of annotations) {
      if (ann && ann.type === 'url_citation') {
        pushSource(ann.url || ann.uri, ann.title);
      }
    }
  }

  return collected;
}

export function buildResearchDirective({ active, hasUrl }) {
  if (!active) return '';
  const lines = [
    'CONAN RESEARCH PROTOCOL (GROUNDED MODE)',
    '- Use retrieved web search results to verify current facts, dates, statistics, and sources.',
    '- Synthesize across multiple reliable sources when available and clearly note conflicting or uncertain details.',
    '- NEVER invent, guess, or fabricate URLs, publication titles, quotes, or citations. Only reference facts supported by the retrieved context.',
    '- Mention when a detail could not be verified directly from current sources.',
  ];
  if (hasUrl) {
    lines.push(
      '- When the user references a URL, analyze only the information actually accessible and explicitly state if the page content cannot be read directly.',
    );
  }
  return lines.join('\n');
}
