import type {
  ConanAttachment,
  VisualNotesLanguage,
  VisualNotesSheet,
  VisualNotesStyle,
} from '../types/conan';
import { auth } from './firebaseClient';

export interface GenerateVisualNotesResponse {
  ok: boolean;
  requestId: string;
  model: string;
  planId: string;
  sheet: VisualNotesSheet;
  dailyTurnsUsed?: number;
  dailyTurnLimit?: number;
  guestImagesUsed?: number;
  guestImageLimit?: number;
  guestImagesRemaining?: number;
  usage?: {
    promptTokens: number;
    cachedInputTokens: number;
    outputTokens: number;
    thoughtsTokens: number;
    totalTokens: number;
  };
  estimatedCostUsd?: number;
  estimatedCostInr?: number;
}

export class VisualNotesApiError extends Error {
  code?: string;
  status: number;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'VisualNotesApiError';
    this.status = status;
    this.code = code;
  }
}

export async function generateVisualNotesFromServer(params: {
  topic: string;
  selectedClass: string;
  board: string;
  language: VisualNotesLanguage;
  style: VisualNotesStyle;
  entitlementToken?: string;
  attachment?: ConanAttachment | null;
  isGuest?: boolean;
}): Promise<GenerateVisualNotesResponse> {
  const user = auth.currentUser;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (!params.isGuest) {
    if (!user) {
      throw new VisualNotesApiError('Please sign in to generate visual study notes.', 401);
    }
    const idToken = await user.getIdToken();
    headers.Authorization = `Bearer ${idToken}`;
  }

  const res = await fetch('/api/conan/visual-notes', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      topic: params.topic,
      selectedClass: params.selectedClass,
      board: params.board,
      language: params.language,
      style: params.style,
      entitlementToken: params.isGuest ? undefined : params.entitlementToken || undefined,
      attachment:
        !params.isGuest && params.attachment && params.attachment.kind === 'image'
          ? {
              kind: 'image',
              name: params.attachment.name,
              mimeType: params.attachment.mimeType,
              data: params.attachment.data,
            }
          : undefined,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<GenerateVisualNotesResponse> & {
    error?: string;
    code?: string;
  };

  if (!res.ok || !data.ok || !data.sheet) {
    throw new VisualNotesApiError(
      data.error || `Unable to generate visual notes (HTTP ${res.status}).`,
      res.status,
      data.code,
    );
  }

  return data as GenerateVisualNotesResponse;
}

export const SAMPLE_VISUAL_NOTES_SHEET: VisualNotesSheet = {
  title: "Ohm's Law & Electric Circuits",
  subtitle: 'Class 10 · CBSE Science Chapter 11 High-Yield Board Sheet',
  subject: 'Physics',
  classLabel: 'Class 10',
  boardLabel: 'CBSE',
  coreDefinition:
    'At constant temperature, the electric current (I) flowing through a metallic conductor is directly proportional to the potential difference (V) across its ends.',
  keyConcepts: [
    {
      heading: "Ohm's Law & V-I Graph",
      highlight: 'Direct Proportion',
      points: [
        'V ∝ I at constant temperature and physical state.',
        'V-I graph is a straight line passing through the origin.',
        'Slope of V-I graph gives resistance R = ΔV / ΔI.',
      ],
    },
    {
      heading: 'Factors Affecting Resistance',
      highlight: 'R = ρ × L / A',
      points: [
        'Directly proportional to conductor length (L).',
        'Inversely proportional to cross-sectional area (A).',
        'Depends on material resistivity (ρ) and temperature.',
      ],
    },
    {
      heading: 'Series Combination',
      highlight: 'Same Current (I)',
      points: [
        'Equivalent resistance: Rs = R₁ + R₂ + R₃.',
        'Total voltage divides across each resistor: V = V₁ + V₂.',
        'If one appliance fails, the entire circuit stops working.',
      ],
    },
    {
      heading: 'Parallel Combination',
      highlight: 'Same Voltage (V)',
      points: [
        '1/Rp = 1/R₁ + 1/R₂ + 1/R₃ (always smaller than least R).',
        'Used in household wiring so every appliance gets 220 V.',
        'Each branch operates independently with its own switch.',
      ],
    },
  ],
  formulas: [
    { label: "Ohm's Law", expression: 'V = I × R', unitOrNote: 'V (Volt), I (Ampere), R (Ω)' },
    { label: 'Resistivity', expression: 'R = ρ × (L / A)', unitOrNote: 'SI unit of ρ = Ω·m' },
    { label: 'Electric Power', expression: 'P = V × I = I²R = V²/R', unitOrNote: 'SI unit = Watt (W)' },
    { label: "Joule's Heating", expression: 'H = I² × R × t', unitOrNote: 'SI unit = Joule (J)' },
  ],
  flowSteps: [
    { step: '1. List Given', detail: 'Write V, I, R, L, or P with exact SI units first.' },
    { step: '2. Simplify Circuit', detail: 'Reduce parallel loops before adding series resistors.' },
    { step: '3. Apply Formula', detail: 'State V = IR or P = VI clearly before substituting.' },
    { step: '4. Verify Unit', detail: 'Box final value with Ω, A, V, W, or kWh.' },
  ],
  examTips: [
    'Always mention "at constant temperature" when defining Ohm’s Law for full 2-mark credit.',
    'Never confuse resistance (Ω, changes with length) with resistivity (Ω·m, material property).',
    'Convert minutes to seconds (×60) and kW to W (×1000) before solving heating numericals.',
  ],
  memoryTrick: 'VIR Triangle: Cover V → I×R | Cover I → V/R | Cover R → V/I!',
  summaryLine: 'Master V = IR, Rs vs Rp, and P = VI to score full marks on Class 10 Electricity numericals.',
};
