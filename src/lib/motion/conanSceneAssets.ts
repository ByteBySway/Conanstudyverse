import type { MotionAssetId } from '../../types/conanMotion';

export const OFFICIAL_CONAN_LOGO_PATH =
  '/assets/aistudio/file_0000000075c48208a6637fccf45acc5b_17aade77.png';

let cachedLogoImg: HTMLImageElement | null = null;
let logoLoadStarted = false;

export function ensureConanBrandLogoLoaded(): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  if (!logoLoadStarted) {
    logoLoadStarted = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      cachedLogoImg = img;
    };
    img.src = OFFICIAL_CONAN_LOGO_PATH;
  }
  return cachedLogoImg && cachedLogoImg.complete && cachedLogoImg.naturalWidth > 0
    ? cachedLogoImg
    : null;
}

export interface AssetDrawContext {
  ctx: CanvasRenderingContext2D;
  assetId: MotionAssetId;
  cx: number;
  cy: number;
  radius: number;
  timeSec: number;
  sceneProgress: number;
  labels: string[];
  accentColor: string;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function drawPillLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  bgColor: string,
  textColor = '#f8fafc',
) {
  if (!text) return;
  ctx.save();
  ctx.font = '600 13px Inter, sans-serif';
  const w = ctx.measureText(text).width + 18;
  const h = 24;
  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h / 2, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
  ctx.restore();
}

/**
 * 1. EDUCATIONAL: Accurate 4-chamber human heart with pulsing beat & blood-flow particles.
 */
function drawHeartPump({ ctx, cx, cy, radius, timeSec, sceneProgress, labels }: AssetDrawContext) {
  const intro = easeOutCubic(Math.min(1, sceneProgress * 2.4));
  const beat = 1 + Math.pow(Math.max(0, Math.sin(timeSec * 5.2)), 6) * 0.085;
  const r = radius * 0.92 * intro;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(beat, beat);

  // Subtle glow aura
  const aura = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.3);
  aura.addColorStop(0, 'rgba(239, 68, 68, 0.28)');
  aura.addColorStop(1, 'rgba(239, 68, 68, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.3, 0, Math.PI * 2);
  ctx.fill();

  // Vessels (Superior Vena Cava & Pulmonary Artery blue; Aorta & Pulmonary Vein red)
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Vena cava (right side of heart = viewer left)
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = r * 0.16;
  ctx.beginPath();
  ctx.moveTo(-r * 0.42, -r * 0.98);
  ctx.lineTo(-r * 0.42, -r * 0.36);
  ctx.stroke();
  // Pulmonary artery out
  ctx.beginPath();
  ctx.moveTo(-r * 0.12, -r * 0.45);
  ctx.quadraticCurveTo(-r * 0.05, -r * 0.95, r * 0.48, -r * 0.92);
  ctx.stroke();
  // Aorta arch (red)
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = r * 0.19;
  ctx.beginPath();
  ctx.moveTo(r * 0.14, -r * 0.42);
  ctx.bezierCurveTo(r * 0.05, -r * 1.15, r * 0.56, -r * 1.12, r * 0.58, -r * 0.65);
  ctx.stroke();

  // Main heart silhouette
  ctx.fillStyle = '#991b1b';
  ctx.strokeStyle = '#fecaca';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, r * 0.88);
  ctx.bezierCurveTo(-r * 0.98, r * 0.35, -r * 0.92, -r * 0.58, -r * 0.08, -r * 0.52);
  ctx.bezierCurveTo(r * 0.78, -r * 0.58, r * 0.96, r * 0.28, 0, r * 0.88);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 4-Chamber interior halves: Deoxygenated (viewer left, blue) vs Oxygenated (viewer right, red)
  ctx.fillStyle = '#1d4ed8';
  ctx.beginPath();
  ctx.ellipse(-r * 0.34, -r * 0.18, r * 0.22, r * 0.18, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1e40af';
  ctx.beginPath();
  ctx.ellipse(-r * 0.26, r * 0.3, r * 0.21, r * 0.32, -0.22, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.ellipse(r * 0.32, -r * 0.18, r * 0.21, r * 0.18, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.ellipse(r * 0.25, r * 0.3, r * 0.22, r * 0.32, 0.22, 0, Math.PI * 2);
  ctx.fill();

  // Septum divider
  ctx.strokeStyle = '#fef2f2';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.42);
  ctx.quadraticCurveTo(-r * 0.02, r * 0.15, 0, r * 0.74);
  ctx.stroke();

  // Animated blood flow particles (Blue = Deoxygenated, Red = Oxygenated)
  for (let i = 0; i < 6; i++) {
    const p = (timeSec * 0.68 + i / 6) % 1;
    // Blue path: vena cava -> RA -> RV -> upward
    const bx = p < 0.55 ? -r * 0.42 + p * r * 0.25 : -r * 0.28 + (p - 0.55) * r * 1.1;
    const by = p < 0.55 ? -r * 0.92 + p * r * 2.1 : r * 0.25 - (p - 0.55) * r * 2.55;
    ctx.fillStyle = '#93c5fd';
    ctx.beginPath();
    ctx.arc(bx, by, 5.2, 0, Math.PI * 2);
    ctx.fill();

    // Red path: LA -> LV -> Aorta
    const rx = p < 0.5 ? r * 0.34 - p * r * 0.16 : r * 0.26 + Math.sin((p - 0.5) * Math.PI) * r * 0.32;
    const ry = p < 0.5 ? -r * 0.28 + p * r * 1.15 : r * 0.28 - (p - 0.5) * r * 2.4;
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(rx, ry, 5.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Chamber micro-labels
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RA', -r * 0.34, -r * 0.14);
  ctx.fillText('RV', -r * 0.26, r * 0.32);
  ctx.fillText('LA', r * 0.32, -r * 0.14);
  ctx.fillText('LV', r * 0.25, r * 0.32);
  ctx.restore();

  // Callout pills outside beat transform
  drawPillLabel(ctx, labels[0] || 'Deoxygenated (CO₂)', cx - r * 0.95, cy - r * 0.55, 'rgba(30, 64, 175, 0.92)');
  drawPillLabel(ctx, labels[1] || 'To Lungs', cx - r * 0.55, cy - r * 1.08, 'rgba(37, 99, 235, 0.92)');
  drawPillLabel(ctx, labels[2] || 'Aorta → Body (O₂)', cx + r * 0.85, cy - r * 0.95, 'rgba(185, 28, 28, 0.92)');
  drawPillLabel(ctx, labels[3] || '4 Chambers Pumping', cx, cy + r * 1.12, 'rgba(15, 23, 42, 0.85)');
}

/**
 * 2. EDUCATIONAL: Photosynthesis with sun rays, growing plant, roots, CO2/O2 & chloroplast.
 */
function drawPhotosynthesis({ ctx, cx, cy, radius, timeSec, sceneProgress, labels }: AssetDrawContext) {
  const grow = easeOutCubic(Math.min(1, sceneProgress * 2.1));
  const r = radius * 0.92;

  ctx.save();
  ctx.translate(cx, cy);

  // Sun with rotating rays
  ctx.save();
  ctx.translate(-r * 0.72, -r * 0.78);
  ctx.rotate(timeSec * 0.45);
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 4;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 32, Math.sin(a) * 32);
    ctx.lineTo(Math.cos(a) * 48, Math.sin(a) * 48);
    ctx.stroke();
  }
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Animated photon rays hitting leaf
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([8, 8]);
  ctx.lineDashOffset = -timeSec * 36;
  ctx.beginPath();
  ctx.moveTo(-r * 0.55, -r * 0.62);
  ctx.lineTo(-r * 0.08, -r * 0.08);
  ctx.moveTo(-r * 0.45, -r * 0.72);
  ctx.lineTo(r * 0.14, -r * 0.24);
  ctx.stroke();
  ctx.setLineDash([]);

  // Soil strip & roots
  ctx.fillStyle = '#713f12';
  ctx.beginPath();
  ctx.roundRect(-r * 0.92, r * 0.55, r * 1.84, r * 0.45, 16);
  ctx.fill();
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, r * 0.55);
  ctx.quadraticCurveTo(-r * 0.22, r * 0.72, -r * 0.36, r * 0.9);
  ctx.moveTo(0, r * 0.55);
  ctx.quadraticCurveTo(r * 0.2, r * 0.76, r * 0.34, r * 0.9);
  ctx.stroke();

  // Stem & swaying leaves
  const sway = Math.sin(timeSec * 2) * 0.04;
  ctx.save();
  ctx.translate(0, r * 0.56);
  ctx.rotate(sway);
  ctx.scale(1, grow);
  ctx.strokeStyle = '#15803d';
  ctx.lineWidth = 12;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-8, -r * 0.45, 0, -r * 0.92);
  ctx.stroke();

  // Left leaf
  ctx.save();
  ctx.translate(-4, -r * 0.42);
  ctx.rotate(-0.62);
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.ellipse(-r * 0.34, 0, r * 0.36, r * 0.17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#14532d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-r * 0.62, 0);
  ctx.stroke();
  ctx.restore();

  // Right leaf
  ctx.save();
  ctx.translate(4, -r * 0.56);
  ctx.rotate(0.5);
  ctx.fillStyle = '#16a34a';
  ctx.beginPath();
  ctx.ellipse(r * 0.34, 0, r * 0.36, r * 0.17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#14532d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(r * 0.62, 0);
  ctx.stroke();
  ctx.restore();
  ctx.restore();

  // CO2 particles drifting in, O2 bubbles rising out, H2O rising
  for (let i = 0; i < 4; i++) {
    const p = (timeSec * 0.55 + i * 0.25) % 1;
    // H2O up stem
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(-6 + (i % 2) * 12, r * 0.72 - p * r * 0.85, 5, 0, Math.PI * 2);
    ctx.fill();
    // O2 out right
    ctx.fillStyle = '#86efac';
    ctx.beginPath();
    ctx.arc(r * 0.4 + p * r * 0.42, -r * 0.25 - p * r * 0.55, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  drawPillLabel(ctx, labels[0] || 'Sunlight', cx - r * 0.72, cy - r * 0.38, 'rgba(202, 138, 4, 0.92)');
  drawPillLabel(ctx, labels[1] || 'CO₂ In', cx - r * 0.82, cy + r * 0.15, 'rgba(71, 85, 105, 0.92)');
  drawPillLabel(ctx, labels[2] || 'H₂O + Minerals', cx, cy + r * 0.82, 'rgba(2, 132, 199, 0.92)');
  drawPillLabel(ctx, labels[3] || 'O₂ + Glucose', cx + r * 0.72, cy - r * 0.68, 'rgba(21, 128, 61, 0.92)');
}

/**
 * 3. EDUCATIONAL: Gravity & orbital mechanics.
 */
function drawGravityOrbits({ ctx, cx, cy, radius, timeSec, labels }: AssetDrawContext) {
  const r = radius * 0.95;
  ctx.save();
  ctx.translate(cx, cy);

  // Subtle curved spacetime grid
  ctx.strokeStyle = 'rgba(99, 102, 241, 0.32)';
  ctx.lineWidth = 1.6;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(-r, i * r * 0.24);
    ctx.quadraticCurveTo(0, i * r * 0.24 + (i === 0 ? 18 : i > 0 ? 28 : -10), r, i * r * 0.24);
    ctx.stroke();
  }

  // Elliptical orbits
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.48)';
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.62, r * 0.38, -0.18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.92, r * 0.56, -0.18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Central Sun/Star
  const sunGlow = ctx.createRadialGradient(0, 0, 8, 0, 0, r * 0.34);
  sunGlow.addColorStop(0, '#fef08a');
  sunGlow.addColorStop(0.55, '#f59e0b');
  sunGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = sunGlow;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
  ctx.fill();

  // Orbiting Planet 1 (Earth)
  const a1 = timeSec * 1.15;
  const p1x = Math.cos(a1) * r * 0.62;
  const p1y = Math.sin(a1) * r * 0.38;
  ctx.fillStyle = '#3b82f6';
  ctx.beginPath();
  ctx.arc(p1x, p1y, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.arc(p1x - 4, p1y - 3, 6, 0, Math.PI * 2);
  ctx.fill();

  // Gravity vector line to planet
  ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(p1x, p1y);
  ctx.lineTo(p1x * 0.48, p1y * 0.48);
  ctx.stroke();

  // Orbiting Planet 2
  const a2 = timeSec * 0.62 + 2.2;
  const p2x = Math.cos(a2) * r * 0.92;
  const p2y = Math.sin(a2) * r * 0.56;
  ctx.fillStyle = '#c084fc';
  ctx.beginPath();
  ctx.arc(p2x, p2y, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  drawPillLabel(ctx, labels[0] || 'Gravity Pull (F = Gm₁m₂/r²)', cx, cy + r * 0.88, 'rgba(30, 41, 59, 0.92)');
}

/**
 * 4. EDUCATIONAL: Animated Math Graph (parabola / curve drawing itself).
 */
function drawMathGraph({ ctx, cx, cy, radius, timeSec, sceneProgress, labels, accentColor }: AssetDrawContext) {
  const r = radius * 0.92;
  const drawPct = Math.min(1, 0.25 + sceneProgress * 1.15);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-r, -r * 0.78, r * 2, r * 1.56, 20);
  ctx.fill();
  ctx.stroke();

  // Grid lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 1;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(i * r * 0.26, -r * 0.66);
    ctx.lineTo(i * r * 0.26, r * 0.66);
    ctx.moveTo(-r * 0.86, i * r * 0.22);
    ctx.lineTo(r * 0.86, i * r * 0.22);
    ctx.stroke();
  }

  // Axes
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-r * 0.86, r * 0.28);
  ctx.lineTo(r * 0.86, r * 0.28);
  ctx.moveTo(0, -r * 0.66);
  ctx.lineTo(0, r * 0.66);
  ctx.stroke();

  // Curve drawing left to right
  ctx.strokeStyle = accentColor || '#38bdf8';
  ctx.lineWidth = 4;
  ctx.beginPath();
  const steps = 60;
  const maxStep = Math.floor(steps * drawPct);
  let lastX = 0;
  let lastY = 0;
  for (let i = 0; i <= maxStep; i++) {
    const nx = (i / steps) * 2 - 1;
    const x = nx * r * 0.78;
    const y = r * 0.28 - (nx * nx * r * 0.76 - r * 0.12);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
    lastX = x;
    lastY = y;
  }
  ctx.stroke();

  // Animated tracing dot
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(lastX, lastY, 7 + Math.sin(timeSec * 8) * 1.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  drawPillLabel(ctx, labels[0] || 'y = ax² + bx + c', cx, cy - r * 0.94, 'rgba(37, 99, 235, 0.94)');
}

/**
 * 5. EDUCATIONAL: Atom orbital model.
 */
function drawAtomModel({ ctx, cx, cy, radius, timeSec, labels }: AssetDrawContext) {
  const r = radius * 0.88;
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 3; i++) {
    const rot = (i * Math.PI) / 3 + timeSec * 0.22;
    ctx.save();
    ctx.rotate(rot);
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.72)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 0.36, 0, 0, Math.PI * 2);
    ctx.stroke();
    const a = timeSec * (2.2 + i * 0.45) + i * 1.8;
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r, Math.sin(a) * r * 0.36, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Nucleus
  const nucColors = ['#ef4444', '#f59e0b', '#3b82f6', '#ef4444', '#f59e0b'];
  nucColors.forEach((col, i) => {
    const a = (i * Math.PI * 2) / nucColors.length + timeSec * 0.6;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 10, Math.sin(a) * 10, 11, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
  drawPillLabel(ctx, labels[0] || 'Nucleus + Orbiting Electrons', cx, cy + r * 0.96, 'rgba(15, 23, 42, 0.9)');
}

/**
 * 6. EDUCATIONAL: Electric circuit flow.
 */
function drawCircuitFlow({ ctx, cx, cy, radius, timeSec, labels }: AssetDrawContext) {
  const w = radius * 1.7;
  const h = radius * 1.1;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#60a5fa';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 20);
  ctx.stroke();

  // Animated electrons along loop
  const perim = 2 * (w + h);
  for (let i = 0; i < 8; i++) {
    const d = ((timeSec * 120 + (i * perim) / 8) % perim + perim) % perim;
    let px = -w / 2;
    let py = -h / 2;
    if (d < w) {
      px += d;
    } else if (d < w + h) {
      px += w;
      py += d - w;
    } else if (d < 2 * w + h) {
      px += w - (d - w - h);
      py += h;
    } else {
      py += h - (d - 2 * w - h);
    }
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(px, py, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glowing bulb on top
  const glow = 0.65 + Math.sin(timeSec * 5) * 0.25;
  ctx.fillStyle = `rgba(250, 204, 21, ${glow * 0.45})`;
  ctx.beginPath();
  ctx.arc(0, -h / 2, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(0, -h / 2, 18, 0, Math.PI * 2);
  ctx.fill();

  // Battery at bottom
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-26, h / 2 - 14, 52, 28);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(-24, h / 2 - 12, 14, 24);
  ctx.fillStyle = '#3b82f6';
  ctx.fillRect(10, h / 2 - 12, 14, 24);
  ctx.restore();
  drawPillLabel(ctx, labels[0] || 'Current (I = V / R)', cx, cy + h / 2 + 40, 'rgba(30, 58, 138, 0.92)');
}

/**
 * 7. EDUCATIONAL: History timeline.
 */
function drawHistoryTimeline({ ctx, cx, cy, radius, sceneProgress, labels }: AssetDrawContext) {
  const w = radius * 1.9;
  const linePct = easeOutCubic(Math.min(1, sceneProgress * 2));
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.32)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-w / 2, 0);
  ctx.lineTo(w / 2, 0);
  ctx.stroke();

  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-w / 2, 0);
  ctx.lineTo(-w / 2 + w * linePct, 0);
  ctx.stroke();

  const items = labels.length >= 3 ? labels.slice(0, 4) : ['Era 1', 'Turning Point', 'Discovery', 'Today'];
  items.forEach((lbl, idx) => {
    const t = items.length === 1 ? 0.5 : idx / (items.length - 1);
    const x = -w / 2 + w * t;
    const active = linePct >= t - 0.05;
    if (!active) return;
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(x, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    drawPillLabel(ctx, lbl, x, idx % 2 === 0 ? -42 : 42, 'rgba(120, 53, 15, 0.92)', '#fef3c7');
  });
  ctx.restore();
}

/**
 * 8. CARTOON: Mysterious floating glowing book for mystery/classroom stories.
 */
function drawMysteriousBook({ ctx, cx, cy, radius, timeSec, labels }: AssetDrawContext) {
  const hover = Math.sin(timeSec * 3.1) * 14;
  const r = radius * 0.85;
  ctx.save();
  ctx.translate(cx, cy + hover);

  // Arcane purple aura
  const aura = ctx.createRadialGradient(0, 0, 12, 0, 0, r * 1.15);
  aura.addColorStop(0, 'rgba(168, 85, 247, 0.55)');
  aura.addColorStop(1, 'rgba(168, 85, 247, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2);
  ctx.fill();

  // Open floating book
  ctx.rotate(Math.sin(timeSec * 1.7) * 0.06);
  ctx.fillStyle = '#4c1d95';
  ctx.beginPath();
  ctx.roundRect(-r * 0.82, -r * 0.34, r * 1.64, r * 0.72, 12);
  ctx.fill();
  // Pages
  ctx.fillStyle = '#fef9c3';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.24);
  ctx.quadraticCurveTo(-r * 0.38, -r * 0.42, -r * 0.74, -r * 0.2);
  ctx.lineTo(-r * 0.74, r * 0.3);
  ctx.quadraticCurveTo(-r * 0.38, r * 0.14, 0, r * 0.28);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.24);
  ctx.quadraticCurveTo(r * 0.38, -r * 0.42, r * 0.74, -r * 0.2);
  ctx.lineTo(r * 0.74, r * 0.3);
  ctx.quadraticCurveTo(r * 0.38, r * 0.14, 0, r * 0.28);
  ctx.closePath();
  ctx.fill();

  // Floating glowing question symbols & dust motes
  for (let i = 0; i < 6; i++) {
    const a = timeSec * 1.5 + (i * Math.PI * 2) / 6;
    ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#d8b4fe';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.42 - r * 0.4, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#e879f9';
  ctx.font = 'bold 42px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('?', 0, -r * 0.52 + Math.sin(timeSec * 4) * 6);

  ctx.restore();
  if (labels[0]) {
    drawPillLabel(ctx, labels[0], cx, cy + r * 0.82, 'rgba(88, 28, 135, 0.92)');
  }
}

/**
 * 9. CARTOON: Mysterious green classroom chalkboard writing itself.
 */
function drawChalkboardMystery({ ctx, cx, cy, radius, timeSec, sceneProgress, labels }: AssetDrawContext) {
  const w = radius * 1.95;
  const h = radius * 1.24;
  ctx.save();
  ctx.translate(cx, cy);
  // Wooden frame
  ctx.fillStyle = '#78350f';
  ctx.beginPath();
  ctx.roundRect(-w / 2 - 10, -h / 2 - 10, w + 20, h + 20, 14);
  ctx.fill();
  // Green board
  ctx.fillStyle = '#14532d';
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 8);
  ctx.fill();

  const textLine1 = labels[0] || 'Who was here?!';
  const textLine2 = labels[1] || '2 + 2 = ???';
  const chars1 = Math.max(1, Math.floor(textLine1.length * Math.min(1, sceneProgress * 2.2)));
  const chars2 = Math.max(0, Math.floor(textLine2.length * Math.min(1, Math.max(0, (sceneProgress - 0.35) * 2.2))));

  ctx.fillStyle = '#fef9c3';
  ctx.font = 'bold 26px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(textLine1.slice(0, chars1), 0, -h * 0.14);
  ctx.fillStyle = '#bae6fd';
  ctx.font = '600 22px monospace';
  ctx.fillText(textLine2.slice(0, chars2), 0, h * 0.16);

  // Glowing chalk swirl
  ctx.strokeStyle = `rgba(250, 204, 21, ${0.45 + Math.sin(timeSec * 6) * 0.3})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(w * 0.34, -h * 0.28, 16, 0, Math.PI * 1.7);
  ctx.stroke();
  ctx.restore();
}

/**
 * 10. CARTOON: Dynamic comic reaction burst.
 */
function drawComicBurst({ ctx, cx, cy, radius, timeSec, labels }: AssetDrawContext) {
  const pulse = 1 + Math.sin(timeSec * 8) * 0.06;
  const r = radius * 0.85 * pulse;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.sin(timeSec * 2) * 0.06);
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 5;
  ctx.beginPath();
  const spikes = 12;
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i * Math.PI) / spikes;
    const rad = i % 2 === 0 ? r : r * 0.62;
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = '900 32px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(labels[0] || 'WHOA!', 0, 0);
  ctx.restore();
}

/**
 * 11. CREATIVE: Official CONAN AI Brand Intro stage using the user's attached CA logo.
 */
function drawConanBrandLogo({ ctx, cx, cy, radius, timeSec, sceneProgress, labels }: AssetDrawContext) {
  const intro = easeOutCubic(Math.min(1, sceneProgress * 2.1));
  const r = radius * 0.96;
  const logoImg = ensureConanBrandLogoLoaded();

  ctx.save();
  ctx.translate(cx, cy);

  // Clean orbit rings
  ctx.strokeStyle = 'rgba(129, 140, 248, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, -14, r * 0.78 * intro, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.rotate(timeSec * 0.55);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([r * 0.38, r * 1.4]);
  ctx.beginPath();
  ctx.arc(0, -14, r * 0.88 * intro, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Official CA monogram badge
  const badgeSize = r * 1.02 * (0.85 + 0.15 * intro);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-badgeSize / 2, -badgeSize / 2 - 14, badgeSize, badgeSize, badgeSize * 0.24);
  ctx.clip();
  ctx.fillStyle = '#02040a';
  ctx.fillRect(-badgeSize / 2, -badgeSize / 2 - 14, badgeSize, badgeSize);
  if (logoImg) {
    // Center crop to fill cleanly without black letterbox edges
    const aspect = logoImg.naturalWidth / logoImg.naturalHeight;
    const drawH = badgeSize * 1.24;
    const drawW = drawH * aspect;
    ctx.drawImage(logoImg, -drawW * 0.51, -drawH * 0.49 - 14, drawW, drawH);
  } else {
    ctx.fillStyle = '#818cf8';
    ctx.font = `800 ${Math.round(badgeSize * 0.36)}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CA', 0, -14);
  }
  ctx.restore();

  // Subtle rim border
  ctx.strokeStyle = 'rgba(167, 139, 250, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(-badgeSize / 2, -badgeSize / 2 - 14, badgeSize, badgeSize, badgeSize * 0.24);
  ctx.stroke();

  // Wordmark & capability pills
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 28px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CONAN AI', 0, badgeSize / 2 + 24);
  ctx.restore();

  const tagText = labels.length > 0 ? labels.slice(0, 3).join(' · ') : 'Chat · Tutor Mode · Motion';
  drawPillLabel(ctx, tagText, cx, cy + r * 0.92, 'rgba(30, 27, 75, 0.92)', '#c7d2fe');
}

/**
 * 12. CREATIVE: Sleek product glass cards fanning out.
 */
function drawProductShowcase({ ctx, cx, cy, radius, timeSec, sceneProgress, labels, accentColor }: AssetDrawContext) {
  const intro = easeOutCubic(Math.min(1, sceneProgress * 2.2));
  const titles = labels.length >= 3 ? labels.slice(0, 3) : ['CONAN Chat', 'Tutor Mode', 'CONAN Motion'];
  const cardW = radius * 0.72;
  const cardH = radius * 0.95;

  ctx.save();
  ctx.translate(cx, cy);
  titles.forEach((title, i) => {
    const offset = i - 1;
    const tx = offset * (cardW * 0.88) * intro;
    const ty = Math.abs(offset) * 16 + Math.sin(timeSec * 2.6 + i) * 6;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(offset * 0.08 * intro);
    ctx.fillStyle = i === 1 ? 'rgba(37, 99, 235, 0.28)' : 'rgba(15, 23, 42, 0.78)';
    ctx.strokeStyle = i === 1 ? accentColor || '#60a5fa' : 'rgba(148, 163, 184, 0.38)';
    ctx.lineWidth = i === 1 ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 16);
    ctx.fill();
    ctx.stroke();

    // Accent header dot + bars
    ctx.fillStyle = i === 1 ? '#60a5fa' : '#a78bfa';
    ctx.beginPath();
    ctx.arc(-cardW * 0.26, -cardH * 0.28, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(226, 232, 240, 0.24)';
    ctx.beginPath();
    ctx.roundRect(-cardW * 0.36, -cardH * 0.08, cardW * 0.72, 10, 5);
    ctx.roundRect(-cardW * 0.36, cardH * 0.05, cardW * 0.56, 10, 5);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 13px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, 0, cardH * 0.3);
    ctx.restore();
  });
  ctx.restore();
}

/**
 * 13. CREATIVE: Sound wave equalizer ring.
 */
function drawSoundWaves({ ctx, cx, cy, radius, timeSec, accentColor, labels }: AssetDrawContext) {
  const r = radius * 0.75;
  ctx.save();
  ctx.translate(cx, cy);
  const bars = 24;
  for (let i = 0; i < bars; i++) {
    const a = (i * Math.PI * 2) / bars;
    const amp = 14 + Math.abs(Math.sin(timeSec * 5.2 + i * 0.7)) * 34;
    ctx.strokeStyle = i % 2 === 0 ? accentColor || '#38bdf8' : '#a855f7';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62);
    ctx.lineTo(Math.cos(a) * (r * 0.62 + amp), Math.sin(a) * (r * 0.62 + amp));
    ctx.stroke();
  }
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 18px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(labels[0] || 'VOICE + AI', 0, 0);
  ctx.restore();
}

/**
 * 14. CREATIVE/EDU: Rocket launch ascent.
 */
function drawRocketLaunch({ ctx, cx, cy, radius, timeSec, sceneProgress, labels }: AssetDrawContext) {
  const lift = easeOutCubic(Math.min(1, sceneProgress * 1.15));
  const r = radius * 0.85;
  ctx.save();
  ctx.translate(cx, cy + (1 - lift) * 44);
  // Flame
  const flameH = 26 + Math.sin(timeSec * 28) * 10;
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.moveTo(-16, r * 0.42);
  ctx.lineTo(16, r * 0.42);
  ctx.lineTo(0, r * 0.42 + flameH);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.moveTo(-8, r * 0.42);
  ctx.lineTo(8, r * 0.42);
  ctx.lineTo(0, r * 0.42 + flameH * 0.65);
  ctx.closePath();
  ctx.fill();

  // Body
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.72);
  ctx.quadraticCurveTo(r * 0.34, -r * 0.25, r * 0.24, r * 0.42);
  ctx.lineTo(-r * 0.24, r * 0.42);
  ctx.quadraticCurveTo(-r * 0.34, -r * 0.25, 0, -r * 0.72);
  ctx.closePath();
  ctx.fill();

  // Nose & fins
  ctx.fillStyle = '#3b82f6';
  ctx.beginPath();
  ctx.moveTo(-r * 0.22, r * 0.14);
  ctx.lineTo(-r * 0.46, r * 0.48);
  ctx.lineTo(-r * 0.2, r * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(r * 0.22, r * 0.14);
  ctx.lineTo(r * 0.46, r * 0.48);
  ctx.lineTo(r * 0.2, r * 0.42);
  ctx.closePath();
  ctx.fill();

  // Window
  ctx.fillStyle = '#38bdf8';
  ctx.strokeStyle = '#1e3a8a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, -r * 0.12, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
  if (labels[0]) {
    drawPillLabel(ctx, labels[0], cx, cy + r * 0.94, 'rgba(30, 58, 138, 0.92)');
  }
}

export function drawSceneAsset(args: AssetDrawContext) {
  switch (args.assetId) {
    case 'heart_pump':
      return drawHeartPump(args);
    case 'photosynthesis':
      return drawPhotosynthesis(args);
    case 'gravity_orbits':
      return drawGravityOrbits(args);
    case 'math_graph':
      return drawMathGraph(args);
    case 'atom_model':
      return drawAtomModel(args);
    case 'circuit_flow':
      return drawCircuitFlow(args);
    case 'history_timeline':
      return drawHistoryTimeline(args);
    case 'mysterious_book':
      return drawMysteriousBook(args);
    case 'chalkboard_mystery':
      return drawChalkboardMystery(args);
    case 'comic_burst':
      return drawComicBurst(args);
    case 'conan_brand_logo':
      return drawConanBrandLogo(args);
    case 'product_showcase':
      return drawProductShowcase(args);
    case 'sound_waves':
      return drawSoundWaves(args);
    case 'rocket_launch':
      return drawRocketLaunch(args);
    case 'none':
    default:
      return;
  }
}
