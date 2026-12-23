import { streamConanChatReply } from '../conanChatClient';
import { requestConanLearnTeach } from '../conanLearnClient';
import { extractBoardFromAssistantText } from './boardSamples';
import type {
  NeuroAttachmentPreview,
  NeuroBoardPayload,
  NeuroLanguage,
  NeuroMemoryItem,
  NeuroMessage,
  NeuroPreferences,
} from './types';

function buildLanguageRule(language: NeuroLanguage): string {
  if (language === 'hi-IN') {
    return 'Reply in simple, natural Hindi (Devanagari script) with standard English math/science symbols.';
  }
  if (language === 'en-IN') {
    return 'Reply in clear, friendly Indian English.';
  }
  return 'Reply in natural Hinglish (Roman Hindi mixed smoothly with English academic terms).';
}

function buildVoicePromptPrefix(prefs: NeuroPreferences, memories: NeuroMemoryItem[]): string {
  const memoryLine =
    prefs.consentMemoryStorage && memories.length > 0
      ? ` User preferences/memories: ${memories
          .slice(0, 5)
          .map((m) => m.text)
          .join(' | ')}.`
      : '';
  return `[VOICE MODE — Respond like a smart, supportive friend/topper buddy. Use 2–4 short, natural spoken sentences. NO bullet points, NO markdown formatting, NO emojis, NO robotic essays. ${buildLanguageRule(prefs.language)}${memoryLine}] `;
}

function buildBoardPromptSuffix(includeBoard: boolean): string {
  if (!includeBoard) return '';
  return `\n\n[If helpful for visualizing this concept, append ONE fenced JSON block labeled \`\`\`neuro-board containing keys: title, subject, summary, narrationScript (short warm 3–5 sentence natural spoken explanation walking through the flowchart, formula, and graph like a real human tutor — no markdown or emojis), mermaidCode (valid Mermaid flowchart TD syntax), chart (optional: {title, type:"line"|"bar", primaryLabel, data:[{label, value}]}), tableMarkdown, formulasMarkdown (KaTeX $$...$$), notesMarkdown.]`;
}

export interface NeuroReplyResult {
  text: string;
  board: NeuroBoardPayload | null;
}

export async function sendNeuroChatStream(params: {
  history: NeuroMessage[];
  prompt: string;
  prefs: NeuroPreferences;
  memories: NeuroMemoryItem[];
  isGuest: boolean;
  voiceMode?: boolean;
  includeBoard?: boolean;
  signal?: AbortSignal;
  onDelta: (displayText: string) => void;
}): Promise<NeuroReplyResult> {
  const { history, prompt, prefs, memories, isGuest, voiceMode, includeBoard, signal, onDelta } =
    params;

  const trimmedHistory = history
    .filter((m) => !m.error && m.content.trim().length > 0)
    .slice(-10)
    .map((m) => ({
      role: m.role,
      content: m.content,
    }));

  const userContent = voiceMode
    ? `${buildVoicePromptPrefix(prefs, memories)}${prompt.trim()}`
    : `${prompt.trim()}${
        prefs.consentMemoryStorage && memories.length > 0
          ? `\n\n[Student context: ${memories
              .slice(0, 4)
              .map((m) => m.text)
              .join('; ')}]`
          : ''
      }\n[${buildLanguageRule(prefs.language)}]${buildBoardPromptSuffix(Boolean(includeBoard))}`;

  const result = await streamConanChatReply({
    messages: [...trimmedHistory, { role: 'user', content: userContent }],
    selectedClass: prefs.selectedClass,
    board: prefs.board,
    model: isGuest ? 'gemini-3.1-flash-lite' : 'conan-auto',
    isGuest,
    signal,
    onDelta: (_delta, accumulated) => {
      // Hide raw neuro-board JSON fence while streaming so UI remains super crisp
      const stripped = accumulated.replace(/```neuro-board[\s\S]*$/i, '').trim();
      onDelta(stripped || accumulated);
    },
  });

  const extracted = extractBoardFromAssistantText(
    result.text,
    prompt.trim().slice(0, 48) || 'Live Explanation',
  );
  return {
    text: extracted.cleanText,
    board: extracted.board,
  };
}

export async function sendNeuroMultimodalDoubt(params: {
  attachment: NeuroAttachmentPreview;
  question: string;
  prefs: NeuroPreferences;
  history: NeuroMessage[];
  signal?: AbortSignal;
}): Promise<NeuroReplyResult> {
  const { attachment, question, prefs, history, signal } = params;
  const learnLang =
    prefs.language === 'hi-IN'
      ? 'hindi'
      : prefs.language === 'en-IN'
        ? 'english'
        : 'hinglish';

  const mimeType: 'image/jpeg' | 'image/png' | 'image/webp' =
    attachment.mimeType === 'image/png'
      ? 'image/png'
      : attachment.mimeType === 'image/webp'
        ? 'image/webp'
        : 'image/jpeg';

  const res = await requestConanLearnTeach({
    mode: 'friend',
    language: learnLang,
    selectedClass: prefs.selectedClass,
    board: prefs.board,
    action: 'teach_selection',
    studentQuestion:
      question.trim() ||
      (attachment.kind === 'pdf'
        ? `Explain this page from ${attachment.name} clearly with formulas and exam tips.`
        : attachment.kind === 'screen'
          ? 'Explain what is visible on this shared screen clearly and concisely.'
          : 'Solve this photo doubt step by step clearly.'),
    selection: {
      documentName: attachment.name,
      documentKind: attachment.kind === 'pdf' ? 'pdf' : 'image',
      selectionMethod: 'full-page',
      pageNumber: attachment.pageNumber || 1,
      totalPages: attachment.totalPages || 1,
      mimeType,
      base64Data: attachment.base64Data || '',
      imageDataUrl: attachment.dataUrl || '',
      extractedText: attachment.extractedText || '',
      surroundingContext: '',
    },
    history: history.slice(-6).map((m) => ({
      role: m.role === 'user' ? 'student' : 'conan',
      text: m.content.slice(0, 400),
    })),
    signal,
  });

  const bv = res.boardVisual;
  let mermaidCode: string | undefined;
  let tableMarkdown: string | undefined;
  let formulasMarkdown: string | undefined;
  let notesMarkdown: string | undefined;

  if (bv?.kind === 'flowchart' && bv.steps.length > 0) {
    const lines = ['flowchart TD'];
    bv.steps.forEach((step, idx) => {
      const safeTitle = step.title.replace(/["<>]/g, '').slice(0, 48);
      const id = `S${idx + 1}`;
      lines.push(`  ${id}["${safeTitle}"]`);
      if (idx > 0) lines.push(`  S${idx} --> ${id}`);
    });
    mermaidCode = lines.join('\n');
  } else if (bv?.kind === 'mindmap' && bv.branches.length > 0) {
    const center = bv.centerLabel.replace(/["<>]/g, '').slice(0, 40);
    const lines = [`flowchart LR`, `  C["${center}"]`];
    bv.branches.forEach((b, idx) => {
      const safe = b.label.replace(/["<>]/g, '').slice(0, 40);
      lines.push(`  C --> B${idx}["${safe}"]`);
    });
    mermaidCode = lines.join('\n');
  } else if (bv?.kind === 'table' && bv.headers.length > 0) {
    const header = `| ${bv.headers.join(' | ')} |`;
    const sep = `| ${bv.headers.map(() => '---').join(' | ')} |`;
    const rows = bv.rows.map((r) => `| ${r.join(' | ')} |`).join('\n');
    tableMarkdown = [header, sep, rows].join('\n');
  } else if (bv?.kind === 'equations' && bv.equations.length > 0) {
    formulasMarkdown = bv.equations.map((eq) => `$$${eq.latex}$$`).join('\n\n');
  } else if (bv?.kind === 'steps' && bv.steps.length > 0) {
    notesMarkdown = bv.steps
      .map(
        (s) =>
          `- **Step ${s.stepNumber} (${s.title}):** ${s.explanation}${
            s.expression ? ` — $${s.expression}$` : ''
          }`,
      )
      .join('\n');
  }

  if (!notesMarkdown && Array.isArray(res.keyTakeaways) && res.keyTakeaways.length > 0) {
    notesMarkdown = res.keyTakeaways.map((t) => `- ${t}`).join('\n');
  }

  const boardPayload: NeuroBoardPayload = {
    id: `vision_${Date.now().toString(36)}`,
    title: res.detectedTopic || attachment.name || 'Visual Doubt Analysis',
    subject: `${prefs.selectedClass} · ${res.detectedSubject.toUpperCase()}`,
    summary: res.spokenScript?.slice(0, 220) || 'Analyzed with CONAN NEURO vision.',
    updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    mermaidCode,
    tableMarkdown,
    formulasMarkdown,
    notesMarkdown: notesMarkdown || res.explanationMarkdown.slice(0, 600),
  };

  return {
    text: res.explanationMarkdown || res.spokenScript || 'Analyzed your upload — check the Live Tutor Board.',
    board: boardPayload,
  };
}
