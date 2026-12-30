/**
 * CONAN MOTION — Official Production Mode Profiles (Phase 4)
 *
 * Genuinely distinct resolution, frame rate, duration cap, character detail,
 * audio layers, open-source GPU worker routing, and pre-export QC thresholds.
 */

export const MOTION_PRODUCTION_MODES = {
  motion_quick: {
    id: 'motion_quick',
    label: 'MOTION QUICK',
    tagline: 'Fast 720p reel recap (up to 30s) with crisp voiceover & auto subtitles',
    resolution: { width16x9: 1280, height16x9: 720, width9x16: 720, height9x16: 1280 },
    fps: 24,
    maxDurationSec: 30,
    minDurationSec: 8,
    characterDetail: 'single_rig_clean',
    enableRimLighting: false,
    enableParticles: false,
    enableDuckedBgm: false,
    enableSfxCues: true,
    burnSubtitles: false,
    exportSrt: true,
    preferredOpenVideoModels: ['ltx-video', 'framepack'],
    maxOpenVideoClips: 1,
    qcMaxAudioDriftSec: 0.5,
  },
  motion_pro: {
    id: 'motion_pro',
    label: 'MOTION PRO',
    tagline: 'Full HD 1080p classroom explainer (up to 60s) with rim lighting, music & synced captions',
    resolution: { width16x9: 1920, height16x9: 1080, width9x16: 1080, height9x16: 1920 },
    fps: 30,
    maxDurationSec: 60,
    minDurationSec: 12,
    characterDetail: 'single_rig_shaded',
    enableRimLighting: true,
    enableParticles: true,
    enableDuckedBgm: true,
    enableSfxCues: true,
    burnSubtitles: true,
    exportSrt: true,
    preferredOpenVideoModels: ['wan-2.1-t2v', 'hunyuan-video', 'ltx-video'],
    maxOpenVideoClips: 3,
    qcMaxAudioDriftSec: 0.45,
  },
  motion_story: {
    id: 'motion_story',
    label: 'MOTION STORY',
    tagline: 'Cinematic 1080p narrative lesson (up to 120s) with multi-character cast & rich sound design',
    resolution: { width16x9: 1920, height16x9: 1080, width9x16: 1080, height9x16: 1920 },
    fps: 30,
    maxDurationSec: 120,
    minDurationSec: 20,
    characterDetail: 'multi_character_cast',
    enableRimLighting: true,
    enableParticles: true,
    enableDuckedBgm: true,
    enableSfxCues: true,
    burnSubtitles: true,
    exportSrt: true,
    preferredOpenVideoModels: ['skyreels-v2', 'wan-2.2-i2v', 'framepack', 'liveportrait', 'musetalk'],
    maxOpenVideoClips: 6,
    qcMaxAudioDriftSec: 0.45,
  },
};

export function resolveMotionProductionMode(rawMode) {
  const clean = String(rawMode || '').trim().toLowerCase();
  if (clean === 'motion_quick' || clean === 'quick' || clean === 'fast') {
    return MOTION_PRODUCTION_MODES.motion_quick;
  }
  if (clean === 'motion_story' || clean === 'story' || clean === 'narrative') {
    return MOTION_PRODUCTION_MODES.motion_story;
  }
  return MOTION_PRODUCTION_MODES.motion_pro;
}

export function getPublicMotionModes() {
  return Object.values(MOTION_PRODUCTION_MODES).map((m) => ({
    id: m.id,
    label: m.label,
    tagline: m.tagline,
    fps: m.fps,
    maxDurationSec: m.maxDurationSec,
    resolutionLabel: m.resolution.width16x9 === 1920 ? '1080p Full HD' : '720p HD',
    preferredOpenVideoModels: m.preferredOpenVideoModels,
    enableDuckedBgm: m.enableDuckedBgm,
    burnSubtitles: m.burnSubtitles,
    characterDetail: m.characterDetail,
  }));
}
