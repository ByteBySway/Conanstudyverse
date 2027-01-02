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
  // ---- CONAN MOTION 2.0 natural acting extensions ----
  lookTargetX?: number; // screen X of diagram / 3D anchor
  lookTargetY?: number; // screen Y of diagram / 3D anchor
  voiceEnergy?: number; // 0..1 live or deterministic speech amplitude
  rimColor?: string; // ambient rim-light tint matching scene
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
 * Draws a natural 2-segment articulated arm (upper arm -> elbow -> forearm -> expressive hand).
 */
function drawArticulatedArm(
  ctx: CanvasRenderingContext2D,
  opts: {
    shoulderX: number;
    shoulderY: number;
    upperAngle: number;
    elbowBend: number;
    sleeveColor: string;
    sleeveShade: string;
    handPose: 'rest' | 'open' | 'point' | 'wave' | 'fist' | 'think';
    timeSec: number;
    isRightSide: boolean;
  },
) {
  const {
    shoulderX,
    shoulderY,
    upperAngle,
    elbowBend,
    sleeveColor,
    sleeveShade,
    handPose,
    timeSec,
    isRightSide,
  } = opts;
  const upperLen = 30;
  const foreLen = 28;

  ctx.save();
  ctx.translate(shoulderX, shoulderY);
  ctx.rotate(upperAngle);

  // Upper sleeve segment with subtle volume taper
  const upperGrad = ctx.createLinearGradient(-11, 0, 11, 0);
  upperGrad.addColorStop(0, sleeveColor);
  upperGrad.addColorStop(1, sleeveShade);
  ctx.fillStyle = upperGrad;
  drawRoundedRect(ctx, -11, -5, 22, upperLen + 8, 10);
  ctx.fill();

  // Elbow pivot
  ctx.translate(0, upperLen);
  ctx.rotate(elbowBend);

  // Forearm sleeve
  ctx.fillStyle = upperGrad;
  drawRoundedRect(ctx, -10, -4, 20, foreLen + 2, 9);
  ctx.fill();

  // Ribbed hoodie cuff
  ctx.fillStyle = '#1e3a8a';
  drawRoundedRect(ctx, -10.5, foreLen - 6, 21, 7, 3.5);
  ctx.fill();

  // Hand at wrist
  ctx.translate(0, foreLen + 3);
  const wristJitter = handPose === 'wave' ? Math.sin(timeSec * 12) * 0.25 : 0;
  ctx.rotate(wristJitter);

  ctx.fillStyle = '#f8d5b8';
  ctx.strokeStyle = '#d49d76';
  ctx.lineWidth = 1.2;

  if (handPose === 'point') {
    // Crisp pointing hand with extended index finger
    ctx.beginPath();
    ctx.arc(0, 4, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Index finger pointing forward along forearm axis
    drawRoundedRect(ctx, -3.2, 8, 6.4, 15, 3.2);
    ctx.fill();
    ctx.stroke();
    // Subtle thumb tuck
    ctx.beginPath();
    ctx.arc(isRightSide ? -6 : 6, 4, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (handPose === 'open' || handPose === 'wave') {
    ctx.beginPath();
    ctx.ellipse(0, 5, 9, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // 4 gentle splayed fingers
    for (let f = -1.5; f <= 1.5; f += 1) {
      ctx.save();
      ctx.translate(f * 3.8, 10);
      ctx.rotate(f * 0.12);
      drawRoundedRect(ctx, -2, -2, 4, handPose === 'wave' ? 10 : 8.5, 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (handPose === 'think') {
    ctx.beginPath();
    ctx.ellipse(0, 4, 8.5, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawRoundedRect(ctx, -3, 7, 6, 11, 3);
    ctx.fill();
  } else if (handPose === 'fist') {
    drawRoundedRect(ctx, -9, -2, 18, 15, 7);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 4, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Deterministic organic irregular blinking (feels human, never metronomic).
 */
function isOrganicallyBlinking(timeSec: number): boolean {
  const cycle = timeSec % 4.3;
  // Natural double-blink cadence roughly every ~4.3s with gentle variation
  const first = cycle > 3.68 && cycle < 3.82;
  const second = Math.floor(timeSec / 4.3) % 3 === 1 && cycle > 3.94 && cycle < 4.06;
  return first || second;
}

/**
 * Official CONAN AI Teacher / Study Detective Mascot Rig v2
 * Visual identity preserved: black swept hair, purple glasses, blue hoodie, yellow collar, red bow tie.
 * Upgrades: 2-bone elbow/wrist IK aiming, dynamic eye gaze tracking, audio-energy lip-sync,
 * articulated legs, secondary hair/drawstring motion, and scene-matched rim lighting.
 */
export function drawConanMascot(ctx: CanvasRenderingContext2D, opts: MascotDrawOptions) {
  const {
    x,
    y,
    scale,
    timeSec,
    sceneTimeSec,
    expression,
    action,
    isSpeaking,
    facing = 1,
    lookTargetX,
    lookTargetY,
    voiceEnergy,
    rimColor = 'rgba(147, 197, 253, 0.55)',
  } = opts;

  const speechPulse =
    voiceEnergy !== undefined
      ? Math.max(0, Math.min(1, voiceEnergy))
      : isSpeaking
        ? Math.max(
            0,
            Math.min(
              1,
              Math.abs(Math.sin(timeSec * 11.2)) * 0.6 +
                Math.abs(Math.sin(timeSec * 17.8 + 0.7)) * 0.4,
            ),
          )
        : 0;

  // Natural breathing, torso sway & walk physics
  const breath = Math.sin(timeSec * 2.4) * 2.8;
  const idleSway = Math.sin(timeSec * 1.15) * 0.02;
  const walkCycle =
    action === 'walk' ||
    action === 'enter_left' ||
    action === 'enter_right' ||
    action === 'exit_left' ||
    action === 'exit_right';
  const walkPhase = timeSec * 9.2;
  const walkBob = walkCycle ? Math.abs(Math.sin(walkPhase)) * 9.5 : 0;
  const jumpArc = action === 'jump' ? Math.max(0, Math.sin(sceneTimeSec * 4.4)) * 34 : 0;
  const celebrateBounce = action === 'celebrate' ? Math.abs(Math.sin(timeSec * 6.8)) * 15 : 0;
  const shockJitter =
    action === 'react_shock' && sceneTimeSec < 1.1 ? Math.sin(timeSec * 38) * 3 : 0;

  // Compute real local direction toward lookTarget (if provided!)
  let hasTarget = false;
  let targetDx = 0;
  let targetDy = 0;
  let aimAngle = -1.25;
  if (typeof lookTargetX === 'number' && typeof lookTargetY === 'number') {
    targetDx = (lookTargetX - x) * facing / Math.max(0.25, scale);
    targetDy = (lookTargetY - (y - 34 * scale)) / Math.max(0.25, scale);
    hasTarget = Math.hypot(targetDx, targetDy) > 25;
    if (hasTarget) {
      // Aim relative to right shoulder (42, 4) where local +Y points straight down
      const sdx = targetDx - 40;
      const sdy = targetDy - 4;
      aimAngle = Math.atan2(sdy, sdx) - Math.PI / 2;
    }
  }

  // Softly blend head tilt toward target + expression emotion
  const emotionTilt =
    expression === 'curious' || expression === 'thinking' || action === 'think'
      ? -0.075 + Math.sin(timeSec * 1.6) * 0.02
      : expression === 'confused'
        ? 0.095 + Math.sin(timeSec * 2.0) * 0.025
        : expression === 'excited' || expression === 'celebrating'
          ? Math.sin(timeSec * 3.8) * 0.045
          : Math.sin(timeSec * 1.3) * 0.016;
  const targetTilt = hasTarget ? Math.max(-0.12, Math.min(0.12, targetDy * 0.0005)) : 0;
  const headTilt = emotionTilt + targetTilt + speechPulse * Math.sin(timeSec * 4.2) * 0.025;

  // Slight expressive body lean
  const bodyLean =
    action === 'point'
      ? 0.05
      : action === 'explain'
        ? Math.sin(timeSec * 1.9) * 0.028 + speechPulse * 0.02
        : walkCycle
          ? 0.06
          : idleSway;

  ctx.save();
  ctx.translate(x + shockJitter, y - walkBob - jumpArc - celebrateBounce);
  ctx.scale(scale * facing, scale);

  // ---- Ground Contact Shadow (soft layered ellipse) ----
  ctx.save();
  const shadowScale = Math.max(0.62, 1 - (jumpArc + celebrateBounce) / 140);
  const shGrad = ctx.createRadialGradient(0, 128 + walkBob + jumpArc + celebrateBounce, 4, 0, 128 + walkBob + jumpArc + celebrateBounce, 64 * shadowScale);
  shGrad.addColorStop(0, 'rgba(2, 6, 23, 0.42)');
  shGrad.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = shGrad;
  ctx.beginPath();
  ctx.ellipse(0, 128 + walkBob + jumpArc + celebrateBounce, 64 * shadowScale, 15 * shadowScale, 0, 0, Math.PI * 2);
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

  // ---- 1. ARTICULATED LEGS & SNEAKERS ----
  const drawLeg = (hipX: number, swingDeg: number, kneeBendDeg: number) => {
    ctx.save();
    ctx.translate(hipX, 66);
    ctx.rotate((swingDeg * Math.PI) / 180);
    // Thigh
    ctx.fillStyle = '#1e293b';
    drawRoundedRect(ctx, -10.5, 0, 21, 27, 8);
    ctx.fill();
    // Knee -> Calf
    ctx.translate(0, 23);
    ctx.rotate((kneeBendDeg * Math.PI) / 180);
    ctx.fillStyle = '#172033';
    drawRoundedRect(ctx, -9.5, 0, 19, 24, 7.5);
    ctx.fill();
    // Sneaker
    ctx.translate(0, 20);
    ctx.fillStyle = '#0f172a';
    drawRoundedRect(ctx, -12, -2, 29, 14, 7);
    ctx.fill();
    // White sole + crimson accent stripe
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-10, 9, 25, 3);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-8, 4.5, 19, 3);
    ctx.restore();
  };

  const legSwing = walkCycle ? Math.sin(walkPhase) * 20 : 0;
  const kneeL = walkCycle ? Math.max(0, -Math.cos(walkPhase)) * 18 : 0;
  const kneeR = walkCycle ? Math.max(0, Math.cos(walkPhase)) * 18 : 0;
  drawLeg(-18, legSwing, kneeL);
  drawLeg(18, -legSwing, kneeR);

  // ---- 2. TORSO & ARMS ----
  ctx.save();
  ctx.translate(0, breath * 0.55);
  ctx.rotate(bodyLean);

  // Expressive gesture intensity synced directly with speaking energy!
  const gestureWave = Math.sin(timeSec * 3.8) * (0.14 + speechPulse * 0.2);

  // Left arm pose (viewer left, back/support side)
  let leftUpper = 0.22 - Math.sin(timeSec * 1.9) * 0.04;
  let leftElbow = -0.18;
  let leftHand: 'rest' | 'open' | 'point' | 'wave' | 'fist' | 'think' = 'rest';
  if (action === 'think') {
    leftUpper = 0.9;
    leftElbow = -1.65;
    leftHand = 'think';
  } else if (action === 'celebrate') {
    leftUpper = 2.25 - Math.sin(timeSec * 6.5) * 0.14;
    leftElbow = 0.35;
    leftHand = 'fist';
  } else if (action === 'explain' || action === 'speak') {
    leftUpper = 0.58 - gestureWave * 0.85;
    leftElbow = -0.78 - speechPulse * 0.25;
    leftHand = 'open';
  } else if (action === 'react_shock') {
    leftUpper = 1.65;
    leftElbow = -0.8;
    leftHand = 'open';
  } else if (walkCycle) {
    leftUpper = (legSwing * Math.PI) / 180 * 0.75;
    leftElbow = -0.25;
  }

  // Right arm pose (dominant pointing / waving / explaining side!)
  let rightUpper = -0.2 + Math.sin(timeSec * 1.9) * 0.04;
  let rightElbow = 0.18;
  let rightHand: 'rest' | 'open' | 'point' | 'wave' | 'fist' | 'think' = 'rest';
  if (action === 'wave') {
    rightUpper = -2.05 + Math.sin(timeSec * 7.2) * 0.2;
    rightElbow = -0.48 + Math.sin(timeSec * 7.2 - 0.6) * 0.22;
    rightHand = 'wave';
  } else if (action === 'point') {
    // Clamp aimAngle smoothly so arm never contorts awkwardly
    const clampedAim = Math.max(-2.15, Math.min(-0.85, aimAngle));
    rightUpper = clampedAim + 0.16 + Math.sin(timeSec * 2.6) * 0.03;
    rightElbow = -0.18 - speechPulse * 0.06;
    rightHand = 'point';
  } else if (action === 'celebrate') {
    rightUpper = -2.25 + Math.sin(timeSec * 6.5) * 0.14;
    rightElbow = -0.35;
    rightHand = 'fist';
  } else if (action === 'explain' || action === 'speak') {
    const gentleBias = hasTarget ? -0.35 : 0;
    rightUpper = -0.68 + gentleBias + gestureWave;
    rightElbow = -0.62 - speechPulse * 0.22;
    rightHand = 'open';
  } else if (action === 'react_shock') {
    rightUpper = -1.65;
    rightElbow = 0.8;
    rightHand = 'open';
  } else if (walkCycle) {
    rightUpper = (-legSwing * Math.PI) / 180 * 0.75;
    rightElbow = 0.25;
  }

  // Draw Left Arm (behind torso)
  drawArticulatedArm(ctx, {
    shoulderX: -41,
    shoulderY: 4,
    upperAngle: leftUpper,
    elbowBend: leftElbow,
    sleeveColor: '#1d4ed8',
    sleeveShade: '#1e3a8a',
    handPose: leftHand,
    timeSec,
    isRightSide: false,
  });

  // Hoodie Main Body (shaded volumetric gradient + rim light!)
  const hoodieGrad = ctx.createLinearGradient(-48, -12, 48, 82);
  hoodieGrad.addColorStop(0, '#3b82f6');
  hoodieGrad.addColorStop(0.45, '#1d4ed8');
  hoodieGrad.addColorStop(1, '#172554');
  ctx.fillStyle = hoodieGrad;
  drawRoundedRect(ctx, -45, -10, 90, 82, 26);
  ctx.fill();

  // Ambient studio rim highlight along back/top edge
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 8, 41, Math.PI * 1.08, Math.PI * 1.9);
  ctx.stroke();

  // Kangaroo pocket & subtle fold crease
  ctx.strokeStyle = 'rgba(147, 197, 253, 0.32)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, -26, 41, 52, 23, 10);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-24, 29);
  ctx.quadraticCurveTo(-8, 34, 8, 30);
  ctx.stroke();

  // Yellow Collar (Iconic trait)
  ctx.fillStyle = '#facc15';
  drawRoundedRect(ctx, -26, -18, 52, 20, 10);
  ctx.fill();
  ctx.strokeStyle = '#ca8a04';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Inner hood rim fold
  ctx.fillStyle = '#1e40af';
  ctx.beginPath();
  ctx.moveTo(-36, -6);
  ctx.quadraticCurveTo(-18, 17, 0, 11);
  ctx.quadraticCurveTo(18, 17, 36, -6);
  ctx.quadraticCurveTo(18, 5, 0, 5);
  ctx.quadraticCurveTo(-18, 5, -36, -6);
  ctx.closePath();
  ctx.fill();

  // Swinging hoodie drawstrings (secondary physics lag!)
  const stringLag = Math.sin(timeSec * 2.4 - 0.6) * 2.4 - bodyLean * 18;
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-10, 10);
  ctx.quadraticCurveTo(-11 + stringLag * 0.4, 22, -11 + stringLag, 34);
  ctx.moveTo(10, 10);
  ctx.quadraticCurveTo(11 + stringLag * 0.4, 22, 11 + stringLag, 34);
  ctx.stroke();

  // Red Bow Tie (Iconic trait)
  ctx.save();
  ctx.translate(0, 1);
  ctx.fillStyle = '#ef4444';
  ctx.strokeStyle = '#991b1b';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-16, -9);
  ctx.quadraticCurveTo(-20, 0, -16, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(16, -9);
  ctx.quadraticCurveTo(20, 0, 16, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#dc2626';
  drawRoundedRect(ctx, -5, -6, 10, 12, 4);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Draw Right Arm (foreground dominant gesture side)
  drawArticulatedArm(ctx, {
    shoulderX: 41,
    shoulderY: 4,
    upperAngle: rightUpper,
    elbowBend: rightElbow,
    sleeveColor: '#3b82f6',
    sleeveShade: '#1d4ed8',
    handPose: rightHand,
    timeSec,
    isRightSide: true,
  });

  // ---- 3. HEAD, NECK, HAIR, GLASSES & MICRO-EXPRESSIONS ----
  ctx.save();
  ctx.translate(0, -18);
  ctx.rotate(headTilt);

  // Neck with soft jaw shadow
  ctx.fillStyle = '#ebb68f';
  drawRoundedRect(ctx, -11, -10, 22, 18, 6);
  ctx.fill();

  // Ears
  ctx.fillStyle = '#f1c29b';
  ctx.beginPath();
  ctx.ellipse(-49, -46, 8.5, 12.5, -0.1, 0, Math.PI * 2);
  ctx.ellipse(49, -46, 8.5, 12.5, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Back hair volume
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.arc(0, -56, 56, 0, Math.PI * 2);
  ctx.fill();

  // Face oval with warm studio shading
  const skinGrad = ctx.createRadialGradient(-10, -58, 10, 0, -48, 56);
  skinGrad.addColorStop(0, '#ffe8d4');
  skinGrad.addColorStop(0.7, '#f8cfb0');
  skinGrad.addColorStop(1, '#e8b38c');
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
    ctx.fillStyle = 'rgba(248, 113, 113, 0.24)';
    ctx.beginPath();
    ctx.ellipse(-29, -35, 9.5, 4.8, 0, 0, Math.PI * 2);
    ctx.ellipse(29, -35, 9.5, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Swept black hair with subtle secondary bounce
  const hairBounce = Math.sin(timeSec * 2.4 - 0.5) * 1.4;
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.moveTo(-53, -52);
  ctx.quadraticCurveTo(-56, -98, -14, -108 + hairBounce * 0.4);
  ctx.lineTo(-22, -118 + hairBounce);
  ctx.quadraticCurveTo(-2, -112, 8, -118 + hairBounce);
  ctx.lineTo(14, -106 + hairBounce * 0.4);
  ctx.quadraticCurveTo(54, -99, 53, -50);
  ctx.lineTo(44, -64);
  ctx.lineTo(31, -55 + hairBounce * 0.4);
  ctx.lineTo(22, -70);
  ctx.lineTo(6, -54 + hairBounce * 0.3);
  ctx.lineTo(-8, -71);
  ctx.lineTo(-24, -55 + hairBounce * 0.3);
  ctx.lineTo(-37, -69);
  ctx.closePath();
  ctx.fill();

  // Crisp studio hair sheen
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-2, -62, 35, Math.PI * 1.24, Math.PI * 1.62);
  ctx.stroke();

  // ---- EYES (Dynamic Gaze Tracking + Organic Blink + Saccades) ----
  const isBlinking = isOrganicallyBlinking(timeSec);
  const saccadeX = Math.sin(timeSec * 0.85) * 0.8 + (Math.sin(timeSec * 2.9) > 0.92 ? 1.2 : 0);
  const gazeX = hasTarget
    ? Math.max(-3.6, Math.min(3.8, targetDx * 0.014))
    : action === 'point'
      ? 3.2
      : expression === 'thinking' || expression === 'curious'
        ? 2.2
        : saccadeX;
  const gazeY = hasTarget
    ? Math.max(-2.6, Math.min(2.6, targetDy * 0.01))
    : expression === 'thinking'
      ? -2.2
      : 0;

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
    } else if (expression === 'surprised') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex, eyeY, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(ex + gazeX * 0.7, eyeY + gazeY * 0.6, 4.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Soft sclera + rich iris catchlights
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 9.2, expression === 'serious' ? 7.2 : 9.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(ex + gazeX, eyeY + gazeY, 6.8, expression === 'serious' ? 6.0 : 7.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3b82f6';
      ctx.beginPath();
      ctx.arc(ex + gazeX, eyeY + gazeY + 1.8, 3.2, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex + gazeX - 2.3, eyeY + gazeY - 2.6, 2.5, 0, Math.PI * 2);
      ctx.arc(ex + gazeX + 2.6, eyeY + gazeY + 2.1, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---- PURPLE GLASSES (Iconic trait) ----
  ctx.save();
  ctx.fillStyle = 'rgba(196, 181, 253, 0.14)';
  drawRoundedRect(ctx, -35, -62, 30, 24, 9);
  ctx.fill();
  drawRoundedRect(ctx, 5, -62, 30, 24, 9);
  ctx.fill();
  ctx.strokeStyle = '#7c3aed';
  ctx.lineWidth = 4.2;
  drawRoundedRect(ctx, -35, -62, 30, 24, 9);
  ctx.stroke();
  drawRoundedRect(ctx, 5, -62, 30, 24, 9);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-5, -51);
  ctx.quadraticCurveTo(0, -54, 5, -51);
  ctx.moveTo(-35, -53);
  ctx.lineTo(-47, -50);
  ctx.moveTo(35, -53);
  ctx.lineTo(47, -50);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.56)';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(-30, -57);
  ctx.lineTo(-22, -45);
  ctx.moveTo(10, -57);
  ctx.lineTo(18, -45);
  ctx.stroke();
  ctx.restore();

  // ---- EYEBROWS (Micro-lift synced to speech emphasis!) ----
  const browLift = speechPulse * 2.2;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  if (expression === 'surprised' || expression === 'excited') {
    ctx.beginPath();
    ctx.moveTo(-29, -70 - browLift);
    ctx.quadraticCurveTo(-19, -78 - browLift, -9, -70 - browLift);
    ctx.moveTo(9, -70 - browLift);
    ctx.quadraticCurveTo(19, -78 - browLift, 29, -70 - browLift);
    ctx.stroke();
  } else if (expression === 'serious') {
    ctx.beginPath();
    ctx.moveTo(-29, -68 - browLift * 0.5);
    ctx.lineTo(-10, -63);
    ctx.moveTo(29, -68 - browLift * 0.5);
    ctx.lineTo(10, -63);
    ctx.stroke();
  } else if (expression === 'confused' || expression === 'curious') {
    ctx.beginPath();
    ctx.moveTo(-29, -65);
    ctx.lineTo(-10, -67);
    ctx.moveTo(9, -71 - browLift);
    ctx.quadraticCurveTo(19, -77 - browLift, 29, -68 - browLift);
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
    ctx.moveTo(-28, -67 - browLift);
    ctx.quadraticCurveTo(-19, -73 - browLift, -10, -67 - browLift);
    ctx.moveTo(10, -67 - browLift);
    ctx.quadraticCurveTo(19, -73 - browLift, 28, -67 - browLift);
    ctx.stroke();
  }

  // ---- MOUTH (Voice-Energy Viseme Lip-Sync!) ----
  ctx.save();
  ctx.translate(0, -24);
  if (isSpeaking && speechPulse > 0.14) {
    const openH = 2.6 + speechPulse * 7.8;
    const openW = speechPulse > 0.65 ? 10.5 : speechPulse > 0.35 ? 8.0 : 6.2;
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.ellipse(0, 0, openW, Math.min(9.5, openH), 0, 0, Math.PI * 2);
    ctx.fill();
    // Upper teeth glint on open vowels
    if (openH > 4.6) {
      ctx.fillStyle = '#fefefe';
      ctx.fillRect(-openW * 0.55, -openH * 0.72, openW * 1.1, 2.2);
    }
    // Soft tongue arc
    ctx.fillStyle = '#fda4af';
    ctx.beginPath();
    ctx.ellipse(0, Math.min(4.2, openH * 0.48), openW * 0.58, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (expression === 'surprised') {
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.ellipse(0, 1, 6.2, 8.2, 0, 0, Math.PI * 2);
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
    ctx.arc(0, -4, 9.5, 0.24, Math.PI - 0.24);
    ctx.stroke();
  }
  ctx.restore();

  // Subtle floating mood cues (clean, never spammy)
  if (expression === 'thinking' || expression === 'curious' || expression === 'confused') {
    ctx.save();
    ctx.translate(48, -98 + Math.sin(timeSec * 3.0) * 3.5);
    ctx.fillStyle = '#facc15';
    ctx.font = '800 26px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('?', 0, 0);
    ctx.restore();
  } else if (expression === 'surprised' || expression === 'excited') {
    ctx.save();
    ctx.translate(48, -98 + Math.sin(timeSec * 4.5) * 3.5);
    ctx.fillStyle = '#f87171';
    ctx.font = '800 26px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', 0, 0);
    ctx.restore();
  }

  ctx.restore(); // end head
  ctx.restore(); // end torso
  ctx.restore(); // end root
}

/**
 * Supporting characters for classroom / cartoon dialogue scenes.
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

  ctx.fillStyle = 'rgba(2, 6, 23, 0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 122, 46, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  if (id === 'friend_bot') {
    ctx.translate(0, -10 + Math.sin(timeSec * 3.8) * 10);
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
    ctx.fillStyle = palette.shirt;
    drawRoundedRect(ctx, -36, 4, 72, 62, 20);
    ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    drawRoundedRect(ctx, -18, 22, 36, 22, 8);
    ctx.fill();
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
    ctx.fillStyle = '#334155';
    drawRoundedRect(ctx, -24, 68, 18, 46, 8);
    ctx.fill();
    drawRoundedRect(ctx, 6, 68, 18, 46, 8);
    ctx.fill();
    ctx.translate(0, breath * 0.5);
    ctx.fillStyle = palette.shirt;
    drawRoundedRect(ctx, -40, -6, 80, 78, 22);
    ctx.fill();
    drawRoundedRect(ctx, -50, 2, 18, 48, 9);
    ctx.fill();
    drawRoundedRect(ctx, 32, 2, 18, 48, 9);
    ctx.fill();
    ctx.fillStyle = palette.hair;
    ctx.beginPath();
    ctx.arc(0, -56, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.skin;
    ctx.beginPath();
    ctx.ellipse(0, -48, 40, 40, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.hair;
    ctx.beginPath();
    ctx.arc(0, -58, 42, Math.PI * 0.96, Math.PI * 2.04);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-14, -48, 5.5, 0, Math.PI * 2);
    ctx.arc(14, -48, 5.5, 0, Math.PI * 2);
    ctx.fill();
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
