import type { NeuroLanguage } from './types';

export type FlowModeId =
  | 'clean'
  | 'whatsapp'
  | 'email'
  | 'bullets'
  | 'formal'
  | 'english';

export interface FlowModeOption {
  id: FlowModeId;
  label: string;
  shortDesc: string;
  placeholder: string;
  accentHex: string;
}

export const FLOW_MODES: FlowModeOption[] = [
  {
    id: 'clean',
    label: 'Clean Polish',
    shortDesc: 'Remove fillers, keep your natural tone',
    placeholder: 'Ramble freely in Hinglish, Hindi, or English…',
    accentHex: '#2E7DFF',
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    shortDesc: 'Friendly, crisp ready-to-send chat',
    placeholder: 'Say who to message and what to tell them…',
    accentHex: '#22C55E',
  },
  {
    id: 'email',
    label: 'Email',
    shortDesc: 'Subject line + polished email draft',
    placeholder: 'Speak the rough email idea, leave, request, or update…',
    accentHex: '#A78BFA',
  },
  {
    id: 'bullets',
    label: 'Notes & Tasks',
    shortDesc: 'Structured bullets & action checklist',
    placeholder: 'Dump today’s thoughts, chores, or study plan…',
    accentHex: '#38BDF8',
  },
  {
    id: 'formal',
    label: 'Formal',
    shortDesc: 'Sharp, respectful professional rewrite',
    placeholder: 'Speak casually — get a confident formal version…',
    accentHex: '#818CF8',
  },
  {
    id: 'english',
    label: 'To English',
    shortDesc: 'Natural fluent English translation',
    placeholder: 'Speak in Hindi or Hinglish for crisp English…',
    accentHex: '#F59E0B',
  },
];

export function buildFlowRewritePrompt(params: {
  rawText: string;
  mode: FlowModeId;
  language: NeuroLanguage;
  dictionaryTerms: string[];
}): string {
  const { rawText, mode, language, dictionaryTerms } = params;
  const dictLine =
    dictionaryTerms.length > 0
      ? `\nPreserve exact spelling for these personal words/names: ${dictionaryTerms.slice(0, 20).join(', ')}.`
      : '';

  const langHint =
    mode === 'english'
      ? 'Output MUST be natural, fluent English.'
      : language === 'hi-IN'
        ? 'Keep natural Hindi (Devanagari) unless the user spoke English.'
        : language === 'en-IN'
          ? 'Keep clear, natural Indian English.'
          : 'Match the user’s natural Hinglish or English naturally.';

  const rules: Record<FlowModeId, string> = {
    clean:
      'Clean up this raw voice transcript. Remove filler words (um, uh, matlab, jaise, like, you know), fix grammar, punctuation, and repetition while preserving the exact meaning and personal tone. Return ONLY the polished text — no intro, no quotes, no commentary.',
    whatsapp:
      'Turn this voice note into a short, friendly, natural WhatsApp message ready to send immediately. Keep it warm and concise (2–4 short lines max). Return ONLY the message text.',
    email:
      'Turn this voice note into a polished, clear email draft. Start with "Subject: <concise subject>" on the first line, a blank line, then the complete respectful email body. Return ONLY the subject and body.',
    bullets:
      'Convert this raw spoken note into crisp, organized bullet points starting with "- ". Group action items clearly and keep every line concise and scannable. Return ONLY the bullet list.',
    formal:
      'Rewrite this spoken text into crisp, confident, professional/academic writing suitable for teachers, managers, or official communication. Return ONLY the rewritten text.',
    english:
      'Translate and polish this spoken Hindi/Hinglish/English note into clear, natural, native-sounding English. Preserve the exact intent and tone. Return ONLY the English text.',
  };

  return `${rules[mode]}\n${langHint}${dictLine}\n\nRaw speech:\n${rawText.trim()}`;
}

export function extractEmailParts(text: string): { subject: string; body: string } {
  const match = text.match(/^Subject:\s*(.+)\n+([\s\S]*)$/i);
  if (match) {
    return { subject: match[1].trim(), body: match[2].trim() };
  }
  return { subject: 'Quick Note from CONAN NEURO', body: text.trim() };
}

export function buildMailtoDraftUrl(subject: string, body: string): string {
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
