import type { NeuroBoardChart, NeuroBoardPayload } from './types';

export const SAMPLE_NEURO_BOARDS: NeuroBoardPayload[] = [
  {
    id: 'ohms-law-sample',
    title: "Ohm's Law & Electric Power",
    subject: 'Class 10 Physics · Electricity',
    summary:
      'At constant temperature, current flowing through a metallic conductor is directly proportional to the potential difference across its ends.',
    updatedAt: 'Interactive Lesson',
    mermaidCode: `flowchart TD
  V["Potential Difference (V)<br/>Volt (V)"] --> O{"Ohm's Law<br/>V = I × R"}
  R["Resistance (R)<br/>Ohm (Ω)"] --> O
  O --> I["Electric Current (I)<br/>Ampere (A)"]
  I --> P["Power (P = V × I = I²R)<br/>Watt (W)"]
  I --> H["Joule Heating<br/>H = I²Rt"]`,
    chart: {
      title: 'V–I Graph (Linear Ohmic Conductor, R = 5 Ω)',
      xLabel: 'Current I (A)',
      yLabel: 'Voltage V (V)',
      type: 'line',
      primaryLabel: 'Voltage (V)',
      secondaryLabel: 'Power (W)',
      data: [
        { label: '0 A', value: 0, secondary: 0 },
        { label: '1 A', value: 5, secondary: 5 },
        { label: '2 A', value: 10, secondary: 20 },
        { label: '3 A', value: 15, secondary: 45 },
        { label: '4 A', value: 20, secondary: 80 },
      ],
    },
    formulasMarkdown: `$$V = I \\cdot R$$

$$P = V \\cdot I = I^2 R = \\frac{V^2}{R}$$

$$H = I^2 R t \\quad (\\text{Joule's Law of Heating})$$`,
    tableMarkdown: `| Quantity | Symbol | SI Unit | Formula |
| --- | :---: | --- | --- |
| Voltage | $V$ | Volt (V) | $W / Q$ |
| Current | $I$ | Ampere (A) | $Q / t$ |
| Resistance | $R$ | Ohm ($\\Omega$) | $V / I$ |
| Power | $P$ | Watt (W) | $V \\times I$ |`,
    notesMarkdown: `- **Board Exam Tip:** Slope of the **V–I graph** equals resistance $R$ (when V is on Y-axis).
- **Series vs Parallel:** Current stays same in series; voltage stays same in parallel.
- **Filament Bulbs:** Tungsten has high melting point (~3380 °C) and high resistance.`,
    narrationScript:
      "Chalo Ohm's Law bilkul simple tarike se board pe samjhte hain. Dekho jab temperature constant hota hai, toh current seedha voltage ke proportional hota hai. Flowchart mein dekho: potential difference aur resistance milke decide karte hain kitna current chalega. Formula yaad rakhna, V equals I into R, aur electric power P equals I square R. Graph dekho, seedhi line ka matlab yeh linear ohmic conductor hai, aur uski slope hi resistance hai. Last mein table aur exam tips dekh lo — series mein current same rehta hai, aur parallel mein voltage same.",
  },
  {
    id: 'quadratic-sample',
    title: 'Quadratic Equations & Discriminant',
    subject: 'Class 10 Maths · Algebra',
    summary:
      'Every quadratic equation ax² + bx + c = 0 (a ≠ 0) can be solved cleanly using the quadratic formula, while discriminant D = b² - 4ac reveals the nature of roots.',
    updatedAt: 'Interactive Lesson',
    mermaidCode: `flowchart TD
  Q["ax² + bx + c = 0"] --> D["Find D = b² - 4ac"]
  D -->|"D > 0"| R1["Two Distinct Real Roots"]
  D -->|"D = 0"| R2["Two Equal Real Roots<br/>x = -b / 2a"]
  D -->|"D < 0"| R3["No Real Roots<br/>(Complex Roots)"]`,
    chart: {
      title: 'Parabola Preview: y = x² − 2x − 3 (Roots at x = −1, 3)',
      type: 'line',
      primaryLabel: 'y = f(x)',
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
    formulasMarkdown: `$$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$

$$D = b^2 - 4ac$$

$$\\alpha + \\beta = -\\frac{b}{a}, \\qquad \\alpha \\cdot \\beta = \\frac{c}{a}$$`,
    tableMarkdown: `| Discriminant ($D$) | Nature of Roots | Graph x-Intercepts |
| --- | --- | :---: |
| $D > 0$ | Distinct real roots | 2 points |
| $D = 0$ | Equal real roots | 1 tangent point |
| $D < 0$ | No real roots | 0 points |`,
    notesMarkdown: `- Always verify **$a \\neq 0$** before applying the quadratic formula.
- **Vertex** of $y = ax^2 + bx + c$ always lies at $x = -b/(2a)$.`,
    narrationScript:
      'Aao Quadratic Equations aur discriminant ka game samajhte hain. Pehle flowchart dekho, bas ek value nikalo: D equals b square minus 4 a c. Agar D positive hai toh do alag real roots milte hain; agar zero hai toh dono equal; aur negative hua toh no real roots. Ab quadratic formula board pe aaya hai, aur neeche parabola graph mein dekho curve x-axis ko minus one aur three pe kaat raha hai — wahi hamare roots hain!',
  },
  {
    id: 'digestive-sample',
    title: 'Human Digestive System',
    subject: 'Class 10 Biology · Life Processes',
    summary:
      'Stepwise enzymatic breakdown of starch, proteins, and fats along the alimentary canal leading to villi absorption in the small intestine.',
    updatedAt: 'Interactive Lesson',
    mermaidCode: `flowchart LR
  M["Mouth<br/>Salivary Amylase"] --> O["Oesophagus<br/>Peristalsis"]
  O --> S["Stomach<br/>HCl + Pepsin"]
  S --> SI["Small Intestine<br/>Bile + Trypsin + Lipase"]
  SI --> LI["Large Intestine<br/>Water Absorption"]`,
    chart: {
      title: 'Approximate pH Across Digestive Organs',
      type: 'bar',
      primaryLabel: 'pH Level',
      data: [
        { label: 'Mouth', value: 6.8 },
        { label: 'Stomach', value: 1.8 },
        { label: 'Duodenum', value: 7.4 },
        { label: 'Small Int.', value: 7.8 },
        { label: 'Large Int.', value: 6.2 },
      ],
    },
    formulasMarkdown: `$$\\text{Starch} \\xrightarrow{\\text{Amylase}} \\text{Maltose}$$

$$\\text{Proteins} \\xrightarrow{\\text{Pepsin / Trypsin}} \\text{Amino Acids}$$

$$\\text{Fats} \\xrightarrow{\\text{Bile + Lipase}} \\text{Fatty Acids + Glycerol}$$`,
    tableMarkdown: `| Organ | Key Secretion | Target Nutrient |
| --- | --- | --- |
| Mouth | Salivary amylase | Starch → Sugar |
| Stomach | HCl, Pepsin, Mucus | Proteins |
| Liver | Bile juice | Emulsifies fats |
| Small Intestine | Trypsin, Lipase | Complete digestion |`,
    notesMarkdown: `- **Bile** has no digestive enzyme, yet it neutralizes acidic chyme and emulsifies fat globules.
- **Villi** maximize surface area in the small intestine for fast nutrient absorption.`,
    narrationScript:
      'Human digestive system ka pura journey board pe follow karo. Start hota hai mouth se, jahan salivary amylase starch ko sugar mein todta hai. Phir oesophagus se khana stomach mein pahunchta hai, jahan HCl aur pepsin proteins digest karte hain. Graph mein dekho stomach ka pH sabse acidic hai — almost 1.8! Uske baad small intestine mein bile juice aur enzymes milke fats aur carbs ko poora absorb hone layak bana dete hain.',
  },
];

function isValidChart(raw: unknown): raw is NeuroBoardChart {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Partial<NeuroBoardChart>;
  return (
    typeof candidate.title === 'string' &&
    (candidate.type === 'line' || candidate.type === 'bar') &&
    Array.isArray(candidate.data) &&
    candidate.data.length > 0 &&
    candidate.data.every(
      (pt) =>
        pt &&
        typeof pt === 'object' &&
        typeof (pt as { label?: unknown }).label === 'string' &&
        typeof (pt as { value?: unknown }).value === 'number' &&
        Number.isFinite((pt as { value: number }).value),
    )
  );
}

/**
 * Extracts a structured visual board payload from an assistant reply when present:
 * - Prefers an explicit ```neuro-board JSON block.
 * - Falls back to extracting inline ```mermaid diagrams, Markdown tables, or $$...$$ formulas.
 */
export function extractBoardFromAssistantText(
  text: string,
  fallbackTitle = 'Live Tutor Explanation',
): { cleanText: string; board: NeuroBoardPayload | null } {
  let cleanText = text;

  const jsonMatch = text.match(/```neuro-board\s*([\s\S]*?)```/i);
  if (jsonMatch) {
    cleanText = text.replace(jsonMatch[0], '').trim();
    try {
      const parsed = JSON.parse(jsonMatch[1].trim()) as Partial<NeuroBoardPayload>;
      if (parsed && typeof parsed === 'object') {
        const board: NeuroBoardPayload = {
          id: `board_${Date.now().toString(36)}`,
          title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : fallbackTitle,
          subject: typeof parsed.subject === 'string' && parsed.subject.trim() ? parsed.subject.trim() : 'CONAN NEURO Visual Board',
          summary: typeof parsed.summary === 'string' ? parsed.summary.trim() : '',
          updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          mermaidCode: typeof parsed.mermaidCode === 'string' ? parsed.mermaidCode.trim() : undefined,
          chart: isValidChart(parsed.chart) ? parsed.chart : undefined,
          tableMarkdown: typeof parsed.tableMarkdown === 'string' ? parsed.tableMarkdown.trim() : undefined,
          formulasMarkdown: typeof parsed.formulasMarkdown === 'string' ? parsed.formulasMarkdown.trim() : undefined,
          notesMarkdown: typeof parsed.notesMarkdown === 'string' ? parsed.notesMarkdown.trim() : undefined,
          narrationScript:
            typeof parsed.narrationScript === 'string' && parsed.narrationScript.trim()
              ? parsed.narrationScript.trim()
              : cleanText || undefined,
        };
        if (board.mermaidCode || board.chart || board.tableMarkdown || board.formulasMarkdown || board.notesMarkdown) {
          return { cleanText: cleanText || text, board };
        }
      }
    } catch {
      // Fall through to heuristic extraction below
    }
  }

  const mermaidMatch = cleanText.match(/```mermaid\s*([\s\S]*?)```/i);
  const formulaMatches = cleanText.match(/\$\$[\s\S]*?\$\$/g);
  const tableMatch = cleanText.match(/(\|[^\n]+\|\n\|[\s:-]+\|\n(?:\|[^\n]+\|\n?)+)/);

  if (!mermaidMatch && !formulaMatches?.length && !tableMatch) {
    return { cleanText, board: null };
  }

  return {
    cleanText,
    board: {
      id: `board_${Date.now().toString(36)}`,
      title: fallbackTitle,
      subject: 'Extracted from Conversation',
      summary: 'Interactive diagram, formulas, and key table captured from the latest answer.',
      updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      mermaidCode: mermaidMatch ? mermaidMatch[1].trim() : undefined,
      tableMarkdown: tableMatch ? tableMatch[1].trim() : undefined,
      formulasMarkdown: formulaMatches ? formulaMatches.slice(0, 5).join('\n\n') : undefined,
      notesMarkdown: cleanText
        .replace(/```mermaid[\s\S]*?```/gi, '')
        .slice(0, 600)
        .trim(),
    },
  };
}
