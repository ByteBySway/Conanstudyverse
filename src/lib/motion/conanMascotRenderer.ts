import type {
  MascotAction,
  MascotExpression,
  SupportingCharacterId,
} from '../../types/conanMotion';

export interface MascotDrawOptions {
  x: number;
  y: number;
  scale: number;
  timeSec: number;
  sceneTimeSec: number;
  expression: MascotExpression;
  action: MascotAction;
  isSpeaking: boolean;
  facing?: 1 | -1;
}

export interface SupportingDrawOptions {
  id: Exclude<SupportingCharacterId, 'none'>;
  name: string;
  x: number;
  y: number;
  scale: number;
  timeSec: number;
  isSpeaking: boolean;
  facing?: 1 | -1;
}

type MascotRefMap = Partial<Record<MascotExpression, HTMLImageElement>>;
const externalMascotRefs: MascotRefMap = {};

/**
 * Optional slot for user-supplied official CONAN mascot PNG references.
 * If registered later, drawConanMascot will blend/render them cleanly using
 * the same animation transforms (enter/exit, breathing, bounce, tilt, speech).
 */
export function registerMascotReferenceImage(
  expression: MascotExpression,
  src: string,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      externalMascotRefs[expression] = img;
      resolve();
    };
    img.onerror = () => reject(new Error(`Failed to load mascot image for ${expression}`));
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

/**
 * Official CONAN Mascot Engine (Layered Canvas 2D Character Rig)
 * Visual traits: black hair, purple glasses, blue hoodie, yellow collar, red bow.
 * Supports 10 expressions, natural blinking, lip-sync mouth, head tilt, arm gestures.
 */
export function drawConanMascot(ctx: CanvasRenderingContext2D, opts: MascotDrawOptions) {
  const { x, y, scale, timeSec, sceneTimeSec, expression, action, isSpeaking, facing = 1 } = opts;

  // Breathing & secondary motion
  const breath = Math.sin(timeSec * 2.7) * 3;
  const walkCycle = action === 'walk' || action === 'enter_left' || action === 'enter_right' || action === 'exit_left' || action === 'exit_right';
  const walkBob = walkCycle ? Math.abs(Math.sin(timeSec * 9.5)) * 10 : 0;
  const jumpOffset = action === 'jump' ? Math.max(0, Math.sin(sceneTimeSec * 4.4)) * 34 : 0;
  const celebrateBounce = action === 'celebrate' ? Math.abs(Math.sin(timeSec * 7.2)) * 16 : 0;
  const shockJitter = action === 'react_shock' && sceneTimeSec < 1.2 ? Math.sin(timeSec * 42) * 3.5 : 0;

  const headTilt =
    expression === 'curious' || expression === 'thinking' || action === 'think'
      ? -0.08 + Math.sin(timeSec * 1.8) * 0.025
      : expression === 'confused'
        ? 0.1 + Math.sin(timeSec * 2.2) * 0.03
        : expression === 'excited' || expression === 'celebrating'
          ? Math.sin(timeSec * 4.5) * 0.05
          : Math.sin(timeSec * 1.4) * 0.018;

  ctx.save();
  ctx.translate(x + shockJitter, y - walkBob - jumpOffset - celebrateBounce);
  ctx.scale(scale * facing, scale);

  // Ground contact shadow
  ctx.save();
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = '#020617';
  const shadowScale = Math.max(0.65, 1 - (jumpOffset + celebrateBounce) / 140);
  ctx.beginPath();
  ctx.ellipse(0, 128 + walkBob + jumpOffset + celebrateBounce, 54 * shadowScale, 12 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Optional user-supplied PNG reference override
  const refImg = externalMascotRefs[expression] || externalMascotRefs.happy;
  if (refImg && refImg.complete && refImg.naturalWidth > 0) {
    ctx.save();
    ctx.rotate(headTilt * 0.5);
    const ratio = refImg.naturalWidth / refImg.naturalHeight;
    const drawH = 260;
    const drawW = drawH * ratio;
    ctx.drawImage(refImg, -drawW / 2, -drawH / 2 + 12 + breath * 0.4, drawW, drawH);
    ctx.restore();
    ctx.restore();
    return;
  }

  // ---- LEGS & SHOES ----
  const legSwing = walkCycle ? Math.sin(timeSec * 9.5) * 16 : 0;
  ctx.fillStyle = '#1e293b';
  // Left leg
  ctx.save();
  ctx.translate(-19, 68);
  ctx.rotate((legSwing * Math.PI) / 180);
  drawRoundedRect(ctx, -11, 0, 22, 46, 9);
  ctx.fill();
  // Shoe
  ctx.fillStyle = '#0f172a';
  drawRoundedRect(ctx, -13, 40, 29, 14, 7);
  ctx.fill();
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(-10, 48, 23, 3);
  ctx.restore();

  // Right leg
  ctx.save();
  ctx.translate(19, 68);
  ctx.rotate((-legSwing * Math.PI) / 180);
  ctx.fillStyle = '#1e293b';
  drawRoundedRect(ctx, -11, 0, 22, 46, 9);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  drawRoundedRect(ctx, -13, 40, 29, 14, 7);
  ctx.fill();
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(-10, 48, 23, 3);
  ctx.restore();

  // ---- TORSO: BLUE HOODIE ----
  ctx.save();
  ctx.translate(0, breath * 0.55);

  // Back arm
  const rightArmAngle =
    action === 'wave'
      ? -2.25 + Math.sin(timeSec * 8.5) * 0.34
      : action === 'point'
        ? -1.42 + Math.sin(timeSec * 3.2) * 0.06
        : action === 'celebrate'
          ? -2.55 + Math.sin(timeSec * 6.5) * 0.16
          : action === 'explain' || action === 'speak'
            ? -0.95 + Math.sin(timeSec * 4.4) * 0.22
            : action === 'react_shock'
              ? -2.05
              : walkCycle
                ? -legSwing * 0.032
                : -0.22 + Math.sin(timeSec * 2.1) * 0.05;

  const leftArmAngle =
    action === 'think'
      ? 1.95
      : action === 'celebrate'
        ? 2.55 - Math.sin(timeSec * 6.5) * 0.16
        : action === 'explain'
          ? 0.85 - Math.sin(timeSec * 3.8 + 1) * 0.2
          : action === 'react_shock'
            ? 2.05
            : walkCycle
              ? legSwing * 0.032
              : 0.22 - Math.sin(timeSec * 2.1) * 0.05;

  // Draw Left Arm (viewer left)
  ctx.save();
  ctx.translate(-42, 4);
  ctx.rotate(leftArmAngle);
  ctx.fillStyle = '#1d4ed8';
  drawRoundedRect(ctx, -12, -4, 24, 54, 11);
  ctx.fill();
  ctx.fillStyle = '#f8d5b8';
  ctx.beginPath();
  ctx.arc(0, 52, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Hoodie main body gradient
  const hoodieGrad = ctx.createLinearGradient(-48, -12, 48, 80);
  hoodieGrad.addColorStop(0, '#2563eb');
  hoodieGrad.addColorStop(0.55, '#1d4ed8');
  hoodieGrad.addColorStop(1, '#1e3a8a');
  ctx.fillStyle = hoodieGrad;
  drawRoundedRect(ctx, -46, -10, 92, 84, 26);
  ctx.fill();

  // Hoodie pocket seam
  ctx.strokeStyle = 'rgba(147, 197, 253, 0.35)';
  ctx.lineWidth = 2.2;
  drawRoundedRect(ctx, -26, 42, 52, 24, 10);
  ctx.stroke();

  // Subtle shoulder highlight
  ctx.strokeStyle = 'rgba(191, 219, 254, 0.42)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 8, 42, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();

  // ---- YELLOW COLLAR (Iconic Trait!) ----
  ctx.fillStyle = '#facc15';
  drawRoundedRect(ctx, -26, -18, 52, 20, 10);
  ctx.fill();
  ctx.strokeStyle = '#ca8a04';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Inner hoodie collar folds
  ctx.fillStyle = '#1e40af';
  ctx.beginPath();
  ctx.moveTo(-36, -6);
  ctx.quadraticCurveTo(-18, 18, 0, 12);
  ctx.quadraticCurveTo(18, 18, 36, -6);
  ctx.quadraticCurveTo(18, 6, 0, 6);
  ctx.quadraticCurveTo(-18, 6, -36, -6);
  ctx.closePath();
  ctx.fill();

  // Hoodie drawstrings
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-11, 11);
  ctx.lineTo(-12, 34);
  ctx.moveTo(11, 11);
  ctx.lineTo(12, 34);
  ctx.stroke();

  // ---- RED BOW TIE (Iconic Trait!) ----
  ctx.save();
  ctx.translate(0, 1);
  ctx.fillStyle = '#ef4444';
  ctx.strokeStyle = '#991b1b';
  ctx.lineWidth = 1.4;
  // Left wing
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-16, -9);
  ctx.quadraticCurveTo(-20, 0, -16, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Right wing
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(16, -9);
  ctx.quadraticCurveTo(20, 0, 16, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Center knot
  ctx.fillStyle = '#dc2626';
  drawRoundedRect(ctx, -5, -6, 10, 12, 4);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Draw Right Arm (pointing / waving / gesturing)
  ctx.save();
  ctx.translate(42, 4);
  ctx.rotate(rightArmAngle);
  ctx.fillStyle = '#2563eb';
  drawRoundedRect(ctx, -12, -4, 24, 54, 11);
  ctx.fill();
  ctx.fillStyle = '#f8d5b8';
  ctx.beginPath();
  ctx.arc(0, 52, 11, 0, Math.PI * 2);
  ctx.fill();
  if (action === 'point') {
    ctx.fillStyle = '#f8d5b8';
    drawRoundedRect(ctx, -4, 54, 8, 18, 4);
    ctx.fill();
  }
  ctx.restore();

  // ---- HEAD & NECK ----
  ctx.save();
  ctx.translate(0, -18);
  ctx.rotate(headTilt);

  // Neck
  ctx.fillStyle = '#f1c29b';
  drawRoundedRect(ctx, -11, -10, 22, 18, 6);
  ctx.fill();

  // Ears
  ctx.fillStyle = '#f1c29b';
  ctx.beginPath();
  ctx.ellipse(-49, -46, 9, 13, -0.1, 0, Math.PI * 2);
  ctx.ellipse(49, -46, 9, 13, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Hair back volume (black hair)
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.arc(0, -56, 56, 0, Math.PI * 2);
  ctx.fill();

  // Face oval
  const skinGrad = ctx.createRadialGradient(-10, -58, 10, 0, -48, 56);
  skinGrad.addColorStop(0, '#ffe4cc');
  skinGrad.addColorStop(1, '#f4c7a1');
  ctx.fillStyle = skinGrad;
  ctx.beginPath();
  ctx.ellipse(0, -48, 48, 46, 0, 0, Math.PI * 2);
  ctx.fill();

  // Soft cheek blush for warm/happy/excited/celebrating states
  if (
    expression === 'happy' ||
    expression === 'excited' ||
    expression === 'celebrating'
  ) {
    ctx.fillStyle = 'rgba(248, 113, 113, 0.28)';
    ctx.beginPath();
    ctx.ellipse(-29, -35, 9, 5, 0, 0, Math.PI * 2);
    ctx.ellipse(29, -35, 9, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- BLACK HAIR (Iconic Layered Spiky-Swept Silhouette) ----
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.moveTo(-53, -52);
  ctx.quadraticCurveTo(-56, -98, -14, -108);
  ctx.lineTo(-22, -118);
  ctx.quadraticCurveTo(-2, -112, 8, -118);
  ctx.lineTo(14, -106);
  ctx.quadraticCurveTo(54, -99, 53, -50);
  // Swept bangs
  ctx.lineTo(44, -64);
  ctx.lineTo(31, -55);
  ctx.lineTo(22, -70);
  ctx.lineTo(6, -54);
  ctx.lineTo(-8, -71);
  ctx.lineTo(-24, -55);
  ctx.lineTo(-37, -69);
  ctx.closePath();
  ctx.fill();

  // Specular hair sheen
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-2, -62, 34, Math.PI * 1.22, Math.PI * 1.62);
  ctx.stroke();

  // ---- EYES (Blink + Gaze + Expression) ----
  const blinkPhase = timeSec % 3.4;
  const isBlinking = blinkPhase > 3.24;
  const gazeX = action === 'point' ? 3 : expression === 'thinking' || expression === 'curious' ? 2.5 : 0;
  const gazeY = expression === 'thinking' ? -2.2 : 0;

  const leftEyeX = -19;
  const rightEyeX = 19;
  const eyeY = -49;

  for (const ex of [leftEyeX, rightEyeX]) {
    if (isBlinking && expression !== 'surprised' && expression !== 'excited') {
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(ex - 9, eyeY + 1);
      ctx.quadraticCurveTo(ex, eyeY + 5, ex + 9, eyeY + 1);
      ctx.stroke();
    } else if (expression === 'celebrating' || expression === 'happy') {
      // Bright happy eyes
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(ex + gazeX, eyeY + gazeY, 8.5, expression === 'celebrating' ? 9 : 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex + gazeX - 2.6, eyeY + gazeY - 3, 2.9, 0, Math.PI * 2);
      ctx.arc(ex + gazeX + 3, eyeY + gazeY + 2.4, 1.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (expression === 'surprised') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex, eyeY, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(ex + gazeX, eyeY, 4.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(ex + gazeX, eyeY + gazeY, 7.6, expression === 'serious' ? 6.5 : 8.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex + gazeX - 2.2, eyeY + gazeY - 2.8, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---- PURPLE GLASSES (Iconic Trait!) ----
  ctx.save();
  // Translucent lens sheen
  ctx.fillStyle = 'rgba(196, 181, 253, 0.18)';
  drawRoundedRect(ctx, -35, -62, 30, 24, 9);
  ctx.fill();
  drawRoundedRect(ctx, 5, -62, 30, 24, 9);
  ctx.fill();

  // Crisp purple frames
  ctx.strokeStyle = '#7c3aed';
  ctx.lineWidth = 4.2;
  drawRoundedRect(ctx, -35, -62, 30, 24, 9);
  ctx.stroke();
  drawRoundedRect(ctx, 5, -62, 30, 24, 9);
  ctx.stroke();

  // Bridge & temple arms
  ctx.beginPath();
  ctx.moveTo(-5, -51);
  ctx.quadraticCurveTo(0, -54, 5, -51);
  ctx.moveTo(-35, -53);
  ctx.lineTo(-47, -50);
  ctx.moveTo(35, -53);
  ctx.lineTo(47, -50);
  ctx.stroke();

  // Lens glare lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-30, -57);
  ctx.lineTo(-22, -45);
  ctx.moveTo(10, -57);
  ctx.lineTo(18, -45);
  ctx.stroke();
  ctx.restore();

  // ---- EYEBROWS ----
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  if (expression === 'surprised' || expression === 'excited') {
    ctx.beginPath();
    ctx.moveTo(-29, -70);
    ctx.quadraticCurveTo(-19, -77, -9, -70);
    ctx.moveTo(9, -70);
    ctx.quadraticCurveTo(19, -77, 29, -70);
    ctx.stroke();
  } else if (expression === 'serious') {
    ctx.beginPath();
    ctx.moveTo(-29, -68);
    ctx.lineTo(-10, -63);
    ctx.moveTo(29, -68);
    ctx.lineTo(10, -63);
    ctx.stroke();
  } else if (expression === 'confused' || expression === 'curious') {
    ctx.beginPath();
    ctx.moveTo(-29, -65);
    ctx.lineTo(-10, -67);
    ctx.moveTo(9, -71);
    ctx.quadraticCurveTo(19, -76, 29, -68);
    ctx.stroke();
  } else if (expression === 'thinking') {
    ctx.beginPath();
    ctx.moveTo(-28, -66);
    ctx.lineTo(-11, -69);
    ctx.moveTo(10, -67);
    ctx.lineTo(28, -65);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-28, -67);
    ctx.quadraticCurveTo(-19, -72, -10, -67);
    ctx.moveTo(10, -67);
    ctx.quadraticCurveTo(19, -72, 28, -67);
    ctx.stroke();
  }

  // ---- MOUTH (Lip-sync + Expression) ----
  const talkOpen = isSpeaking ? Math.abs(Math.sin(timeSec * 14.5)) * 7.5 + 2.2 : 0;
  ctx.save();
  ctx.translate(0, -25);
  if (isSpeaking && talkOpen > 1.5) {
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.ellipse(0, 0, 9.5, Math.min(9, talkOpen), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fda4af';
    ctx.beginPath();
    ctx.ellipse(0, Math.min(4, talkOpen * 0.45), 5.5, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (expression === 'surprised') {
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.ellipse(0, 1, 6.5, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (expression === 'happy' || expression === 'excited' || expression === 'celebrating') {
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -4, 12, 0.2, Math.PI - 0.2);
    ctx.stroke();
  } else if (expression === 'confused') {
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-9, 1);
    ctx.quadraticCurveTo(-2, -3, 3, 2);
    ctx.quadraticCurveTo(7, 4, 10, -1);
    ctx.stroke();
  } else if (expression === 'thinking' || expression === 'serious') {
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-8, 1);
    ctx.lineTo(8, 0);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, -4, 9, 0.25, Math.PI - 0.25);
    ctx.stroke();
  }
  ctx.restore();

  // Subtle floating mood badge near head
  if (expression === 'thinking' || expression === 'curious' || expression === 'confused') {
    ctx.save();
    ctx.translate(46, -98 + Math.sin(timeSec * 3.2) * 4);
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 28px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('?', 0, 0);
    ctx.restore();
  } else if (expression === 'surprised' || expression === 'excited') {
    ctx.save();
    ctx.translate(46, -98 + Math.sin(timeSec * 5) * 4);
    ctx.fillStyle = '#ef4444';
    ctx.font = 'bold 28px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', 0, 0);
    ctx.restore();
  } else if (expression === 'celebrating') {
    ctx.save();
    ctx.fillStyle = '#facc15';
    for (let i = 0; i < 3; i++) {
      const a = timeSec * 2 + i * 2.1;
      const sx = Math.cos(a) * 58;
      const sy = -96 + Math.sin(a * 1.4) * 14;
      ctx.beginPath();
      ctx.arc(sx, sy, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore(); // end head
  ctx.restore(); // end torso
  ctx.restore(); // end mascot root
}

/**
 * Clean supporting characters for Classroom / Cartoon dialogue scenes.
 */
export function drawSupportingCharacter(ctx: CanvasRenderingContext2D, opts: SupportingDrawOptions) {
  const { id, name, x, y, scale, timeSec, isSpeaking, facing = -1 } = opts;
  const breath = Math.sin(timeSec * 2.4 + 1.2) * 2.5;

  const palette =
    id === 'student_girl'
      ? { shirt: '#ec4899', hair: '#3b0764', skin: '#f5cfa8', badge: '#fce7f3' }
      : id === 'teacher'
        ? { shirt: '#0f766e', hair: '#475569', skin: '#e6b892', badge: '#ccfbf1' }
        : id === 'friend_bot'
          ? { shirt: '#6366f1', hair: '#38bdf8', skin: '#e2e8f0', badge: '#e0e7ff' }
          : { shirt: '#10b981', hair: '#1e293b', skin: '#f2c49c', badge: '#d1fae5' };

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * facing, scale);

  // Shadow
  ctx.fillStyle = 'rgba(2, 6, 23, 0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 122, 46, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  if (id === 'friend_bot') {
    // Floating friendly companion robot
    ctx.translate(0, -10 + Math.sin(timeSec * 3.8) * 10);
    // Antenna
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, -68);
    ctx.lineTo(0, -90);
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(0, -94, 7, 0, Math.PI * 2);
    ctx.fill();
    // Body
    ctx.fillStyle = palette.shirt;
    drawRoundedRect(ctx, -36, 4, 72, 62, 20);
    ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    drawRoundedRect(ctx, -18, 22, 36, 22, 8);
    ctx.fill();
    // Head visor
    ctx.fillStyle = '#f1f5f9';
    drawRoundedRect(ctx, -44, -68, 88, 66, 22);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    drawRoundedRect(ctx, -34, -56, 68, 38, 12);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(-14, -38, 6.5, 0, Math.PI * 2);
    ctx.arc(14, -38, 6.5, 0, Math.PI * 2);
    ctx.fill();
    if (isSpeaking) {
      ctx.fillStyle = '#7dd3fc';
      const w = 12 + Math.abs(Math.sin(timeSec * 14)) * 12;
      ctx.fillRect(-w / 2, -26, w, 4);
    }
  } else {
    // Legs
    ctx.fillStyle = '#334155';
    drawRoundedRect(ctx, -24, 68, 18, 46, 8);
    ctx.fill();
    drawRoundedRect(ctx, 6, 68, 18, 46, 8);
    ctx.fill();
    // Torso
    ctx.translate(0, breath * 0.5);
    ctx.fillStyle = palette.shirt;
    drawRoundedRect(ctx, -40, -6, 80, 78, 22);
    ctx.fill();
    // Arms
    drawRoundedRect(ctx, -50, 2, 18, 48, 9);
    ctx.fill();
    drawRoundedRect(ctx, 32, 2, 18, 48, 9);
    ctx.fill();
    // Head
    ctx.fillStyle = palette.hair;
    ctx.beginPath();
    ctx.arc(0, -56, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.skin;
    ctx.beginPath();
    ctx.ellipse(0, -48, 40, 40, 0, 0, Math.PI * 2);
    ctx.fill();
    // Hair cap
    ctx.fillStyle = palette.hair;
    ctx.beginPath();
    ctx.arc(0, -58, 42, Math.PI * 0.96, Math.PI * 2.04);
    ctx.fill();
    // Eyes
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-14, -48, 5.5, 0, Math.PI * 2);
    ctx.arc(14, -48, 5.5, 0, Math.PI * 2);
    ctx.fill();
    // Mouth
    if (isSpeaking) {
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.ellipse(0, -28, 7, 3 + Math.abs(Math.sin(timeSec * 14)) * 5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, -32, 8, 0.25, Math.PI - 0.25);
      ctx.stroke();
    }
  }

  ctx.restore();

  // Name label beneath supporting character
  if (name) {
    ctx.save();
    ctx.font = '600 14px Inter, sans-serif';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(name).width + 20;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    drawRoundedRect(ctx, x - tw / 2, y + 132 * scale, tw, 24, 12);
    ctx.fill();
    ctx.fillStyle = palette.badge;
    ctx.fillText(name, x, y + 132 * scale + 16);
    ctx.restore();
  }
}
