import type { SkydivePrefs, SkydiveSavedNote, SkydiveThread } from './types';

export const SEEDED_SAMPLE_THREAD: SkydiveThread = {
  id: 'seed_class10_ohms_law',
  title: "Ohm's Law & Circuits",
  mode: 'skydive',
  subjectTag: 'Class 10 Science',
  createdAt: '2026-12-21T14:20:00.000Z',
  updatedAt: '2026-12-21T14:24:00.000Z',
  messages: [
    {
      id: 'seed_u1',
      role: 'user',
      content: "Ohm's law aur Series vs Parallel circuits ko crisp Hinglish mein board ke saath samjha de bhai.",
      createdAt: '2026-12-21T14:20:00.000Z',
      mode: 'skydive',
    },
    {
      id: 'seed_a1',
      role: 'assistant',
      content:
        "Simple funda hai: **voltage ($V$)** current ko dhakka deta hai, aur **resistance ($R$)** usse rokta hai. Constant temperature pe $V = I \\times R$ — jitna zyada voltage, utna zyada current.\n\n- **Series circuit:** Ek hi raasta hota hai, toh **current same** rehta hai aur voltage divide hota hai ($R_s = R_1 + R_2$).\n- **Parallel circuit:** Multiple raaste milte hain, toh **voltage same** rehta hai aur current divide hota hai ($\\frac{1}{R_p} = \\frac{1}{R_1} + \\frac{1}{R_2}$).\n- **Ghar ki wiring** hamesha parallel hoti hai — ek bulb fuse ho jaye toh baaki sab chalta rahe.",
      createdAt: '2026-12-21T14:20:15.000Z',
      mode: 'skydive',
      followUps: ['Show Visual Board', 'Explain in 10 Seconds', 'Quiz Me (1 Q)'],
      board: {
        id: 'board_ohms_law',
        title: "Ohm's Law & Circuits",
        subtitle: 'Class 10 CBSE · Electricity',
        mindmap: [
          {
            id: 'mm_1',
            title: "Ohm's Law (V = IR)",
            summary: 'Valid at constant temperature & physical conditions.',
            children: [
              { id: 'mm_1a', title: 'Voltage (V)', summary: 'Potential difference in Volts (V) — pushes charge.' },
              { id: 'mm_1b', title: 'Current (I)', summary: 'Rate of flow of charge in Amperes (A).' },
              { id: 'mm_1c', title: 'Resistance (R)', summary: 'Opposition to flow in Ohms (Ω).' },
            ],
          },
          {
            id: 'mm_2',
            title: 'Series Combination',
            summary: 'Single loop; total resistance increases.',
            children: [
              { id: 'mm_2a', title: 'Current stays identical', summary: 'Same I passes through every resistor.' },
              { id: 'mm_2b', title: 'Voltage splits', summary: 'V = V₁ + V₂ + V₃' },
            ],
          },
          {
            id: 'mm_3',
            title: 'Parallel Combination',
            summary: 'Separate branches; total resistance drops below smallest R.',
            children: [
              { id: 'mm_3a', title: 'Voltage stays identical', summary: 'Same V across every branch.' },
              { id: 'mm_3b', title: 'Home appliances', summary: 'Independent ON/OFF control for each device.' },
            ],
          },
        ],
        formulas: [
          {
            id: 'f_1',
            label: "Ohm's Law",
            equation: 'V = I \\times R',
            steps: [
              'To find current: I = V / R',
              'To find resistance: R = V / I',
              'Check units: V in volts, I in amps, R in Ω',
            ],
            unitNote: 'Slope of V–I graph gives Resistance R.',
          },
          {
            id: 'f_2',
            label: 'Equivalent Resistance',
            equation: 'R_s = R_1 + R_2 \\quad | \\quad \\frac{1}{R_p} = \\frac{1}{R_1} + \\frac{1}{R_2}',
            steps: [
              'For 2 parallel resistors shortcut: R_p = (R₁ × R₂) / (R₁ + R₂)',
              'Parallel R_p is always smaller than the smallest resistor',
            ],
          },
          {
            id: 'f_3',
            label: 'Electric Power',
            equation: 'P = V I = I^2 R = \\frac{V^2}{R}',
            unitNote: 'SI Unit: Watt (W). Commercial unit: 1 kWh = 3.6 × 10⁶ J.',
          },
        ],
        table: {
          title: 'Series vs Parallel Circuits',
          headers: ['Property', 'Series', 'Parallel'],
          rows: [
            ['Current (I)', 'Same everywhere', 'Divides across branches'],
            ['Voltage (V)', 'Divides (V₁ + V₂)', 'Same across all branches'],
            ['Total R', 'Increases (R₁ + R₂)', 'Decreases (< smallest R)'],
            ['If 1 fails', 'Whole circuit stops', 'Others keep working'],
          ],
        },
        flashcards: [
          {
            id: 'fc_1',
            front: 'Two 6Ω resistors connected in parallel — what is R_p?',
            back: '3Ω. Shortcut: (6 × 6) / (6 + 6) = 36 / 12 = 3Ω.',
          },
          {
            id: 'fc_2',
            front: 'Why is an ammeter connected in series?',
            back: 'It has very low resistance and measures the exact current flowing through that path.',
          },
        ],
        quiz: {
          id: 'q_1',
          question: 'A 12V battery connects to a 4Ω resistor. How much current flows?',
          options: ['2 A', '3 A', '8 A', '48 A'],
          correctIndex: 1,
          explanation: 'Using I = V / R → 12V / 4Ω = 3 A.',
        },
      },
    },
  ],
};

export const SEEDED_SAVED_NOTES: SkydiveSavedNote[] = [
  {
    id: 'note_quad_formula',
    title: 'Quadratic Formula Quick Card',
    content:
      'For ax² + bx + c = 0, roots are x = (-b ± √(b² − 4ac)) / 2a.\n\n- D > 0: 2 distinct real roots\n- D = 0: 2 equal real roots\n- D < 0: No real roots',
    createdAt: '2026-12-20T09:15:00.000Z',
    sourceThreadId: 'seed_class10_ohms_law',
  },
];

export const DEFAULT_SKYDIVE_PREFS: SkydivePrefs = {
  displayName: 'Student',
  selectedClass: 'Class 10',
  educationBoard: 'CBSE',
  language: 'hinglish',
  voicePresetId: 'jarvis-kabir',
  useNeuralVoice: true,
};
