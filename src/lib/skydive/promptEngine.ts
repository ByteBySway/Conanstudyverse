import type {
  ComparisonTableData,
  FlashcardItem,
  FormulaCard,
  MindmapBranch,
  QuizQuestion,
  SkydiveBoardData,
  SkydiveLanguage,
  SkydiveMode,
} from './types';

export function extractYouTubeUrl(text: string): string | null {
  const match = text.match(/https?:\/\/(?:www\.)?(?:youtube\.com\/watch\?[^\s]+|youtu\.be\/[^\s]+|youtube\.com\/shorts\/[^\s]+)/i);
  return match ? match[0] : null;
}

export function shouldRequestBoard(userText: string, mode: SkydiveMode): boolean {
  if (mode === 'skydive') return true;
  return /\b(visual board|show board|mindmap|mind map|flowchart|diagram|table|compare|comparison|flashcard|quiz|formulas?|deep dive|skydive)\b/i.test(
    userText,
  );
}

export function buildSkydivePrompt(params: {
  userText: string;
  mode: SkydiveMode;
  language: SkydiveLanguage;
  selectedClass: string;
  educationBoard: string;
  forceBoard?: boolean;
  youtubeUrl?: string | null;
}): string {
  const { userText, mode, language, selectedClass, educationBoard, forceBoard, youtubeUrl } = params;
  const includeBoard = Boolean(forceBoard) || shouldRequestBoard(userText, mode);

  const langRule =
    language === 'hi-IN'
      ? 'Reply in crisp, natural Hindi (Devanagari) with clear terms.'
      : language === 'en-IN'
        ? 'Reply in crisp, friendly Indian English.'
        : 'Match the user seamlessly in natural Hinglish, Hindi, or English (whichever feels most natural to their message).';

  const modeRule =
    mode === 'daily'
      ? 'Act as a sharp everyday buddy for productivity, writing, messages, plans, and quick explanations.'
      : mode === 'skydive'
        ? `Act as a Skydive deep-exploration mentor for ${selectedClass} (${educationBoard}). Break the concept down clearly with crystal intuition and crisp structure.`
        : `Act as a fast, friendly ${selectedClass} (${educationBoard}) study buddy. Prioritize NCERT accuracy and crisp clarity.`;

  const boardSpec = includeBoard
    ? `

After your reply, append a structured Interactive Board JSON inside a fenced block EXACTLY like this:
\`\`\`skydive-board
{"title":"Short Topic Title","subtitle":"${selectedClass} · Subject","mindmap":[{"id":"m1","title":"Main Branch","summary":"1-line crisp takeaway","children":[{"id":"m1a","title":"Sub point","summary":"Short detail"}]}],"formulas":[{"id":"f1","label":"Formula Name","equation":"V = I \\\\times R","steps":["Step 1"],"unitNote":"SI unit note"}],"table":{"title":"Quick Comparison","headers":["Aspect","A","B"],"rows":[["Row","Val A","Val B"]]},"flashcards":[{"id":"fc1","front":"Short recall question?","back":"Crisp answer."}],"quiz":{"id":"q1","question":"1 crisp MCQ?","options":["A","B","C","D"],"correctIndex":0,"explanation":"1-line explanation."}}
\`\`\`
Only include valid JSON (no comments, no trailing commas). Omit optional keys if not relevant to the question.`
    : '';

  const ytNote = youtubeUrl
    ? `\nNote: User shared a YouTube link (${youtubeUrl}). Be honest that you cannot stream live video audio directly, then help immediately from the topic/title clues or ask for key timestamps/transcript lines.`
    : '';

  return `[CONAN NEURO Persona]
${modeRule}
Tone: Warm, sharp, human, Jarvis-like buddy — never robotic, never preachy.
${langRule}
Format: Give the direct answer FIRST in 2–3 crisp lines, then clean bullet points only if helpful. Use $...$ LaTeX strictly for math/science equations. ZERO filler intros like "Sure, I can help with that!" or "Great question!".${ytNote}${boardSpec}

User message:
${userText.trim()}`;
}

export function stripHiddenBlocks(raw: string): string {
  // Remove complete fenced board/follow-up blocks
  let cleaned = raw
    .replace(/```skydive-board[\s\S]*?```/gi, '')
    .replace(/```follow-ups[\s\S]*?```/gi, '');

  // Hide incomplete trailing ```skydive-board fence while streaming so JSON never flashes
  const openBoardIdx = cleaned.search(/```skydive-board/i);
  if (openBoardIdx !== -1) {
    cleaned = cleaned.slice(0, openBoardIdx);
  }
  const openFollowIdx = cleaned.search(/```follow-ups/i);
  if (openFollowIdx !== -1) {
    cleaned = cleaned.slice(0, openFollowIdx);
  }
  return cleaned.trim();
}

function safeBranches(input: unknown): MindmapBranch[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const parsed: MindmapBranch[] = [];
  input.slice(0, 6).forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const obj = item as Record<string, unknown>;
    const title = typeof obj.title === 'string' ? obj.title.trim() : '';
    if (!title) return;
    parsed.push({
      id: typeof obj.id === 'string' ? obj.id : `mm_${idx}`,
      title,
      summary: typeof obj.summary === 'string' ? obj.summary.trim() : undefined,
      children: safeBranches(obj.children),
    });
  });
  return parsed.length > 0 ? parsed : undefined;
}

function safeFormulas(input: unknown): FormulaCard[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const out: FormulaCard[] = [];
  input.slice(0, 6).forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const obj = item as Record<string, unknown>;
    const label = typeof obj.label === 'string' ? obj.label.trim() : '';
    const equation = typeof obj.equation === 'string' ? obj.equation.trim() : '';
    if (!label || !equation) return;
    const steps = Array.isArray(obj.steps)
      ? obj.steps.filter((s): s is string => typeof s === 'string' && Boolean(s.trim())).slice(0, 5)
      : undefined;
    out.push({
      id: typeof obj.id === 'string' ? obj.id : `f_${idx}`,
      label,
      equation,
      steps: steps && steps.length > 0 ? steps : undefined,
      unitNote: typeof obj.unitNote === 'string' ? obj.unitNote.trim() : undefined,
    });
  });
  return out.length > 0 ? out : undefined;
}

function safeTable(input: unknown): ComparisonTableData | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const obj = input as Record<string, unknown>;
  const headers = Array.isArray(obj.headers)
    ? obj.headers.filter((h): h is string => typeof h === 'string' && Boolean(h.trim())).slice(0, 5)
    : [];
  const rows = Array.isArray(obj.rows)
    ? obj.rows
        .filter((r): r is unknown[] => Array.isArray(r))
        .map((r) => r.map((cell) => String(cell ?? '').trim()).slice(0, headers.length || 5))
        .filter((r) => r.some(Boolean))
        .slice(0, 8)
    : [];
  if (headers.length < 2 || rows.length < 1) return undefined;
  return {
    title: typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : 'Comparison',
    headers,
    rows,
  };
}

function safeFlashcards(input: unknown): FlashcardItem[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const out: FlashcardItem[] = [];
  input.slice(0, 6).forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const obj = item as Record<string, unknown>;
    const front = typeof obj.front === 'string' ? obj.front.trim() : '';
    const back = typeof obj.back === 'string' ? obj.back.trim() : '';
    if (!front || !back) return;
    out.push({
      id: typeof obj.id === 'string' ? obj.id : `fc_${idx}`,
      front,
      back,
    });
  });
  return out.length > 0 ? out : undefined;
}

function safeQuiz(input: unknown): QuizQuestion | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const obj = input as Record<string, unknown>;
  const question = typeof obj.question === 'string' ? obj.question.trim() : '';
  const options = Array.isArray(obj.options)
    ? obj.options.filter((o): o is string => typeof o === 'string' && Boolean(o.trim())).slice(0, 4)
    : [];
  if (!question || options.length < 2) return undefined;
  const rawIdx = Number(obj.correctIndex);
  const correctIndex = Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx < options.length ? rawIdx : 0;
  return {
    id: typeof obj.id === 'string' ? obj.id : 'quiz_1',
    question,
    options,
    correctIndex,
    explanation:
      typeof obj.explanation === 'string' && obj.explanation.trim()
        ? obj.explanation.trim()
        : 'Review the key concept on the board above.',
  };
}

export function extractBoardData(raw: string): SkydiveBoardData | null {
  const match = raw.match(/```skydive-board\s*([\s\S]*?)```/i);
  if (!match?.[1]) return null;
  try {
    const json = JSON.parse(match[1].trim()) as Record<string, unknown>;
    const title = typeof json.title === 'string' && json.title.trim() ? json.title.trim() : 'Interactive Board';
    const mindmap = safeBranches(json.mindmap);
    const formulas = safeFormulas(json.formulas);
    const table = safeTable(json.table);
    const flashcards = safeFlashcards(json.flashcards);
    const quiz = safeQuiz(json.quiz);
    if (!mindmap && !formulas && !table && !flashcards && !quiz) return null;
    return {
      id: `board_${Date.now().toString(36)}`,
      title,
      subtitle: typeof json.subtitle === 'string' ? json.subtitle.trim() : undefined,
      mindmap,
      formulas,
      table,
      flashcards,
      quiz,
    };
  } catch {
    return null;
  }
}

export function deriveContextualFollowUps(hasBoard: boolean, mode: SkydiveMode): string[] {
  if (mode === 'daily') {
    return ['Turn into WhatsApp', 'Make it shorter', 'Save as Checklist'];
  }
  if (hasBoard) {
    return ['Show Visual Board', 'Explain in 10 Seconds', 'Quiz Me (1 Q)'];
  }
  return ['Show Visual Board', 'Explain in 10 Seconds', 'Quiz Me (1 Q)'];
}
