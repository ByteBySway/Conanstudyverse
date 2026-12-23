import type {
  BoardElement,
  BoardStep,
  ClassroomLanguage,
  ClassroomLesson,
  ClassroomMode,
  DiagramEdge,
  DiagramNode,
  MindmapNodeItem,
} from './types';

export function buildClassroomPrompt(params: {
  userText: string;
  mode: ClassroomMode;
  language: ClassroomLanguage;
  selectedClass: string;
  educationBoard: string;
  forceLesson?: boolean;
  documentContext?: string;
}): string {
  const { userText, mode, language, selectedClass, educationBoard, forceLesson, documentContext } = params;
  const shouldBuildBoard =
    Boolean(forceLesson) || mode === 'board' || mode === 'math' || mode === 'science';

  const langHint =
    language === 'hi-IN'
      ? 'Respond in crisp, friendly Hindi (Devanagari).'
      : language === 'en-IN'
        ? 'Respond in clear, warm Indian English.'
        : 'Respond in natural, conversational Hinglish (like a sharp, warm personal teacher).';

  const modeHints: Record<ClassroomMode, string> = {
    explain:
      'Explain clearly like a calm, sharp mentor. Start with a 2-line intuition summary, then concise key points.',
    board:
      'Teach directly on the Interactive Board! Keep chat reply concise (2–3 lines) and place structured diagrams, flowcharts, tables, equations, and synchronized spoken steps inside classroom-lesson JSON.',
    voice:
      'Voice Tutor mode: Keep chat reply super conversational, natural, short, and spoken-friendly (3–4 punchy sentences, no markdown clutter).',
    live:
      'Live Desktop mode: Keep responses crisp, grounded in the visible screen/camera frame, and synchronized with on-screen annotations.',
    document:
      'Document Understanding mode: Explain ONLY the specific selected section or question provided. Be crisp, accurate, and connect it to the concept.',
    math:
      'Mathematics mode: Show clean step-by-step LaTeX derivations, highlight every substitution/rule, and provide a quick practice question on the board.',
    science:
      'Science Visualisation mode: Explain the physical/biological mechanism visually using a labeled vector diagram (nodes + edges), a flowchart or comparison table, and an interactive graph where helpful.',
  };

  const docBlock = documentContext?.trim()
    ? `\n[Selected Document Excerpt]\n${documentContext.trim().slice(0, 3200)}\n`
    : '';

  const boardSchema = shouldBuildBoard
    ? `

Append a synchronized Interactive Teaching Board inside a fenced JSON block EXACTLY like this:
\`\`\`classroom-lesson
{
  "title": "Short Topic Title",
  "subtitle": "${selectedClass} · Subject",
  "elements": [
    {"id":"el_1","kind":"concept","title":"Core Idea","body":"2 crisp lines","highlights":["Key 1","Key 2"]},
    {"id":"el_2","kind":"equation","title":"Key Equation","latex":"V = I \\\\times R","derivation":["Step 1","Step 2"],"note":"SI unit note"},
    {"id":"el_3","kind":"diagram","title":"Process Flow","caption":"How it connects","nodes":[{"id":"n1","label":"Input","sublabel":"Source","x":18,"y":50,"tone":"amber"},{"id":"n2","label":"Process","sublabel":"Core","x":52,"y":50,"tone":"emerald"},{"id":"n3","label":"Output","sublabel":"Result","x":84,"y":50,"tone":"sky"}],"edges":[{"from":"n1","to":"n2","label":"step"},{"from":"n2","to":"n3","label":"produces"}]},
    {"id":"el_4","kind":"flowchart","title":"Step Sequence","steps":[{"id":"s1","title":"Step 1","detail":"Short"},{"id":"s2","title":"Step 2","detail":"Short"}]},
    {"id":"el_5","kind":"table","title":"Comparison","headers":["Property","A","B"],"rows":[["Row","Val A","Val B"]]},
    {"id":"el_6","kind":"graph","title":"Trend Graph","type":"line","xLabel":"X","yLabel":"Y","primaryLabel":"Series","data":[{"label":"0","value":0},{"label":"50","value":50},{"label":"100","value":80}]},
    {"id":"el_7","kind":"quiz","title":"Quick Check","question":"1 crisp MCQ?","options":["A","B","C","D"],"correctIndex":0,"explanation":"Short reason."},
    {"id":"el_8","kind":"handwriting","title":"Chalkboard Recap","accent":"emerald","lines":["Key line 1","Formula or takeaway 2","Exam tip 3"]},
    {"id":"el_9","kind":"physics","title":"Live Simulation","simulation":"pendulum","caption":"Short motion cue","formula":"T = 2pi * sqrt(L/g)","labels":["Mean position","Max displacement"]},
    {"id":"el_10","kind":"bio_structure","title":"Organelle View","structure":"chloroplast","caption":"Tap parts to explore","parts":[{"id":"p1","label":"Grana","detail":"Light reaction happens here","x":48,"y":46},{"id":"p2","label":"Stroma","detail":"Calvin cycle makes glucose","x":72,"y":62}]},
    {"id":"el_11","kind":"geo_map","title":"Map Flow","region":"water_cycle","caption":"Tap markers","markers":[{"id":"m1","label":"Evaporation","detail":"Heat lifts water vapor","x":70,"y":68,"tone":"amber"},{"id":"m2","label":"Condensation","detail":"Clouds form","x":34,"y":22,"tone":"sky"}],"routes":[{"from":"m1","to":"m2","label":"vapor"}]}
  ],
  "steps": [
    {"id":"st_1","heading":"Big Idea","spokenText":"Natural 1-2 spoken sentences matching this step.","elementIds":["el_1","el_2"],"events":[{"id":"ev_1","speechSegmentId":"st_1","startRatio":0,"endRatio":0.5,"targetId":"el_1","action":"reveal","label":"Core idea"},{"id":"ev_2","speechSegmentId":"st_1","startRatio":0.45,"endRatio":1,"targetId":"el_2","action":"show_equation","label":"Equation"}]},
    {"id":"st_2","heading":"How It Works","spokenText":"Explain the diagram/process as it lights up.","elementIds":["el_3","el_4"],"events":[{"id":"ev_3","speechSegmentId":"st_2","startRatio":0,"endRatio":0.6,"targetId":"n1->n2","action":"pulse_edge","label":"Input to process"},{"id":"ev_4","speechSegmentId":"st_2","startRatio":0.55,"endRatio":1,"targetId":"n2->n3","action":"pulse_edge","label":"Result produced"}]}
  ]
}
\`\`\`
Include 3 to 5 relevant elements (omit irrelevant ones; valid JSON only, no comments, no trailing commas). Link every element id inside steps[].elementIds and add timestamped events[]. Use handwriting/physics/bio_structure/geo_map when they make the explanation clearer.`
    : '';

  return `[CONAN NEURO Personal Teacher · ${selectedClass} ${educationBoard}]
${modeHints[mode]}
${langHint}
Preferred flow for educational doubts: Visual explanation → Simple spoken explanation → Real-life example → Quick 1-line recap.
Zero filler intros (never say "Sure!" or "Great question!"). Avoid long walls of text.${docBlock}${boardSchema}

Student question:
${userText.trim()}`;
}

export function stripLessonFence(raw: string): string {
  let text = raw.replace(/```classroom-lesson[\s\S]*?```/gi, '');
  const partialIdx = text.search(/```classroom-lesson/i);
  if (partialIdx !== -1) {
    text = text.slice(0, partialIdx);
  }
  return text.trim();
}

function cleanMindmap(input: unknown): MindmapNodeItem[] {
  if (!Array.isArray(input)) return [];
  const out: MindmapNodeItem[] = [];
  input.slice(0, 6).forEach((item, i) => {
    if (!item || typeof item !== 'object') return;
    const o = item as Record<string, unknown>;
    const label = typeof o.label === 'string' ? o.label.trim() : typeof o.title === 'string' ? o.title.trim() : '';
    if (!label) return;
    out.push({
      id: typeof o.id === 'string' ? o.id : `mm_${i}`,
      label,
      detail: typeof o.detail === 'string' ? o.detail.trim() : typeof o.summary === 'string' ? o.summary.trim() : undefined,
      children: cleanMindmap(o.children),
    });
  });
  return out;
}

function cleanElement(raw: unknown, idx: number): BoardElement | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const id = typeof o.id === 'string' && o.id.trim() ? o.id.trim() : `el_${idx}`;
  const title = typeof o.title === 'string' && o.title.trim() ? o.title.trim() : 'Board Element';
  const kind = String(o.kind || '').toLowerCase();

  if (kind === 'concept' && typeof o.body === 'string') {
    return {
      id,
      kind: 'concept',
      title,
      body: o.body.trim(),
      highlights: Array.isArray(o.highlights)
        ? o.highlights.filter((h): h is string => typeof h === 'string' && Boolean(h.trim())).slice(0, 5)
        : undefined,
    };
  }

  if (kind === 'equation' && typeof o.latex === 'string' && o.latex.trim()) {
    return {
      id,
      kind: 'equation',
      title,
      latex: o.latex.trim(),
      derivation: Array.isArray(o.derivation)
        ? o.derivation.filter((s): s is string => typeof s === 'string' && Boolean(s.trim())).slice(0, 6)
        : undefined,
      note: typeof o.note === 'string' ? o.note.trim() : undefined,
    };
  }

  if (kind === 'diagram' && Array.isArray(o.nodes)) {
    const nodes: DiagramNode[] = o.nodes
      .filter((n): n is Record<string, unknown> => Boolean(n && typeof n === 'object'))
      .map((n, ni) => ({
        id: typeof n.id === 'string' ? n.id : `n_${ni}`,
        label: typeof n.label === 'string' ? n.label.trim() : `Node ${ni + 1}`,
        sublabel: typeof n.sublabel === 'string' ? n.sublabel.trim() : undefined,
        x: Math.max(8, Math.min(92, Number(n.x) || 20 + ni * 22)),
        y: Math.max(14, Math.min(86, Number(n.y) || 50)),
        tone: (['emerald', 'sky', 'amber', 'neutral'].includes(String(n.tone))
          ? String(n.tone)
          : 'emerald') as DiagramNode['tone'],
      }))
      .slice(0, 8);
    if (nodes.length < 2) return null;
    const nodeIds = new Set(nodes.map((n) => n.id));
    const edges: DiagramEdge[] = Array.isArray(o.edges)
      ? o.edges
          .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
          .map((e) => ({
            from: String(e.from || ''),
            to: String(e.to || ''),
            label: typeof e.label === 'string' ? e.label.trim() : undefined,
          }))
          .filter((e) => nodeIds.has(e.from) && nodeIds.has(e.to))
      : [];
    return {
      id,
      kind: 'diagram',
      title,
      caption: typeof o.caption === 'string' ? o.caption.trim() : undefined,
      nodes,
      edges,
    };
  }

  if (kind === 'mindmap') {
    const root = cleanMindmap(o.root || o.nodes);
    if (root.length === 0) return null;
    return { id, kind: 'mindmap', title, root };
  }

  if (kind === 'flowchart' && Array.isArray(o.steps)) {
    const steps = o.steps
      .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
      .map((s, si) => ({
        id: typeof s.id === 'string' ? s.id : `fs_${si}`,
        title: typeof s.title === 'string' ? s.title.trim() : `Step ${si + 1}`,
        detail: typeof s.detail === 'string' ? s.detail.trim() : undefined,
      }))
      .slice(0, 6);
    if (steps.length < 2) return null;
    return { id, kind: 'flowchart', title, steps };
  }

  if (kind === 'table' && Array.isArray(o.headers) && Array.isArray(o.rows)) {
    const headers = o.headers.map((h) => String(h ?? '').trim()).filter(Boolean).slice(0, 5);
    const rows = o.rows
      .filter((r): r is unknown[] => Array.isArray(r))
      .map((r) => r.map((c) => String(c ?? '').trim()).slice(0, headers.length))
      .filter((r) => r.some(Boolean))
      .slice(0, 8);
    if (headers.length < 2 || rows.length < 1) return null;
    return { id, kind: 'table', title, headers, rows };
  }

  if (kind === 'graph' && Array.isArray(o.data)) {
    const data = o.data
      .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === 'object'))
      .map((d) => ({
        label: String(d.label ?? ''),
        value: Number(d.value) || 0,
        secondary: d.secondary !== undefined ? Number(d.secondary) : undefined,
      }))
      .slice(0, 12);
    if (data.length < 2) return null;
    return {
      id,
      kind: 'graph',
      title,
      type: o.type === 'bar' ? 'bar' : 'line',
      xLabel: typeof o.xLabel === 'string' ? o.xLabel : undefined,
      yLabel: typeof o.yLabel === 'string' ? o.yLabel : undefined,
      primaryLabel: typeof o.primaryLabel === 'string' ? o.primaryLabel : 'Value',
      secondaryLabel: typeof o.secondaryLabel === 'string' ? o.secondaryLabel : undefined,
      data,
    };
  }

  if (kind === 'quiz' && typeof o.question === 'string' && Array.isArray(o.options)) {
    const options = o.options.map((opt) => String(opt ?? '').trim()).filter(Boolean).slice(0, 4);
    if (options.length < 2) return null;
    const rawIdx = Number(o.correctIndex);
    return {
      id,
      kind: 'quiz',
      title,
      question: o.question.trim(),
      options,
      correctIndex: Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx < options.length ? rawIdx : 0,
      explanation: typeof o.explanation === 'string' ? o.explanation.trim() : 'Check the concept above.',
    };
  }

  if (kind === 'handwriting' && Array.isArray(o.lines)) {
    const lines = o.lines
      .map((l) => String(l ?? '').trim())
      .filter(Boolean)
      .slice(0, 6);
    if (lines.length === 0) return null;
    const accent = ['emerald', 'amber', 'sky'].includes(String(o.accent))
      ? (String(o.accent) as 'emerald' | 'amber' | 'sky')
      : 'emerald';
    return { id, kind: 'handwriting', title, lines, accent };
  }

  if (kind === 'physics') {
    const sim = String(o.simulation || '').toLowerCase();
    const validSim = ['pendulum', 'projectile', 'wave', 'circuit'].includes(sim)
      ? (sim as 'pendulum' | 'projectile' | 'wave' | 'circuit')
      : 'wave';
    return {
      id,
      kind: 'physics',
      title,
      simulation: validSim,
      caption: typeof o.caption === 'string' ? o.caption.trim() : undefined,
      formula: typeof o.formula === 'string' ? o.formula.trim() : undefined,
      labels: Array.isArray(o.labels)
        ? o.labels.map((l) => String(l ?? '').trim()).filter(Boolean).slice(0, 5)
        : undefined,
    };
  }

  if (kind === 'bio_structure' && Array.isArray(o.parts)) {
    const struct = String(o.structure || '').toLowerCase();
    const validStruct = ['chloroplast', 'plant_cell', 'heart', 'leaf'].includes(struct)
      ? (struct as 'chloroplast' | 'plant_cell' | 'heart' | 'leaf')
      : 'chloroplast';
    const parts = o.parts
      .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
      .map((p, pi) => ({
        id: typeof p.id === 'string' && p.id.trim() ? p.id.trim() : `part_${pi}`,
        label: typeof p.label === 'string' ? p.label.trim() : `Part ${pi + 1}`,
        detail: typeof p.detail === 'string' ? p.detail.trim() : '',
        x: Math.max(8, Math.min(92, Number(p.x) || 25 + pi * 18)),
        y: Math.max(12, Math.min(88, Number(p.y) || 50)),
      }))
      .slice(0, 8);
    if (parts.length === 0) return null;
    return {
      id,
      kind: 'bio_structure',
      title,
      structure: validStruct,
      caption: typeof o.caption === 'string' ? o.caption.trim() : undefined,
      parts,
    };
  }

  if (kind === 'geo_map' && Array.isArray(o.markers)) {
    const reg = String(o.region || '').toLowerCase();
    const validReg = ['india', 'world', 'water_cycle'].includes(reg)
      ? (reg as 'india' | 'world' | 'water_cycle')
      : 'india';
    const markers = o.markers
      .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
      .map((m, mi) => ({
        id: typeof m.id === 'string' && m.id.trim() ? m.id.trim() : `mk_${mi}`,
        label: typeof m.label === 'string' ? m.label.trim() : `Point ${mi + 1}`,
        detail: typeof m.detail === 'string' ? m.detail.trim() : undefined,
        x: Math.max(8, Math.min(92, Number(m.x) || 22 + mi * 20)),
        y: Math.max(12, Math.min(88, Number(m.y) || 48)),
        tone: (['emerald', 'sky', 'amber'].includes(String(m.tone))
          ? String(m.tone)
          : 'emerald') as 'emerald' | 'sky' | 'amber',
      }))
      .slice(0, 8);
    if (markers.length === 0) return null;
    const markerIds = new Set(markers.map((m) => m.id));
    const routes = Array.isArray(o.routes)
      ? o.routes
          .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
          .map((r) => ({
            from: String(r.from || ''),
            to: String(r.to || ''),
            label: typeof r.label === 'string' ? r.label.trim() : undefined,
          }))
          .filter((r) => markerIds.has(r.from) && markerIds.has(r.to))
      : undefined;
    return {
      id,
      kind: 'geo_map',
      title,
      region: validReg,
      caption: typeof o.caption === 'string' ? o.caption.trim() : undefined,
      markers,
      routes: routes && routes.length > 0 ? routes : undefined,
    };
  }

  return null;
}

export function extractClassroomLesson(
  raw: string,
  mode: ClassroomMode,
): ClassroomLesson | null {
  const match = raw.match(/```classroom-lesson\s*([\s\S]*?)```/i);
  if (!match?.[1]) return null;
  try {
    const parsed = JSON.parse(match[1].trim()) as Record<string, unknown>;
    const elementsRaw = Array.isArray(parsed.elements) ? parsed.elements : [];
    const elements = elementsRaw
      .map((el, i) => cleanElement(el, i))
      .filter((el): el is BoardElement => el !== null);
    if (elements.length === 0) return null;

    const validIds = new Set(elements.map((e) => e.id));
    let steps: BoardStep[] = Array.isArray(parsed.steps)
      ? parsed.steps
          .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
          .map((s, si) => {
            const stepId = typeof s.id === 'string' ? s.id : `st_${si}`;
            const rawEvents = Array.isArray(s.events) ? s.events : [];
            const validActions = new Set(['reveal', 'highlight', 'pulse_edge', 'focus', 'show_equation']);
            const events = rawEvents
              .filter((ev): ev is Record<string, unknown> => Boolean(ev && typeof ev === 'object'))
              .map((ev, ei) => ({
                id: typeof ev.id === 'string' ? ev.id : `ev_${si}_${ei}`,
                speechSegmentId: stepId,
                startRatio: Math.max(0, Math.min(1, Number(ev.startRatio) || 0)),
                endRatio: Math.max(0.05, Math.min(1, Number(ev.endRatio) || 1)),
                targetId: String(ev.targetId || '').trim(),
                action: (validActions.has(String(ev.action)) ? String(ev.action) : 'highlight') as
                  | 'reveal'
                  | 'highlight'
                  | 'pulse_edge'
                  | 'focus'
                  | 'show_equation',
                label: typeof ev.label === 'string' ? ev.label.trim() : undefined,
              }))
              .filter((ev) => Boolean(ev.targetId))
              .slice(0, 12);
            return {
              id: stepId,
              heading: typeof s.heading === 'string' ? s.heading.trim() : `Step ${si + 1}`,
              spokenText: typeof s.spokenText === 'string' ? s.spokenText.trim() : '',
              elementIds: Array.isArray(s.elementIds)
                ? s.elementIds.map(String).filter((id) => validIds.has(id))
                : [],
              events: events.length > 0 ? events : undefined,
            };
          })
          .filter((s) => s.spokenText && s.elementIds.length > 0)
      : [];

    // Fallback: auto-generate synchronized steps so voice-to-board always works
    if (steps.length === 0) {
      steps = elements.map((el, idx) => ({
        id: `auto_st_${idx}`,
        heading: el.title,
        spokenText:
          el.kind === 'concept'
            ? el.body
            : el.kind === 'quiz'
              ? el.question
              : `Ab board par ${el.title} dekho.`,
        elementIds: [el.id],
      }));
    }

    return {
      id: `lesson_${Date.now().toString(36)}`,
      title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : 'Visual Lesson',
      subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle.trim() : undefined,
      mode,
      elements,
      steps,
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function getModeFollowUps(mode: ClassroomMode, hasLesson: boolean): string[] {
  if (mode === 'voice') return ['Draw this on Board', 'Ask Next Question', 'Simpler Hinglish'];
  if (mode === 'math') return ['Next Practice Sum', 'Show Steps on Board', 'Shortcut Trick'];
  if (mode === 'document') return ['Summarize Page', 'Create Mindmap', 'Quiz Me (1 Q)'];
  if (hasLesson) return ['Play Sync Lesson', 'Simpler Hinglish', 'Quiz Me (1 Q)'];
  return ['Draw on Board', 'Simpler Hinglish', 'Quiz Me (1 Q)'];
}
