import { retrieveCurriculumContext } from './curriculumKnowledgeBase.js';
import {
  clearModelCooldown,
  getSharedGenAiClient,
  isTransientOverloadError,
  markModelOverloaded,
  orderCandidateModels,
} from './aiRouter.js';

const LEARN_PRIMARY_MODEL = 'gemini-4-hydrogen';
const LEARN_REQUEST_TIMEOUT_MS = 42_000;

const VALID_SUBJECTS = new Set([
  'physics',
  'mathematics',
  'biology',
  'chemistry',
  'history',
  'geography',
  'general',
]);

const VALID_CONTENT_TYPES = new Set([
  'concept',
  'equation',
  'numerical',
  'diagram',
  'table',
  'question',
  'process',
  'event',
]);

const VALID_SHAPES = new Set([
  'box',
  'circle',
  'ellipse',
  'diamond',
  'battery',
  'resistor',
  'bulb',
  'lens',
  'mirror',
  'label',
]);

const VALID_ACCENTS = new Set(['primary', 'muted', 'highlight', 'warn']);
const VALID_EDGE_STYLES = new Set(['solid', 'dashed', 'arrow', 'double-arrow']);
const VALID_CURVE_COLORS = new Set(['#3b82f6', '#60a5fa', '#e2e8f0', '#94a3b8', '#f59e0b', '#10b981']);

function cleanText(val, maxLen, fallback = '') {
  if (typeof val !== 'string') return fallback;
  return val.replace(/\r\n/g, '\n').trim().slice(0, maxLen);
}

function cleanSingleLine(val, maxLen, fallback = '') {
  if (typeof val !== 'string') return fallback;
  return val.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function clampNum(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function repairJsonBackslashes(str) {
  // Repair accidental single backslashes from LaTeX (e.g., \cdot, \sqrt, \alpha, \Omega) that are invalid JSON escapes
  return str.replace(/\\(?!["\\/bfnrtu])/g, '\\\\');
}

function extractJsonPayload(rawText) {
  const trimmed = String(rawText || '').trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const tryParse = (candidate) => {
    try {
      return JSON.parse(candidate);
    } catch {
      return JSON.parse(repairJsonBackslashes(candidate));
    }
  };

  try {
    return tryParse(unfenced);
  } catch {
    const start = unfenced.indexOf('{');
    const end = unfenced.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return tryParse(unfenced.slice(start, end + 1));
    }
    throw new Error('Structured teaching output could not be parsed.');
  }
}

function sanitizeBoardVisual(raw) {
  if (!raw || typeof raw !== 'object') return { kind: 'none' };
  const kind = String(raw.kind || 'none').toLowerCase();

  if (kind === 'graph') {
    const rawCurves = Array.isArray(raw.curves) ? raw.curves : [];
    const curves = rawCurves
      .slice(0, 4)
      .map((c, idx) => ({
        expression: cleanSingleLine(c?.expression, 130),
        label: cleanSingleLine(c?.label, 48, `Curve ${idx + 1}`),
        color: VALID_CURVE_COLORS.has(c?.color)
          ? c.color
          : idx === 0
            ? '#3b82f6'
            : idx === 1
              ? '#e2e8f0'
              : '#60a5fa',
        dashed: Boolean(c?.dashed),
      }))
      .filter((c) => c.expression.length > 0);

    if (curves.length === 0) return { kind: 'none' };

    let xMin = clampNum(raw.xMin, -1000, 1000, -10);
    let xMax = clampNum(raw.xMax, -1000, 1000, 10);
    if (xMax <= xMin) {
      xMin = -10;
      xMax = 10;
    }

    let yMin = clampNum(raw.yMin, -1000, 1000, -10);
    let yMax = clampNum(raw.yMax, -1000, 1000, 10);
    if (yMax <= yMin) {
      yMin = -10;
      yMax = 10;
    }

    const points = (Array.isArray(raw.points) ? raw.points : [])
      .slice(0, 10)
      .map((pt) => ({
        x: clampNum(pt?.x, xMin - 100, xMax + 100, NaN),
        y: clampNum(pt?.y, yMin - 100, yMax + 100, NaN),
        label: cleanSingleLine(pt?.label, 36),
      }))
      .filter((pt) => Number.isFinite(pt.x) && Number.isFinite(pt.y));

    return {
      kind: 'graph',
      title: cleanSingleLine(raw.title, 72, 'Coordinate Graph'),
      subtitle: cleanSingleLine(raw.subtitle, 110) || undefined,
      xMin,
      xMax,
      yMin,
      yMax,
      xLabel: cleanSingleLine(raw.xLabel, 24, 'x'),
      yLabel: cleanSingleLine(raw.yLabel, 24, 'y'),
      curves,
      points,
      note: cleanSingleLine(raw.note, 160) || undefined,
    };
  }

  if (kind === 'diagram') {
    const rawNodes = Array.isArray(raw.nodes) ? raw.nodes : [];
    const seenIds = new Set();
    const nodes = rawNodes
      .slice(0, 18)
      .map((n, idx) => {
        const id = cleanSingleLine(n?.id, 32, `n${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, '_');
        if (!id || seenIds.has(id)) return null;
        seenIds.add(id);
        const shape = VALID_SHAPES.has(n?.shape) ? n.shape : 'box';
        return {
          id,
          label: cleanSingleLine(n?.label, 42, `Node ${idx + 1}`),
          sublabel: cleanSingleLine(n?.sublabel, 48) || undefined,
          shape,
          x: Math.round(clampNum(n?.x, 52, 548, 120 + (idx % 3) * 180)),
          y: Math.round(clampNum(n?.y, 44, 336, 90 + Math.floor(idx / 3) * 110)),
          width: n?.width ? Math.round(clampNum(n.width, 48, 190, 110)) : undefined,
          height: n?.height ? Math.round(clampNum(n.height, 34, 110, 52)) : undefined,
          accent: VALID_ACCENTS.has(n?.accent) ? n.accent : 'muted',
        };
      })
      .filter(Boolean);

    if (nodes.length === 0) return { kind: 'none' };

    const edges = (Array.isArray(raw.edges) ? raw.edges : [])
      .slice(0, 28)
      .map((e) => {
        const from = cleanSingleLine(e?.from, 32).replace(/[^a-zA-Z0-9_-]/g, '_');
        const to = cleanSingleLine(e?.to, 32).replace(/[^a-zA-Z0-9_-]/g, '_');
        if (!seenIds.has(from) || !seenIds.has(to) || from === to) return null;
        return {
          from,
          to,
          label: cleanSingleLine(e?.label, 34) || undefined,
          style: VALID_EDGE_STYLES.has(e?.style) ? e.style : 'arrow',
        };
      })
      .filter(Boolean);

    return {
      kind: 'diagram',
      title: cleanSingleLine(raw.title, 72, 'Concept Diagram'),
      subtitle: cleanSingleLine(raw.subtitle, 110) || undefined,
      nodes,
      edges,
      caption: cleanSingleLine(raw.caption, 180) || undefined,
    };
  }

  if (kind === 'flowchart') {
    const steps = (Array.isArray(raw.steps) ? raw.steps : [])
      .slice(0, 8)
      .map((s, idx) => ({
        id: cleanSingleLine(s?.id, 24, `s${idx + 1}`),
        title: cleanSingleLine(s?.title, 54, `Stage ${idx + 1}`),
        detail: cleanSingleLine(s?.detail, 140),
        branch: cleanSingleLine(s?.branch, 48) || undefined,
      }))
      .filter((s) => s.title || s.detail);
    if (steps.length === 0) return { kind: 'none' };
    return {
      kind: 'flowchart',
      title: cleanSingleLine(raw.title, 72, 'Process Flowchart'),
      subtitle: cleanSingleLine(raw.subtitle, 110) || undefined,
      direction: raw.direction === 'horizontal' ? 'horizontal' : 'vertical',
      steps,
    };
  }

  if (kind === 'steps') {
    const steps = (Array.isArray(raw.steps) ? raw.steps : [])
      .slice(0, 10)
      .map((s, idx) => ({
        stepNumber: idx + 1,
        title: cleanSingleLine(s?.title, 64, `Step ${idx + 1}`),
        expression: cleanText(s?.expression, 240) || undefined,
        explanation: cleanSingleLine(s?.explanation, 220),
        result: cleanSingleLine(s?.result, 120) || undefined,
      }))
      .filter((s) => s.explanation || s.expression);
    if (steps.length === 0) return { kind: 'none' };
    return {
      kind: 'steps',
      title: cleanSingleLine(raw.title, 72, 'Step-by-Step Solution'),
      subtitle: cleanSingleLine(raw.subtitle, 110) || undefined,
      given: (Array.isArray(raw.given) ? raw.given : [])
        .map((g) => cleanSingleLine(g, 90))
        .filter(Boolean)
        .slice(0, 6),
      steps,
      finalAnswer: cleanSingleLine(raw.finalAnswer, 140) || undefined,
    };
  }

  if (kind === 'table') {
    const headers = (Array.isArray(raw.headers) ? raw.headers : [])
      .map((h) => cleanSingleLine(h, 48))
      .filter(Boolean)
      .slice(0, 5);
    const rows = (Array.isArray(raw.rows) ? raw.rows : [])
      .slice(0, 10)
      .map((r) =>
        (Array.isArray(r) ? r : [])
          .slice(0, headers.length || 5)
          .map((cell) => cleanSingleLine(String(cell ?? ''), 120)),
      )
      .filter((r) => r.some(Boolean));
    if (headers.length < 2 || rows.length === 0) return { kind: 'none' };
    return {
      kind: 'table',
      title: cleanSingleLine(raw.title, 72, 'Comparison Table'),
      subtitle: cleanSingleLine(raw.subtitle, 110) || undefined,
      headers,
      rows,
      caption: cleanSingleLine(raw.caption, 160) || undefined,
    };
  }

  if (kind === 'timeline') {
    const events = (Array.isArray(raw.events) ? raw.events : [])
      .slice(0, 8)
      .map((ev) => ({
        period: cleanSingleLine(ev?.period, 32, 'Stage'),
        title: cleanSingleLine(ev?.title, 68),
        detail: cleanSingleLine(ev?.detail, 170),
        significance: cleanSingleLine(ev?.significance, 110) || undefined,
      }))
      .filter((ev) => ev.title);
    if (events.length === 0) return { kind: 'none' };
    return {
      kind: 'timeline',
      title: cleanSingleLine(raw.title, 72, 'Timeline'),
      subtitle: cleanSingleLine(raw.subtitle, 110) || undefined,
      events,
    };
  }

  if (kind === 'equations') {
    const equations = (Array.isArray(raw.equations) ? raw.equations : [])
      .slice(0, 6)
      .map((eq) => ({
        name: cleanSingleLine(eq?.name, 56, 'Formula'),
        latex: cleanText(eq?.latex, 180),
        note: cleanSingleLine(eq?.note, 130) || undefined,
        variables: (Array.isArray(eq?.variables) ? eq.variables : [])
          .slice(0, 8)
          .map((v) => ({
            symbol: cleanSingleLine(v?.symbol, 18),
            meaning: cleanSingleLine(v?.meaning, 68),
            unit: cleanSingleLine(v?.unit, 28) || undefined,
          }))
          .filter((v) => v.symbol && v.meaning),
      }))
      .filter((eq) => eq.latex);
    if (equations.length === 0) return { kind: 'none' };
    return {
      kind: 'equations',
      title: cleanSingleLine(raw.title, 72, 'Key Equations & Variables'),
      subtitle: cleanSingleLine(raw.subtitle, 110) || undefined,
      equations,
    };
  }

  return { kind: 'none' };
}

function sanitizeQuickQuiz(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const question = cleanSingleLine(raw.question, 220);
  const options = (Array.isArray(raw.options) ? raw.options : [])
    .map((o) => cleanSingleLine(String(o ?? ''), 120))
    .filter(Boolean)
    .slice(0, 4);
  if (!question || options.length < 2) return null;
  const correctIndex = Math.min(
    options.length - 1,
    Math.max(0, Math.floor(Number(raw.correctIndex) || 0)),
  );
  const explanation = cleanSingleLine(
    raw.explanation,
    220,
    'Review the core step above to see why this option holds.',
  );
  return { question, options, correctIndex, explanation };
}

function buildTeachingSystemInstruction({
  mode,
  language,
  selectedClass,
  board,
  action,
  curriculumContext,
}) {
  const modeGuidance =
    mode === 'topper'
      ? 'TOPPER MODE: Focus on NCERT-accurate keywords, exact formulas with SI units, CBSE/ICSE marking-scheme structure, and high-yield exam traps.'
      : mode === 'deep'
        ? 'DEEP MODE: Go deeper into first-principles intuition, why each law or step works, edge cases, and real-world/scientific connections.'
        : 'FRIEND MODE: Talk like a smart, warm topper sitting next to a friend. Short, crystal-clear, conversational sentences with an everyday analogy. Zero heavy jargon unless defined immediately.';

  const langGuidance =
    language === 'hindi'
      ? 'LANGUAGE: Explain in clear, natural Hindi (Devanagari) while keeping standard NCERT scientific/math terms and formulas intact.'
      : language === 'english'
        ? 'LANGUAGE: Explain in crisp, natural Indian classroom English. Short sentences, warm human tone.'
        : 'LANGUAGE: Explain in natural, easy-to-follow Hinglish (Roman Hindi + standard English NCERT technical terms), just like an Indian topper explaining to a classmate.';

  const actionGuidance = {
    teach_selection:
      'The student selected a specific portion of their textbook/document and clicked TEACH ME. Read the selected region (image and/or text) carefully, identify what it is (concept, numerical, equation, diagram, table, reaction, historical event), and teach it clearly.',
    follow_up:
      'Answer the student’s follow-up question (typed or spoken via voice) while maintaining full continuity with the document selection and prior conversation.',
    explain_again:
      'The student did not fully get the previous explanation. Explain the EXACT same concept from a brand-new angle with a fresh analogy — NEVER repeat the previous wording.',
    make_simpler:
      'Break the concept down to its simplest possible level using a super relatable everyday example, 3 short steps max, zero intimidation.',
    give_example:
      'Give one concrete, memorable solved example or real-life application of the concept currently being studied.',
    show_diagram:
      'The student specifically asked for a visual diagram/graph/flowchart on the Teaching Board! You MUST populate boardVisual with a rich, accurate, well-labelled diagram, graph, flowchart, or timeline (NEVER return kind: "none").',
    ask_question:
      'Ask the student ONE smart conceptual check question based on what you just taught, and populate quickQuiz with 4 clean options, correctIndex, and explanation.',
  }[action] || 'Teach the selected content clearly and concisely.';

  const lines = [
    'IDENTITY & ROLE',
    'You are CONAN LEARN — an intelligent personal AI teacher inside CONAN AI.',
    `Student Profile: ${selectedClass} (${board}).`,
    modeGuidance,
    langGuidance,
    '',
    'CORE TEACHING RULES',
    '- Objective is genuine UNDERSTANDING, not dumping long paragraphs.',
    '- Keep explanationMarkdown tight, scannable, and natural (typically 60–180 words unless DEEP MODE or a multi-step numerical requires slightly more).',
    '- Use LaTeX ($...$ and $$...$$) inside explanationMarkdown when writing math or chemistry equations.',
    '- Write spokenScript as natural, conversational speech (40–130 words) meant to be read aloud by text-to-speech. NEVER put raw LaTeX backslashes (\\frac, \\sqrt, $), markdown asterisks (**), or bullet characters inside spokenScript — speak formulas naturally (e.g., "V equals I times R", "x squared minus 4").',
    '- NEVER invent facts, wrong SI units, or fake textbook citations. If an uploaded crop is blurry or cut off, politely say what is visible and ask the student to re-select a slightly wider area.',
    '- Choose the BEST boardVisual format ONLY when it genuinely helps understanding:',
    '  * Mathematics / Physics curves, functions, quadratics, trig, motion graphs -> kind: "graph" with valid JS-free math expressions using x (e.g., "x^2 - 4*x + 3", "sin(x)", "2*x + 1", "1/x"). Always set clean xMin, xMax, yMin, yMax and key points (roots, vertex, intercepts).',
    '  * Physics circuits, optics rays, Biology labelled structures, Chemistry mechanisms, Geography systems -> kind: "diagram" using nodes (coordinates strictly within x: 70..530, y: 55..325, well spaced so boxes NEVER overlap!) and edges connecting node IDs.',
    '  * Biology processes, Chemistry synthesis steps, cause-effect logic -> kind: "flowchart" with 3–6 crisp sequential stages.',
    '  * Step-by-step Maths / Physics / Chemistry numericals & derivations -> kind: "steps" with given[], steps[] (each explaining WHY the step is performed), and finalAnswer.',
    '  * Comparisons (e.g., Arteries vs Veins, Mitosis vs Meiosis, Weather vs Climate, Acids vs Bases) -> kind: "table".',
    '  * History events / revolutions / dynasties -> kind: "timeline".',
    '  * Formula sheets / Physics-Chemistry laws with variable & SI unit breakdowns -> kind: "equations".',
    '  * Simple quick clarifications where text alone is best -> kind: "none".',
    '',
    'CURRENT STUDENT INTENT',
    actionGuidance,
    '',
    'STRICT JSON OUTPUT FORMAT',
    'Respond with ONLY a valid JSON object matching this exact structure (no markdown fences outside JSON):',
    '{',
    '  "detectedSubject": "physics" | "mathematics" | "biology" | "chemistry" | "history" | "geography" | "general",',
    '  "detectedTopic": "Short 2-6 word topic title",',
    '  "contentType": "concept" | "equation" | "numerical" | "diagram" | "table" | "question" | "process" | "event",',
    '  "explanationMarkdown": "Crisp conversational explanation in Markdown + LaTeX",',
    '  "spokenScript": "Natural speech-ready explanation with zero LaTeX/markdown syntax",',
    '  "keyTakeaways": ["Takeaway 1", "Takeaway 2"],',
    '  "understandingPrompt": "Samajh aaya? (or short natural check question)",',
    '  "quickQuiz": null | { "question": "...", "options": ["A", "B", "C", "D"], "correctIndex": 0, "explanation": "..." },',
    '  "boardVisual": { ... one of the schemas below ... }',
    '}',
    '',
    'BOARD VISUAL SCHEMAS (pick exact one):',
    '- {"kind":"none"}',
    '- {"kind":"graph","title":"...","subtitle":"...","xMin":-6,"xMax":6,"yMin":-6,"yMax":10,"xLabel":"x","yLabel":"y","curves":[{"expression":"x^2 - 2*x - 3","label":"y = x² - 2x - 3","color":"#3b82f6","dashed":false}],"points":[{"x":1,"y":-4,"label":"Vertex (1, -4)"}],"note":"..."}',
    '- {"kind":"diagram","title":"...","subtitle":"...","nodes":[{"id":"bat","label":"Battery (12V)","sublabel":"EMF source","shape":"battery","x":110,"y":190,"accent":"primary"},{"id":"r1","label":"Resistor R₁","sublabel":"4 Ω","shape":"resistor","x":300,"y":100,"accent":"highlight"},{"id":"bulb","label":"Lamp","sublabel":"Load","shape":"bulb","x":490,"y":190,"accent":"muted"}],"edges":[{"from":"bat","to":"r1","label":"I = 2 A","style":"arrow"},{"from":"r1","to":"bulb","style":"arrow"},{"from":"bulb","to":"bat","label":"Return","style":"solid"}],"caption":"..."}',
    '  Allowed node shapes: "box", "circle", "ellipse", "diamond", "battery", "resistor", "bulb", "lens", "mirror", "label".',
    '  Keep nodes spaced at least 135px apart horizontally and 90px vertically inside x:[85..515], y:[60..320].',
    '- {"kind":"flowchart","title":"...","subtitle":"...","direction":"vertical","steps":[{"id":"s1","title":"...","detail":"...","branch":"optional condition"}]}',
    '- {"kind":"steps","title":"...","subtitle":"...","given":["u = -20 cm","f = -10 cm"],"steps":[{"title":"Apply Mirror Formula","expression":"\\\\frac{1}{f} = \\\\frac{1}{v} + \\\\frac{1}{u}","explanation":"Why this formula applies...","result":"v = -20 cm"}],"finalAnswer":"Image forms 20 cm in front of the mirror"}',
    '- {"kind":"table","title":"...","subtitle":"...","headers":["Feature","Option A","Option B"],"rows":[["Row 1","Val A","Val B"]],"caption":"..."}',
    '- {"kind":"timeline","title":"...","subtitle":"...","events":[{"period":"1919","title":"...","detail":"...","significance":"..."}]}',
    '- {"kind":"equations","title":"...","subtitle":"...","equations":[{"name":"Ohm’s Law","latex":"V = I \\\\cdot R","note":"Valid at constant temperature","variables":[{"symbol":"V","meaning":"Potential difference","unit":"Volt (V)"}]}]}',
  ];

  if (curriculumContext) {
    lines.push('', 'VERIFIED CURRICULUM GROUNDING', curriculumContext);
  }

  return lines.join('\n');
}

export async function generateConanLearnLesson({
  imageBase64,
  imageMimeType,
  extractedText,
  surroundingContext,
  documentName,
  pageNumber,
  totalPages,
  studentQuestion,
  mode,
  language,
  selectedClass,
  board,
  action,
  history,
}) {
  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  const { sdk, ai } = await getSharedGenAiClient(apiKey);
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const groundingQuery = [extractedText, studentQuestion, documentName].filter(Boolean).join(' ');
  const curriculum = retrieveCurriculumContext({
    prompt: groundingQuery,
    recentHistoryText: surroundingContext || '',
    selectedClass,
    board,
  });

  const systemInstruction = buildTeachingSystemInstruction({
    mode,
    language,
    selectedClass,
    board,
    action,
    curriculumContext: curriculum?.text || '',
  });

  const userParts = [];

  if (imageBase64 && imageMimeType) {
    userParts.push({
      inlineData: {
        mimeType: imageMimeType,
        data: imageBase64,
      },
    });
  }

  const contextLines = [];
  if (documentName) {
    contextLines.push(
      `Document: ${documentName}${pageNumber ? ` (Page ${pageNumber}${totalPages ? ` of ${totalPages}` : ''})` : ''}`,
    );
  }
  if (extractedText) {
    contextLines.push(`Selected Region Text:\n${extractedText}`);
  }
  if (surroundingContext) {
    contextLines.push(`Surrounding Page Context (for reference only — focus on the selected region):\n${surroundingContext}`);
  }
  if (Array.isArray(history) && history.length > 0) {
    const recent = history
      .slice(-6)
      .map((h) => `${h.role === 'student' ? 'Student' : 'CONAN'}: ${cleanSingleLine(h.text, 480)}`)
      .join('\n');
    contextLines.push(`Recent Conversation Context:\n${recent}`);
  }
  if (studentQuestion) {
    contextLines.push(`Student Question / Request:\n${studentQuestion}`);
  } else if (action === 'teach_selection') {
    contextLines.push(
      'Student Action: Pressed TEACH ME on the selected document region. Explain what is shown clearly and pick the most helpful visual board representation.',
    );
  } else {
    contextLines.push(`Student Action: ${action}`);
  }

  userParts.push({ text: contextLines.join('\n\n') });

  const contents = [{ role: 'user', parts: userParts }];
  const baseCandidates = orderCandidateModels(LEARN_PRIMARY_MODEL);
  // Up to 3 attempts alternating primary & fallback with short backoff for transient 503 high-demand spikes
  const attemptSchedule =
    baseCandidates.length >= 2
      ? [baseCandidates[0], baseCandidates[1], baseCandidates[0]]
      : [baseCandidates[0], baseCandidates[0]];
  let lastError = null;

  for (let attemptIdx = 0; attemptIdx < attemptSchedule.length; attemptIdx++) {
    const modelId = attemptSchedule[attemptIdx];
    if (attemptIdx > 0) {
      await new Promise((resolve) => setTimeout(resolve, attemptIdx === 1 ? 650 : 1400));
    }
    try {
      let rawText = '';
      if (ai) {
        const config = {
          systemInstruction,
          responseMimeType: 'application/json',
          abortSignal: AbortSignal.timeout(LEARN_REQUEST_TIMEOUT_MS),
        };
        if (modelId === 'gemini-4-hydrogen') {
          config.thinkingConfig = {
            thinkingLevel:
              mode === 'friend'
                ? (sdk?.ThinkingLevel?.LOW ?? 'LOW')
                : (sdk?.ThinkingLevel?.MEDIUM ?? 'MEDIUM'),
          };
        }

        const response = await ai.models.generateContent({
          model: modelId,
          contents,
          config,
        });
        rawText = (response?.text || '').trim();
      } else {
        const restUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent`;
        const generationConfig = {
          responseMimeType: 'application/json',
        };
        if (modelId === 'gemini-4-hydrogen') {
          generationConfig.thinkingConfig = {
            thinkingLevel: mode === 'friend' ? 'LOW' : 'MEDIUM',
          };
        }
        const restRes = await fetch(restUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
            'User-Agent': 'aistudio-build',
          },
          body: JSON.stringify({
            contents,
            systemInstruction: { parts: [{ text: systemInstruction }] },
            generationConfig,
          }),
          signal: AbortSignal.timeout(LEARN_REQUEST_TIMEOUT_MS),
        });
        if (!restRes.ok) {
          const errText = await restRes.text().catch(() => '');
          throw new Error(`Gemini REST ${restRes.status}: ${errText.slice(0, 240)}`);
        }
        const restJson = await restRes.json();
        const partsOut = restJson?.candidates?.[0]?.content?.parts || [];
        rawText = partsOut
          .filter((p) => typeof p?.text === 'string' && !p?.thought)
          .map((p) => p.text)
          .join('')
          .trim();
      }

      clearModelCooldown(modelId);
      if (!rawText) {
        throw new Error('CONAN LEARN returned an empty teaching response.');
      }

      const parsed = extractJsonPayload(rawText);
      const detectedSubject = VALID_SUBJECTS.has(String(parsed?.detectedSubject || '').toLowerCase())
        ? String(parsed.detectedSubject).toLowerCase()
        : 'general';
      const contentType = VALID_CONTENT_TYPES.has(String(parsed?.contentType || '').toLowerCase())
        ? String(parsed.contentType).toLowerCase()
        : 'concept';

      const explanationMarkdown = cleanText(
        parsed?.explanationMarkdown,
        4500,
        'Let us walk through this selection step by step.',
      );
      const spokenScript = cleanText(
        parsed?.spokenScript,
        2400,
        explanationMarkdown.replace(/[$*_#`]/g, ''),
      );
      const keyTakeaways = (Array.isArray(parsed?.keyTakeaways) ? parsed.keyTakeaways : [])
        .map((t) => cleanSingleLine(String(t ?? ''), 150))
        .filter(Boolean)
        .slice(0, 4);

      const boardVisual = sanitizeBoardVisual(parsed?.boardVisual);
      const quickQuiz = sanitizeQuickQuiz(parsed?.quickQuiz);
      const understandingPrompt = cleanSingleLine(
        parsed?.understandingPrompt,
        120,
        language === 'english' ? 'Did that make sense?' : 'Samajh aaya?',
      );

      return {
        ok: true,
        detectedSubject,
        detectedTopic: cleanSingleLine(parsed?.detectedTopic, 72, 'Selected Study Concept'),
        contentType,
        explanationMarkdown,
        spokenScript,
        keyTakeaways,
        boardVisual,
        understandingPrompt,
        quickQuiz,
        modelUsed: modelId,
      };
    } catch (err) {
      lastError = err;
      const errMsg = err?.message || String(err);
      console.warn(`[CONAN LEARN] attempt=${attemptIdx + 1} model=${modelId} failed: ${errMsg.slice(0, 220)}`);
      if (/API_KEY_INVALID|PERMISSION_DENIED|GEMINI_API_KEY/i.test(errMsg)) {
        throw err;
      }
      if (isTransientOverloadError(errMsg)) {
        markModelOverloaded(modelId);
      }
      continue;
    }
  }

  throw lastError || new Error('CONAN LEARN is temporarily busy. Please try again in a moment.');
}
