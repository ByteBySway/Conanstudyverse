/**
 * CONAN MOTION 2.0 — Cinematic Scene Compositor & Motion Graphics Engine
 *
 * Upgrades:
 *  - Seamless offscreen Three.js PBR 3D stage compositing (heart anatomy, molecules,
 *    physics gravity wells, math graphs) with automatic 2D fallback if WebGL is unavailable
 *  - Motion-tracked elbow leader lines & collision-free anatomical callout badges driven by
 *    real projected 3D world-space anchors
 *  - Multi-layer parallax backdrops (volumetric light beams, drifting depth bokeh, rim glows)
 *  - Outgoing-scene snapshot cross-dissolves, slides, zooms, and directional wipes (no flashes!)
 *  - Kinetic word-by-word masked headline reveals & active-word karaoke subtitle highlighting
 *  - Real-time voice-energy lip-sync & diagram gaze/pointing IK passed to CONAN mascot v2
 *  - Cardiac oxygen legend on heart anatomy scenes + soft lub-dub audio pulse in WebM export
 */

import type {
  MotionAspectRatio,
  MotionBackgroundId,
  MotionProject,
  MotionScene,
  MotionVisualMode,
} from '../../types/conanMotion';
import { drawConanMascot, drawSupportingCharacter } from './conanMascotRenderer';
import { drawSceneAsset, ensureConanBrandLogoLoaded } from './conanSceneAssets';
import {
  getSharedStage3DEngine,
  is3DVisualMode,
  type ProjectedAnchor,
} from './three/scene3DEngine';

export interface MotionRenderOptions {
  showSubtitles: boolean;
  muted?: boolean;
  speakingRole?: 'none' | 'conan' | 'supporting' | 'narrator';
  voiceEnergy?: number; // 0..1 live Web Audio Analyser amplitude envelope
  disableCrossfade?: boolean;
}

export function getAspectDimensions(ratio: MotionAspectRatio): { width: number; height: number } {
  if (ratio === '9:16') return { width: 720, height: 1280 };
  if (ratio === '1:1') return { width: 720, height: 720 };
  return { width: 1280, height: 720 };
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutQuad(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

function easeOutBack(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = String(hex || '#3b82f6').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = Number.parseInt(full, 16);
  if (!Number.isFinite(n)) return `rgba(59, 130, 246, ${alpha})`;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/**
 * Resolves effective visual mode — seamlessly upgrades key science/math assets
 * to their real 3D PBR engines even on legacy projects saved before Motion 2.0!
 */
export function resolveEffectiveVisualMode(scene: MotionScene): MotionVisualMode {
  if (scene.visualMode && scene.visualMode !== '2d_standard') {
    return scene.visualMode;
  }
  if (scene.assetId === 'heart_pump') {
    if (scene.role === 'hook' || scene.role === 'outro') return '3d_heart_exterior';
    if (scene.role === 'setup') return '3d_heart_cutaway';
    return '3d_heart_circulation';
  }
  if (scene.assetId === 'atom_model') return '3d_molecule';
  if (scene.assetId === 'gravity_orbits') return '3d_physics';
  if (scene.assetId === 'math_graph') return '3d_math_graph';
  return '2d_standard';
}

function drawStyleAtmosphere(
  ctx: CanvasRenderingContext2D,
  stylePreset: string,
  w: number,
  h: number,
  timeSec: number,
  accent: string,
  light: boolean,
  isHighEnergyScene: boolean,
  camShiftX: number,
) {
  ctx.save();

  // Volumetric angled key beam sweeping gently behind the subject
  if (!light) {
    const beamX = w * 0.42 + Math.sin(timeSec * 0.25) * w * 0.08 - camShiftX * 0.35;
    const beam = ctx.createLinearGradient(beamX, 0, beamX + w * 0.22, h);
    beam.addColorStop(0, hexToRgba(accent, 0.14));
    beam.addColorStop(0.55, hexToRgba(accent, 0.04));
    beam.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(beamX - w * 0.12, 0);
    ctx.lineTo(beamX + w * 0.18, 0);
    ctx.lineTo(beamX + w * 0.36, h);
    ctx.lineTo(beamX - w * 0.24, h);
    ctx.closePath();
    ctx.fill();
  }

  // Multi-depth drifting bokeh particles (parallaxed slightly against camera shift)
  const particleCount = stylePreset === 'cinematic_neon' ? 28 : stylePreset === 'flat_vector' ? 14 : 20;
  for (let i = 0; i < particleCount; i++) {
    const depth = 0.35 + (i % 3) * 0.42;
    const seed = i * 91.7;
    const px =
      (((seed * 13.1 + timeSec * (9 + (i % 5) * 3.5) * depth - camShiftX * depth) % (w + 60)) + (w + 60)) %
        (w + 60) -
      30;
    const py =
      (((seed * 7.3 + Math.sin(timeSec * (0.55 + (i % 4) * 0.18) + i) * 28 * depth) % h) + h) % h;
    const r = stylePreset === 'flat_vector' ? 3.5 + (i % 4) * 2.5 : 1.5 + (i % 5) * 1.45 * depth;
    ctx.globalAlpha = light ? 0.13 : stylePreset === 'cinematic_neon' ? 0.18 * depth : 0.12 * depth;
    ctx.fillStyle = i % 3 === 0 ? accent : light ? '#334155' : '#e2e8f0';

    if (stylePreset === 'flat_vector' && i % 3 === 0) {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(timeSec * 0.4 + i);
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.restore();
    } else if (stylePreset === 'lottie_minimal' && i % 2 === 0) {
      ctx.strokeStyle = i % 4 === 0 ? accent : light ? '#64748b' : '#94a3b8';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(px, py, r * 1.6, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  if (stylePreset === 'anime_cel' && isHighEnergyScene) {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxR = Math.hypot(cx, cy) * 1.05;
    ctx.strokeStyle = light ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.16)';
    for (let i = 0; i < 28; i++) {
      const ang = (i / 28) * Math.PI * 2 + Math.floor(timeSec * 6) * 0.04;
      const innerR = maxR * (0.58 + (i % 3) * 0.08);
      ctx.lineWidth = i % 4 === 0 ? 2.4 : 1.1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * innerR, cy + Math.sin(ang) * innerR);
      ctx.lineTo(cx + Math.cos(ang) * maxR, cy + Math.sin(ang) * maxR);
      ctx.stroke();
    }
  } else if (stylePreset === 'chalk_sketch') {
    ctx.strokeStyle = light ? 'rgba(30, 41, 59, 0.22)' : 'rgba(254, 249, 195, 0.24)';
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 7]);
    ctx.beginPath();
    ctx.roundRect(18, 18, w - 36, h - 36, 14);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (stylePreset === 'lottie_minimal') {
    ctx.strokeStyle = light ? 'rgba(15, 23, 42, 0.08)' : 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(16, 16, w - 32, h - 32, 20);
    ctx.stroke();
  } else if (stylePreset === 'cinematic_neon') {
    const flareX = ((timeSec * 115) % (w + 400)) - 200;
    const flare = ctx.createLinearGradient(flareX, h * 0.18, flareX + 200, h * 0.65);
    flare.addColorStop(0, 'rgba(99, 102, 241, 0)');
    flare.addColorStop(0.5, hexToRgba(accent, 0.1));
    flare.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = flare;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.restore();
}

function drawStylePostOverlay(
  ctx: CanvasRenderingContext2D,
  stylePreset: string,
  w: number,
  h: number,
) {
  ctx.save();
  // Gentle cinematic vignette on dark frames for figure-ground depth
  if (stylePreset === 'cinematic_neon' || stylePreset === 'anime_cel') {
    const vig = ctx.createRadialGradient(
      w * 0.5,
      h * 0.5,
      Math.min(w, h) * 0.34,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.74,
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, stylePreset === 'cinematic_neon' ? 'rgba(0, 0, 0, 0.44)' : 'rgba(0, 0, 0, 0.24)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  if (stylePreset === 'cinematic_neon' && w > h) {
    const barH = Math.round(h * 0.036);
    ctx.fillStyle = 'rgba(2, 4, 10, 0.88)';
    ctx.fillRect(0, 0, w, barH);
    ctx.fillRect(0, h - barH, w, barH);
  }
  ctx.restore();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

function drawBackground(
  ctx: CanvasRenderingContext2D,
  bgId: MotionBackgroundId,
  w: number,
  h: number,
  timeSec: number,
  primary: string,
  camShiftX: number,
) {
  ctx.save();
  switch (bgId) {
    case 'classroom_mysterious': {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0f172a');
      g.addColorStop(0.6, '#1e1b4b');
      g.addColorStop(1, '#09090b');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = `rgba(196, 181, 253, ${0.11 + Math.sin(timeSec * 1.4) * 0.03})`;
      ctx.beginPath();
      ctx.moveTo(w * 0.1 - camShiftX * 0.25, 0);
      ctx.lineTo(w * 0.34 - camShiftX * 0.25, 0);
      ctx.lineTo(w * 0.52 - camShiftX * 0.25, h);
      ctx.lineTo(w * 0.02 - camShiftX * 0.25, h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0c0a09';
      ctx.fillRect(0, h * 0.78, w, h * 0.22);
      ctx.fillStyle = 'rgba(30, 41, 59, 0.55)';
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(w * 0.08 + i * w * 0.24 - camShiftX * 0.4, h * 0.72, w * 0.15, h * 0.09);
      }
      break;
    }
    case 'classroom': {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#fef3c7');
      g.addColorStop(0.75, '#fde68a');
      g.addColorStop(1, '#d6d3d1');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(0, h * 0.78, w, h * 0.22);
      break;
    }
    case 'nature_park': {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0ea5e9');
      g.addColorStop(0.58, '#bae6fd');
      g.addColorStop(0.78, '#4ade80');
      g.addColorStop(1, '#15803d');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.ellipse(w * 0.35 - camShiftX * 0.3, h * 0.85, w * 0.55, h * 0.18, 0, 0, Math.PI * 2);
      ctx.ellipse(w * 0.78 - camShiftX * 0.3, h * 0.87, w * 0.48, h * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'space_orbit': {
      const g = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.5, w * 0.78);
      g.addColorStop(0, '#1e1b4b');
      g.addColorStop(0.55, '#090d20');
      g.addColorStop(1, '#020617');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 48; i++) {
        const depth = 0.25 + (i % 3) * 0.35;
        const sx = (((i * 173.3 - camShiftX * depth) % w) + w) % w;
        const sy = (i * 97.7) % (h * 0.84);
        const twinkle = 0.9 + Math.sin(timeSec * 2.4 + i) * 0.7;
        ctx.beginPath();
        ctx.arc(sx, sy, twinkle * depth, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'anatomy_stage': {
      // Clinical documentary studio — rich deep slate-crimson with subtle medical horizon arc
      const g = ctx.createRadialGradient(
        w * 0.58 - camShiftX * 0.15,
        h * 0.48,
        28,
        w * 0.5,
        h * 0.5,
        w * 0.86,
      );
      g.addColorStop(0, '#360a16');
      g.addColorStop(0.38, '#170f1d');
      g.addColorStop(0.75, '#0a0f1c');
      g.addColorStop(1, '#03050a');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Subtle architectural blueprint grid (parallaxed)
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.065)';
      ctx.lineWidth = 1;
      const gxOff = ((-camShiftX * 0.25) % 64 + 64) % 64;
      for (let x = gxOff; x < w; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Soft studio floor reflection glow under the 3D specimen
      const floor = ctx.createRadialGradient(w * 0.56, h * 0.86, 12, w * 0.56, h * 0.86, w * 0.34);
      floor.addColorStop(0, 'rgba(239, 68, 68, 0.16)');
      floor.addColorStop(0.55, 'rgba(56, 189, 248, 0.06)');
      floor.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = floor;
      ctx.fillRect(0, h * 0.62, w, h * 0.38);

      // Subtle ECG baseline wave scrolling quietly along the lower mid-plane
      ctx.save();
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.13)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      const ecgY = h * 0.8;
      for (let x = 0; x <= w; x += 4) {
        const phase = ((x / 180) - timeSec * 1.15) % 1;
        const p = phase < 0 ? phase + 1 : phase;
        let spike = 0;
        if (p > 0.12 && p < 0.16) spike = -6 * Math.sin(((p - 0.12) / 0.04) * Math.PI);
        else if (p > 0.22 && p < 0.24) spike = 8;
        else if (p >= 0.24 && p < 0.27) spike = -32 * Math.sin(((p - 0.24) / 0.03) * Math.PI);
        else if (p >= 0.27 && p < 0.30) spike = 14 * Math.sin(((p - 0.27) / 0.03) * Math.PI);
        else if (p > 0.42 && p < 0.50) spike = -9 * Math.sin(((p - 0.42) / 0.08) * Math.PI);
        const y = ecgY + spike;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'brand_stage': {
      const g = ctx.createRadialGradient(w * 0.55, h * 0.45, 20, w * 0.5, h * 0.5, w * 0.85);
      g.addColorStop(0, '#1e1b4b');
      g.addColorStop(0.45, '#090d1a');
      g.addColorStop(1, '#010205');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      const sx = ((timeSec * 90) % (w + 400)) - 200;
      const sweep = ctx.createLinearGradient(sx, 0, sx + 220, h);
      sweep.addColorStop(0, 'rgba(99, 102, 241, 0)');
      sweep.addColorStop(0.5, 'rgba(99, 102, 241, 0.12)');
      sweep.addColorStop(1, 'rgba(99, 102, 241, 0)');
      ctx.fillStyle = sweep;
      ctx.fillRect(0, 0, w, h);
      break;
    }
    case 'studio_light':
    case 'math_grid': {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#f8fafc');
      g.addColorStop(1, '#e2e8f0');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      if (bgId === 'math_grid') {
        ctx.strokeStyle = 'rgba(59, 130, 246, 0.14)';
        ctx.lineWidth = 1;
        const gxOff = ((-camShiftX * 0.25) % 48 + 48) % 48;
        for (let x = gxOff; x < w; x += 48) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
          ctx.stroke();
        }
        for (let y = 0; y < h; y += 48) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }
      }
      break;
    }
    case 'history_hall': {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#292524');
      g.addColorStop(1, '#0c0a09');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(217, 119, 6, 0.12)';
      ctx.fillRect(0, h * 0.78, w, h * 0.22);
      break;
    }
    case 'city_sunset': {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#1e1b4b');
      g.addColorStop(0.55, '#db2777');
      g.addColorStop(1, '#f59e0b');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, h * 0.74, w, h * 0.26);
      break;
    }
    case 'science_lab':
    case 'studio_dark':
    default: {
      const g = ctx.createRadialGradient(w * 0.45, h * 0.38, 20, w * 0.5, h * 0.5, w * 0.85);
      g.addColorStop(0, '#0f172a');
      g.addColorStop(1, '#020617');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = hexToRgba(primary || '#3b82f6', 0.1);
      ctx.beginPath();
      ctx.arc(w * 0.68 - camShiftX * 0.2, h * 0.44, w * 0.28, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

function isLightBg(bgId: MotionBackgroundId): boolean {
  return bgId === 'studio_light' || bgId === 'math_grid' || bgId === 'classroom' || bgId === 'nature_park';
}

export function findSceneAtTime(
  project: MotionProject,
  timeSec: number,
): { scene: MotionScene; sceneTimeSec: number; sceneProgress: number; sceneIndex: number } {
  const clamped = Math.max(0, Math.min(Math.max(0, project.totalDurationSec - 0.01), timeSec));
  for (let i = 0; i < project.scenes.length; i++) {
    const s = project.scenes[i];
    if (clamped >= s.startSec && clamped < s.startSec + s.durationSec) {
      const local = clamped - s.startSec;
      return {
        scene: s,
        sceneTimeSec: local,
        sceneProgress: Math.min(1, Math.max(0, local / Math.max(0.1, s.durationSec))),
        sceneIndex: i,
      };
    }
  }
  const last = project.scenes[project.scenes.length - 1];
  return {
    scene: last,
    sceneTimeSec: last.durationSec,
    sceneProgress: 1,
    sceneIndex: project.scenes.length - 1,
  };
}

function computeSpeechBubble(scene: MotionScene, sceneTimeSec: number): {
  speaker: 'conan' | 'supporting' | 'narrator';
  text: string;
} | null {
  const lines = scene.dialogue || [];
  let active: { speaker: 'conan' | 'supporting' | 'narrator'; text: string } | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const nextDelay = lines[i + 1]?.delaySec ?? scene.durationSec;
    if (sceneTimeSec >= line.delaySec && sceneTimeSec < nextDelay - 0.05) {
      active = { speaker: line.speaker, text: line.text };
      break;
    }
  }
  return active;
}

/**
 * Deterministic natural syllable energy curve (0..1) so exported WebM lip-sync
 * stays lively even without live microphone/analyser access.
 */
function deterministicSpeechEnergy(timeSec: number, isSpeaking: boolean): number {
  if (!isSpeaking) return 0;
  const syll = Math.max(0, Math.sin(timeSec * 14.5) * 0.55 + Math.sin(timeSec * 23.1 + 1.1) * 0.3 + 0.35);
  const pause = Math.sin(timeSec * 2.1) > -0.68 ? 1 : 0.12;
  return Math.max(0, Math.min(1, syll * pause));
}

function drawSpeechBubble(
  ctx: CanvasRenderingContext2D,
  text: string,
  anchorX: number,
  anchorY: number,
  canvasW: number,
  isAccent: boolean,
  popScale = 1,
) {
  ctx.save();
  ctx.font = '600 14px Inter, sans-serif';
  const maxW = Math.min(280, canvasW * 0.34);
  const lines = wrapText(ctx, text, maxW - 26, 3);
  const lineH = 20;
  const bw = Math.min(
    maxW,
    Math.max(115, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 28),
  );
  const bh = lines.length * lineH + 18;
  const bx = Math.max(18, Math.min(canvasW - bw - 18, anchorX - bw / 2));
  const by = Math.max(82, anchorY - bh);

  if (popScale !== 1) {
    ctx.translate(anchorX, anchorY);
    ctx.scale(popScale, popScale);
    ctx.translate(-anchorX, -anchorY);
  }

  ctx.shadowColor = 'rgba(2, 6, 23, 0.3)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = isAccent ? 'rgba(239, 246, 255, 0.96)' : 'rgba(255, 255, 255, 0.96)';
  ctx.strokeStyle = isAccent ? '#3b82f6' : '#475569';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 14);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.stroke();

  const tailX = Math.max(bx + 18, Math.min(bx + bw - 18, anchorX));
  ctx.beginPath();
  ctx.moveTo(tailX - 8, by + bh - 1);
  ctx.lineTo(tailX, by + bh + 10);
  ctx.lineTo(tailX + 8, by + bh - 1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  lines.forEach((line, i) => {
    ctx.fillText(line, bx + 14, by + 9 + i * lineH);
  });
  ctx.restore();
}

/**
 * Draws crisp, collision-free elbow leader lines and anatomical callout badges
 * anchored directly to projected 3D world coordinates!
 */
function drawTracked3DCallouts(
  ctx: CanvasRenderingContext2D,
  anchors: ProjectedAnchor[],
  scene: MotionScene,
  stageCenterX: number,
  stageCenterY: number,
  stageSize: number,
  canvasW: number,
  canvasH: number,
  sceneTimeSec: number,
  isPortrait: boolean,
) {
  if (!anchors || anchors.length === 0) return;

  const focusId = scene.focusTarget && scene.focusTarget !== 'overview' ? scene.focusTarget : '';
  const visible = anchors.filter((a) => a.visible);
  if (visible.length === 0) return;

  // Pick a crisp, uncluttered set of up to 4 callouts (always include the focused target!)
  let chosen: ProjectedAnchor[] = [];
  const focusedAnchor = focusId ? visible.find((a) => a.id === focusId) : undefined;
  if (focusedAnchor) chosen.push(focusedAnchor);

  const labelHints = (scene.assetLabels || []).map((l) => l.toLowerCase());
  for (const a of visible) {
    if (chosen.length >= (isPortrait ? 3 : 4)) break;
    if (chosen.some((c) => c.id === a.id)) continue;
    const matchesHint = labelHints.some(
      (h) => a.label.toLowerCase().includes(h) || h.includes(a.label.toLowerCase()),
    );
    if (matchesHint) chosen.push(a);
  }
  for (const a of visible) {
    if (chosen.length >= (isPortrait ? 3 : 4)) break;
    if (chosen.some((c) => c.id === a.id)) continue;
    chosen.push(a);
  }

  // Separate left and right columns so lines never cross across the organ
  const avoidMascotLeft = scene.mascotPresent && scene.mascotPosition === 'left' && !isPortrait;
  const avoidMascotRight = scene.mascotPresent && scene.mascotPosition === 'right' && !isPortrait;

  const leftCol: ProjectedAnchor[] = [];
  const rightCol: ProjectedAnchor[] = [];
  chosen.forEach((a) => {
    const preferRight = a.screenX >= stageCenterX;
    if (avoidMascotLeft && rightCol.length < 3) rightCol.push(a);
    else if (avoidMascotRight && leftCol.length < 3) leftCol.push(a);
    else if (preferRight) rightCol.push(a);
    else leftCol.push(a);
  });

  const drawColumn = (items: ProjectedAnchor[], side: 'left' | 'right') => {
    if (items.length === 0) return;
    items.sort((a, b) => a.screenY - b.screenY);

    const minSpacing = isPortrait ? 52 : 56;
    const topClamp = isPortrait ? 120 : 122;
    const botClamp = isPortrait ? canvasH * 0.6 : canvasH - 135;

    // Anti-overlap vertical relaxation pass
    const targetYs = items.map((a) => Math.max(topClamp, Math.min(botClamp, a.screenY)));
    for (let i = 1; i < targetYs.length; i++) {
      if (targetYs[i] - targetYs[i - 1] < minSpacing) {
        targetYs[i] = targetYs[i - 1] + minSpacing;
      }
    }
    for (let i = targetYs.length - 1; i >= 0; i--) {
      if (targetYs[i] > botClamp) {
        targetYs[i] = botClamp - (targetYs.length - 1 - i) * minSpacing;
      }
    }

    const colMarginX = isPortrait ? 20 : 28;
    const boxEdgeOffset = stageSize * 0.44;
    const idealColX =
      side === 'right'
        ? Math.min(canvasW - colMarginX - 154, stageCenterX + boxEdgeOffset)
        : Math.max(colMarginX + 154, stageCenterX - boxEdgeOffset);

    items.forEach((a, idx) => {
      const reveal = easeOutCubic(Math.min(1, Math.max(0, (sceneTimeSec - 0.16 - idx * 0.12) / 0.35)));
      if (reveal <= 0.02) return;

      const isFocus = a.id === focusId;
      const ly = targetYs[idx];
      const badgeW = isPortrait ? 136 : 158;
      const badgeH = a.sublabel ? 40 : 26;
      const elbowX = side === 'right' ? Math.min(idealColX - 16, a.screenX + 34) : Math.max(idealColX + 16, a.screenX - 34);
      const bx = side === 'right' ? idealColX : idealColX - badgeW;
      const by = ly - badgeH / 2;

      ctx.save();
      ctx.globalAlpha = reveal;

      // Pulsing anchor dot on the 3D model
      const pulse = isFocus ? 1 + Math.sin(sceneTimeSec * 6.2) * 0.28 : 1;
      ctx.fillStyle = hexToRgba(a.color, isFocus ? 0.32 : 0.2);
      ctx.beginPath();
      ctx.arc(a.screenX, a.screenY, (isFocus ? 11 : 7) * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = a.color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(a.screenX, a.screenY, isFocus ? 4.8 : 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Elbow leader line from exact 3D anchor -> badge
      const lineEndX = side === 'right' ? bx : bx + badgeW;
      ctx.strokeStyle = isFocus ? a.color : 'rgba(226, 232, 240, 0.52)';
      ctx.lineWidth = isFocus ? 2.1 : 1.3;
      ctx.beginPath();
      ctx.moveTo(a.screenX, a.screenY);
      ctx.lineTo(elbowX, ly);
      ctx.lineTo(lineEndX, ly);
      ctx.stroke();

      // Crisp dark frosted label badge
      ctx.fillStyle = isFocus ? 'rgba(15, 23, 42, 0.92)' : 'rgba(9, 13, 24, 0.82)';
      ctx.strokeStyle = isFocus ? a.color : 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = isFocus ? 1.8 : 1;
      ctx.beginPath();
      ctx.roundRect(bx, by, badgeW, badgeH, 8);
      ctx.fill();
      ctx.stroke();

      // Color bar accent on badge edge
      ctx.fillStyle = a.color;
      ctx.fillRect(side === 'right' ? bx : bx + badgeW - 3.5, by + 5, 3.5, badgeH - 10);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#f8fafc';
      ctx.font = `700 ${isFocus ? 12 : 11.5}px Inter, sans-serif`;
      ctx.fillText(a.label.slice(0, 20), bx + 10, by + 6);

      if (a.sublabel) {
        ctx.fillStyle = 'rgba(203, 213, 225, 0.78)';
        ctx.font = '500 9.5px Inter, sans-serif';
        ctx.fillText(a.sublabel.slice(0, 24), bx + 10, by + 22);
      }

      ctx.restore();
    });
  };

  drawColumn(leftCol, 'left');
  drawColumn(rightCol, 'right');
}

function drawCardiacLegend(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  isPortrait: boolean,
  barOffsetY: number,
) {
  ctx.save();
  const lx = w - (isPortrait ? 196 : 254);
  const ly = (isPortrait ? 20 : 14) + barOffsetY;
  ctx.fillStyle = 'rgba(5, 8, 16, 0.74)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(lx, ly, isPortrait ? 172 : 226, 26, 8);
  ctx.fill();
  ctx.stroke();

  ctx.font = '600 10.5px Inter, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  // Deoxygenated dot
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(lx + 13, ly + 13, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(isPortrait ? 'CO₂ Blood' : 'CO₂ Low-O₂', lx + 23, ly + 13);

  // Oxygenated dot
  const midX = lx + (isPortrait ? 90 : 116);
  ctx.fillStyle = '#f43f5e';
  ctx.beginPath();
  ctx.arc(midX, ly + 13, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(isPortrait ? 'O₂ Blood' : 'O₂ Rich Blood', midX + 10, ly + 13);
  ctx.restore();
}

function renderSingleSceneToCtx(
  ctx: CanvasRenderingContext2D,
  project: MotionProject,
  scene: MotionScene,
  sceneIndex: number,
  sceneTimeSec: number,
  sceneProgress: number,
  globalTimeSec: number,
  width: number,
  height: number,
  opts: MotionRenderOptions,
) {
  const isPortrait = height > width;
  const isSquare = Math.abs(width - height) < 20;
  const light = isLightBg(scene.backgroundId);
  const stylePreset = project.stylePreset || project.brief.stylePreset || 'flat_vector';
  const accent = scene.accentColor || project.brief.primaryColor || '#3b82f6';
  const isHighEnergyScene = scene.role === 'hook' || scene.role === 'twist' || scene.role === 'outro';

  // Stronger, more cinematic camera push/pull/pan
  const camP = easeInOutQuad(sceneProgress);
  let camScale = 1;
  let camX = 0;
  let camY = 0;
  if (scene.cameraMove === 'zoom_in') {
    camScale = 1 + camP * 0.085;
  } else if (scene.cameraMove === 'hero_push') {
    camScale = 1 + camP * 0.11;
    camY = -camP * height * 0.012;
  } else if (scene.cameraMove === 'zoom_out') {
    camScale = 1.1 - camP * 0.09;
  } else if (scene.cameraMove === 'pan_left') {
    camX = (0.5 - camP) * width * 0.055;
    camScale = 1.07;
  } else if (scene.cameraMove === 'pan_right') {
    camX = (camP - 0.5) * width * 0.055;
    camScale = 1.07;
  } else if (scene.cameraMove === 'follow_mascot') {
    camScale = 1.05;
    camX = (camP - 0.5) * width * 0.03;
  }

  // Layer 1: Backdrop + volumetric parallax atmosphere
  drawBackground(ctx, scene.backgroundId, width, height, globalTimeSec, accent, camX);
  drawStyleAtmosphere(ctx, stylePreset, width, height, globalTimeSec, accent, light, isHighEnergyScene, camX);

  ctx.save();
  ctx.translate(width / 2 + camX, height / 2 + camY);
  ctx.scale(camScale, camScale);
  ctx.translate(-width / 2, -height / 2);

  const baseUnit = Math.min(width, height);
  const charScaleBase = isPortrait ? baseUnit / 560 : isSquare ? baseUnit / 630 : baseUnit / 650;

  const effectiveMode = resolveEffectiveVisualMode(scene);
  const use3D = is3DVisualMode(effectiveMode);
  const hasAsset = use3D || (scene.assetId && scene.assetId !== 'none');

  let assetX = width * 0.56;
  let assetY = height * 0.51;
  const stageSize = baseUnit * (isPortrait ? 0.68 : isSquare ? 0.64 : 0.72);
  const assetRadius = baseUnit * (isPortrait ? 0.3 : 0.29);

  if (isPortrait) {
    assetX = width * 0.5;
    assetY = height * 0.37;
  } else if (scene.mascotPosition === 'right') {
    assetX = width * 0.42;
  } else if (!scene.mascotPresent) {
    assetX = width * 0.5;
  }

  let projectedAnchors: ProjectedAnchor[] = [];
  let drew3D = false;

  // Layer 2: True Three.js PBR 3D Stage (with transparent WebGL compositing)
  if (use3D) {
    const stageEngine = getSharedStage3DEngine();
    const res3D = stageEngine.render({
      visualMode: effectiveMode,
      timeSec: globalTimeSec,
      sceneProgress,
      targetCanvasWidth: width,
      targetCanvasHeight: height,
      centerX: assetX,
      centerY: assetY,
      stageSize,
      cameraOrbitDeg: scene.cameraOrbitDeg,
      cameraElevationDeg: scene.cameraElevationDeg,
      cutawayAmount: scene.cutawayAmount,
      showBloodFlow: scene.showBloodFlow,
      focusTarget: scene.focusTarget,
      heartRateBpm: 72,
    });
    if (res3D) {
      ctx.drawImage(res3D.canvas, res3D.drawX, res3D.drawY, res3D.drawW, res3D.drawH);
      projectedAnchors = res3D.anchors;
      drew3D = true;
    }
  }

  // Fallback to crisp 2D asset if non-3D or WebGL unavailable
  if (!drew3D && scene.assetId && scene.assetId !== 'none') {
    drawSceneAsset({
      ctx,
      assetId: scene.assetId,
      cx: assetX,
      cy: assetY,
      radius: assetRadius,
      timeSec: globalTimeSec,
      sceneProgress,
      labels: scene.assetLabels,
      accentColor: accent,
    });
  }

  const activeDialogue = computeSpeechBubble(scene, sceneTimeSec);
  const effectiveSpeaking =
    opts.speakingRole && opts.speakingRole !== 'none'
      ? opts.speakingRole
      : activeDialogue?.speaker || 'none';

  const isMascotSpeaking = effectiveSpeaking === 'conan' || effectiveSpeaking === 'narrator';
  const voiceEnergy =
    typeof opts.voiceEnergy === 'number' && opts.voiceEnergy > 0.01
      ? Math.min(1, opts.voiceEnergy)
      : deterministicSpeechEnergy(globalTimeSec, isMascotSpeaking);

  // Compute CONAN mascot coordinates with enter/exit choreography
  const mascotBaseY = isPortrait ? height * 0.74 : height * 0.64;
  let mascotTargetX =
    scene.mascotPosition === 'center'
      ? width * 0.5
      : scene.mascotPosition === 'right'
        ? width * 0.82
        : width * 0.16;

  if (isPortrait && hasAsset) {
    mascotTargetX = scene.supportingCharacter !== 'none' ? width * 0.28 : width * 0.5;
  }

  let mascotX = mascotTargetX;
  const enterEase = easeOutCubic(Math.min(1, sceneTimeSec / 0.85));
  const exitStart = Math.max(0, scene.durationSec - 0.8);
  const exitEase = sceneTimeSec > exitStart ? easeInOutQuad((sceneTimeSec - exitStart) / 0.8) : 0;
  let mascotFacing: 1 | -1 = scene.mascotPosition === 'right' ? -1 : 1;

  if (scene.mascotAction === 'enter_left') {
    mascotX = -120 + (mascotTargetX + 120) * enterEase;
    mascotFacing = 1;
  } else if (scene.mascotAction === 'enter_right') {
    mascotX = width + 120 + (mascotTargetX - (width + 120)) * enterEase;
    mascotFacing = -1;
  } else if (scene.mascotAction === 'exit_left') {
    mascotX = mascotTargetX - (mascotTargetX + 140) * exitEase;
    mascotFacing = -1;
  } else if (scene.mascotAction === 'exit_right') {
    mascotX = mascotTargetX + (width + 140 - mascotTargetX) * exitEase;
    mascotFacing = 1;
  }

  // Supporting character
  let supX =
    scene.supportingPosition === 'left'
      ? width * 0.2
      : scene.supportingPosition === 'center'
        ? width * 0.5
        : width * 0.82;
  if (isPortrait && hasAsset) {
    supX = width * 0.73;
  }
  const supY = isPortrait ? height * 0.74 : height * 0.64;

  // Target screen coords for CONAN's eye gaze & 2-bone pointing IK
  let lookTargetX: number | undefined;
  let lookTargetY: number | undefined;
  if (hasAsset) {
    const focused =
      scene.focusTarget && scene.focusTarget !== 'overview'
        ? projectedAnchors.find((a) => a.id === scene.focusTarget)
        : undefined;
    lookTargetX = focused ? focused.screenX : assetX;
    lookTargetY = focused ? focused.screenY : assetY;
  }

  if (scene.supportingCharacter !== 'none' && scene.supportingPosition !== 'hidden') {
    drawSupportingCharacter(ctx, {
      id: scene.supportingCharacter,
      name: scene.supportingName,
      x: supX,
      y: supY,
      scale: charScaleBase * 0.9,
      timeSec: globalTimeSec,
      isSpeaking: effectiveSpeaking === 'supporting',
      facing: supX > mascotX ? -1 : 1,
    });
  }

  // Layer 3: Articulated CONAN Mascot v2 with gaze tracking, lip-sync & ambient rim light
  if (scene.mascotPresent && scene.mascotPosition !== 'hidden') {
    drawConanMascot(ctx, {
      x: mascotX,
      y: mascotBaseY,
      scale: charScaleBase * (scene.mascotScale || 1) * (isPortrait ? 0.9 : 0.94),
      timeSec: globalTimeSec,
      sceneTimeSec,
      expression: scene.mascotExpression,
      action: scene.mascotAction,
      isSpeaking: isMascotSpeaking,
      facing: mascotFacing,
      lookTargetX,
      lookTargetY,
      voiceEnergy,
      rimColor: accent,
    });
  }

  ctx.restore(); // end camera transform before crisp HUD & motion-tracked labels

  // Layer 4: Motion-tracked 3D callout labels (rendered sharp outside camera blur/scale!)
  if (drew3D && projectedAnchors.length > 0) {
    // Adjust anchors by camera transform so leader lines remain pixel-locked to the organ!
    const mappedAnchors = projectedAnchors.map((a) => ({
      ...a,
      screenX: (a.screenX - width / 2) * camScale + width / 2 + camX,
      screenY: (a.screenY - height / 2) * camScale + height / 2 + camY,
    }));
    drawTracked3DCallouts(
      ctx,
      mappedAnchors,
      scene,
      (assetX - width / 2) * camScale + width / 2 + camX,
      (assetY - height / 2) * camScale + height / 2 + camY,
      stageSize * camScale,
      width,
      height,
      sceneTimeSec,
      isPortrait,
    );
  }

  // Speech bubble strictly after character enters (spring pop)
  if (activeDialogue && activeDialogue.speaker !== 'narrator') {
    const activeLineObj = scene.dialogue.find(
      (l) => l.speaker === activeDialogue.speaker && l.text === activeDialogue.text,
    );
    const bubbleAge = activeLineObj ? Math.max(0, sceneTimeSec - activeLineObj.delaySec) : 1;
    const bubblePop = bubbleAge < 0.26 ? easeOutBack(bubbleAge / 0.26) : 1;

    if (activeDialogue.speaker === 'conan' && scene.mascotPresent) {
      drawSpeechBubble(
        ctx,
        activeDialogue.text,
        mascotX + (mascotFacing === 1 ? 68 : -68),
        mascotBaseY - 148 * charScaleBase,
        width,
        true,
        bubblePop,
      );
    } else if (activeDialogue.speaker === 'supporting' && scene.supportingCharacter !== 'none') {
      drawSpeechBubble(
        ctx,
        activeDialogue.text,
        supX,
        supY - 140 * charScaleBase,
        width,
        false,
        bubblePop,
      );
    }
  }

  // Post vignette + cinema bars
  drawStylePostOverlay(ctx, stylePreset, width, height);

  const barOffsetY = stylePreset === 'cinematic_neon' && width > height ? Math.round(height * 0.036) : 0;

  // Cardiac Oxygen Legend on 3D Heart scenes
  if (effectiveMode.startsWith('3d_heart')) {
    drawCardiacLegend(ctx, width, height, isPortrait, barOffsetY);
  }

  // ---- OVERLAY: Kinetic word-by-word masked headline reveal ----
  const headT = Math.min(1, sceneTimeSec / 0.45);
  ctx.save();
  ctx.translate(0, barOffsetY);

  const badgeText = `${effectiveMode.startsWith('3d_') ? '3D LAB' : project.brief.category.toUpperCase()}  ·  SCENE ${sceneIndex + 1}/${project.scenes.length}`;
  ctx.font = '700 10.5px Inter, sans-serif';
  const badgeW = ctx.measureText(badgeText).width + 18;
  ctx.fillStyle = light ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.09)';
  ctx.strokeStyle = light ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(26, isPortrait ? 18 : 13, badgeW, 20, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, 35, isPortrait ? 28 : 23);

  // Word-by-word rising masked reveal
  ctx.font = `800 ${isPortrait ? 25 : 27}px Inter, sans-serif`;
  ctx.textBaseline = 'alphabetic';
  const words = scene.headline.split(/\s+/).filter(Boolean);
  let wx = 26;
  const wy = isPortrait ? 70 : 62;
  words.forEach((word, i) => {
    const wt = easeOutCubic(Math.min(1, Math.max(0, (sceneTimeSec - i * 0.045) / 0.28)));
    ctx.save();
    ctx.globalAlpha = wt;
    ctx.fillStyle = light ? 'rgba(15, 23, 42, 0.94)' : 'rgba(255, 255, 255, 0.97)';
    ctx.fillText(word, wx, wy + (1 - wt) * 10);
    ctx.restore();
    wx += ctx.measureText(`${word} `).width;
  });

  // Animated accent underline sweep
  const ulW = Math.min(170, Math.max(60, wx - 26) * 0.45) * easeOutCubic(headT);
  ctx.fillStyle = accent;
  ctx.fillRect(26, wy + 8, ulW, 3);
  ctx.restore();

  // ---- OVERLAY: Karaoke active-word subtitles ----
  if (opts.showSubtitles && scene.subtitle) {
    const subDelay = activeDialogue?.speaker === 'conan' ? Math.max(0.15, scene.dialogue[0]?.delaySec || 0.15) : 0.08;
    if (sceneTimeSec >= subDelay - 0.1) {
      ctx.save();
      ctx.font = `600 ${isPortrait ? 19 : 17.5}px Inter, sans-serif`;
      const lines = wrapText(ctx, scene.subtitle, width - 96, 2);
      const lineH = isPortrait ? 26 : 24;
      const boxW = Math.min(
        width - 52,
        Math.max(160, ...lines.map((l) => ctx.measureText(l).width)) + 44,
      );
      const boxH = lines.length * lineH + 18;
      const boxX = (width - boxW) / 2;
      const boxY = height - boxH - (isPortrait ? 40 : 28) - barOffsetY;

      ctx.fillStyle = 'rgba(2, 6, 23, 0.82)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 12);
      ctx.fill();
      ctx.stroke();

      // Highlight word matching scene progress
      const allWords = lines.join(' ').split(/\s+/).filter(Boolean);
      const activeWordIdx = Math.min(
        allWords.length - 1,
        Math.floor(Math.max(0, sceneProgress - 0.02) * allWords.length * 1.12),
      );
      let globalWordCounter = 0;

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      lines.forEach((line, li) => {
        const lineW = ctx.measureText(line).width;
        let lx = width / 2 - lineW / 2;
        const ly = boxY + 9 + li * lineH;
        const lineWords = line.split(/\s+/).filter(Boolean);
        lineWords.forEach((lw) => {
          const isActive = globalWordCounter === activeWordIdx;
          const isPast = globalWordCounter < activeWordIdx;
          ctx.fillStyle = isActive ? '#ffffff' : isPast ? '#e2e8f0' : 'rgba(203, 213, 225, 0.72)';
          if (isActive) {
            const ww = ctx.measureText(lw).width;
            ctx.fillStyle = hexToRgba(accent, 0.28);
            ctx.beginPath();
            ctx.roundRect(lx - 3, ly - 1, ww + 6, lineH - 2, 4);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
          }
          ctx.fillText(lw, lx, ly);
          lx += ctx.measureText(`${lw} `).width;
          globalWordCounter++;
        });
      });
      ctx.restore();
    }
  }

  // Subtle bottom progress bar
  const progress = Math.min(1, Math.max(0, globalTimeSec / Math.max(0.1, project.totalDurationSec)));
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(0, height - 4, width, 4);
  ctx.fillStyle = accent;
  ctx.fillRect(0, height - 4, width * progress, 4);
}

// Reusable offscreen buffer for true cross-scene transitions (zero black flash!)
let _prevCanvas: HTMLCanvasElement | null = null;

function getPrevCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!_prevCanvas) _prevCanvas = document.createElement('canvas');
  if (_prevCanvas.width !== w) _prevCanvas.width = w;
  if (_prevCanvas.height !== h) _prevCanvas.height = h;
  return _prevCanvas;
}

export function drawMotionFrame(
  ctx: CanvasRenderingContext2D,
  project: MotionProject,
  globalTimeSec: number,
  width: number,
  height: number,
  opts: MotionRenderOptions = { showSubtitles: true },
) {
  if (!project.scenes || project.scenes.length === 0) return;
  ensureConanBrandLogoLoaded();

  const { scene, sceneTimeSec, sceneProgress, sceneIndex } = findSceneAtTime(project, globalTimeSec);
  const transDur = 0.48;
  const inTransition = !opts.disableCrossfade && sceneIndex > 0 && sceneTimeSec < transDur;

  if (!inTransition) {
    ctx.clearRect(0, 0, width, height);
    renderSingleSceneToCtx(
      ctx,
      project,
      scene,
      sceneIndex,
      sceneTimeSec,
      sceneProgress,
      globalTimeSec,
      width,
      height,
      opts,
    );
    return;
  }

  // Render outgoing scene end-frame cleanly into offscreen buffer first
  const prevScene = project.scenes[sceneIndex - 1];
  const prevCanvas = getPrevCanvas(width, height);
  const prevCtx = prevCanvas?.getContext('2d');
  const transProgress = Math.min(1, sceneTimeSec / transDur);
  const transEase = easeOutCubic(transProgress);

  if (prevCanvas && prevCtx) {
    prevCtx.clearRect(0, 0, width, height);
    renderSingleSceneToCtx(
      prevCtx,
      project,
      prevScene,
      sceneIndex - 1,
      Math.max(0.05, prevScene.durationSec - 0.05),
      0.99,
      Math.max(0, prevScene.startSec + prevScene.durationSec - 0.05),
      width,
      height,
      { ...opts, disableCrossfade: true },
    );
  }

  ctx.clearRect(0, 0, width, height);

  // Paint outgoing scene underneath
  if (prevCanvas) {
    ctx.save();
    if (scene.transition === 'slide_left') {
      ctx.translate(-transEase * width * 0.28, 0);
    } else if (scene.transition === 'zoom') {
      const z = 1 + 0.08 * transEase;
      ctx.translate(width / 2, height / 2);
      ctx.scale(z, z);
      ctx.translate(-width / 2, -height / 2);
    }
    ctx.drawImage(prevCanvas, 0, 0, width, height);
    ctx.restore();
  }

  // Paint incoming scene transitioning smoothly over outgoing scene
  const tr = scene.transition || 'morph_crossfade';
  ctx.save();
  if (tr === 'whip_pan') {
    const dir = sceneIndex % 2 === 0 ? 1 : -1;
    ctx.translate((1 - transEase) * width * 0.62 * dir, 0);
    ctx.globalAlpha = 0.25 + 0.75 * transEase;
    renderSingleSceneToCtx(ctx, project, scene, sceneIndex, sceneTimeSec, sceneProgress, globalTimeSec, width, height, opts);
    ctx.globalAlpha = (1 - transEase) * 0.32;
    const mg = ctx.createLinearGradient(-width * 0.15, 0, width * 0.3, 0);
    mg.addColorStop(0, 'rgba(255,255,255,0)');
    mg.addColorStop(0.5, scene.accentColor || '#38bdf8');
    mg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = mg;
    ctx.fillRect(-width * 0.15, 0, width * 0.45, height);
    ctx.restore();
    return;
  }

  if (tr === 'iris_zoom') {
    const maxR = Math.hypot(width, height) * 0.6;
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, Math.max(1, maxR * transEase), 0, Math.PI * 2);
    ctx.clip();
    const z = 1.08 - 0.08 * transEase;
    ctx.translate(width / 2, height / 2);
    ctx.scale(z, z);
    ctx.translate(-width / 2, -height / 2);
    renderSingleSceneToCtx(ctx, project, scene, sceneIndex, sceneTimeSec, sceneProgress, globalTimeSec, width, height, opts);
    ctx.restore();
    return;
  }

  if (tr === 'shutter_wipe') {
    const slant = height * 0.22;
    const wx = -slant + transEase * (width + slant * 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(wx, 0);
    ctx.lineTo(wx - slant, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.clip();
    renderSingleSceneToCtx(ctx, project, scene, sceneIndex, sceneTimeSec, sceneProgress, globalTimeSec, width, height, opts);
    ctx.restore();
    return;
  }

  if (tr === 'glitch_rgb') {
    const peak = Math.sin(transProgress * Math.PI);
    ctx.globalAlpha = transEase;
    ctx.translate((Math.sin(sceneTimeSec * 90) * 10) * peak, 0);
    renderSingleSceneToCtx(ctx, project, scene, sceneIndex, sceneTimeSec, sceneProgress, globalTimeSec, width, height, opts);
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = `rgba(34, 211, 238, ${0.18 * peak})`;
    ctx.fillRect(-10, height * 0.34, width + 20, height * 0.1);
    ctx.fillStyle = `rgba(244, 63, 94, ${0.16 * peak})`;
    ctx.fillRect(-10, height * 0.64, width + 20, height * 0.08);
    ctx.restore();
    return;
  }

  if (tr === 'light_leak') {
    ctx.globalAlpha = transEase;
    renderSingleSceneToCtx(ctx, project, scene, sceneIndex, sceneTimeSec, sceneProgress, globalTimeSec, width, height, opts);
    const peak = Math.sin(transProgress * Math.PI);
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = peak * 0.52;
    const lg = ctx.createRadialGradient(width * (0.2 + transEase * 0.6), height * 0.35, 10, width * 0.5, height * 0.5, Math.max(width, height) * 0.65);
    lg.addColorStop(0, '#fde68a');
    lg.addColorStop(0.4, scene.accentColor || '#f43f5e');
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
    return;
  }

  if (tr === 'slide_left' || tr === 'slide_parallax') {
    ctx.translate((1 - transEase) * width * 0.32, 0);
    ctx.globalAlpha = transEase;
  } else if (tr === 'slide_up') {
    ctx.translate(0, (1 - transEase) * height * 0.16);
    ctx.globalAlpha = transEase;
  } else if (tr === 'zoom') {
    const z = 0.92 + 0.08 * transEase;
    ctx.translate(width / 2, height / 2);
    ctx.scale(z, z);
    ctx.translate(-width / 2, -height / 2);
    ctx.globalAlpha = transEase;
  } else if (tr === 'wipe') {
    ctx.beginPath();
    ctx.rect(0, 0, width * transEase, height);
    ctx.clip();
  } else {
    const z = 1.03 - 0.03 * transEase;
    ctx.translate(width / 2, height / 2);
    ctx.scale(z, z);
    ctx.translate(-width / 2, -height / 2);
    ctx.globalAlpha = transEase;
  }

  renderSingleSceneToCtx(
    ctx,
    project,
    scene,
    sceneIndex,
    sceneTimeSec,
    sceneProgress,
    globalTimeSec,
    width,
    height,
    opts,
  );
  ctx.restore();
}

export interface WebmExportResult {
  blob: Blob;
  mimeType: string;
  durationSec: number;
  width: number;
  height: number;
}

/**
 * Schedules a subtle, realistic "lub-dub" cardiac pulse on heart anatomy projects.
 */
function scheduleHeartbeatPulse(
  audioCtx: AudioContext,
  dest: AudioNode,
  startTime: number,
  durationSec: number,
) {
  const beatPeriod = 60 / 72; // 72 bpm resting
  for (let t = 0.2; t < durationSec - 0.3; t += beatPeriod) {
    const at = startTime + t;
    // Lub (S1)
    const lubOsc = audioCtx.createOscillator();
    const lubGain = audioCtx.createGain();
    lubOsc.type = 'sine';
    lubOsc.frequency.setValueAtTime(78, at);
    lubOsc.frequency.exponentialRampToValueAtTime(36, at + 0.11);
    lubGain.gain.setValueAtTime(0.0001, at);
    lubGain.gain.exponentialRampToValueAtTime(0.08, at + 0.015);
    lubGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.14);
    lubOsc.connect(lubGain);
    lubGain.connect(dest);
    lubOsc.start(at);
    lubOsc.stop(at + 0.16);

    // Dub (S2)
    const dubAt = at + 0.22;
    const dubOsc = audioCtx.createOscillator();
    const dubGain = audioCtx.createGain();
    dubOsc.type = 'sine';
    dubOsc.frequency.setValueAtTime(98, dubAt);
    dubOsc.frequency.exponentialRampToValueAtTime(48, dubAt + 0.09);
    dubGain.gain.setValueAtTime(0.0001, dubAt);
    dubGain.gain.exponentialRampToValueAtTime(0.055, dubAt + 0.012);
    dubGain.gain.exponentialRampToValueAtTime(0.0001, dubAt + 0.11);
    dubOsc.connect(dubGain);
    dubGain.connect(dest);
    dubOsc.start(dubAt);
    dubOsc.stop(dubAt + 0.12);
  }
}

/**
 * Exports the deterministic 3D + 2D animation to a real downloadable WebM video file
 * using Canvas captureStream + MediaRecorder with real narration audio sync.
 */
export async function exportMotionToWebM(
  project: MotionProject,
  aspectRatio: MotionAspectRatio,
  onProgress: (pct: number) => void,
  options: {
    showSubtitles?: boolean;
    signal?: AbortSignal;
    includeAudio?: boolean;
    sceneAudioUrls?: Record<string, string>;
  } = {},
): Promise<WebmExportResult> {
  if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') {
    throw new Error('Video export is not supported in this browser environment.');
  }

  const { width, height } = getAspectDimensions(aspectRatio);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D rendering canvas for video export.');
  }

  const candidateTypes = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  const mimeType =
    candidateTypes.find((t) => {
      try {
        return MediaRecorder.isTypeSupported(t);
      } catch {
        return false;
      }
    }) || '';

  if (!mimeType) {
    throw new Error('Your browser does not support WebM MediaRecorder video export.');
  }

  const fps = 30;
  const videoStream = canvas.captureStream(fps);
  const totalSec = Math.max(1, project.totalDurationSec);
  const showSubtitles = options.showSubtitles ?? true;
  const includeAudio = options.includeAudio ?? true;

  let audioCtx: AudioContext | null = null;
  const combinedStream = new MediaStream();
  videoStream.getVideoTracks().forEach((t) => combinedStream.addTrack(t));

  if (includeAudio && typeof AudioContext !== 'undefined') {
    try {
      audioCtx = new AudioContext();
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume().catch(() => {});
      }
      const dest = audioCtx.createMediaStreamDestination();
      const masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.92;
      masterGain.connect(dest);

      // Gentle ambient documentary bed ducked underneath narration
      const oscA = audioCtx.createOscillator();
      const oscB = audioCtx.createOscillator();
      const bedGain = audioCtx.createGain();
      oscA.type = 'sine';
      oscB.type = 'triangle';
      oscA.frequency.value = 130.81;
      oscB.frequency.value = 196.0;
      bedGain.gain.value = 0.015;
      oscA.connect(bedGain);
      oscB.connect(bedGain);
      bedGain.connect(masterGain);
      oscA.start(audioCtx.currentTime);
      oscB.start(audioCtx.currentTime);
      oscA.stop(audioCtx.currentTime + totalSec + 0.25);
      oscB.stop(audioCtx.currentTime + totalSec + 0.25);

      const isHeartProject = project.scenes.some((s) =>
        resolveEffectiveVisualMode(s).startsWith('3d_heart'),
      );
      if (isHeartProject) {
        scheduleHeartbeatPulse(audioCtx, masterGain, audioCtx.currentTime, totalSec);
      }

      // Schedule transition chimes + supplied per-scene voiceover TTS clips
      let cursor = 0;
      for (const scene of project.scenes) {
        if (cursor > 0.1) {
          const chime = audioCtx.createOscillator();
          const chimeGain = audioCtx.createGain();
          chime.type = 'sine';
          chime.frequency.setValueAtTime(523.25, audioCtx.currentTime + cursor);
          chime.frequency.exponentialRampToValueAtTime(659.25, audioCtx.currentTime + cursor + 0.14);
          chimeGain.gain.setValueAtTime(0.0001, audioCtx.currentTime + cursor);
          chimeGain.gain.exponentialRampToValueAtTime(0.045, audioCtx.currentTime + cursor + 0.02);
          chimeGain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + cursor + 0.28);
          chime.connect(chimeGain);
          chimeGain.connect(masterGain);
          chime.start(audioCtx.currentTime + cursor);
          chime.stop(audioCtx.currentTime + cursor + 0.3);
        }

        const clipUrl = options.sceneAudioUrls?.[scene.id];
        if (clipUrl) {
          try {
            const resp = await fetch(clipUrl);
            if (resp.ok) {
              const arr = await resp.arrayBuffer();
              const decoded = await audioCtx.decodeAudioData(arr.slice(0));
              const src = audioCtx.createBufferSource();
              src.buffer = decoded;
              const voiceGain = audioCtx.createGain();
              voiceGain.gain.value = 1.0;
              src.connect(voiceGain);
              voiceGain.connect(masterGain);
              src.start(audioCtx.currentTime + cursor + 0.06);
            }
          } catch {
            // Keep export resilient if a single TTS clip fails to decode
          }
        }
        cursor += Math.max(0.5, scene.durationSec);
      }

      dest.stream.getAudioTracks().forEach((t) => combinedStream.addTrack(t));
    } catch {
      // Fallback safely to video-only if browser blocks AudioContext during export
    }
  }

  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: 3_500_000,
    ...(combinedStream.getAudioTracks().length > 0 ? { audioBitsPerSecond: 128_000 } : {}),
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  drawMotionFrame(ctx, project, 0, width, height, { showSubtitles });

  return new Promise<WebmExportResult>((resolve, reject) => {
    let rafId = 0;
    let settled = false;
    const startTs = performance.now();

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      combinedStream.getTracks().forEach((t) => t.stop());
      videoStream.getTracks().forEach((t) => t.stop());
      if (audioCtx) {
        void audioCtx.close().catch(() => {});
      }
    };

    recorder.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Video recorder encountered an error during export.'));
    };

    recorder.onstop = () => {
      if (settled) return;
      settled = true;
      cleanup();
      const blob = new Blob(chunks, { type: mimeType });
      if (blob.size < 200) {
        reject(new Error('Exported video file was empty. Please try again.'));
        return;
      }
      onProgress(100);
      resolve({ blob, mimeType, durationSec: totalSec, width, height });
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      try {
        recorder.stop();
      } catch {
        // ignore
      }
      cleanup();
      reject(new Error('Video export was cancelled.'));
    };

    options.signal?.addEventListener('abort', onAbort, { once: true });

    recorder.start(100);

    const step = (now: number) => {
      if (settled) return;
      const elapsed = (now - startTs) / 1000;
      const clamped = Math.min(totalSec, elapsed);
      drawMotionFrame(ctx, project, clamped, width, height, { showSubtitles });
      onProgress(Math.min(99, Math.round((clamped / totalSec) * 100)));

      if (elapsed >= totalSec) {
        recorder.stop();
        return;
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
  });
}
