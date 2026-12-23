import type { NeuroBoardChart, NeuroLanguage } from './types';

export interface JarvisElement {
  id: string;
  kind: 'point' | 'formula' | 'flow' | 'graph' | 'takeaway';
  text?: string;
  flowNodes?: string[];
  chart?: NeuroBoardChart;
}

export interface JarvisScene {
  title: string;
  subtitle: string;
  spokenLines: string[];
  elements: JarvisElement[];
}

export function buildJarvisPrompt(question: string, language: NeuroLanguage, selectedClass: string): string {
  const langGuide =
    language === 'hi-IN'
      ? 'Write SPEAK lines in natural spoken Hindi (Devanagari). Keep visual labels crisp.'
      : language === 'en-IN'
        ? 'Write SPEAK lines in natural, warm Indian English.'
        : 'Write SPEAK lines in super natural Hinglish (Roman Hindi + English terms like a real topper friend).';

  return `You are CONAN NEURO — a real-time JARVIS visual voice assistant for ${selectedClass}.
Respond FAST and directly using ONLY these line tags (one per line, NO markdown fences, NO intro chatter, NO emojis, NO closing essay):

TITLE: <short 3-6 word title>
SUBTITLE: <short subject/concept label>
SPEAK: <1 punchy natural spoken sentence introducing the idea immediately>
FLOW: <Node 1 -> Node 2 -> Node 3 -> Node 4>
SPEAK: <1 short spoken sentence walking through the flow>
POINT: <short crisp key fact>
FORMULA: <clean LaTeX formula without $$ delimiters, only if relevant>
SPEAK: <1 short spoken sentence explaining the formula or main trick>
GRAPH: <Graph Title | line or bar | Label1:num, Label2:num, Label3:num, Label4:num> (only if numerical/trend helps!)
POINT: <another short crisp fact or real-life example>
TAKEAWAY: <1 killer exam/memory line>
SPEAK: <1 short friendly closing sentence>

Rules:
- Start with TITLE: and SPEAK: right away so voice starts in under 1 second.
- Keep total reply under 12 lines so it feels instantaneous like JARVIS.
- ${langGuide}
- Student question: ${question.trim()}`;
}

export function parseJarvisGraph(raw: string): NeuroBoardChart | null {
  const parts = raw.split('|').map((s) => s.trim());
  if (parts.length < 3) return null;
  const [title, rawType, pairsStr] = parts;
  const type: 'line' | 'bar' = rawType.toLowerCase() === 'bar' ? 'bar' : 'line';
  const data = pairsStr
    .split(',')
    .map((pair) => pair.trim())
    .map((pair) => {
      const idx = pair.lastIndexOf(':');
      if (idx <= 0) return null;
      const label = pair.slice(0, idx).trim();
      const value = Number(pair.slice(idx + 1).trim());
      if (!label || !Number.isFinite(value)) return null;
      return { label, value };
    })
    .filter((pt): pt is { label: string; value: number } => Boolean(pt));

  if (!data.length) return null;
  return {
    title: title || 'Live Data Curve',
    type,
    primaryLabel: 'Value',
    data,
  };
}

/**
 * Stateful incremental line parser: fires onSpeak(line) and updates scene elements
 * the exact millisecond each newline arrives from the SSE stream!
 */
export function createJarvisStreamParser(callbacks: {
  onSceneUpdate: (scene: JarvisScene) => void;
  onSpeakLine: (line: string) => void;
}) {
  const scene: JarvisScene = {
    title: '',
    subtitle: '',
    spokenLines: [],
    elements: [],
  };
  let processedLines = 0;
  let seq = 0;
  let fallbackSpeakBuffer = '';

  const processLine = (rawLine: string) => {
    const line = rawLine.trim().replace(/^[-*]\s+/, '');
    if (!line) return;

    const match = line.match(/^(TITLE|SUBTITLE|SPEAK|FLOW|POINT|FORMULA|GRAPH|TAKEAWAY)\s*:\s*(.+)$/i);
    if (!match) {
      // Graceful fallback if the AI returns untagged plain text
      if (!line.startsWith('```')) {
        const clean = line.replace(/[*#_`]/g, '').trim();
        if (clean.length > 4) {
          scene.elements.push({
            id: `el_${++seq}`,
            kind: 'point',
            text: clean,
          });
          fallbackSpeakBuffer += `${clean} `;
          if (fallbackSpeakBuffer.length > 90 || /[.!?।]$/.test(clean)) {
            const spoken = fallbackSpeakBuffer.trim();
            fallbackSpeakBuffer = '';
            scene.spokenLines.push(spoken);
            callbacks.onSpeakLine(spoken);
          }
          callbacks.onSceneUpdate({
            ...scene,
            spokenLines: [...scene.spokenLines],
            elements: [...scene.elements],
          });
        }
      }
      return;
    }

    const tag = match[1].toUpperCase();
    const value = match[2].trim();
    if (!value) return;

    switch (tag) {
      case 'TITLE':
        scene.title = value;
        break;
      case 'SUBTITLE':
        scene.subtitle = value;
        break;
      case 'SPEAK': {
        const cleanSpoken = value.replace(/\$\$/g, '').replace(/\$/g, '').replace(/[*_`]/g, '').trim();
        if (cleanSpoken) {
          scene.spokenLines.push(cleanSpoken);
          callbacks.onSpeakLine(cleanSpoken);
        }
        break;
      }
      case 'FLOW': {
        const nodes = value
          .split(/\s*(?:->|→|=>)\s*/)
          .map((n) => n.trim().replace(/^\[|\]$/g, ''))
          .filter(Boolean)
          .slice(0, 6);
        if (nodes.length >= 2) {
          scene.elements.push({
            id: `el_${++seq}`,
            kind: 'flow',
            flowNodes: nodes,
          });
        }
        break;
      }
      case 'FORMULA':
        scene.elements.push({
          id: `el_${++seq}`,
          kind: 'formula',
          text: value.replace(/^\$\$|\$\$$/g, '').trim(),
        });
        break;
      case 'GRAPH': {
        const chart = parseJarvisGraph(value);
        if (chart) {
          scene.elements.push({
            id: `el_${++seq}`,
            kind: 'graph',
            chart,
          });
        }
        break;
      }
      case 'TAKEAWAY':
        scene.elements.push({
          id: `el_${++seq}`,
          kind: 'takeaway',
          text: value,
        });
        break;
      default:
        scene.elements.push({
          id: `el_${++seq}`,
          kind: 'point',
          text: value,
        });
        break;
    }

    callbacks.onSceneUpdate({
      ...scene,
      spokenLines: [...scene.spokenLines],
      elements: [...scene.elements],
    });
  };

  return {
    pushAccumulated(fullText: string) {
      const lines = fullText.split('\n');
      // Process every completed line (everything before the last potentially partial line)
      while (processedLines < lines.length - 1) {
        processLine(lines[processedLines]);
        processedLines += 1;
      }
    },
    finish(fullText: string) {
      const lines = fullText.split('\n');
      while (processedLines < lines.length) {
        processLine(lines[processedLines]);
        processedLines += 1;
      }
      if (fallbackSpeakBuffer.trim()) {
        const rem = fallbackSpeakBuffer.trim();
        fallbackSpeakBuffer = '';
        scene.spokenLines.push(rem);
        callbacks.onSpeakLine(rem);
        callbacks.onSceneUpdate({
          ...scene,
          spokenLines: [...scene.spokenLines],
          elements: [...scene.elements],
        });
      }
      return {
        ...scene,
        spokenLines: [...scene.spokenLines],
        elements: [...scene.elements],
      };
    },
  };
}

export const INSTANT_JARVIS_DEMOS: JarvisScene[] = [
  {
    title: "Ohm's Law & Circuits",
    subtitle: 'Class 10 Physics · Instant Live Demo',
    spokenLines: [
      "Chalo Ohm's Law ek dum live dekhte hain! Jab temperature constant ho, current seedha voltage ke proportional hota hai.",
      'Flowchart dekho: voltage aur resistance milke decide karte hain current kitna flow karega.',
      'Formula yaad rakhna: V equals I into R, aur slope of V-I graph hi resistance hai!',
    ],
    elements: [
      {
        id: 'demo_ohm_flow',
        kind: 'flow',
        flowNodes: ['Voltage (V)', 'Resistance (R)', 'Current I = V/R', 'Power P = I²R'],
      },
      {
        id: 'demo_ohm_f1',
        kind: 'formula',
        text: 'V = I \\cdot R \\qquad P = V \\cdot I = I^2 R',
      },
      {
        id: 'demo_ohm_graph',
        kind: 'graph',
        chart: {
          title: 'Linear V–I Curve (R = 5 Ω)',
          type: 'line',
          primaryLabel: 'Voltage (V)',
          data: [
            { label: '0A', value: 0 },
            { label: '1A', value: 5 },
            { label: '2A', value: 10 },
            { label: '3A', value: 15 },
            { label: '4A', value: 20 },
          ],
        },
      },
      {
        id: 'demo_ohm_take',
        kind: 'takeaway',
        text: 'Series circuit mein current same rehta hai; parallel mein voltage same.',
      },
    ],
  },
  {
    title: "Newton's Third Law",
    subtitle: 'Physics · Action & Reaction',
    spokenLines: [
      "Newton ka third law super simple hai — har action ka equal aur opposite reaction hota hai.",
      'Yaad rakhna, yeh dono forces hamesha do alag objects pe lagti hain, isliye cancel nahi hoti!',
      'Rocket lift-off iska best example hai: gas neeche push hoti hai, rocket upar fire karta hai.',
    ],
    elements: [
      {
        id: 'demo_n3_flow',
        kind: 'flow',
        flowNodes: ['Action Force on B', 'Equal Magnitude', 'Opposite Direction', 'Reaction Force on A'],
      },
      {
        id: 'demo_n3_f1',
        kind: 'formula',
        text: '\\vec{F}_{AB} = -\\vec{F}_{BA}',
      },
      {
        id: 'demo_n3_p1',
        kind: 'point',
        text: 'Action and reaction act simultaneously on two different bodies.',
      },
      {
        id: 'demo_n3_take',
        kind: 'takeaway',
        text: 'Rocket propulsion & walking both work because forces act on different objects!',
      },
    ],
  },
  {
    title: 'Quadratic Equations',
    subtitle: 'Class 10 Maths · Roots & Parabola',
    spokenLines: [
      'Quadratic equation ka asli boss hai discriminant D equals b square minus 4ac.',
      'D positive hua toh do alag roots, zero hua toh equal roots, aur negative pe no real roots!',
      'Graph mein parabola x-axis ko jahan kaatta hai, wahi hamare final answers hain.',
    ],
    elements: [
      {
        id: 'demo_q_flow',
        kind: 'flow',
        flowNodes: ['ax² + bx + c = 0', 'Compute D = b² - 4ac', 'Check Sign of D', 'Find Roots'],
      },
      {
        id: 'demo_q_f1',
        kind: 'formula',
        text: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}',
      },
      {
        id: 'demo_q_g',
        kind: 'graph',
        chart: {
          title: 'y = x² − 2x − 3 (Roots at −1 & 3)',
          type: 'line',
          primaryLabel: 'y',
          data: [
            { label: '-2', value: 5 },
            { label: '-1', value: 0 },
            { label: '0', value: -3 },
            { label: '1', value: -4 },
            { label: '2', value: -3 },
            { label: '3', value: 0 },
            { label: '4', value: 5 },
          ],
        },
      },
      {
        id: 'demo_q_t',
        kind: 'takeaway',
        text: 'Sum of roots = -b/a and Product of roots = c/a — huge board shortcut!',
      },
    ],
  },
];
