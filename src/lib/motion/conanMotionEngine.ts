import type {
  MotionAspectRatio,
  MotionBackgroundId,
  MotionProject,
  MotionScene,
} from '../../types/conanMotion';
import { drawConanMascot, drawSupportingCharacter } from './conanMascotRenderer';
import { drawSceneAsset, ensureConanBrandLogoLoaded } from './conanSceneAssets';

export interface MotionRenderOptions {
  showSubtitles: boolean;
  muted?: boolean;
  speakingRole?: 'none' | 'conan' | 'supporting' | 'narrator';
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

function drawStyleAtmosphere(
  ctx: CanvasRenderingContext2D,
  stylePreset: string,
  w: number,
  h: number,
  timeSec: number,
  accent: string,
  light: boolean,
  isHighEnergyScene: boolean,
) {
  ctx.save();

  // 1. Deterministic drifting depth bokeh / geometric motion particles
  const particleCount = stylePreset === 'cinematic_neon' ? 26 : stylePreset === 'flat_vector' ? 14 : 18;
  for (let i = 0; i < particleCount; i++) {
    const seed = i * 91.7;
    const px = ((seed * 13.1 + timeSec * (10 + (i % 5) * 4)) % (w + 60)) - 30;
    const py = ((seed * 7.3 + Math.sin(timeSec * (0.6 + (i % 4) * 0.2) + i) * 28) % h + h) % h;
    const r = stylePreset === 'flat_vector' ? 4 + (i % 4) * 3 : 2 + (i % 5) * 1.8;
    ctx.globalAlpha = light ? 0.14 : stylePreset === 'cinematic_neon' ? 0.22 : 0.12;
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

  // 2. Style-specific signature FX pass
  if (stylePreset === 'anime_cel' && isHighEnergyScene) {
    // Crisp radial manga/anime speedlines around frame edges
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
    // Subtle hand-drawn slate chalk frame
    ctx.strokeStyle = light ? 'rgba(30, 41, 59, 0.22)' : 'rgba(254, 249, 195, 0.24)';
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 7]);
    ctx.beginPath();
    ctx.roundRect(18, 18, w - 36, h - 36, 14);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (stylePreset === 'lottie_minimal') {
    // Subtle sleek studio frame ring
    ctx.strokeStyle = light ? 'rgba(15, 23, 42, 0.08)' : 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(16, 16, w - 32, h - 32, 20);
    ctx.stroke();
  } else if (stylePreset === 'cinematic_neon') {
    // Soft anamorphic flare sweep
    const flareX = ((timeSec * 120) % (w + 380)) - 190;
    const flare = ctx.createLinearGradient(flareX, h * 0.2, flareX + 200, h * 0.65);
    flare.addColorStop(0, 'rgba(99, 102, 241, 0)');
    flare.addColorStop(0.5, 'rgba(99, 102, 241, 0.15)');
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
  if (stylePreset === 'cinematic_neon' || stylePreset === 'anime_cel') {
    // Subtle radial depth vignette for cinematic focus
    const vig = ctx.createRadialGradient(
      w * 0.5,
      h * 0.5,
      Math.min(w, h) * 0.34,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.72,
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, stylePreset === 'cinematic_neon' ? 'rgba(0, 0, 0, 0.42)' : 'rgba(0, 0, 0, 0.24)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  if (stylePreset === 'cinematic_neon' && w > h) {
    // Sleek widescreen cinema letterbox bars
    const barH = Math.round(h * 0.042);
    ctx.fillStyle = 'rgba(2, 4, 10, 0.9)';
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
      // Moonlight window beam
      ctx.fillStyle = `rgba(196, 181, 253, ${0.11 + Math.sin(timeSec * 1.4) * 0.03})`;
      ctx.beginPath();
      ctx.moveTo(w * 0.1, 0);
      ctx.lineTo(w * 0.34, 0);
      ctx.lineTo(w * 0.52, h);
      ctx.lineTo(w * 0.02, h);
      ctx.closePath();
      ctx.fill();
      // Floor line & subtle desk silhouettes
      ctx.fillStyle = '#0c0a09';
      ctx.fillRect(0, h * 0.78, w, h * 0.22);
      ctx.fillStyle = 'rgba(30, 41, 59, 0.55)';
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(w * 0.08 + i * w * 0.24, h * 0.72, w * 0.15, h * 0.09);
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
      // Soft rolling hill
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.ellipse(w * 0.35, h * 0.85, w * 0.55, h * 0.18, 0, 0, Math.PI * 2);
      ctx.ellipse(w * 0.78, h * 0.87, w * 0.48, h * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'space_orbit': {
      const g = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.5, w * 0.75);
      g.addColorStop(0, '#1e1b4b');
      g.addColorStop(1, '#020617');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 42; i++) {
        const sx = ((i * 173.3) % w);
        const sy = ((i * 97.7) % (h * 0.82));
        const twinkle = 1 + Math.sin(timeSec * 2.5 + i) * 0.8;
        ctx.beginPath();
        ctx.arc(sx, sy, twinkle, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'anatomy_stage': {
      const g = ctx.createRadialGradient(w * 0.62, h * 0.48, 30, w * 0.5, h * 0.5, w * 0.8);
      g.addColorStop(0, '#3b0712');
      g.addColorStop(0.55, '#111827');
      g.addColorStop(1, '#030712');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.12)';
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      break;
    }
    case 'brand_stage': {
      const g = ctx.createRadialGradient(w * 0.55, h * 0.45, 20, w * 0.5, h * 0.5, w * 0.85);
      g.addColorStop(0, '#1e1b4b');
      g.addColorStop(0.45, '#090d1a');
      g.addColorStop(1, '#010205');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Sweeping subtle diagonal highlight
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
        for (let x = 0; x < w; x += 48) {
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
      ctx.fillStyle = primary || '#3b82f6';
      ctx.globalAlpha = 0.08;
      ctx.beginPath();
      ctx.arc(w * 0.72, h * 0.42, w * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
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
  ctx.font = '600 15px Inter, sans-serif';
  const maxW = Math.min(310, canvasW * 0.42);
  const lines = wrapText(ctx, text, maxW - 28, 3);
  const lineH = 21;
  const bw = Math.min(
    maxW,
    Math.max(120, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 30),
  );
  const bh = lines.length * lineH + 20;
  const bx = Math.max(20, Math.min(canvasW - bw - 20, anchorX - bw / 2));
  const by = Math.max(76, anchorY - bh);

  if (popScale !== 1) {
    ctx.translate(anchorX, anchorY);
    ctx.scale(popScale, popScale);
    ctx.translate(-anchorX, -anchorY);
  }

  ctx.shadowColor = 'rgba(2, 6, 23, 0.28)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = isAccent ? '#eff6ff' : '#ffffff';
  ctx.strokeStyle = isAccent ? '#2563eb' : '#334155';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 16);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.stroke();

  // Tail triangle
  const tailX = Math.max(bx + 20, Math.min(bx + bw - 20, anchorX));
  ctx.beginPath();
  ctx.moveTo(tailX - 9, by + bh - 1);
  ctx.lineTo(tailX, by + bh + 12);
  ctx.lineTo(tailX + 9, by + bh - 1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  lines.forEach((line, i) => {
    ctx.fillText(line, bx + 15, by + 10 + i * lineH);
  });
  ctx.restore();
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
  const isPortrait = height > width;
  const isSquare = Math.abs(width - height) < 20;
  const light = isLightBg(scene.backgroundId);

  ctx.clearRect(0, 0, width, height);

  // Camera transform
  const camP = easeInOutQuad(sceneProgress);
  let camScale = 1;
  let camX = 0;
  let camY = 0;
  if (scene.cameraMove === 'zoom_in' || scene.cameraMove === 'hero_push') {
    camScale = 1 + camP * 0.06;
  } else if (scene.cameraMove === 'zoom_out') {
    camScale = 1.07 - camP * 0.07;
  } else if (scene.cameraMove === 'pan_left') {
    camX = (0.5 - camP) * width * 0.04;
    camScale = 1.06;
  } else if (scene.cameraMove === 'pan_right') {
    camX = (camP - 0.5) * width * 0.04;
    camScale = 1.06;
  }

  // Scene entrance transition (first 0.42s)
  const transDur = 0.42;
  const transT = Math.min(1, sceneTimeSec / transDur);
  const transEase = easeOutCubic(transT);

  ctx.save();
  if (sceneIndex > 0 && transT < 1) {
    if (scene.transition === 'slide_left') {
      ctx.translate((1 - transEase) * width * 0.25, 0);
      ctx.globalAlpha = transEase;
    } else if (scene.transition === 'slide_up') {
      ctx.translate(0, (1 - transEase) * height * 0.14);
      ctx.globalAlpha = transEase;
    } else if (scene.transition === 'zoom') {
      const z = 0.94 + 0.06 * transEase;
      ctx.translate(width / 2, height / 2);
      ctx.scale(z, z);
      ctx.translate(-width / 2, -height / 2);
      ctx.globalAlpha = transEase;
    } else if (scene.transition === 'wipe') {
      ctx.beginPath();
      ctx.rect(0, 0, width * transEase, height);
      ctx.clip();
    } else {
      ctx.globalAlpha = transEase;
    }
  }

  // Apply camera inside frame
  ctx.save();
  ctx.translate(width / 2 + camX, height / 2 + camY);
  ctx.scale(camScale, camScale);
  ctx.translate(-width / 2, -height / 2);

  const stylePreset = project.stylePreset || project.brief.stylePreset || 'flat_vector';
  const accent = scene.accentColor || project.brief.primaryColor || '#3b82f6';
  const isHighEnergyScene = scene.role === 'hook' || scene.role === 'twist' || scene.role === 'outro';

  drawBackground(ctx, scene.backgroundId, width, height, globalTimeSec, accent);
  drawStyleAtmosphere(ctx, stylePreset, width, height, globalTimeSec, accent, light, isHighEnergyScene);

  // Position calculation adapted for 16:9, 9:16, 1:1
  const baseUnit = Math.min(width, height);
  const charScaleBase = isPortrait ? baseUnit / 560 : isSquare ? baseUnit / 620 : baseUnit / 650;

  const hasAsset = scene.assetId && scene.assetId !== 'none';
  let assetX = width * 0.56;
  let assetY = height * 0.5;
  let assetRadius = baseUnit * (isPortrait ? 0.3 : 0.29);

  if (isPortrait) {
    assetX = width * 0.5;
    assetY = height * 0.36;
  } else if (scene.mascotPosition === 'right') {
    assetX = width * 0.38;
  } else if (!scene.mascotPresent) {
    assetX = width * 0.5;
  }

  // Draw subject-specific animated visual asset
  if (hasAsset) {
    drawSceneAsset({
      ctx,
      assetId: scene.assetId,
      cx: assetX,
      cy: assetY,
      radius: assetRadius,
      timeSec: globalTimeSec,
      sceneProgress,
      labels: scene.assetLabels,
      accentColor: scene.accentColor || project.brief.primaryColor,
    });
  }

  const activeDialogue = computeSpeechBubble(scene, sceneTimeSec);
  const effectiveSpeaking = opts.speakingRole && opts.speakingRole !== 'none'
    ? opts.speakingRole
    : activeDialogue?.speaker || 'none';

  // Compute CONAN mascot coordinates with enter/exit choreography
  const mascotBaseY = isPortrait ? height * 0.72 : height * 0.62;
  let mascotTargetX =
    scene.mascotPosition === 'center'
      ? width * 0.5
      : scene.mascotPosition === 'right'
        ? width * 0.79
        : width * 0.2;

  if (isPortrait && hasAsset) {
    mascotTargetX = scene.supportingCharacter !== 'none' ? width * 0.28 : width * 0.5;
  }

  let mascotX = mascotTargetX;
  const enterEase = easeOutCubic(Math.min(1, sceneTimeSec / 0.9));
  const exitStart = Math.max(0, scene.durationSec - 0.85);
  const exitEase = sceneTimeSec > exitStart ? easeInOutQuad((sceneTimeSec - exitStart) / 0.85) : 0;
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

  // Supporting character coordinates
  let supX =
    scene.supportingPosition === 'left'
      ? width * 0.21
      : scene.supportingPosition === 'center'
        ? width * 0.5
        : width * 0.79;
  if (isPortrait && hasAsset) {
    supX = width * 0.73;
  }
  const supY = isPortrait ? height * 0.73 : height * 0.63;

  // Draw supporting character first if behind
  if (scene.supportingCharacter !== 'none' && scene.supportingPosition !== 'hidden') {
    drawSupportingCharacter(ctx, {
      id: scene.supportingCharacter,
      name: scene.supportingName,
      x: supX,
      y: supY,
      scale: charScaleBase * 0.92,
      timeSec: globalTimeSec,
      isSpeaking: effectiveSpeaking === 'supporting',
      facing: supX > mascotX ? -1 : 1,
    });
  }

  // Draw official CONAN mascot
  if (scene.mascotPresent && scene.mascotPosition !== 'hidden') {
    drawConanMascot(ctx, {
      x: mascotX,
      y: mascotBaseY,
      scale: charScaleBase * (scene.mascotScale || 1),
      timeSec: globalTimeSec,
      sceneTimeSec,
      expression: scene.mascotExpression,
      action: scene.mascotAction,
      isSpeaking: effectiveSpeaking === 'conan' || effectiveSpeaking === 'narrator',
      facing: mascotFacing,
    });
  }

  // Speech bubble strictly AFTER character enters (with lively spring pop!)
  if (activeDialogue && activeDialogue.speaker !== 'narrator') {
    const activeLineObj = scene.dialogue.find(
      (l) => l.speaker === activeDialogue.speaker && l.text === activeDialogue.text,
    );
    const bubbleAge = activeLineObj ? Math.max(0, sceneTimeSec - activeLineObj.delaySec) : 1;
    const bubblePop = bubbleAge < 0.28 ? easeOutBack(bubbleAge / 0.28) : 1;

    if (activeDialogue.speaker === 'conan' && scene.mascotPresent) {
      drawSpeechBubble(
        ctx,
        activeDialogue.text,
        mascotX + (mascotFacing === 1 ? 56 : -56),
        mascotBaseY - 145 * charScaleBase,
        width,
        true,
        bubblePop,
      );
    } else if (activeDialogue.speaker === 'supporting' && scene.supportingCharacter !== 'none') {
      drawSpeechBubble(
        ctx,
        activeDialogue.text,
        supX,
        supY - 135 * charScaleBase,
        width,
        false,
        bubblePop,
      );
    }
  }

  ctx.restore(); // end camera transform

  // Post atmosphere overlay (vignette + letterbox for cinematic styles)
  drawStylePostOverlay(ctx, stylePreset, width, height);

  // ---- OVERLAY: Kinetic top title bar with spring slide & accent underline ----
  const headT = Math.min(1, sceneTimeSec / 0.42);
  const headAlpha = easeOutCubic(headT);
  const headSlideY = (1 - easeOutBack(headT)) * 10;
  const barOffsetY = stylePreset === 'cinematic_neon' && width > height ? Math.round(height * 0.042) : 0;

  ctx.save();
  ctx.globalAlpha = headAlpha;
  ctx.translate(0, headSlideY + barOffsetY);

  // Category + scene badge
  const badgeText = `${project.brief.category.toUpperCase()}  ·  SCENE ${sceneIndex + 1}/${project.scenes.length}`;
  ctx.font = '700 11px Inter, sans-serif';
  const badgeW = ctx.measureText(badgeText).width + 18;
  ctx.fillStyle = light ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.1)';
  ctx.beginPath();
  ctx.roundRect(28, isPortrait ? 20 : 12, badgeW, 20, 6);
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, 37, isPortrait ? 30 : 22);

  // Kinetic headline
  ctx.fillStyle = light ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.96)';
  ctx.font = `800 ${isPortrait ? 28 : 26}px Inter, sans-serif`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(scene.headline, 28, isPortrait ? 72 : 60);

  // Animated accent underline sweep
  const ulW = Math.min(140, ctx.measureText(scene.headline).width * 0.48) * easeOutCubic(headT);
  ctx.fillStyle = accent;
  ctx.fillRect(28, isPortrait ? 79 : 67, ulW, 3);
  ctx.restore();

  // ---- OVERLAY: Burned-in subtitles ----
  if (opts.showSubtitles && scene.subtitle) {
    const subDelay = activeDialogue?.speaker === 'conan' ? Math.max(0.2, scene.dialogue[0]?.delaySec || 0.2) : 0.1;
    if (sceneTimeSec >= subDelay - 0.1) {
      ctx.save();
      ctx.font = `600 ${isPortrait ? 20 : 18}px Inter, sans-serif`;
      const lines = wrapText(ctx, scene.subtitle, width - 96, 2);
      const lineH = isPortrait ? 28 : 25;
      const boxW = Math.min(
        width - 56,
        Math.max(...lines.map((l) => ctx.measureText(l).width)) + 40,
      );
      const boxH = lines.length * lineH + 18;
      const boxX = (width - boxW) / 2;
      const boxY = height - boxH - (isPortrait ? 44 : 26);

      ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      lines.forEach((line, i) => {
        ctx.fillText(line, width / 2, boxY + 9 + i * lineH);
      });
      ctx.restore();
    }
  }

  // Subtle bottom progress bar
  const progress = Math.min(1, Math.max(0, globalTimeSec / Math.max(0.1, project.totalDurationSec)));
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(0, height - 5, width, 5);
  ctx.fillStyle = scene.accentColor || '#3b82f6';
  ctx.fillRect(0, height - 5, width * progress, 5);

  ctx.restore(); // end transition transform
}

export interface WebmExportResult {
  blob: Blob;
  mimeType: string;
  durationSec: number;
  width: number;
  height: number;
}

/**
 * Exports the exact deterministic animation to a real downloadable WebM video file
 * using Canvas captureStream + MediaRecorder.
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

  // Mix narration audio clips + soft scene transition SFX into the recorded WebM stream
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
      masterGain.gain.value = 0.9;
      masterGain.connect(dest);

      // Gentle ambient warm pad bed so the WebM always has clean, non-silent audio
      const oscA = audioCtx.createOscillator();
      const oscB = audioCtx.createOscillator();
      const bedGain = audioCtx.createGain();
      oscA.type = 'sine';
      oscB.type = 'triangle';
      oscA.frequency.value = 174.61;
      oscB.frequency.value = 261.63;
      bedGain.gain.value = 0.018;
      oscA.connect(bedGain);
      oscB.connect(bedGain);
      bedGain.connect(masterGain);
      oscA.start(audioCtx.currentTime);
      oscB.start(audioCtx.currentTime);
      oscA.stop(audioCtx.currentTime + totalSec + 0.25);
      oscB.stop(audioCtx.currentTime + totalSec + 0.25);

      // Subtle chime at each scene transition
      let cursor = 0;
      for (const scene of project.scenes) {
        const chime = audioCtx.createOscillator();
        const chimeGain = audioCtx.createGain();
        chime.type = 'sine';
        chime.frequency.setValueAtTime(523.25, audioCtx.currentTime + cursor);
        chime.frequency.exponentialRampToValueAtTime(659.25, audioCtx.currentTime + cursor + 0.14);
        chimeGain.gain.setValueAtTime(0.0001, audioCtx.currentTime + cursor);
        chimeGain.gain.exponentialRampToValueAtTime(0.06, audioCtx.currentTime + cursor + 0.02);
        chimeGain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + cursor + 0.28);
        chime.connect(chimeGain);
        chimeGain.connect(masterGain);
        chime.start(audioCtx.currentTime + cursor);
        chime.stop(audioCtx.currentTime + cursor + 0.3);

        // Schedule supplied per-scene voiceover TTS clip if provided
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
              src.start(audioCtx.currentTime + cursor + 0.05);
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
    videoBitsPerSecond: 3_000_000,
    ...(combinedStream.getAudioTracks().length > 0 ? { audioBitsPerSecond: 128_000 } : {}),
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  // Render first frame before starting recording so frame 0 is never black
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
