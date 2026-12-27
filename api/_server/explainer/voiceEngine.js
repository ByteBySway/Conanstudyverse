/**
 * CONAN AI — Explainer Studio · Module G: Voice Generation Engine
 * Reuses the verified Gemini Neural Voice Engine (voiceCatalog.js) with
 * authentic Indian English & native Hinglish code-switching, 8 unique human
 * voices, 25s 429 cooldown failover (gemini-3.8-flash-tts -> gemini-4-live
 * -> gemini-3.8-flash-lite-tts), and bounded LRU audio caching.
 */

import {
  getPublicVoiceCatalog,
  resolveStylePreset,
  resolveVoicePersona,
  synthesizeHumanSpeechWithFallback,
} from '../voiceCatalog.js';
import { NARRATION_STYLE_MAP } from './requestUnderstandingEngine.js';

/**
 * Parses WAV RIFF header to return exact audio duration in seconds.
 */
export function parseWavInfo(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 44) {
    return null;
  }
  const riff = buffer.toString('ascii', 0, 4);
  const wave = buffer.toString('ascii', 8, 12);
  if (riff !== 'RIFF' || wave !== 'WAVE') return null;

  let sampleRate = 24000;
  let numChannels = 1;
  let bitsPerSample = 16;
  let byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  let dataOffset = 44;
  let dataSize = Math.max(0, buffer.length - 44);

  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.toString('ascii', offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    if (chunkId === 'fmt ' && offset + 8 + 16 <= buffer.length) {
      numChannels = buffer.readUInt16LE(offset + 10) || 1;
      sampleRate = buffer.readUInt32LE(offset + 12) || 24000;
      byteRate = buffer.readUInt32LE(offset + 16) || sampleRate * numChannels * 2;
      bitsPerSample = buffer.readUInt16LE(offset + 22) || 16;
    } else if (chunkId === 'data') {
      dataOffset = offset + 8;
      dataSize = Math.min(chunkSize, Math.max(0, buffer.length - dataOffset));
      break;
    }
    const next = offset + 8 + chunkSize + (chunkSize % 2);
    if (next <= offset) break;
    offset = next;
  }

  const durationSec = byteRate > 0 ? dataSize / byteRate : 0;
  return {
    sampleRate,
    numChannels,
    bitsPerSample,
    byteRate,
    dataOffset,
    dataSize,
    durationSec: Math.round(durationSec * 1000) / 1000,
  };
}

export function getExplainerVoiceCatalog() {
  const base = getPublicVoiceCatalog();
  return {
    ...base,
    supportedLanguages: [
      { id: 'english', label: 'English (Indian)', supported: base.geminiTtsAvailable || base.elevenLabsConfigured },
      { id: 'hinglish', label: 'Hinglish (Natural)', supported: base.geminiTtsAvailable || base.elevenLabsConfigured },
    ],
    narrationStyles: Object.values(NARRATION_STYLE_MAP).map((s) => ({
      id: s.id,
      label: s.label,
      defaultPersonaId: s.defaultPersonaId,
      toneCue: s.toneCue,
    })),
    honestDisclosure:
      'Narration uses server-side Gemini neural voices (gemini-3.8-flash-tts + gemini-4-live native Indian Hinglish failover). Kokoro-82M was evaluated and not installed because it does not natively handle Roman-script Hinglish code-switching.',
  };
}

export async function synthesizeExplainerPreview({
  text,
  voicePersonaId = 'auto',
  narrationStyle = 'educator',
  language = 'english',
}) {
  const styleMeta = NARRATION_STYLE_MAP[narrationStyle] || NARRATION_STYLE_MAP.educator;
  const persona = resolveVoicePersona(
    voicePersonaId === 'auto' ? styleMeta.defaultPersonaId : voicePersonaId,
  );
  const stylePreset = resolveStylePreset(styleMeta.voiceStylePresetId);
  const sampleText =
    String(text || '').trim() ||
    (language === 'hinglish'
      ? 'Imagine karo, agar Earth suddenly rotate karna band kar de... toh kya hoga? Let us understand this visually.'
      : 'Imagine if Earth suddenly stopped spinning for one second. What would happen next? Let us see it visually.');

  return synthesizeHumanSpeechWithFallback({
    text: sampleText.slice(0, 320),
    persona,
    stylePreset,
    qualityMode: language === 'hinglish' ? 'live_hinglish' : 'ultra_human',
    language: language === 'hinglish' ? 'hinglish' : 'english',
    emotion: styleMeta.defaultEmotion,
    maxLen: 360,
  });
}

/**
 * Generates real narration audio for every storyboard scene sequentially
 * (respecting free-tier RPM limits via voiceCatalog's 25s cooldown failover).
 */
export async function generateStoryboardNarration({ storyboard, intent, onSceneProgress }) {
  const styleMeta = NARRATION_STYLE_MAP[intent.narrationStyle] || NARRATION_STYLE_MAP.educator;
  const persona = resolveVoicePersona(intent.voicePersonaId || styleMeta.defaultPersonaId);
  const stylePreset = resolveStylePreset(styleMeta.voiceStylePresetId);

  const clips = [];
  for (let i = 0; i < storyboard.scenes.length; i++) {
    const scene = storyboard.scenes[i];
    if (typeof onSceneProgress === 'function') {
      onSceneProgress(i + 1, storyboard.scenes.length, scene.headline);
    }

    const synth = await synthesizeHumanSpeechWithFallback({
      text: scene.narration,
      persona,
      stylePreset,
      qualityMode: intent.language === 'hinglish' ? 'live_hinglish' : 'ultra_human',
      language: intent.language,
      emotion: scene.emotion || styleMeta.defaultEmotion,
      maxLen: 360,
    });

    const wavBuf = Buffer.from(synth.audioBase64, 'base64');
    const wavInfo = parseWavInfo(wavBuf);

    clips.push({
      sceneIndex: i,
      sceneId: scene.id,
      wavBuffer: wavBuf,
      mimeType: synth.mimeType || 'audio/wav',
      durationSec: wavInfo?.durationSec || scene.durationSec,
      sampleRate: wavInfo?.sampleRate || 24000,
      numChannels: wavInfo?.numChannels || 1,
      bitsPerSample: wavInfo?.bitsPerSample || 16,
      dataOffset: wavInfo?.dataOffset || 44,
      dataSize: wavInfo?.dataSize || Math.max(0, wavBuf.length - 44),
      engine: synth.engine,
      modelUsed: synth.modelUsed || synth.engine,
      voiceUsed: synth.voiceUsed,
      personaId: synth.personaId || persona.id,
      personaName: synth.personaName || persona.name,
      languageUsed: synth.languageUsed || intent.language,
    });
  }

  return {
    personaId: persona.id,
    personaName: persona.name,
    engine: clips[0]?.engine || 'gemini_neural',
    modelUsed: clips[0]?.modelUsed || 'gemini-3.8-flash-tts',
    clips,
  };
}
