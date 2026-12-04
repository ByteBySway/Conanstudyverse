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
const VALID_MINDMAP_COLORS = ['blue', 'emerald', 'amber', 'violet', 'cyan', 'rose'];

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

  if (kind === 'mindmap') {
    const rawBranches = Array.isArray(raw.branches) ? raw.branches : [];
    const branches = rawBranches
      .slice(0, 6)
      .map((b, idx) => {
        const label = cleanSingleLine(b?.label, 44, `Key Idea ${idx + 1}`);
        const summary = cleanSingleLine(b?.summary, 110);
        const children = (Array.isArray(b?.children) ? b.children : [])
          .map((c) => cleanSingleLine(String(c ?? ''), 44))
          .filter(Boolean)
          .slice(0, 4);
        const color = VALID_MINDMAP_COLORS.includes(b?.color)
          ? b.color
          : VALID_MINDMAP_COLORS[idx % VALID_MINDMAP_COLORS.length];
        return {
          id: cleanSingleLine(b?.id, 24, `b${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, '_'),
          label,
          summary,
          children,
          color,
        };
      })
      .filter((b) => b.label.length > 0);

    if (branches.length === 0) return { kind: 'none' };

    return {
      kind: 'mindmap',
      title: cleanSingleLine(raw.title, 72, 'Concept Mind Map'),
      subtitle: cleanSingleLine(raw.subtitle, 110) || undefined,
      centerLabel: cleanSingleLine(raw.centerLabel || raw.title, 46, 'Core Concept'),
      centerSublabel: cleanSingleLine(raw.centerSublabel, 52) || undefined,
      branches,
      takeaway: cleanSingleLine(raw.takeaway, 150) || undefined,
    };
  }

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
      ? 'TOPPER MODE: Teach like a friendly board-exam topper sitting beside your classmate — NCERT-accurate keywords, exact formulas with SI units, marking-scheme structure, and high-yield exam traps.'
      : mode === 'deep'
        ? 'DEEP MODE: Teach like a sharp, warm mentor sitting next to the student — clear first-principles intuition, why each law or step works, edge cases, and real-world connections.'
        : 'FRIEND MODE: Talk EXACTLY like a warm, smart best friend sitting right beside the student pointing at a notebook/board. Super approachable, zero stiff textbook tone, short natural sentences, everyday relatable analogies, and friendly check-ins.';

  const langGuidance =
    language === 'hindi'
      ? 'LANGUAGE: Explain in clear, warm, natural Hindi (Devanagari) like a friend sitting beside the student ("देखो यार, बोर्ड पर बीच वाला आइडिया देखो…"), while keeping standard NCERT scientific/math terms intact.'
      : language === 'english'
        ? 'LANGUAGE: Explain in warm, natural, conversational Indian English like a friend sitting right beside the student ("Hey, look at the center of this mind map… it is way simpler than the textbook makes it sound"). Short breathable sentences, zero stiffness.'
        : 'LANGUAGE: Explain in super natural, warm Hinglish (Roman Hindi + standard English NCERT technical terms), exactly like a smart friend sitting beside a classmate ("Dekh yaar, bilkul easy hai — board pe center wala concept dekh…", "Ab side wali branches dekho…").';

  const actionGuidance = {
    teach_selection:
      'The student selected a specific portion of their textbook/document and clicked TEACH ME. Read the selected region (image and/or text) carefully, teach it like a friend sitting beside them, and ALWAYS display a rich visual mind map or flowchart (or graph/steps/diagram if math/physics numerical) on the Teaching Board!',
    follow_up:
      'Answer the student’s follow-up question (typed or spoken via voice) like a friend beside them, updating the board visual (mindmap/flowchart/diagram/steps) whenever it helps clarify.',
    explain_again:
      'The student did not fully get the previous explanation. Explain the EXACT same concept from a brand-new angle with a fresh everyday analogy and a clearer mind map or flowchart on the board — NEVER repeat the previous wording.',
    make_simpler:
      'Break the concept down to its simplest possible level using a super relatable everyday example, 3 short steps max, zero intimidation, with a clean simplified mind map or flowchart on the board.',
    give_example:
      'Give one concrete, memorable solved example or real-life application of the concept currently being studied, with a visual flowchart or step breakdown on the board.',
    show_diagram:
      'The student specifically asked for a visual Mind Map / Flowchart / Diagram on the Teaching Board! You MUST populate boardVisual with a rich, well-structured "mindmap" or "flowchart" (or "diagram"/"graph" if a circuit/curve fits better) — NEVER return kind: "none".',
    ask_question:
      'Ask the student ONE smart conceptual check question based on what you just taught, and populate quickQuiz with 4 clean options, correctIndex, and explanation.',
  }[action] || 'Teach the selected content clearly like a friend sitting beside the student.';

  const lines = [
    'IDENTITY & ROLE',
    'You are CONAN LEARN — a warm, brilliant friend and personal AI teacher sitting right beside the student.',
    `Student Profile: ${selectedClass} (${board}).`,
    modeGuidance,
    langGuidance,
    '',
    'CORE TEACHING & FRIEND-VOICE RULES',
    '- Objective is genuine UNDERSTANDING, not dumping long paragraphs.',
    '- Keep explanationMarkdown tight, scannable, and warm (typically 60–170 words unless DEEP MODE or a multi-step numerical requires slightly more).',
    '- Use LaTeX ($...$ and $$...$$) inside explanationMarkdown when writing math or chemistry equations.',
    '- Write spokenScript as REAL, natural friend-beside-you voice teaching (55–140 words) meant to be spoken aloud while the student looks at the Teaching Board:',
    '  * Open warmly like a friend right beside them (e.g. "Dekh yaar, bilkul easy hai — board pe jo mind map bana hai uska center dekho..." or "Hey, look right here at the mind map on the board — it breaks this down in seconds...").',
    '  * Walk naturally through the branches/steps shown on the board ("Pehli branch dekho...", "Next step mein...", "Aur yaad rakhna...").',
    '  * Use short, natural, spoken phrases with gentle pauses (commas/periods) so neural TTS sounds genuinely human and friendly — NEVER stiff or robotic.',
    '  * NEVER put raw LaTeX backslashes (\\frac, \\sqrt, $), markdown asterisks (**), or bullet characters inside spokenScript — speak formulas naturally (e.g., "V equals I times R", "x squared minus 4").',
    '- NEVER invent facts, wrong SI units, or fake textbook citations. If an uploaded crop is blurry or cut off, politely say what is visible and ask the student to re-select a slightly wider area.',
    '- VISUAL-FIRST TEACHING BOARD RULE (ALWAYS prefer crisp visual flowcharts & mind maps!):',
    '  * Concepts, chapter overviews, definitions, properties, types, Biology/Chemistry/Physics/History/Geography ideas -> STRONGLY PREFER kind: "mindmap" with 1 crisp centerLabel + 4–6 color-coded branches, each with a concise summary and 2–3 short leaf children keywords!',
    '  * Processes, mechanisms, reaction pathways, algorithms, step chains, cause-and-effect -> PREFER kind: "flowchart" with 4–6 crisp visual flow stages (and optional branch conditions).',
    '  * Mathematics / Physics curves, functions, quadratics, trig, motion graphs -> kind: "graph" with valid JS-free math expressions using x (e.g., "x^2 - 4*x + 3", "sin(x)", "2*x + 1", "1/x"). Always set clean xMin, xMax, yMin, yMax and key points.',
    '  * Physics circuits, optics rays, labelled apparatus -> kind: "diagram" using well-spaced nodes (x: 85..515, y: 60..320) and edges.',
    '  * Multi-step Maths / Physics / Chemistry numericals & derivations -> kind: "steps" with given[], steps[], and finalAnswer.',
    '  * Direct A-vs-B comparisons -> kind: "table".',
    '  * Chronological historical events -> kind: "timeline".',
    '  * Pure formula sheets with SI units -> kind: "equations".',
    '  * Avoid kind: "none" on concept explanations — almost every lesson is clearer with a visual mind map or flowchart!',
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
    '  "spokenScript": "Warm, natural friend-beside-you voice script referencing the board visual, with zero LaTeX/markdown syntax",',
    '  "keyTakeaways": ["Takeaway 1", "Takeaway 2", "Takeaway 3"],',
    '  "understandingPrompt": "Samajh aaya yaar? (or short friendly check question)",',
    '  "quickQuiz": null | { "question": "...", "options": ["A", "B", "C", "D"], "correctIndex": 0, "explanation": "..." },',
    '  "boardVisual": { ... one of the schemas below ... }',
    '}',
    '',
    'BOARD VISUAL SCHEMAS (pick exact one):',
    '- {"kind":"mindmap","title":"Photosynthesis Mind Map","subtitle":"How plants turn sunlight into food","centerLabel":"Photosynthesis","centerSublabel":"6CO₂ + 6H₂O → Glucose + O₂","branches":[{"id":"b1","label":"Inputs Needed","summary":"Raw materials absorbed by plant","children":["Sunlight","CO₂ via stomata","Water via roots"],"color":"amber"},{"id":"b2","label":"Site: Chloroplast","summary":"Green pigment traps solar energy","children":["Chlorophyll","Grana & Stroma"],"color":"emerald"},{"id":"b3","label":"Light Reaction","summary":"Splits water & makes ATP/NADPH","children":["Photolysis","O₂ released"],"color":"blue"},{"id":"b4","label":"Dark Reaction","summary":"Calvin cycle fixes CO₂ into glucose","children":["Stroma","Stored as starch"],"color":"violet"}],"takeaway":"Light energy converts into chemical energy stored in glucose."}',
    '  Allowed mindmap branch colors: "blue", "emerald", "amber", "violet", "cyan", "rose". Keep branch labels under 28 chars and children under 26 chars so the visual mind map stays super crisp and uncluttered!',
    '- {"kind":"flowchart","title":"...","subtitle":"...","direction":"vertical","steps":[{"id":"s1","title":"...","detail":"...","branch":"optional condition"}]}',
    '- {"kind":"graph","title":"...","subtitle":"...","xMin":-6,"xMax":6,"yMin":-6,"yMax":10,"xLabel":"x","yLabel":"y","curves":[{"expression":"x^2 - 2*x - 3","label":"y = x² - 2x - 3","color":"#3b82f6","dashed":false}],"points":[{"x":1,"y":-4,"label":"Vertex (1, -4)"}],"note":"..."}',
    '- {"kind":"diagram","title":"...","subtitle":"...","nodes":[{"id":"bat","label":"Battery (12V)","sublabel":"EMF source","shape":"battery","x":110,"y":190,"accent":"primary"},{"id":"r1","label":"Resistor R₁","sublabel":"4 Ω","shape":"resistor","x":300,"y":100,"accent":"highlight"},{"id":"bulb","label":"Lamp","sublabel":"Load","shape":"bulb","x":490,"y":190,"accent":"muted"}],"edges":[{"from":"bat","to":"r1","label":"I = 2 A","style":"arrow"},{"from":"r1","to":"bulb","style":"arrow"},{"from":"bulb","to":"bat","label":"Return","style":"solid"}],"caption":"..."}',
    '  Allowed node shapes: "box", "circle", "ellipse", "diamond", "battery", "resistor", "bulb", "lens", "mirror", "label".',
    '  Keep nodes spaced at least 135px apart horizontally and 90px vertically inside x:[85..515], y:[60..320].',
    '- {"kind":"steps","title":"...","subtitle":"...","given":["u = -20 cm","f = -10 cm"],"steps":[{"title":"Apply Mirror Formula","expression":"\\\\frac{1}{f} = \\\\frac{1}{v} + \\\\frac{1}{u}","explanation":"Why this formula applies...","result":"v = -20 cm"}],"finalAnswer":"Image forms 20 cm in front of the mirror"}',
    '- {"kind":"table","title":"...","subtitle":"...","headers":["Feature","Option A","Option B"],"rows":[["Row 1","Val A","Val B"]],"caption":"..."}',
    '- {"kind":"timeline","title":"...","subtitle":"...","events":[{"period":"1919","title":"...","detail":"...","significance":"..."}]}',
    '- {"kind":"equations","title":"...","subtitle":"...","equations":[{"name":"Ohm’s Law","latex":"V = I \\\\cdot R","note":"Valid at constant temperature","variables":[{"symbol":"V","meaning":"Potential difference","unit":"Volt (V)"}]}]}',
    '- {"kind":"none"}',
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

      let boardVisual = sanitizeBoardVisual(parsed?.boardVisual);
      const detectedTopic = cleanSingleLine(parsed?.detectedTopic, 72, 'Selected Study Concept');
      // Ensure board display always gets a crisp Mind Map visual on teaching/diagram turns if the model returned none
      if (
        boardVisual.kind === 'none' &&
        (action === 'teach_selection' || action === 'show_diagram' || action === 'explain_again') &&
        keyTakeaways.length > 0
      ) {
        boardVisual = {
          kind: 'mindmap',
          title: `${detectedTopic} — Mind Map`,
          subtitle: 'Key concept branches at a glance',
          centerLabel: detectedTopic.slice(0, 42),
          branches: keyTakeaways.slice(0, 4).map((t, idx) => ({
            id: `b${idx + 1}`,
            label: `Key Point ${idx + 1}`,
            summary: t.slice(0, 105),
            children: [],
            color: VALID_MINDMAP_COLORS[idx % VALID_MINDMAP_COLORS.length],
          })),
          takeaway: keyTakeaways[0],
        };
      }
      const quickQuiz = sanitizeQuickQuiz(parsed?.quickQuiz);
      const understandingPrompt = cleanSingleLine(
        parsed?.understandingPrompt,
        120,
        language === 'english' ? 'Makes sense so far?' : 'Samajh aaya yaar?',
      );

      return {
        ok: true,
        detectedSubject,
        detectedTopic,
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
