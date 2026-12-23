import type { NeuroLanguage } from './types';

export interface NeuroVoicePreset {
  id: string;
  name: string;
  role: string;
  description: string;
  voiceName: 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';
  liveVoiceId?: string;
  elevenLabsVoiceId?: string;
  voiceSource: 'studio_ai' | 'owner_clone';
  accentHex: string;
  stylePrompt: Record<NeuroLanguage, string>;
  sampleLine: Record<NeuroLanguage, string>;
  browserRate: number;
  browserPitch: number;
}

export const NEURO_VOICE_PRESETS: NeuroVoicePreset[] = [
  {
    id: 'jarvis-kabir',
    name: 'Kabir',
    role: 'Calm Studio · Jarvis',
    description: 'Deep, composed, ultra-natural mentor with subtle pauses.',
    voiceName: 'Charon',
    liveVoiceId: 'en-in-assistant-10',
    elevenLabsVoiceId: 'onwK4e9ZLuTAKqWW03F9',
    voiceSource: 'studio_ai',
    accentHex: '#2E7DFF',
    stylePrompt: {
      hinglish:
        'Speak like a calm, deeply intelligent, warm Indian mentor in natural conversational Hinglish. Unhurried pace, gentle breath pauses, crisp clarity, zero robotic flatness.',
      'en-IN':
        'Speak like a calm, composed, intelligent Indian studio host in natural Indian English. Warm baritone, effortless micro-pauses, human phrasing, zero stiffness.',
      'hi-IN':
        'Speak in calm, dignified, warm natural Hindi with clear pauses between ideas, sounding like a thoughtful real teacher.',
    },
    sampleLine: {
      hinglish:
        'Hey! Main Kabir hoon — aaram se samjhenge, jaise board pe live draw ho raha ho.',
      'en-IN':
        'Hello, I am Kabir. Let us break this down calmly while I build the diagram live on screen.',
      'hi-IN':
        'नमस्ते, मैं कबीर हूँ। आइए इस विषय को शांत और सरल तरीके से लाइव बोर्ड पर समझते हैं।',
    },
    browserRate: 0.96,
    browserPitch: 0.92,
  },
  {
    id: 'buddy-aarav',
    name: 'Aarav',
    role: 'Topper Friend',
    description: 'Relaxed, relatable Hinglish buddy who makes tough topics easy.',
    voiceName: 'Puck',
    liveVoiceId: 'en-in-commercial-6',
    elevenLabsVoiceId: 'TX3LPaxmHKxFdv7VOQHJ',
    voiceSource: 'studio_ai',
    accentHex: '#38BDF8',
    stylePrompt: {
      hinglish:
        'Speak like a smart, friendly college topper friend chatting casually in Hinglish. Natural human rhythm, smiling warmth, lively emphasis on key words, never robotic.',
      'en-IN':
        'Speak like an upbeat, relatable Indian study buddy explaining a cool trick. Natural conversational pace, light energy, authentic human inflection.',
      'hi-IN':
        'Speak like a cheerful, helpful elder brother explaining a concept warmly in everyday conversational Hindi.',
    },
    sampleLine: {
      hinglish:
        'Arre tension mat le bhai! Yeh concept literally do minute mein dimaag mein fit ho jayega.',
      'en-IN':
        'No stress at all! Once you see the pattern on the board, this clicks in two minutes.',
      'hi-IN':
        'अरे बिल्कुल चिंता मत करो! यह कॉन्सेप्ट अभी दो मिनट में बोर्ड पर देखते ही समझ आ जाएगा।',
    },
    browserRate: 1.05,
    browserPitch: 1.04,
  },
  {
    id: 'warm-ananya',
    name: 'Ananya',
    role: 'Warm Human Tutor',
    description: 'Bright, empathetic, expressive female voice for focused learning.',
    voiceName: 'Zephyr',
    liveVoiceId: 'en-in-podcaster-11',
    elevenLabsVoiceId: 'EXAVITQu4vr4xnSDxMaL',
    voiceSource: 'studio_ai',
    accentHex: '#A78BFA',
    stylePrompt: {
      hinglish:
        'Speak like a warm, expressive, genuinely caring young Indian female tutor in smooth Hinglish. Soft natural breathing, reassuring tone, human cadence.',
      'en-IN':
        'Speak in a bright, warm, approachable Indian English female voice with natural emotion, gentle emphasis, and crisp pronunciation.',
      'hi-IN':
        'Speak in a warm, gentle, encouraging natural Hindi female voice with soft pauses and crystal clarity.',
    },
    sampleLine: {
      hinglish:
        'Hi! Main Ananya hoon — chalo step by step milkar samajhte hain, bilkul zero confusion ke saath.',
      'en-IN':
        'Hi, I am Ananya. We will walk through every single step gently right here on the board.',
      'hi-IN':
        'नमस्ते, मैं अनन्या हूँ। चलिए हर स्टेप को आराम से और बिल्कुल साफ़ तरीके से समझते हैं।',
    },
    browserRate: 1.0,
    browserPitch: 1.08,
  },
  {
    id: 'coach-rohan',
    name: 'Rohan',
    role: 'High-Energy Coach',
    description: 'Crisp, dynamic delivery built for rapid exam revision.',
    voiceName: 'Fenrir',
    liveVoiceId: 'en-in-tutor-1',
    elevenLabsVoiceId: 'N2lVS1w4EtoT3dr4eOWO',
    voiceSource: 'studio_ai',
    accentHex: '#6366F1',
    stylePrompt: {
      hinglish:
        'Speak with confident, energetic, motivating Indian coaching-mentor flair in Hinglish. Clear punchy sentences, sharp rhythm, engaging natural delivery.',
      'en-IN':
        'Speak as a sharp, motivating Indian exam coach. Brisk natural tempo, clear emphasis on formulas and board tips, dynamic vocal range.',
      'hi-IN':
        'Speak in an energetic, clear, inspiring Hindi mentor voice with crisp articulation.',
    },
    sampleLine: {
      hinglish:
        'Focus on the board! Ab yeh formula pakka yaad hoga aur exam mein full marks pakke.',
      'en-IN':
        'Eyes on the board! Watch this graph lock in — you will never miss a numerical on this again.',
      'hi-IN':
        'बोर्ड पर ध्यान दीजिए! अभी यह फ़ॉर्मूला और ग्राफ़ हमेशा के लिए याद हो जाएगा।',
    },
    browserRate: 1.08,
    browserPitch: 0.98,
  },
  {
    id: 'studio-aria',
    name: 'Aria',
    role: 'Crisp Narrator',
    description: 'Clear, documentary-style female voice for deep concepts.',
    voiceName: 'Kore',
    liveVoiceId: 'en-in-tutor-11',
    elevenLabsVoiceId: '21m00Tcm4TlvDq8ikWAM',
    voiceSource: 'studio_ai',
    accentHex: '#7C3AED',
    stylePrompt: {
      hinglish:
        'Speak with polished, articulate, studio-grade narration warmth in Hinglish. Balanced tone, natural micro-pauses, effortless clarity like a premium audio guide.',
      'en-IN':
        'Speak like an articulate, polished female documentary narrator in clear Indian English. Poised rhythm, rich natural phrasing, effortless authority.',
      'hi-IN':
        'Speak in articulate, refined, broadcast-quality Hindi with steady pacing and clear diction.',
    },
    sampleLine: {
      hinglish:
        'Welcome to CONAN NEURO. Chaliye is pure concept ko cleanly visual map ke through dekhte hain.',
      'en-IN':
        'Welcome to CONAN NEURO. Let us explore this principle cleanly from first principles on screen.',
      'hi-IN':
        'कोनैन न्यूरो में आपका स्वागत है। आइए इस सिद्धांत को लाइव विज़ुअल बोर्ड पर समझते हैं।',
    },
    browserRate: 0.98,
    browserPitch: 1.02,
  },
];

export const OWNER_CLONE_PRESET: NeuroVoicePreset = {
  id: 'owner-clone',
  name: 'Cloned Voice',
  role: 'ElevenLabs Server Voice',
  description: 'Uses your configured ElevenLabs voice clone directly from the server.',
  voiceName: 'Charon',
  liveVoiceId: 'en-in-assistant-10',
  voiceSource: 'owner_clone',
  accentHex: '#22D3EE',
  stylePrompt: {
    hinglish: '',
    'en-IN': '',
    'hi-IN': '',
  },
  sampleLine: {
    hinglish: 'Hey! CONAN NEURO live voice ready hai. Chalo shuru karte hain.',
    'en-IN': 'CONAN NEURO server clone voice is active and ready to present live.',
    'hi-IN': 'कोनैन न्यूरो लाइव क्लोन वॉइस तैयार है। चलिए शुरू करते हैं।',
  },
  browserRate: 1.0,
  browserPitch: 1.0,
};

export function resolveVoicePreset(
  presetId: string | undefined,
  cloneConfigured: boolean,
): NeuroVoicePreset {
  if (presetId === OWNER_CLONE_PRESET.id && cloneConfigured) {
    return OWNER_CLONE_PRESET;
  }
  return NEURO_VOICE_PRESETS.find((p) => p.id === presetId) || NEURO_VOICE_PRESETS[0];
}
