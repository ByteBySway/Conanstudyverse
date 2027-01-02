/**
 * CONAN AI — Explainer Studio · Module H: Audio Synchronization Engine
 * Locks storyboard scene timestamps to real measured narration clip durations,
 * guarantees total video duration <= 30.0s, builds synchronized SRT captions,
 * and mixes narration + subtle royalty-free procedural ambient pad + transition
 * SFX into a single crisp 44.1 kHz stereo WAV master track.
 */

const MASTER_SAMPLE_RATE = 44100;
const MASTER_CHANNELS = 2;
const HARD_MAX_DURATION_SEC = 29.8; // safe margin strictly <= 30.0s after muxing
const INTRO_PAD_SEC = 0.25;
const SCENE_GAP_SEC = 0.28;
const OUTRO_TAIL_SEC = 0.55;

function readMonoFloatSamples(wavBuf, info) {
  if (!wavBuf || !info || info.dataSize <= 0) return new Float32Array(0);
  const bytesPerSample = Math.max(1, info.bitsPerSample / 8);
  const frameSize = bytesPerSample * info.numChannels;
  const frameCount = Math.floor(info.dataSize / frameSize);
  const out = new Float32Array(frameCount);

  for (let i = 0; i < frameCount; i++) {
    const pos = info.dataOffset + i * frameSize;
    if (pos + bytesPerSample > wavBuf.length) break;
    if (info.bitsPerSample === 16) {
      out[i] = wavBuf.readInt16LE(pos) / 32768;
    } else if (info.bitsPerSample === 32) {
      out[i] = Math.max(-1, Math.min(1, wavBuf.readFloatLE(pos)));
    } else {
      out[i] = (wavBuf.readUInt8(pos) - 128) / 128;
    }
  }
  return out;
}

function resampleLinear(input, fromRate, toRate) {
  if (!input.length || fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const outLen = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const srcIdx = i * ratio;
    const lo = Math.floor(srcIdx);
    const hi = Math.min(input.length - 1, lo + 1);
    const frac = srcIdx - lo;
    out[i] = input[lo] * (1 - frac) + input[hi] * frac;
  }
  return out;
}

function encodeStereoWav(left, right, sampleRate = MASTER_SAMPLE_RATE) {
  const numFrames = left.length;
  const dataBytes = numFrames * MASTER_CHANNELS * 2;
  const header = Buffer.alloc(44 + dataBytes);

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataBytes, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(MASTER_CHANNELS, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * MASTER_CHANNELS * 2, 28);
  header.writeUInt16LE(MASTER_CHANNELS * 2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataBytes, 40);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    // Soft limiter to prevent clipping
    const l = Math.max(-0.98, Math.min(0.98, left[i]));
    const r = Math.max(-0.98, Math.min(0.98, right[i]));
    header.writeInt16LE(Math.round(l * 32767), offset);
    header.writeInt16LE(Math.round(r * 32767), offset + 2);
    offset += 4;
  }
  return header;
}

function formatSrtTime(sec) {
  const msTotal = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(msTotal / 3600000);
  const m = Math.floor((msTotal % 3600000) / 60000);
  const s = Math.floor((msTotal % 60000) / 1000);
  const ms = msTotal % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function buildSrtCaptions(syncedScenes) {
  return syncedScenes
    .map((scene, idx) => {
      const start = scene.narrationStartSec ?? scene.startSec;
      const end = Math.min(scene.startSec + scene.durationSec - 0.05, start + (scene.audioDurationSec || scene.durationSec));
      return `${idx + 1}\n${formatSrtTime(start)} --> ${formatSrtTime(Math.max(start + 0.4, end))}\n${scene.caption || scene.narration}\n`;
    })
    .join('\n');
}

/**
 * Adds a subtle, warm, royalty-free procedural ambient pad (harmonic chord drone)
 * ducked gently underneath the human narration.
 */
function addAmbientBed(left, right, domain) {
  const total = left.length;
  const freqs =
    domain === 'history'
      ? [110, 164.81, 220] // Warm A-minor documentary feel
      : domain === 'science'
        ? [130.81, 196, 246.94] // Cmaj7 ethereal space/science feel
        : domain === 'technology'
          ? [123.47, 185, 246.94] // Crisp B5 modern tech feel
          : [130.81, 196, 261.63]; // Clean C major educational feel

  const fadeInSamples = Math.min(total, Math.floor(MASTER_SAMPLE_RATE * 1.2));
  const fadeOutSamples = Math.min(total, Math.floor(MASTER_SAMPLE_RATE * 1.8));
  const baseGain = 0.026; // Subtle bed so narration stays crystal clear

  for (let i = 0; i < total; i++) {
    const t = i / MASTER_SAMPLE_RATE;
    let env = 1;
    if (i < fadeInSamples) env = i / fadeInSamples;
    else if (i > total - fadeOutSamples) env = (total - i) / fadeOutSamples;

    const breathe = 0.8 + 0.2 * Math.sin(t * 0.45);
    let sum = 0;
    for (let f = 0; f < freqs.length; f++) {
      sum += Math.sin(2 * Math.PI * freqs[f] * t + f * 0.7) * (f === 0 ? 0.55 : 0.25);
    }
    const sampleL = sum * baseGain * env * breathe;
    const sampleR = (sum * 0.96 + Math.sin(2 * Math.PI * (freqs[1] * 1.002) * t) * 0.14) * baseGain * env * breathe;
    left[i] += sampleL;
    right[i] += sampleR;
  }
}

/**
 * Adds a subtle, warm procedural lub-dub heartbeat sound bed on human heart videos.
 */
function addHeartbeatBed(left, right, bpm = 72) {
  const total = left.length;
  const periodSec = 60 / bpm;
  const totalSec = total / MASTER_SAMPLE_RATE;

  const stampThump = (atSec, startFreq, endFreq, durSec, amp) => {
    const startIdx = Math.max(0, Math.floor(atSec * MASTER_SAMPLE_RATE));
    const len = Math.floor(durSec * MASTER_SAMPLE_RATE);
    let phase = 0;
    for (let i = 0; i < len && startIdx + i < total; i++) {
      const t = i / MASTER_SAMPLE_RATE;
      const p = i / len;
      const freq = startFreq + (endFreq - startFreq) * p;
      phase += (2 * Math.PI * freq) / MASTER_SAMPLE_RATE;
      const env = Math.sin(Math.min(1, p * 5) * (Math.PI / 2)) * Math.exp(-t * 19);
      const val = Math.sin(phase) * amp * env;
      left[startIdx + i] += val;
      right[startIdx + i] += val;
    }
  };

  for (let beat = 0.25; beat < totalSec - 0.35; beat += periodSec) {
    stampThump(beat, 78, 36, 0.14, 0.085); // Lub (S1)
    stampThump(beat + 0.22, 98, 46, 0.11, 0.058); // Dub (S2)
  }
}

function addTransitionSfx(left, right, atSec, kind = 'whoosh') {
  const startIdx = Math.max(0, Math.floor(atSec * MASTER_SAMPLE_RATE));
  if (kind === 'chime') {
    const len = Math.floor(MASTER_SAMPLE_RATE * 0.75);
    for (let i = 0; i < len && startIdx + i < left.length; i++) {
      const t = i / MASTER_SAMPLE_RATE;
      const env = Math.exp(-t * 4.2) * Math.min(1, t / 0.015);
      const val =
        (Math.sin(2 * Math.PI * 523.25 * t) * 0.6 + Math.sin(2 * Math.PI * 783.99 * t) * 0.35) *
        0.065 *
        env;
      left[startIdx + i] += val;
      right[startIdx + i] += val * 0.92;
    }
    return;
  }

  // Soft filtered noise whoosh for smooth scene transitions
  const len = Math.floor(MASTER_SAMPLE_RATE * 0.32);
  let lp = 0;
  let seed = 1337;
  for (let i = 0; i < len && startIdx + i < left.length; i++) {
    const p = i / len;
    const env = Math.sin(p * Math.PI);
    seed = (seed * 16807) % 2147483647;
    const noise = (seed / 2147483647) * 2 - 1;
    const alpha = 0.04 + 0.18 * env;
    lp += alpha * (noise - lp);
    const sample = lp * env * 0.08;
    left[startIdx + i] += sample * (1 - p * 0.3);
    right[startIdx + i] += sample * (0.7 + p * 0.3);
  }
}

/**
 * Synchronizes scenes to real narration WAV clips and returns a single mastered WAV track.
 */
export function synchronizeAudioAndStoryboard({ storyboard, voiceResult }) {
  const clips = voiceResult.clips || [];

  // Resample all clips to 44.1 kHz mono float arrays
  const resampledClips = clips.map((clip) => {
    const mono = readMonoFloatSamples(clip.wavBuffer, {
      dataOffset: clip.dataOffset,
      dataSize: clip.dataSize,
      numChannels: clip.numChannels,
      bitsPerSample: clip.bitsPerSample,
    });
    const resampled = resampleLinear(mono, clip.sampleRate || 24000, MASTER_SAMPLE_RATE);
    const actualSec = resampled.length / MASTER_SAMPLE_RATE;
    return {
      ...clip,
      samples: resampled,
      actualSec: Math.round(actualSec * 1000) / 1000,
    };
  });

  const rawSpeechTotal = resampledClips.reduce((sum, c) => sum + c.actualSec, 0);
  const fixedPadding = INTRO_PAD_SEC + Math.max(0, storyboard.scenes.length - 1) * SCENE_GAP_SEC + OUTRO_TAIL_SEC;
  const maxAllowedSpeech = Math.max(5, HARD_MAX_DURATION_SEC - fixedPadding);

  // If real spoken audio slightly exceeds 29.8s, gently tighten clip speed via linear resample (max ~1.22x)
  const tempoFactor = rawSpeechTotal > maxAllowedSpeech ? rawSpeechTotal / maxAllowedSpeech : 1.0;

  let cursorSec = 0;
  const syncedScenes = [];
  const placedAudio = [];

  for (let i = 0; i < storyboard.scenes.length; i++) {
    const scene = storyboard.scenes[i];
    const clip = resampledClips[i];
    let samples = clip?.samples || new Float32Array(0);
    if (tempoFactor > 1.01 && samples.length > 0) {
      samples = resampleLinear(samples, MASTER_SAMPLE_RATE * tempoFactor, MASTER_SAMPLE_RATE);
    }

    const audioDurationSec = Math.round((samples.length / MASTER_SAMPLE_RATE) * 1000) / 1000;
    const leadPad = i === 0 ? INTRO_PAD_SEC : SCENE_GAP_SEC * 0.5;
    const tailPad = i === storyboard.scenes.length - 1 ? OUTRO_TAIL_SEC : SCENE_GAP_SEC * 0.5;
    const sceneStartSec = Math.round(cursorSec * 1000) / 1000;
    const narrationStartSec = Math.round((cursorSec + leadPad) * 1000) / 1000;
    const sceneDurationSec = Math.round(Math.max(2.2, leadPad + audioDurationSec + tailPad) * 1000) / 1000;

    placedAudio.push({
      startSec: narrationStartSec,
      samples,
      sfxAtSec: i > 0 ? Math.max(0, sceneStartSec - 0.08) : 0,
      sfxKind: scene.sfx || (i === storyboard.scenes.length - 1 ? 'chime' : 'whoosh'),
    });

    syncedScenes.push({
      ...scene,
      startSec: sceneStartSec,
      narrationStartSec,
      audioDurationSec,
      durationSec: sceneDurationSec,
    });

    cursorSec += sceneDurationSec;
  }

  const totalDurationSec = Math.min(HARD_MAX_DURATION_SEC, Math.round(cursorSec * 1000) / 1000);
  const totalSamples = Math.max(MASTER_SAMPLE_RATE, Math.ceil(totalDurationSec * MASTER_SAMPLE_RATE));
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  // Subtle ambient background music bed (royalty-free procedural synthesis)
  addAmbientBed(left, right, storyboard.domain);

  // Realistic subtle lub-dub pulse on heart anatomy videos
  const hasHeartScene = (storyboard.scenes || []).some((sc) => sc.template === 'heart_anatomy');
  if (hasHeartScene) {
    addHeartbeatBed(left, right, 72);
  }

  // Place each narration clip + soft transition SFX
  for (let i = 0; i < placedAudio.length; i++) {
    const item = placedAudio[i];
    if (i > 0) {
      addTransitionSfx(left, right, item.sfxAtSec, item.sfxKind);
    }
    const startIdx = Math.floor(item.startSec * MASTER_SAMPLE_RATE);
    for (let s = 0; s < item.samples.length && startIdx + s < totalSamples; s++) {
      // Gentle gain normalization for crystal-clear voice over bed
      const val = item.samples[s] * 0.94;
      left[startIdx + s] += val;
      right[startIdx + s] += val;
    }
  }

  // Final closing chime accent
  if (totalDurationSec > 2) {
    addTransitionSfx(left, right, Math.max(0.2, totalDurationSec - 0.9), 'chime');
  }

  const masterWavBuffer = encodeStereoWav(left, right, MASTER_SAMPLE_RATE);
  const srtCaptions = buildSrtCaptions(syncedScenes);

  return {
    storyboard: {
      ...storyboard,
      totalDurationSec,
      scenes: syncedScenes,
      tempoAdjusted: tempoFactor > 1.01,
      tempoFactor: Math.round(tempoFactor * 100) / 100,
    },
    masterWavBuffer,
    srtCaptions,
    totalDurationSec,
  };
}
