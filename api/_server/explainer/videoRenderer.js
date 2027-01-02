/**
 * CONAN AI — Explainer Studio · Modules F & I: Skia Motion Graphics Renderer & MP4 Exporter
 *
 * Uses @napi-rs/canvas (Google Skia, zero Chromium) piped directly as raw RGBA
 * frames into FFmpeg (libx264 + aac, yuv420p, +faststart) for fast, crisp,
 * deterministic MP4 video output up to 1080p.
 */

import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';

const RENDER_TIMEOUT_MS = 110_000;
const FONT_SANS = '"Liberation Sans", "Noto Sans", "DejaVu Sans", sans-serif';
const FONT_MONO = '"JetBrains Mono", "Liberation Mono", "DejaVu Sans Mono", monospace';

let cachedFfmpegAvailable = null;

export function isFfmpegAvailable() {
  if (cachedFfmpegAvailable !== null) return cachedFfmpegAvailable;
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore', timeout: 3000 });
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore', timeout: 3000 });
    cachedFfmpegAvailable = true;
  } catch {
    cachedFfmpegAvailable = false;
  }
  return cachedFfmpegAvailable;
}

export function getRenderDimensions(aspectRatio, quality = '720p') {
  if (quality === '480p') {
    return aspectRatio === '9:16' ? { width: 480, height: 854 } : { width: 854, height: 480 };
  }
  const isHd = quality === '1080p';
  if (aspectRatio === '9:16') {
    return isHd ? { width: 1080, height: 1920 } : { width: 720, height: 1280 };
  }
  return isHd ? { width: 1920, height: 1080 } : { width: 1280, height: 720 };
}

// Easing helpers
function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}
function easeOutCubic(t) {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}
function easeInOutQuad(t) {
  const c = clamp01(t);
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}
function easeOutBack(t) {
  const c = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

function hexToRgba(hex, alpha = 1) {
  const clean = String(hex || '#38bdf8').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = Number.parseInt(full, 16);
  if (!Number.isFinite(num)) return `rgba(56, 189, 248, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function wrapLines(ctx, text, maxWidth, maxLines = 3) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width <= maxWidth) {
      line = test;
    } else {
      if (line) lines.push(line);
      line = w;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, maxLines);
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawBackdrop(ctx, theme, accent, w, h, t, template = '', camShiftX = 0) {
  const isHeart = template === 'heart_anatomy';
  if (isHeart) {
    // Clinical documentary dark studio — warm crimson-slate depth around the organ
    const bg = ctx.createRadialGradient(w * 0.52 - camShiftX * 0.2, h * 0.5, 24, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    bg.addColorStop(0, '#3a0c19');
    bg.addColorStop(0.36, '#170f1f');
    bg.addColorStop(0.72, '#0a0f1c');
    bg.addColorStop(1, '#03050a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  } else {
    const bg = ctx.createLinearGradient(0, 0, w * 0.6, h);
    bg.addColorStop(0, theme.bgTop);
    bg.addColorStop(1, theme.bgBottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }

  // Volumetric angled key beam sweeping gently behind focal visual
  const beamX = w * 0.42 + Math.sin(t * 0.28) * w * 0.08 - camShiftX * 0.35;
  const beam = ctx.createLinearGradient(beamX, 0, beamX + w * 0.24, h);
  beam.addColorStop(0, hexToRgba(accent, isHeart ? 0.16 : 0.13));
  beam.addColorStop(0.55, hexToRgba(theme.secondary, 0.04));
  beam.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(beamX - w * 0.14, 0);
  ctx.lineTo(beamX + w * 0.18, 0);
  ctx.lineTo(beamX + w * 0.38, h);
  ctx.lineTo(beamX - w * 0.24, h);
  ctx.closePath();
  ctx.fill();

  // Subtle architectural grid (parallaxed with camera pan)
  const step = Math.round(Math.min(w, h) / 14);
  const gxOff = ((-camShiftX * 0.25) % step + step) % step;
  ctx.strokeStyle = isHeart ? 'rgba(248, 113, 113, 0.055)' : theme.gridColor || 'rgba(148, 163, 184, 0.07)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = gxOff; x < w; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = 0; y < h; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();

  // Subtle live ECG waveform baseline in lower clinical stage for heart videos
  if (isHeart) {
    const floor = ctx.createRadialGradient(w * 0.5, h * 0.85, 10, w * 0.5, h * 0.85, w * 0.34);
    floor.addColorStop(0, 'rgba(239, 68, 68, 0.14)');
    floor.addColorStop(0.55, 'rgba(56, 189, 248, 0.05)');
    floor.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = floor;
    ctx.fillRect(0, h * 0.62, w, h * 0.38);

    ctx.save();
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.16)';
    ctx.lineWidth = Math.max(1.2, Math.min(w, h) / 480);
    ctx.beginPath();
    const ecgY = h * 0.78;
    for (let x = 0; x <= w; x += 4) {
      const phase = ((x / 185) - t * 1.15) % 1;
      const ph = phase < 0 ? phase + 1 : phase;
      let spike = 0;
      if (ph > 0.12 && ph < 0.16) spike = -6 * Math.sin(((ph - 0.12) / 0.04) * Math.PI);
      else if (ph > 0.22 && ph < 0.24) spike = 7;
      else if (ph >= 0.24 && ph < 0.27) spike = -30 * Math.sin(((ph - 0.24) / 0.03) * Math.PI);
      else if (ph >= 0.27 && ph < 0.30) spike = 14 * Math.sin(((ph - 0.27) / 0.03) * Math.PI);
      else if (ph > 0.42 && ph < 0.50) spike = -9 * Math.sin(((ph - 0.42) / 0.08) * Math.PI);
      if (x === 0) ctx.moveTo(x, ecgY + spike);
      else ctx.lineTo(x, ecgY + spike);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Multi-depth drifting bokeh particles
  for (let i = 0; i < 24; i++) {
    const depth = 0.35 + (i % 3) * 0.38;
    const px = (((i * 173.3 + t * (10 + (i % 4) * 4) * depth - camShiftX * depth) % (w + 40)) + (w + 40)) % (w + 40) - 20;
    const py = (((i * 97.1 + Math.sin(t * 0.65 + i) * 26 * depth) % h) + h) % h;
    const r = (1.3 + (i % 4) * 0.9) * depth;
    ctx.fillStyle = i % 3 === 0 ? hexToRgba(accent, 0.26 * depth) : `rgba(226, 232, 240, ${0.14 * depth})`;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/* ==================== DOMAIN VISUAL TEMPLATES ==================== */

function drawEquationTransform(ctx, area, scene, theme, p, t, s) {
  const { cx, cy, aw, ah } = area;
  const cardW = aw * 0.88;
  const cardH = ah * 0.42;
  const x0 = cx - cardW / 2;
  const y0 = cy - cardH / 2;
  const pop = easeOutBack(Math.min(1, p * 2.4));

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(0.92 + 0.08 * pop, 0.92 + 0.08 * pop);
  ctx.translate(-cx, -cy);

  drawRoundedRect(ctx, x0, y0, cardW, cardH, 20 * s);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.fill();
  ctx.lineWidth = 2.5 * s;
  ctx.strokeStyle = hexToRgba(scene.accentColor, 0.55);
  ctx.stroke();

  const formula = scene.equation || 'E = m c²';
  ctx.font = `700 ${Math.round(Math.min(48, cardW / Math.max(8, formula.length * 0.72)))}px ${FONT_MONO}`;
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(formula, cx, cy - 10 * s);

  // Animated underline highlight beam
  const lineW = cardW * 0.62 * easeOutCubic(Math.min(1, p * 1.6));
  const beam = ctx.createLinearGradient(cx - lineW / 2, 0, cx + lineW / 2, 0);
  beam.addColorStop(0, hexToRgba(theme.primary, 0));
  beam.addColorStop(0.5, scene.accentColor);
  beam.addColorStop(1, hexToRgba(theme.secondary, 0));
  ctx.fillStyle = beam;
  ctx.fillRect(cx - lineW / 2, cy + 32 * s, lineW, 4 * s);

  // Orbiting mini term pills below card
  const labels = (scene.labels && scene.labels.length ? scene.labels : ['Input', 'Transform', 'Result']).slice(0, 3);
  const pillY = y0 + cardH + 38 * s;
  const gap = cardW / labels.length;
  labels.forEach((lbl, idx) => {
    const enter = easeOutCubic(clamp01((p - idx * 0.14) * 2.2));
    const px = x0 + gap * (idx + 0.5);
    ctx.globalAlpha = enter;
    ctx.font = `600 ${Math.round(15 * s)}px ${FONT_SANS}`;
    const pw = Math.min(gap - 14 * s, ctx.measureText(lbl).width + 28 * s);
    drawRoundedRect(ctx, px - pw / 2, pillY - 18 * s + (1 - enter) * 14 * s, pw, 36 * s, 10 * s);
    ctx.fillStyle = hexToRgba(idx === 1 ? theme.highlight : scene.accentColor, 0.18);
    ctx.fill();
    ctx.strokeStyle = hexToRgba(idx === 1 ? theme.highlight : scene.accentColor, 0.5);
    ctx.lineWidth = 1.5 * s;
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(String(lbl || '').slice(0, 18), px, pillY + (1 - enter) * 14 * s);
  });
  ctx.restore();
}

function drawFunctionGraph(ctx, area, scene, theme, p, t, s) {
  const { cx, cy, aw, ah } = area;
  const gw = aw * 0.86;
  const gh = ah * 0.72;
  const gx = cx - gw / 2;
  const gy = cy - gh / 2;
  const ox = gx + gw * 0.12;
  const oy = gy + gh * 0.82;

  ctx.save();
  drawRoundedRect(ctx, gx, gy, gw, gh, 18 * s);
  ctx.fillStyle = 'rgba(7, 17, 31, 0.76)';
  ctx.fill();
  ctx.strokeStyle = hexToRgba(theme.primary, 0.3);
  ctx.lineWidth = 2 * s;
  ctx.stroke();

  // Axes
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.5)';
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  ctx.moveTo(ox, gy + 24 * s);
  ctx.lineTo(ox, oy + 14 * s);
  ctx.moveTo(gx + 24 * s, oy);
  ctx.lineTo(gx + gw - 24 * s, oy);
  ctx.stroke();

  // Animated plotted curve
  const span = gw - (ox - gx) - 36 * s;
  const maxStep = Math.floor(span * easeOutCubic(Math.min(1, p * 1.45)));
  ctx.beginPath();
  ctx.strokeStyle = scene.accentColor;
  ctx.lineWidth = 4 * s;
  let headX = ox;
  let headY = oy;
  for (let i = 0; i <= maxStep; i += 3) {
    const u = i / span;
    const x = ox + i;
    const yNorm = 0.18 + 0.58 * Math.pow(u, 1.55) + 0.12 * Math.sin(u * Math.PI * 3.2 + t * 1.2);
    const y = oy - yNorm * (gh * 0.68);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
    headX = x;
    headY = y;
  }
  ctx.stroke();

  // Glowing moving marker point
  ctx.fillStyle = theme.highlight;
  ctx.beginPath();
  ctx.arc(headX, headY, 8 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = hexToRgba(theme.highlight, 0.35);
  ctx.lineWidth = 10 * s;
  ctx.stroke();

  // Secondary reference dashed curve
  ctx.setLineDash([7 * s, 7 * s]);
  ctx.strokeStyle = hexToRgba(theme.secondary, 0.55);
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  for (let i = 0; i <= span; i += 8) {
    const u = i / span;
    const x = ox + i;
    const y = oy - (0.16 + 0.62 * u) * (gh * 0.68);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.font = `700 ${Math.round(16 * s)}px ${FONT_MONO}`;
  ctx.fillStyle = '#e2e8f0';
  ctx.textAlign = 'right';
  ctx.fillText(scene.equation || 'y = f(x)', gx + gw - 24 * s, gy + 34 * s);
  ctx.restore();
}

function drawGeometryProof(ctx, area, scene, theme, p, t, s) {
  const { cx, cy, aw, ah } = area;
  const r = Math.min(aw, ah) * 0.33;
  const drawProg = easeOutCubic(Math.min(1, p * 1.6));

  ctx.save();
  // Animated rotating circumcircle
  ctx.strokeStyle = hexToRgba(theme.primary, 0.45);
  ctx.lineWidth = 2.5 * s;
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * drawProg);
  ctx.stroke();

  // Right triangle proof inside circle
  const p1 = { x: cx - r * 0.78, y: cy + r * 0.46 };
  const p2 = { x: cx + r * 0.78, y: cy + r * 0.46 };
  const apexShift = Math.sin(t * 0.9) * r * 0.25;
  const p3 = { x: cx + apexShift, y: cy - r * 0.66 };

  ctx.strokeStyle = scene.accentColor;
  ctx.fillStyle = hexToRgba(scene.accentColor, 0.14);
  ctx.lineWidth = 3.5 * s;
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.lineTo(p3.x, p3.y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Vertex glow dots
  [p1, p2, p3].forEach((pt, idx) => {
    ctx.fillStyle = idx === 2 ? theme.highlight : '#f8fafc';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 7 * s, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.font = `700 ${Math.round(18 * s)}px ${FONT_MONO}`;
  ctx.fillStyle = theme.highlight;
  ctx.textAlign = 'center';
  ctx.fillText('a² + b² = c²', cx, cy + r + 36 * s);
  ctx.restore();
}

function drawMoleculeOrbit(ctx, area, scene, theme, p, t, s) {
  const { cx, cy, aw, ah } = area;
  const r = Math.min(aw, ah) * 0.34;
  ctx.save();

  // 3 tilted orbital rings
  const angles = [0, Math.PI / 3, (2 * Math.PI) / 3];
  angles.forEach((ang, idx) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang + t * 0.18 * (idx % 2 === 0 ? 1 : -1));
    ctx.strokeStyle = hexToRgba(idx === 0 ? theme.primary : idx === 1 ? theme.secondary : theme.highlight, 0.55);
    ctx.lineWidth = 2.5 * s;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.15, r * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Animated electron bead
    const eAng = t * (2.1 + idx * 0.45) + idx * 2.0;
    const ex = Math.cos(eAng) * r * 1.15;
    const ey = Math.sin(eAng) * r * 0.42;
    ctx.fillStyle = '#f8fafc';
    ctx.shadowColor = scene.accentColor;
    ctx.shadowBlur = 14 * s;
    ctx.beginPath();
    ctx.arc(ex, ey, 7.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // Pulsing nucleus
  const pulse = 1 + Math.sin(t * 3.8) * 0.06;
  const nGrad = ctx.createRadialGradient(cx, cy, 4 * s, cx, cy, 34 * s * pulse);
  nGrad.addColorStop(0, '#f8fafc');
  nGrad.addColorStop(0.45, scene.accentColor);
  nGrad.addColorStop(1, hexToRgba(theme.secondary, 0.1));
  ctx.fillStyle = nGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 34 * s * pulse, 0, Math.PI * 2);
  ctx.fill();

  const labels = (scene.labels || []).slice(0, 3);
  ctx.font = `600 ${Math.round(14 * s)}px ${FONT_SANS}`;
  labels.forEach((lbl, idx) => {
    const a = (idx / Math.max(1, labels.length)) * Math.PI * 2 - Math.PI / 2;
    const lx = cx + Math.cos(a) * r * 1.28;
    const ly = cy + Math.sin(a) * r * 0.85;
    ctx.globalAlpha = easeOutCubic(clamp01((p - idx * 0.12) * 2.2));
    ctx.fillStyle = '#cbd5e1';
    ctx.textAlign = 'center';
    ctx.fillText(String(lbl || '').slice(0, 20), lx, ly);
  });
  ctx.restore();
}

function drawBioProcess(ctx, area, scene, theme, p, t, s) {
  const { cx, cy, aw, ah } = area;
  const nodes = (scene.labels && scene.labels.length >= 3
    ? scene.labels
    : ['Input', 'Reaction', 'Energy', 'Output']
  ).slice(0, 4);

  const count = nodes.length;
  const span = aw * 0.78;
  const startX = cx - span / 2;
  const stepX = count > 1 ? span / (count - 1) : 0;

  ctx.save();
  // Animated connecting energy flow track
  ctx.strokeStyle = hexToRgba(theme.primary, 0.35);
  ctx.lineWidth = 4 * s;
  ctx.beginPath();
  ctx.moveTo(startX, cy);
  ctx.lineTo(startX + span, cy);
  ctx.stroke();

  // Flowing glowing energy packets along the track
  for (let k = 0; k < 6; k++) {
    const u = ((t * 0.38 + k / 6) % 1);
    const px = startX + u * span;
    ctx.fillStyle = k % 2 === 0 ? theme.highlight : theme.secondary;
    ctx.beginPath();
    ctx.arc(px, cy, 5.5 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  nodes.forEach((lbl, idx) => {
    const nx = startX + idx * stepX;
    const enter = easeOutBack(clamp01((p - idx * 0.14) * 2.2));
    const r = Math.min(48 * s, aw / (count * 3.1));
    const bob = Math.sin(t * 2.2 + idx) * 4 * s;

    ctx.save();
    ctx.translate(nx, cy + bob);
    ctx.scale(enter, enter);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.strokeStyle = idx % 2 === 0 ? theme.primary : theme.secondary;
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 ${Math.round(14 * s)}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(idx + 1), 0, 0);

    ctx.font = `600 ${Math.round(14 * s)}px ${FONT_SANS}`;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(String(lbl || '').slice(0, 16), 0, r + 24 * s);
    ctx.restore();
  });
  ctx.restore();
}

function drawParticlePhysics(ctx, area, scene, theme, p, t, s) {
  const { cx, cy, aw, ah } = area;
  const maxR = Math.min(aw, ah) * 0.36;
  ctx.save();

  // Concentric spacetime / force rings
  for (let i = 1; i <= 4; i++) {
    const rr = (maxR * i) / 4 + Math.sin(t * 1.4 + i) * 4 * s;
    ctx.strokeStyle = hexToRgba(i === 1 ? theme.highlight : theme.primary, 0.16 + (4 - i) * 0.08);
    ctx.lineWidth = 1.8 * s;
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Gravity core / black hole / sun visual
  const coreR = maxR * 0.24 * easeOutCubic(Math.min(1, p * 2.2));
  const coreGrad = ctx.createRadialGradient(cx, cy, coreR * 0.4, cx, cy, coreR * 1.8);
  coreGrad.addColorStop(0, '#020617');
  coreGrad.addColorStop(0.55, hexToRgba(theme.highlight, 0.85));
  coreGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, coreR * 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Orbiting bodies with trails
  for (let b = 0; b < 3; b++) {
    const orbitR = maxR * (0.48 + b * 0.24);
    const speed = 1.15 - b * 0.28;
    const ang = t * speed + b * 2.1;
    const bx = cx + Math.cos(ang) * orbitR;
    const by = cy + Math.sin(ang) * orbitR * 0.62;

    // Trail arc
    ctx.strokeStyle = hexToRgba(b === 0 ? theme.primary : b === 1 ? theme.secondary : theme.highlight, 0.35);
    ctx.lineWidth = 2.5 * s;
    ctx.beginPath();
    ctx.ellipse(cx, cy, orbitR, orbitR * 0.62, 0, ang - 1.1, ang);
    ctx.stroke();

    ctx.fillStyle = b === 0 ? theme.primary : b === 1 ? theme.secondary : '#f8fafc';
    ctx.beginPath();
    ctx.arc(bx, by, (9 - b * 1.5) * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawAnimatedTimeline(ctx, area, scene, theme, p, t, s) {
  const { cx, cy, aw } = area;
  const items = (scene.timelineItems && scene.timelineItems.length
    ? scene.timelineItems
    : (scene.labels || ['Origin', 'Shift', 'Impact', 'Today']).map((l, i) => ({
        label: l,
        detail: `Stage ${i + 1}`,
      }))
  ).slice(0, 4);

  const span = aw * 0.84;
  const x0 = cx - span / 2;
  const stepX = items.length > 1 ? span / (items.length - 1) : 0;

  ctx.save();
  // Animated progress timeline rail
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 5 * s;
  ctx.beginPath();
  ctx.moveTo(x0, cy);
  ctx.lineTo(x0 + span, cy);
  ctx.stroke();

  const progW = span * easeOutCubic(Math.min(1, p * 1.35));
  ctx.strokeStyle = theme.primary;
  ctx.beginPath();
  ctx.moveTo(x0, cy);
  ctx.lineTo(x0 + progW, cy);
  ctx.stroke();

  items.forEach((item, idx) => {
    const mx = x0 + idx * stepX;
    const enter = easeOutBack(clamp01((p - idx * 0.14) * 2.1));
    const above = idx % 2 === 0;
    const cardY = above ? cy - 82 * s : cy + 32 * s;

    ctx.save();
    ctx.globalAlpha = clamp01(enter);
    ctx.fillStyle = theme.highlight;
    ctx.beginPath();
    ctx.arc(mx, cy, 9 * s, 0, Math.PI * 2);
    ctx.fill();

    const cw = Math.min(190 * s, aw / Math.max(2, items.length) - 10 * s);
    drawRoundedRect(ctx, mx - cw / 2, cardY, cw, 54 * s, 10 * s);
    ctx.fillStyle = 'rgba(28, 22, 17, 0.86)';
    ctx.fill();
    ctx.strokeStyle = hexToRgba(theme.primary, 0.45);
    ctx.lineWidth = 1.5 * s;
    ctx.stroke();

    ctx.fillStyle = theme.highlight;
    ctx.font = `700 ${Math.round(14 * s)}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(item.label).slice(0, 16), mx, cardY + 21 * s);

    ctx.fillStyle = '#d6d3d1';
    ctx.font = `400 ${Math.round(11 * s)}px ${FONT_SANS}`;
    ctx.fillText(String(item.detail || '').slice(0, 22), mx, cardY + 40 * s);
    ctx.restore();
  });
  ctx.restore();
}

function drawSystemDiagram(ctx, area, scene, theme, p, t, s) {
  const { cx, cy, aw, ah } = area;
  const labels = (scene.labels && scene.labels.length >= 3
    ? scene.labels
    : ['Input', 'Engine', 'Verify', 'Output']
  ).slice(0, 4);
  const cols = labels.length;
  const boxW = Math.min(168 * s, (aw * 0.86 - (cols - 1) * 26 * s) / cols);
  const boxH = Math.min(92 * s, ah * 0.34);
  const totalW = cols * boxW + (cols - 1) * 26 * s;
  const startX = cx - totalW / 2;

  ctx.save();
  labels.forEach((lbl, idx) => {
    const bx = startX + idx * (boxW + 26 * s);
    const by = cy - boxH / 2 + (idx % 2 === 0 ? -10 : 10) * s;
    const enter = easeOutCubic(clamp01((p - idx * 0.14) * 2.4));

    if (idx < cols - 1) {
      const nextBy = cy - boxH / 2 + ((idx + 1) % 2 === 0 ? -10 : 10) * s;
      const x1 = bx + boxW;
      const y1 = by + boxH / 2;
      const x2 = bx + boxW + 26 * s;
      const y2 = nextBy + boxH / 2;
      ctx.strokeStyle = hexToRgba(theme.secondary, 0.55);
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      const pu = (t * 1.4 + idx * 0.3) % 1;
      ctx.fillStyle = theme.highlight;
      ctx.beginPath();
      ctx.arc(x1 + (x2 - x1) * pu, y1 + (y2 - y1) * pu, 4.5 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = enter;
    drawRoundedRect(ctx, bx, by + (1 - enter) * 16 * s, boxW, boxH, 14 * s);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.fill();
    ctx.strokeStyle = idx % 2 === 0 ? theme.primary : theme.secondary;
    ctx.lineWidth = 2.2 * s;
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = `700 ${Math.round(11 * s)}px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(`0${idx + 1}`, bx + boxW / 2, by + 26 * s + (1 - enter) * 16 * s);

    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 ${Math.round(14 * s)}px ${FONT_SANS}`;
    ctx.fillText(String(lbl || '').slice(0, 15), bx + boxW / 2, by + boxH / 2 + 12 * s + (1 - enter) * 16 * s);
  });
  ctx.restore();
}

function drawCodeWalkthrough(ctx, area, scene, theme, p, t, s) {
  const { cx, cy, aw, ah } = area;
  const lines = scene.codeLines && scene.codeLines.length
    ? scene.codeLines
    : [
        'const data = parse(topic)',
        'const result = compute(data)',
        'verify(result)',
        'return explain(result)',
      ];
  const cw = aw * 0.86;
  const ch = Math.min(ah * 0.72, lines.length * 42 * s + 56 * s);
  const x0 = cx - cw / 2;
  const y0 = cy - ch / 2;

  ctx.save();
  drawRoundedRect(ctx, x0, y0, cw, ch, 16 * s);
  ctx.fillStyle = 'rgba(3, 7, 18, 0.9)';
  ctx.fill();
  ctx.strokeStyle = hexToRgba(theme.primary, 0.45);
  ctx.lineWidth = 2 * s;
  ctx.stroke();

  // Window traffic dots
  ['#ef4444', '#f59e0b', '#10b981'].forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x0 + 22 * s + i * 18 * s, y0 + 20 * s, 5 * s, 0, Math.PI * 2);
    ctx.fill();
  });

  const activeLine = Math.min(lines.length - 1, Math.floor(p * lines.length * 1.15));
  lines.forEach((line, idx) => {
    const ly = y0 + 56 * s + idx * 36 * s;
    const revealed = clamp01((p * lines.length * 1.35) - idx);
    const chars = Math.ceil(line.length * revealed);
    if (idx === activeLine) {
      ctx.fillStyle = hexToRgba(theme.primary, 0.16);
      ctx.fillRect(x0 + 10 * s, ly - 18 * s, cw - 20 * s, 30 * s);
    }
    ctx.font = `500 ${Math.round(16 * s)}px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = idx === activeLine ? '#f8fafc' : '#94a3b8';
    ctx.fillText(line.slice(0, chars), x0 + 26 * s, ly);
    if (idx === activeLine && Math.sin(t * 7) > 0) {
      const tw = ctx.measureText(line.slice(0, chars)).width;
      ctx.fillStyle = theme.highlight;
      ctx.fillRect(x0 + 28 * s + tw, ly - 13 * s, 2.5 * s, 18 * s);
    }
  });
  ctx.restore();
}

function drawNetworkGraph(ctx, area, scene, theme, p, t, s) {
  const { cx, cy, aw, ah } = area;
  const rx = aw * 0.34;
  const ry = ah * 0.31;
  const nodes = Array.from({ length: 7 }, (_, i) => {
    if (i === 0) return { x: cx, y: cy, hub: true };
    const a = ((i - 1) / 6) * Math.PI * 2 + t * 0.12;
    return { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry, hub: false };
  });

  ctx.save();
  // Connecting edges with signal pulses
  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[0];
    const b = nodes[i];
    ctx.strokeStyle = hexToRgba(theme.primary, 0.34);
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    const next = nodes[i === nodes.length - 1 ? 1 : i + 1];
    ctx.strokeStyle = hexToRgba(theme.secondary, 0.22);
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(next.x, next.y);
    ctx.stroke();

    const pu = (t * 0.85 + i * 0.17) % 1;
    ctx.fillStyle = theme.highlight;
    ctx.beginPath();
    ctx.arc(a.x + (b.x - a.x) * pu, a.y + (b.y - a.y) * pu, 4.5 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  nodes.forEach((n, idx) => {
    const enter = easeOutBack(clamp01((p - idx * 0.06) * 2.5));
    const r = (n.hub ? 28 : 16) * s * enter;
    ctx.fillStyle = n.hub ? theme.primary : 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = n.hub ? '#f8fafc' : theme.secondary;
    ctx.lineWidth = 2.5 * s;
    ctx.beginPath();
    ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });
  ctx.restore();
}

function drawComparisonBars(ctx, area, scene, theme, p, _t, s) {
  const { cx, cy, aw, ah } = area;
  const labels = (scene.labels && scene.labels.length >= 2
    ? scene.labels
    : ['Core Idea', 'Visual Proof', 'Real Impact']
  ).slice(0, 4);
  const bw = aw * 0.78;
  const x0 = cx - bw / 2;
  const rowH = Math.min(58 * s, (ah * 0.75) / labels.length);
  const startY = cy - (labels.length * rowH) / 2;

  ctx.save();
  labels.forEach((lbl, idx) => {
    const frac = (0.48 + ((idx * 0.21) % 0.45)) * easeOutCubic(clamp01((p - idx * 0.12) * 1.9));
    const y = startY + idx * rowH;
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `600 ${Math.round(14 * s)}px ${FONT_SANS}`;
    ctx.textAlign = 'left';
    ctx.fillText(String(lbl || '').slice(0, 26), x0, y + 12 * s);

    drawRoundedRect(ctx, x0, y + 20 * s, bw, 18 * s, 9 * s);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fill();

    drawRoundedRect(ctx, x0, y + 20 * s, Math.max(18 * s, bw * frac), 18 * s, 9 * s);
    ctx.fillStyle = idx === 0 ? theme.primary : idx === 1 ? theme.secondary : theme.highlight;
    ctx.fill();
  });
  ctx.restore();
}

function drawVisualMetaphor(ctx, area, scene, theme, p, t, s) {
  const { cx, cy, aw, ah } = area;
  const r = Math.min(aw, ah) * 0.34;
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const ang = t * (0.4 + i * 0.18) * (i % 2 === 0 ? 1 : -1);
    ctx.strokeStyle = hexToRgba(i === 0 ? theme.primary : i === 1 ? theme.secondary : theme.highlight, 0.55 - i * 0.12);
    ctx.lineWidth = (5 - i) * s;
    ctx.beginPath();
    ctx.arc(cx, cy, r * (0.55 + i * 0.22), ang, ang + Math.PI * (1.25 + i * 0.2));
    ctx.stroke();
  }

  ctx.fillStyle = '#f8fafc';
  ctx.font = `800 ${Math.round(22 * s)}px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lines = wrapLines(ctx, scene.keyPoint || scene.headline, aw * 0.62, 3);
  lines.forEach((line, idx) => {
    const off = (idx - (lines.length - 1) / 2) * 28 * s;
    ctx.globalAlpha = easeOutCubic(Math.min(1, p * 2.0));
    ctx.fillText(line, cx, cy + off);
  });
  ctx.restore();
}

function sampleCubicBezier(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
  };
}

/**
 * Physiological "lub-dub" cardiac beat phase (72 bpm) driving real ventricular contraction,
 * atrial kick, and opposite-phase opening/closing of AV vs semilunar valves.
 */
function cardiacCycle(t) {
  const period = 60 / 72;
  const phase = (t % period) / period;
  // Ventricular systole pulse (sharp contraction then relaxation)
  const ventBeat =
    phase < 0.28
      ? Math.sin((phase / 0.28) * Math.PI)
      : phase > 0.32 && phase < 0.44
        ? 0.28 * Math.sin(((phase - 0.32) / 0.12) * Math.PI)
        : 0;
  // Atrial kick right before systole
  const atrialBeat = phase > 0.84 ? Math.sin(((phase - 0.84) / 0.16) * Math.PI) : 0;
  const avValveOpen = Math.max(0.08, 1 - ventBeat * 1.15); // Tricuspid & Mitral close during systole
  const semiValveOpen = Math.min(1, Math.max(0.08, ventBeat * 1.18)); // Pulmonary & Aortic open during systole
  return { phase, ventBeat, atrialBeat, avValveOpen, semiValveOpen };
}

function drawVesselTube(ctx, pts, width, baseDark, baseMid, baseLight) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const strokePath = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.bezierCurveTo(pts[1].x, pts[1].y, pts[2].x, pts[2].y, pts[3].x, pts[3].y);
    ctx.stroke();
  };
  // Deep shadow rim
  ctx.strokeStyle = baseDark;
  ctx.lineWidth = width;
  strokePath();
  // Mid muscular wall
  ctx.strokeStyle = baseMid;
  ctx.lineWidth = width * 0.72;
  strokePath();
  // Soft internal highlight strip (kept inside tube without translating off-axis)
  ctx.strokeStyle = baseLight;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = width * 0.22;
  strokePath();
  ctx.restore();
}

function drawFlowCells(ctx, bezierList, t, speed, colorCore, colorHalo, radius, countPerSeg, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  for (const seg of bezierList) {
    for (let i = 0; i < countPerSeg; i++) {
      const u = ((t * speed + i / countPerSeg) % 1 + 1) % 1;
      const pt = sampleCubicBezier(seg[0], seg[1], seg[2], seg[3], u);
      const fade = Math.sin(u * Math.PI);
      const g = ctx.createRadialGradient(pt.x, pt.y, 0.5, pt.x, pt.y, radius * 2.1);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.32, colorCore);
      g.addColorStop(0.7, hexToRgba(colorHalo, 0.45 * fade));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, radius * (0.9 + 0.25 * fade), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * High-craft multi-layer anatomical human heart renderer for Explainer Studio MP4.
 * Supports 6 distinct documentary stages so every scene shows fresh anatomy & flow.
 */
function drawHeartAnatomy(ctx, area, scene, theme, p, t, s) {
  const { cx, cy, aw, ah } = area;
  const stage = scene.heartStage || 'recap';
  const baseR = Math.min(aw * 0.22, ah * 0.37);
  const { ventBeat, atrialBeat, avValveOpen, semiValveOpen } = cardiacCycle(t);
  const isPortrait = ah > aw * 0.9;

  // Stage-driven zoom & subtle living tilt (framed cleanly below header!)
  const zoomMul =
    stage === 'valves'
      ? 1.12
      : stage === 'chambers'
        ? 1.04
        : stage === 'exterior'
          ? 1.02
          : 1.0;
  const hx = cx;
  const R = baseR * zoomMul;
  const hy = cy + R * (isPortrait ? 0.14 : 0.28) + Math.sin(t * 1.1) * 3.0 * s;
  const beatScaleX = 1 + ventBeat * 0.032;
  const beatScaleY = 1 - ventBeat * 0.02 + atrialBeat * 0.014;

  const isCutaway = stage !== 'exterior';
  const showBlue = stage === 'pulmonary_flow' || stage === 'recap' || stage === 'chambers' || stage === 'valves';
  const showRed = stage === 'systemic_flow' || stage === 'recap' || stage === 'chambers' || stage === 'valves';
  const blueAlpha = stage === 'systemic_flow' ? 0.22 : 1.0;
  const redAlpha = stage === 'pulmonary_flow' ? 0.22 : 1.0;

  ctx.save();
  ctx.translate(hx, hy);
  ctx.scale(beatScaleX, beatScaleY);

  // Soft clinical backlight halo around the heart silhouette
  const aura = ctx.createRadialGradient(0, R * 0.06, R * 0.25, 0, R * 0.06, R * 1.65);
  aura.addColorStop(
    0,
    stage === 'pulmonary_flow'
      ? 'rgba(56, 189, 248, 0.22)'
      : stage === 'valves'
        ? 'rgba(251, 191, 36, 0.20)'
        : 'rgba(239, 68, 68, 0.24)',
  );
  aura.addColorStop(0.6, 'rgba(30, 41, 59, 0.10)');
  aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, R * 0.06, R * 1.65, 0, Math.PI * 2);
  ctx.fill();

  // ---- 1. POSTERIOR GREAT VESSELS ----
  // Inferior Vena Cava (bottom viewer-left)
  drawVesselTube(
    ctx,
    [
      { x: -R * 0.56, y: R * 0.24 },
      { x: -R * 0.56, y: R * 0.58 },
      { x: -R * 0.56, y: R * 0.85 },
      { x: -R * 0.56, y: R * 1.12 },
    ],
    R * 0.26,
    '#0b2442',
    '#1b4c7d',
    '#60a5fa',
  );
  // Descending Aorta behind heart
  drawVesselTube(
    ctx,
    [
      { x: R * 0.16, y: -R * 0.45 },
      { x: R * 0.24, y: R * 0.08 },
      { x: R * 0.22, y: R * 0.65 },
      { x: R * 0.2, y: R * 1.12 },
    ],
    R * 0.26,
    '#440914',
    '#911929',
    '#fb7185',
  );

  // ---- 2. SUPERIOR GREAT VESSELS (tucked seamlessly & comfortably below headline) ----
  // Superior Vena Cava (viewer-left vertical entry)
  drawVesselTube(
    ctx,
    [
      { x: -R * 0.56, y: -R * 1.08 },
      { x: -R * 0.56, y: -R * 0.82 },
      { x: -R * 0.56, y: -R * 0.54 },
      { x: -R * 0.52, y: -R * 0.24 },
    ],
    R * 0.28,
    '#0a2748',
    '#1c5790',
    '#7dd3fc',
  );

  // Pulmonary Veins entering Left Atrium (viewer-right)
  drawVesselTube(
    ctx,
    [
      { x: R * 1.08, y: -R * 0.34 },
      { x: R * 0.88, y: -R * 0.34 },
      { x: R * 0.72, y: -R * 0.31 },
      { x: R * 0.52, y: -R * 0.28 },
    ],
    R * 0.145,
    '#520c1a',
    '#b51b32',
    '#fda4af',
  );
  drawVesselTube(
    ctx,
    [
      { x: R * 1.04, y: -R * 0.12 },
      { x: R * 0.86, y: -R * 0.14 },
      { x: R * 0.72, y: -R * 0.18 },
      { x: R * 0.52, y: -R * 0.20 },
    ],
    R * 0.145,
    '#520c1a',
    '#b51b32',
    '#fda4af',
  );

  // 3 Superior Aortic Branches — anchored directly INTO the Aortic Arch so zero gaps exist!
  drawVesselTube(
    ctx,
    [
      { x: -R * 0.01, y: -R * 0.88 },
      { x: -R * 0.06, y: -R * 1.06 },
      { x: -R * 0.09, y: -R * 1.18 },
      { x: -R * 0.11, y: -R * 1.26 },
    ],
    R * 0.135,
    '#510a18',
    '#c81e36',
    '#fda4af',
  );
  drawVesselTube(
    ctx,
    [
      { x: R * 0.14, y: -R * 0.94 },
      { x: R * 0.15, y: -R * 1.12 },
      { x: R * 0.16, y: -R * 1.22 },
      { x: R * 0.17, y: -R * 1.30 },
    ],
    R * 0.115,
    '#510a18',
    '#c81e36',
    '#fda4af',
  );
  drawVesselTube(
    ctx,
    [
      { x: R * 0.30, y: -R * 0.90 },
      { x: R * 0.34, y: -R * 1.08 },
      { x: R * 0.38, y: -R * 1.18 },
      { x: R * 0.40, y: -R * 1.25 },
    ],
    R * 0.115,
    '#510a18',
    '#c81e36',
    '#fda4af',
  );

  // Main Aortic Arch sweeping cleanly across superior base (drawn OVER branch roots for seamless weld)
  drawVesselTube(
    ctx,
    [
      { x: R * 0.04, y: -R * 0.18 },
      { x: -R * 0.18, y: -R * 0.78 },
      { x: R * 0.36, y: -R * 1.12 },
      { x: R * 0.42, y: -R * 0.48 },
    ],
    R * 0.33,
    '#4f0917',
    '#d92638',
    '#fda4af',
  );

  // Pulmonary Trunk bifurcating into Right & Left Pulmonary Arteries
  drawVesselTube(
    ctx,
    [
      { x: R * 0.06, y: -R * 0.66 },
      { x: R * 0.44, y: -R * 0.70 },
      { x: R * 0.76, y: -R * 0.68 },
      { x: R * 1.02, y: -R * 0.62 },
    ],
    R * 0.19,
    '#0a2748',
    '#0284c7',
    '#7dd3fc',
  );
  drawVesselTube(
    ctx,
    [
      { x: -R * 0.08, y: -R * 0.66 },
      { x: -R * 0.44, y: -R * 0.69 },
      { x: -R * 0.76, y: -R * 0.67 },
      { x: -R * 1.02, y: -R * 0.61 },
    ],
    R * 0.19,
    '#0a2748',
    '#0284c7',
    '#7dd3fc',
  );
  drawVesselTube(
    ctx,
    [
      { x: -R * 0.16, y: R * 0.02 },
      { x: -R * 0.19, y: -R * 0.28 },
      { x: -R * 0.13, y: -R * 0.54 },
      { x: R * 0.02, y: -R * 0.66 },
    ],
    R * 0.27,
    '#0a2748',
    '#0369a1',
    '#7dd3fc',
  );

  // ---- 3. SCULPTED MUSCULAR HEART BODY ----
  const traceHeartContour = () => {
    ctx.beginPath();
    ctx.moveTo(0, -R * 0.58);
    ctx.bezierCurveTo(-R * 0.76, -R * 0.68, -R * 1.06, -R * 0.08, -R * 0.80, R * 0.46);
    ctx.bezierCurveTo(-R * 0.56, R * 0.86, R * 0.02, R * 1.08, R * 0.34, R * 1.06);
    ctx.bezierCurveTo(R * 0.78, R * 0.96, R * 1.02, R * 0.36, R * 0.82, -R * 0.20);
    ctx.bezierCurveTo(R * 0.70, -R * 0.56, R * 0.34, -R * 0.68, 0, -R * 0.58);
    ctx.closePath();
  };

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
  ctx.shadowBlur = 32 * s;
  ctx.shadowOffsetY = 14 * s;
  traceHeartContour();
  const bodyGrad = ctx.createRadialGradient(-R * 0.28, -R * 0.28, R * 0.1, 0, R * 0.1, R * 1.25);
  bodyGrad.addColorStop(0, '#c83b4f');
  bodyGrad.addColorStop(0.45, '#8c1d30');
  bodyGrad.addColorStop(0.82, '#510e1b');
  bodyGrad.addColorStop(1, '#2f0710');
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.restore();

  traceHeartContour();
  ctx.lineWidth = 2.6 * s;
  ctx.strokeStyle = 'rgba(255, 190, 200, 0.32)';
  ctx.stroke();

  if (!isCutaway) {
    // ---- EXTERIOR STAGE: Glossy myocardium + epicardial coronary arteries ----
    ctx.save();
    traceHeartContour();
    ctx.clip();

    const spec = ctx.createRadialGradient(-R * 0.24, -R * 0.16, R * 0.05, -R * 0.2, -R * 0.1, R * 0.65);
    spec.addColorStop(0, 'rgba(255, 224, 228, 0.34)');
    spec.addColorStop(0.5, 'rgba(255, 160, 175, 0.08)');
    spec.addColorStop(1, 'rgba(255, 160, 175, 0)');
    ctx.fillStyle = spec;
    ctx.fillRect(-R * 1.2, -R * 1.1, R * 2.4, R * 2.4);

    ctx.strokeStyle = 'rgba(60, 8, 18, 0.24)';
    ctx.lineWidth = 2.0 * s;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-R * 0.9, i * R * 0.22);
      ctx.quadraticCurveTo(0, i * R * 0.22 + R * 0.36, R * 0.95, i * R * 0.2 - R * 0.08);
      ctx.stroke();
    }

    const drawCoronary = (pts, color, w) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.bezierCurveTo(pts[1].x, pts[1].y, pts[2].x, pts[2].y, pts[3].x, pts[3].y);
      ctx.stroke();
    };
    drawCoronary(
      [{ x: R * 0.05, y: -R * 0.45 }, { x: -R * 0.05, y: -R * 0.05 }, { x: R * 0.12, y: R * 0.42 }, { x: R * 0.3, y: R * 0.92 }],
      '#f43f5e',
      4.2 * s,
    );
    drawCoronary(
      [{ x: R * 0.0, y: -R * 0.02 }, { x: -R * 0.22, y: R * 0.18 }, { x: -R * 0.42, y: R * 0.32 }, { x: -R * 0.62, y: R * 0.44 }],
      '#fb7185',
      2.4 * s,
    );
    drawCoronary(
      [{ x: R * 0.06, y: R * 0.16 }, { x: R * 0.32, y: R * 0.26 }, { x: R * 0.56, y: R * 0.36 }, { x: R * 0.72, y: R * 0.48 }],
      '#fb7185',
      2.4 * s,
    );
    drawCoronary(
      [{ x: -R * 0.02, y: -R * 0.42 }, { x: -R * 0.14, y: -R * 0.04 }, { x: R * 0.04, y: R * 0.42 }, { x: R * 0.21, y: R * 0.88 }],
      '#38bdf8',
      2.6 * s,
    );
    ctx.restore();
  } else {
    // ---- CUTAWAY STAGES: Interior chambers, thick LV wall & septum ----
    const drawChamber = (ptsFn, c1, c2, glowHex, activeAlpha = 1) => {
      ctx.save();
      ctx.globalAlpha = activeAlpha;
      ptsFn();
      const cg = ctx.createRadialGradient(-R * 0.05, 0, R * 0.04, 0, 0, R * 0.55);
      cg.addColorStop(0, c1);
      cg.addColorStop(1, c2);
      ctx.fillStyle = cg;
      ctx.fill();
      ctx.lineWidth = 2 * s;
      ctx.strokeStyle = hexToRgba(glowHex, 0.48);
      ctx.stroke();
      ctx.restore();
    };

    drawChamber(
      () => {
        ctx.beginPath();
        ctx.ellipse(-R * 0.44, -R * 0.24, R * 0.28, R * 0.25, -0.25, 0, Math.PI * 2);
      },
      '#1e4976',
      '#0b1d36',
      '#38bdf8',
      blueAlpha,
    );
    drawChamber(
      () => {
        ctx.beginPath();
        ctx.moveTo(-R * 0.56, R * 0.02);
        ctx.bezierCurveTo(-R * 0.68, R * 0.36, -R * 0.38, R * 0.72, R * 0.08, R * 0.82);
        ctx.bezierCurveTo(-R * 0.04, R * 0.42, -R * 0.08, R * 0.14, -R * 0.14, R * 0.02);
        ctx.closePath();
      },
      '#1a436e',
      '#09182e',
      '#38bdf8',
      blueAlpha,
    );
    drawChamber(
      () => {
        ctx.beginPath();
        ctx.ellipse(R * 0.42, -R * 0.26, R * 0.27, R * 0.24, 0.22, 0, Math.PI * 2);
      },
      '#991b34',
      '#3a0a16',
      '#f43f5e',
      redAlpha,
    );
    drawChamber(
      () => {
        ctx.beginPath();
        ctx.moveTo(R * 0.14, R * 0.02);
        ctx.bezierCurveTo(R * 0.12, R * 0.36, R * 0.16, R * 0.68, R * 0.28, R * 0.82);
        ctx.bezierCurveTo(R * 0.62, R * 0.64, R * 0.70, R * 0.28, R * 0.58, R * 0.02);
        ctx.closePath();
      },
      '#b91c34',
      '#420b18',
      '#f43f5e',
      redAlpha,
    );

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-R * 0.10, -R * 0.44);
    ctx.bezierCurveTo(-R * 0.08, -R * 0.08, -R * 0.04, R * 0.44, R * 0.18, R * 0.90);
    ctx.bezierCurveTo(R * 0.24, R * 0.90, R * 0.26, R * 0.84, R * 0.24, R * 0.76);
    ctx.bezierCurveTo(R * 0.10, R * 0.36, R * 0.08, -R * 0.04, R * 0.08, -R * 0.44);
    ctx.closePath();
    const sepGrad = ctx.createLinearGradient(-R * 0.1, 0, R * 0.24, 0);
    sepGrad.addColorStop(0, '#9d2b3f');
    sepGrad.addColorStop(0.5, '#d65c6f');
    sepGrad.addColorStop(1, '#7c1a2c');
    ctx.fillStyle = sepGrad;
    ctx.fill();
    if (stage === 'chambers') {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.8 * s;
      ctx.stroke();
    }
    ctx.restore();

    // ---- 4. FOUR ANIMATED HEART VALVES (crisp non-overlapping focus rings) ----
    const drawValve = (vx, vy, tilt, openAmt, color, highlight) => {
      ctx.save();
      ctx.translate(vx, vy);
      ctx.rotate(tilt);
      if (highlight) {
        const pulse = 1 + Math.sin(t * 7.2) * 0.14;
        ctx.fillStyle = hexToRgba('#fbbf24', 0.12);
        ctx.strokeStyle = hexToRgba('#fbbf24', 0.78);
        ctx.lineWidth = 2.1 * s;
        ctx.beginPath();
        ctx.arc(0, 0, R * 0.125 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      const spread = openAmt * 0.56;
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 3.4 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-R * 0.105, 0);
      ctx.lineTo(-R * 0.015, R * 0.10 * spread);
      ctx.moveTo(R * 0.105, 0);
      ctx.lineTo(R * 0.015, R * 0.10 * spread);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(-R * 0.105, 0, 2.9 * s, 0, Math.PI * 2);
      ctx.arc(R * 0.105, 0, 2.9 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const hlValves = stage === 'valves';
    drawValve(-R * 0.36, -R * 0.01, -0.18, avValveOpen, '#7dd3fc', hlValves); // Tricuspid
    drawValve(R * 0.36, -R * 0.02, 0.18, avValveOpen, '#fda4af', hlValves); // Mitral
    drawValve(-R * 0.15, -R * 0.32, -0.22, semiValveOpen, '#38bdf8', hlValves); // Pulmonary
    drawValve(R * 0.15, -R * 0.28, 0.22, semiValveOpen, '#fb7185', hlValves); // Aortic

    // ---- 5. FLOWING BLOOD CELLS ALONG TRUE ANATOMICAL PATHS ----
    if (showBlue) {
      const bluePaths = [
        [{ x: -R * 0.56, y: -R * 1.02 }, { x: -R * 0.56, y: -R * 0.72 }, { x: -R * 0.54, y: -R * 0.44 }, { x: -R * 0.44, y: -R * 0.24 }],
        [{ x: -R * 0.44, y: -R * 0.20 }, { x: -R * 0.36, y: R * 0.04 }, { x: -R * 0.42, y: R * 0.42 }, { x: -R * 0.14, y: R * 0.54 }],
        [{ x: -R * 0.14, y: R * 0.50 }, { x: -R * 0.20, y: R * 0.06 }, { x: -R * 0.15, y: -R * 0.36 }, { x: -R * 0.02, y: -R * 0.66 }],
        [{ x: -R * 0.04, y: -R * 0.66 }, { x: -R * 0.44, y: -R * 0.69 }, { x: -R * 0.72, y: -R * 0.67 }, { x: -R * 0.98, y: -R * 0.61 }],
        [{ x: R * 0.06, y: -R * 0.66 }, { x: R * 0.44, y: -R * 0.70 }, { x: R * 0.76, y: -R * 0.68 }, { x: R * 0.98, y: -R * 0.62 }],
      ];
      drawFlowCells(ctx, bluePaths, t, stage === 'pulmonary_flow' ? 0.52 : 0.42, '#7dd3fc', '#0284c7', 5.0 * s, 4, blueAlpha);
    }

    if (showRed) {
      const redPaths = [
        [{ x: R * 1.02, y: -R * 0.34 }, { x: R * 0.85, y: -R * 0.34 }, { x: R * 0.64, y: -R * 0.30 }, { x: R * 0.44, y: -R * 0.26 }],
        [{ x: R * 0.42, y: -R * 0.22 }, { x: R * 0.36, y: R * 0.06 }, { x: R * 0.46, y: R * 0.44 }, { x: R * 0.32, y: R * 0.58 }],
        [{ x: R * 0.30, y: R * 0.52 }, { x: R * 0.22, y: R * 0.02 }, { x: R * 0.08, y: -R * 0.42 }, { x: R * 0.06, y: -R * 0.82 }],
        [{ x: R * 0.06, y: -R * 0.82 }, { x: R * 0.14, y: -R * 1.08 }, { x: R * 0.36, y: -R * 1.02 }, { x: R * 0.42, y: -R * 0.58 }],
      ];
      drawFlowCells(ctx, redPaths, t + 0.18, stage === 'systemic_flow' ? 0.58 : 0.44, '#fda4af', '#e11d48', 5.2 * s, 4, redAlpha);
    }
  }

  ctx.restore();

  // ---- 6. COLLISION-FREE, NON-CROSSING ELBOW LEADER-LINE CALLOUTS ----
  const calloutSets = {
    exterior: [
      { ax: -R * 0.56, ay: -R * 0.90, side: 'left', color: '#38bdf8', title: 'Superior Vena Cava', sub: 'CO₂ blood returns' },
      { ax: R * 0.22, ay: -R * 0.94, side: 'right', color: '#f43f5e', title: 'Aortic Arch', sub: 'Main outflow to body' },
      { ax: R * 0.18, ay: R * 0.26, side: 'right', color: '#fb7185', title: 'Coronary Artery', sub: 'Feeds heart muscle' },
      { ax: R * 0.32, ay: R * 0.92, side: 'left', color: '#f87171', title: 'Apex', sub: 'Thick left tip' },
    ],
    chambers: [
      { ax: -R * 0.48, ay: -R * 0.26, side: 'left', color: '#38bdf8', title: 'Right Atrium', sub: 'Receives venous blood' },
      { ax: -R * 0.32, ay: R * 0.40, side: 'left', color: '#0ea5e9', title: 'Right Ventricle', sub: 'Pumps to lungs' },
      { ax: R * 0.46, ay: -R * 0.28, side: 'right', color: '#fb7185', title: 'Left Atrium', sub: 'Receives O₂ blood' },
      { ax: R * 0.08, ay: R * 0.54, side: 'right', color: '#fbbf24', title: 'Septum Wall', sub: 'Prevents mixing' },
    ],
    pulmonary_flow: [
      { ax: -R * 0.56, ay: -R * 0.92, side: 'left', color: '#38bdf8', title: 'Vena Cava', sub: 'Low-O₂ entry' },
      { ax: -R * 0.44, ay: -R * 0.20, side: 'left', color: '#7dd3fc', title: 'Right Atrium', sub: 'Fills first' },
      { ax: -R * 0.28, ay: R * 0.44, side: 'left', color: '#0284c7', title: 'Right Ventricle', sub: 'Pushes upward' },
      { ax: R * 0.72, ay: -R * 0.68, side: 'right', color: '#38bdf8', title: 'Pulmonary Artery', sub: 'Sends blood to lungs' },
    ],
    valves: [
      { ax: -R * 0.16, ay: -R * 0.32, side: 'left', color: '#38bdf8', title: 'Pulmonary Valve', sub: 'Semilunar exit' },
      { ax: -R * 0.36, ay: -R * 0.01, side: 'left', color: '#7dd3fc', title: 'Tricuspid Valve', sub: 'Right AV gate' },
      { ax: R * 0.16, ay: -R * 0.28, side: 'right', color: '#fbbf24', title: 'Aortic Valve', sub: 'Creates lub-dub snap' },
      { ax: R * 0.36, ay: -R * 0.02, side: 'right', color: '#fda4af', title: 'Mitral Valve', sub: 'Left AV gate' },
    ],
    systemic_flow: [
      { ax: -R * 0.08, ay: -R * 1.16, side: 'left', color: '#fb7185', title: 'Systemic Branches', sub: 'Head & upper body' },
      { ax: R * 0.26, ay: -R * 0.94, side: 'right', color: '#ef4444', title: 'Aortic Arch', sub: 'High-pressure surge' },
      { ax: R * 0.86, ay: -R * 0.32, side: 'right', color: '#fda4af', title: 'Pulmonary Veins', sub: 'Fresh O₂ from lungs' },
      { ax: R * 0.44, ay: R * 0.44, side: 'right', color: '#f43f5e', title: 'Left Ventricle', sub: 'Thickest power wall' },
    ],
    recap: [
      { ax: -R * 0.56, ay: -R * 0.92, side: 'left', color: '#7dd3fc', title: 'Vena Cava Return', sub: 'Cycle repeats 100k×/day' },
      { ax: -R * 0.44, ay: R * 0.26, side: 'left', color: '#38bdf8', title: 'Right Loop (CO₂)', sub: 'Heart → Lungs' },
      { ax: R * 0.24, ay: -R * 0.94, side: 'right', color: '#10b981', title: 'Aorta Outflow', sub: 'Oxygenated supply' },
      { ax: R * 0.44, ay: R * 0.26, side: 'right', color: '#f43f5e', title: 'Left Loop (O₂)', sub: 'Heart → Whole Body' },
    ],
  };

  const callouts = calloutSets[stage] || calloutSets.recap;
  const colOffset = isPortrait ? R * 1.18 : R * 1.56;
  const badgeW = Math.min(isPortrait ? 168 * s : 214 * s, aw * 0.3);
  const badgeH = 48 * s;

  const drawCol = (side) => {
    const items = callouts
      .filter((c) => c.side === side)
      .sort((a, b) => a.ay - b.ay);
    const minY = -R * 0.95;
    const maxY = R * 0.82;
    const minGap = badgeH + 22 * s;
    const ys = items.map((c) => Math.max(minY, Math.min(maxY, c.ay)));
    for (let i = 1; i < ys.length; i++) {
      if (ys[i] - ys[i - 1] < minGap) ys[i] = ys[i - 1] + minGap;
    }

    items.forEach((c, idx) => {
      const reveal = easeOutCubic(clamp01((p - 0.08 - idx * 0.09) * 3.0));
      if (reveal <= 0.02) return;
      const sx = hx + c.ax;
      const sy = hy + c.ay;
      const ly = hy + ys[idx];
      const bx = side === 'right' ? hx + colOffset : hx - colOffset - badgeW;
      const by = ly - badgeH / 2;
      const elbowX = side === 'right' ? bx - 22 * s : bx + badgeW + 22 * s;
      const lineEndX = side === 'right' ? bx : bx + badgeW;

      ctx.save();
      ctx.globalAlpha = reveal;

      ctx.fillStyle = hexToRgba(c.color, 0.28);
      ctx.beginPath();
      ctx.arc(sx, sy, 8.5 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c.color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.arc(sx, sy, 4.0 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = hexToRgba(c.color, 0.8);
      ctx.lineWidth = 1.7 * s;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(elbowX, ly);
      ctx.lineTo(lineEndX, ly);
      ctx.stroke();

      drawRoundedRect(ctx, bx, by, badgeW, badgeH, 9 * s);
      ctx.fillStyle = 'rgba(7, 11, 22, 0.90)';
      ctx.fill();
      ctx.strokeStyle = hexToRgba(c.color, 0.55);
      ctx.lineWidth = 1.4 * s;
      ctx.stroke();

      ctx.fillStyle = c.color;
      ctx.fillRect(side === 'right' ? bx : bx + badgeW - 4 * s, by + 6 * s, 4 * s, badgeH - 12 * s);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#f8fafc';
      ctx.font = `700 ${Math.round(14 * s)}px ${FONT_SANS}`;
      ctx.fillText(c.title, bx + 12 * s, by + 9 * s);
      ctx.fillStyle = 'rgba(203, 213, 225, 0.82)';
      ctx.font = `500 ${Math.round(11 * s)}px ${FONT_SANS}`;
      ctx.fillText(c.sub, bx + 12 * s, by + 28 * s);
      ctx.restore();
    });
  };

  if (!isPortrait || aw > 480) {
    drawCol('left');
    drawCol('right');
  }
}

function drawSaasUiShowcase(ctx, area, scene, theme, p, t, s) {
  const { cx, cy, aw, ah } = area;
  const enter = easeOutBack(clamp01(p / 0.22));
  const winW = Math.min(aw * 0.88, 760 * s);
  const winH = Math.min(ah * 0.84, 340 * s);
  const floatY = Math.sin(t * 1.4) * 5 * s;
  const tiltX = (0.5 - p) * 0.025;

  ctx.save();
  ctx.translate(cx, cy + 12 * s + floatY);
  ctx.transform(1, tiltX * 0.12, 0, 1, 0, 0);
  ctx.scale(0.92 + 0.08 * enter, 0.92 + 0.08 * enter);
  ctx.globalAlpha = clamp01(p / 0.12);

  // Soft volumetric glow behind the app frame
  const halo = ctx.createRadialGradient(0, 0, winW * 0.1, 0, 0, winW * 0.72);
  halo.addColorStop(0, hexToRgba(scene.accentColor, 0.34));
  halo.addColorStop(0.5, hexToRgba(theme.secondary || '#a855f7', 0.14));
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(-winW * 0.8, -winH * 0.9, winW * 1.6, winH * 1.8);

  const wx = -winW / 2;
  const wy = -winH / 2;

  // Outer glass browser window
  drawRoundedRect(ctx, wx, wy, winW, winH, 16 * s);
  ctx.fillStyle = 'rgba(7, 11, 24, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1.6 * s;
  ctx.stroke();

  // Top chrome bar
  const barH = 38 * s;
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  ctx.fillRect(wx + 2, wy + 2, winW - 4, barH);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.moveTo(wx, wy + barH);
  ctx.lineTo(wx + winW, wy + barH);
  ctx.stroke();

  // Window traffic dots
  ['#fb7185', '#fbbf24', '#34d399'].forEach((dot, i) => {
    ctx.fillStyle = dot;
    ctx.beginPath();
    ctx.arc(wx + (20 + i * 16) * s, wy + barH / 2, 4.5 * s, 0, Math.PI * 2);
    ctx.fill();
  });

  // Search / URL pill
  drawRoundedRect(ctx, -winW * 0.18, wy + 9 * s, winW * 0.36, 20 * s, 6 * s);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fill();
  ctx.font = `600 ${Math.round(10.5 * s)}px ${FONT_MONO}`;
  ctx.fillStyle = 'rgba(226,232,240,0.68)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('workspace.app / live-studio', 0, wy + barH / 2);

  // Left sidebar
  const sideW = winW * 0.22;
  const bodyY = wy + barH;
  const bodyH = winH - barH;
  ctx.fillStyle = 'rgba(255,255,255,0.02)';
  ctx.fillRect(wx + 1, bodyY, sideW, bodyH - 1);
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.beginPath();
  ctx.moveTo(wx + sideW, bodyY);
  ctx.lineTo(wx + sideW, wy + winH);
  ctx.stroke();

  const navItems = scene.labels && scene.labels.length >= 3
    ? scene.labels.slice(0, 4)
    : ['Overview', 'Workflows', 'Analytics', 'Launch'];
  navItems.forEach((label, i) => {
    const ny = bodyY + (22 + i * 38) * s;
    const active = i === Math.min(navItems.length - 1, Math.floor(p * navItems.length));
    if (active) {
      drawRoundedRect(ctx, wx + 10 * s, ny - 10 * s, sideW - 20 * s, 26 * s, 7 * s);
      ctx.fillStyle = hexToRgba(scene.accentColor, 0.22);
      ctx.fill();
      ctx.strokeStyle = hexToRgba(scene.accentColor, 0.55);
      ctx.lineWidth = 1.2 * s;
      ctx.stroke();
    }
    ctx.font = `600 ${Math.round(11 * s)}px ${FONT_SANS}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = active ? '#ffffff' : 'rgba(203,213,225,0.62)';
    ctx.fillText(String(label).slice(0, 14), wx + 22 * s, ny + 3 * s);
  });

  // Main workspace area inside glass frame
  const mx = wx + sideW + 22 * s;
  const mw = winW - sideW - 44 * s;
  const my = bodyY + 20 * s;

  // Command bar typing out
  drawRoundedRect(ctx, mx, my, mw, 44 * s, 10 * s);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fill();
  ctx.strokeStyle = hexToRgba(scene.accentColor, 0.55);
  ctx.lineWidth = 1.3 * s;
  ctx.stroke();

  const rawCmd = String(scene.keyPoint || scene.headline || 'Automate workflow & ship faster in seconds').trim();
  const fullCmd = rawCmd.length <= 54 ? rawCmd : rawCmd.slice(0, 54).replace(/\s+\S*$/, '') + '…';
  const typedLen = Math.max(4, Math.floor(fullCmd.length * easeOutCubic(clamp01(p / 0.55))));
  const cursorBlink = Math.sin(t * 9) > 0 ? '|' : '';
  ctx.font = `600 ${Math.round(13 * s)}px ${FONT_SANS}`;
  ctx.fillStyle = '#e2e8f0';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(fullCmd.slice(0, typedLen) + cursorBlink, mx + 14 * s, my + 22 * s, mw - 122 * s);

  // Action button inside command bar
  const btnW = 92 * s;
  const btnX = mx + mw - btnW - 7 * s;
  const btnY = my + 7 * s;
  const clicked = p > 0.58 && p < 0.7;
  drawRoundedRect(ctx, btnX, btnY, btnW, 30 * s, 7 * s);
  ctx.fillStyle = clicked ? '#22d3ee' : scene.accentColor;
  ctx.fill();
  ctx.font = `700 ${Math.round(11.5 * s)}px ${FONT_SANS}`;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(clicked ? 'Running…' : 'Generate', btnX + btnW / 2, btnY + 15 * s);

  // 3 output cards popping up inside app frame
  const cardGap = 12 * s;
  const cardW = (mw - cardGap * 2) / 3;
  const cardY = my + 62 * s;
  const cardH = Math.max(92 * s, bodyH - 134 * s);
  const cardTitles = ['Smart Plan', 'Motion Rig', 'Live Export'];
  const cardStats = ['0.4s', '60 fps', '1080p MP4'];

  for (let i = 0; i < 3; i++) {
    const ce = easeOutBack(clamp01((p - 0.16 - i * 0.12) / 0.25));
    if (ce <= 0.01) continue;
    const cxCard = mx + i * (cardW + cardGap);
    ctx.save();
    ctx.translate(cxCard + cardW / 2, cardY + cardH / 2);
    ctx.scale(0.9 + 0.1 * ce, 0.9 + 0.1 * ce);
    ctx.globalAlpha = clamp01(ce);

    drawRoundedRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 10 * s);
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.fill();
    ctx.strokeStyle = i === 1 ? hexToRgba(theme.secondary || '#a855f7', 0.48) : 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 1.2 * s;
    ctx.stroke();

    // Mini status dot + title
    ctx.fillStyle = i === 0 ? '#38bdf8' : i === 1 ? '#a855f7' : '#34d399';
    ctx.beginPath();
    ctx.arc(-cardW / 2 + 16 * s, -cardH / 2 + 20 * s, 4 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `700 ${Math.round(11.5 * s)}px ${FONT_SANS}`;
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.fillText(cardTitles[i], -cardW / 2 + 27 * s, -cardH / 2 + 20 * s);

    // Big stat value
    ctx.font = `800 ${Math.round(22 * s)}px ${FONT_SANS}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(cardStats[i], -cardW / 2 + 14 * s, -cardH / 2 + 52 * s);

    // Animated progress bar
    const pbW = cardW - 28 * s;
    const pbFill = easeOutCubic(clamp01((p - 0.28 - i * 0.1) / 0.42));
    drawRoundedRect(ctx, -cardW / 2 + 14 * s, cardH / 2 - 24 * s, pbW, 6 * s, 3 * s);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fill();
    drawRoundedRect(ctx, -cardW / 2 + 14 * s, cardH / 2 - 24 * s, pbW * pbFill, 6 * s, 3 * s);
    ctx.fillStyle = i === 0 ? '#38bdf8' : i === 1 ? '#a855f7' : '#34d399';
    ctx.fill();

    ctx.restore();
  }

  // Diagonal glass sheen sweep
  const sheenX = -winW * 0.9 + ((p * 1.45) % 1.4) * winW * 1.4;
  ctx.save();
  drawRoundedRect(ctx, wx, wy, winW, winH, 16 * s);
  ctx.clip();
  const sg = ctx.createLinearGradient(sheenX, wy, sheenX + 120 * s, wy + winH);
  sg.addColorStop(0, 'rgba(255,255,255,0)');
  sg.addColorStop(0.5, 'rgba(255,255,255,0.065)');
  sg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sg;
  ctx.fillRect(sheenX - 60 * s, wy, 220 * s, winH);
  ctx.restore();

  // Animated pointer cursor sweeping toward "Generate" button & clicking
  const curP = easeInOutQuad(clamp01((p - 0.25) / 0.32));
  const curX = mx + 24 * s + curP * (btnX + btnW / 2 - mx - 24 * s);
  const curY = cardY + 55 * s + curP * (btnY + 15 * s - cardY - 55 * s);
  if (p > 0.56 && p < 0.78) {
    const rip = clamp01((p - 0.56) / 0.22);
    ctx.strokeStyle = hexToRgba('#22d3ee', 1 - rip);
    ctx.lineWidth = 2.4 * s;
    ctx.beginPath();
    ctx.arc(btnX + btnW / 2, btnY + 15 * s, (10 + rip * 36) * s, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(curX, curY);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.6 * s;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 18 * s);
  ctx.lineTo(5 * s, 13 * s);
  ctx.lineTo(12 * s, 15 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Floating toast notification after click
  if (p > 0.66) {
    const te = easeOutBack(clamp01((p - 0.66) / 0.16));
    const tw = 220 * s;
    const th = 38 * s;
    const tx = wx + winW - tw - 18 * s;
    const ty = wy + winH - th - 10 * s + (1 - te) * 18 * s;
    ctx.save();
    ctx.globalAlpha = clamp01(te);
    drawRoundedRect(ctx, tx, ty, tw, th, 10 * s);
    ctx.fillStyle = 'rgba(6, 46, 36, 0.95)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.78)';
    ctx.lineWidth = 1.3 * s;
    ctx.stroke();
    ctx.fillStyle = '#d1fae5';
    ctx.font = `700 ${Math.round(11.5 * s)}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✓ Ready to publish in HD', tx + tw / 2, ty + th / 2);
    ctx.restore();
  }

  ctx.restore();
}

function drawSaasFeatureBento(ctx, area, scene, theme, p, t, s) {
  const { cx, cy, aw, ah } = area;
  const gridW = Math.min(aw * 0.88, 780 * s);
  const gridH = Math.min(ah * 0.80, 320 * s);
  const gap = 14 * s;
  const cols = 3;
  const cw = (gridW - gap * (cols - 1)) / cols;
  const ch = (gridH - gap) / 2;
  const ox = cx - gridW / 2;
  const oy = cy - gridH / 2 + 12 * s;

  const titles = (scene.labels && scene.labels.length >= 4
    ? scene.labels
    : ['AI Scriptwriter', 'Motion Rigs', 'Smart Transitions', 'Cloud Sync']
  ).slice(0, 4);

  const cards = [
    { x: ox, y: oy, w: cw * 2 + gap, h: ch, title: titles[0] || 'AI Script Engine', sub: 'Hook → Proof → Payoff narrative beats', color: scene.accentColor, badge: 'CORE' },
    { x: ox + (cw + gap) * 2, y: oy, w: cw, h: ch, title: titles[1] || 'Pro Transitions', sub: '8 cinema cuts & flares', color: theme.secondary || '#a855f7', badge: 'FX' },
    { x: ox, y: oy + ch + gap, w: cw, h: ch, title: titles[2] || 'Brand Motion', sub: 'Spring-eased UI cards', color: theme.highlight || '#22d3ee', badge: 'UI' },
    { x: ox + cw + gap, y: oy + ch + gap, w: cw * 2 + gap, h: ch, title: titles[3] || 'Verified Export', sub: 'H.264 / AAC mastered with synced voiceover & captions', color: '#10b981', badge: 'HD' },
  ];

  const activeIdx = Math.floor((p * 3.99)) % cards.length;

  cards.forEach((c, idx) => {
    const ce = easeOutBack(clamp01((p - idx * 0.1) / 0.24));
    if (ce <= 0.01) return;
    const isActive = idx === activeIdx;

    ctx.save();
    ctx.translate(c.x + c.w / 2, c.y + c.h / 2);
    ctx.scale(0.92 + 0.08 * ce + (isActive ? 0.018 : 0), 0.92 + 0.08 * ce + (isActive ? 0.018 : 0));
    ctx.globalAlpha = clamp01(ce);

    drawRoundedRect(ctx, -c.w / 2, -c.h / 2, c.w, c.h, 14 * s);
    ctx.fillStyle = isActive ? 'rgba(15, 23, 42, 0.92)' : 'rgba(9, 13, 26, 0.80)';
    ctx.fill();
    ctx.strokeStyle = isActive ? hexToRgba(c.color, 0.78) : 'rgba(255,255,255,0.12)';
    ctx.lineWidth = (isActive ? 2.0 : 1.2) * s;
    ctx.stroke();

    if (isActive) {
      const glow = ctx.createRadialGradient(0, -c.h * 0.2, 8, 0, 0, c.w * 0.65);
      glow.addColorStop(0, hexToRgba(c.color, 0.22));
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
    }

    // Pill badge
    drawRoundedRect(ctx, -c.w / 2 + 16 * s, -c.h / 2 + 16 * s, 48 * s, 20 * s, 6 * s);
    ctx.fillStyle = hexToRgba(c.color, 0.2);
    ctx.fill();
    ctx.font = `700 ${Math.round(9.5 * s)}px ${FONT_MONO}`;
    ctx.fillStyle = c.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.badge, -c.w / 2 + 40 * s, -c.h / 2 + 26 * s);

    // Title & subtitle
    ctx.textAlign = 'left';
    ctx.font = `800 ${Math.round(17 * s)}px ${FONT_SANS}`;
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(String(c.title).slice(0, 26), -c.w / 2 + 16 * s, -c.h / 2 + 58 * s);
    ctx.font = `500 ${Math.round(12 * s)}px ${FONT_SANS}`;
    ctx.fillStyle = 'rgba(203,213,225,0.78)';
    wrapLines(ctx, c.sub, c.w - 32 * s, 2).forEach((ln, li) => {
      ctx.fillText(ln, -c.w / 2 + 16 * s, -c.h / 2 + (82 + li * 16) * s);
    });

    // Animated waveform/pulse bar on wide cards
    if (c.w > cw * 1.5) {
      const bars = 18;
      const bw = 5 * s;
      const startBx = c.w / 2 - bars * (bw + 4 * s) - 16 * s;
      for (let b = 0; b < bars; b++) {
        const bh = (8 + 20 * (0.5 + 0.5 * Math.sin(t * 4.5 + b * 0.55 + idx))) * s;
        ctx.fillStyle = hexToRgba(c.color, 0.35 + (b / bars) * 0.55);
        drawRoundedRect(ctx, startBx + b * (bw + 4 * s), c.h / 2 - 18 * s - bh, bw, bh, 2 * s);
        ctx.fill();
      }
    }

    ctx.restore();
  });
}

function drawSaasMetricsDashboard(ctx, area, scene, theme, p, t, s) {
  const { cx, cy, aw, ah } = area;
  const dw = Math.min(aw * 0.88, 760 * s);
  const dh = Math.min(ah * 0.82, 320 * s);
  const ox = cx - dw / 2;
  const oy = cy - dh / 2 + 12 * s;
  const grow = easeOutCubic(clamp01(p / 0.72));

  // Top 3 KPI tiles
  const kpiGap = 14 * s;
  const kpiW = (dw - kpiGap * 2) / 3;
  const kpiH = 88 * s;
  const kpis = [
    { label: 'Production Speed', val: `${Math.max(1, Math.round(grow * 10))}× Faster`, delta: '+90% time saved', color: '#38bdf8' },
    { label: 'Viewer Retention', val: `${Math.round(grow * 94)}%`, delta: 'Hook-led pacing', color: '#a855f7' },
    { label: 'Export Fidelity', val: `${Math.round(grow * 60)} FPS`, delta: 'Studio H.264', color: '#34d399' },
  ];

  kpis.forEach((k, i) => {
    const ke = easeOutBack(clamp01((p - i * 0.08) / 0.2));
    const kx = ox + i * (kpiW + kpiGap);
    ctx.save();
    ctx.globalAlpha = clamp01(ke);
    drawRoundedRect(ctx, kx, oy + (1 - ke) * 16 * s, kpiW, kpiH, 13 * s);
    ctx.fillStyle = 'rgba(8, 12, 24, 0.88)';
    ctx.fill();
    ctx.strokeStyle = hexToRgba(k.color, 0.45);
    ctx.lineWidth = 1.4 * s;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `600 ${Math.round(11 * s)}px ${FONT_SANS}`;
    ctx.fillStyle = 'rgba(203,213,225,0.72)';
    ctx.fillText(k.label, kx + 16 * s, oy + 14 * s);
    ctx.font = `800 ${Math.round(25 * s)}px ${FONT_SANS}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(k.val, kx + 16 * s, oy + 32 * s);
    ctx.font = `700 ${Math.round(10.5 * s)}px ${FONT_MONO}`;
    ctx.fillStyle = k.color;
    ctx.fillText(k.delta, kx + 16 * s, oy + 64 * s);
    ctx.restore();
  });

  // Main growth area chart card
  const cyCard = oy + kpiH + 14 * s;
  const chCard = dh - kpiH - 14 * s;
  drawRoundedRect(ctx, ox, cyCard, dw, chCard, 14 * s);
  ctx.fillStyle = 'rgba(8, 12, 24, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.4 * s;
  ctx.stroke();

  const pad = 26 * s;
  const gx = ox + pad;
  const gy = cyCard + 28 * s;
  const gw = dw - pad * 2;
  const gh = chCard - 48 * s;

  // Horizontal dashed gridlines
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1 * s;
  for (let i = 0; i <= 3; i++) {
    const ly = gy + (gh / 3) * i;
    ctx.beginPath();
    ctx.moveTo(gx, ly);
    ctx.lineTo(gx + gw, ly);
    ctx.stroke();
  }

  const pts = [0.08, 0.16, 0.19, 0.34, 0.39, 0.58, 0.65, 0.84, 0.96];
  const drawCount = Math.max(2, Math.round(pts.length * grow));
  const coords = pts.slice(0, drawCount).map((val, idx) => ({
    x: gx + (idx / (pts.length - 1)) * gw,
    y: gy + gh - val * gh,
  }));

  // Gradient fill beneath curve
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(coords[0].x, gy + gh);
  coords.forEach((pt, idx) => {
    if (idx === 0) ctx.lineTo(pt.x, pt.y);
    else {
      const prev = coords[idx - 1];
      const mx = (prev.x + pt.x) / 2;
      ctx.bezierCurveTo(mx, prev.y, mx, pt.y, pt.x, pt.y);
    }
  });
  ctx.lineTo(coords[coords.length - 1].x, gy + gh);
  ctx.closePath();
  const fg = ctx.createLinearGradient(0, gy, 0, gy + gh);
  fg.addColorStop(0, hexToRgba(scene.accentColor, 0.42));
  fg.addColorStop(1, hexToRgba(theme.secondary || '#a855f7', 0.02));
  ctx.fillStyle = fg;
  ctx.fill();

  // Stroke line
  ctx.beginPath();
  coords.forEach((pt, idx) => {
    if (idx === 0) ctx.moveTo(pt.x, pt.y);
    else {
      const prev = coords[idx - 1];
      const mx = (prev.x + pt.x) / 2;
      ctx.bezierCurveTo(mx, prev.y, mx, pt.y, pt.x, pt.y);
    }
  });
  ctx.strokeStyle = scene.accentColor;
  ctx.lineWidth = 3.2 * s;
  ctx.stroke();

  // Glowing live endpoint dot
  const last = coords[coords.length - 1];
  const pulseR = (8 + Math.sin(t * 7) * 2.5) * s;
  ctx.fillStyle = hexToRgba(scene.accentColor, 0.35);
  ctx.beginPath();
  ctx.arc(last.x, last.y, pulseR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(last.x, last.y, 4.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSaasPricingCta(ctx, area, scene, theme, p, t, s) {
  const { cx, cy } = area;
  const cw = Math.min(area.aw * 0.72, 520 * s);
  const ch = Math.min(area.ah * 0.80, 290 * s);
  const enter = easeOutBack(clamp01(p / 0.25));

  ctx.save();
  ctx.translate(cx, cy + 10 * s);
  ctx.scale(0.9 + 0.1 * enter, 0.9 + 0.1 * enter);

  // Outer radiant ring glow
  const glow = ctx.createRadialGradient(0, 0, cw * 0.15, 0, 0, cw * 0.8);
  glow.addColorStop(0, hexToRgba(scene.accentColor, 0.38));
  glow.addColorStop(0.55, hexToRgba(theme.secondary || '#a855f7', 0.16));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-cw, -ch, cw * 2, ch * 2);

  drawRoundedRect(ctx, -cw / 2, -ch / 2, cw, ch, 20 * s);
  ctx.fillStyle = 'rgba(7, 11, 24, 0.94)';
  ctx.fill();
  ctx.strokeStyle = hexToRgba(scene.accentColor, 0.72);
  ctx.lineWidth = 2.0 * s;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(12 * s)}px ${FONT_MONO}`;
  ctx.fillStyle = scene.accentColor;
  ctx.fillText('START CREATING TODAY', 0, -ch / 2 + 34 * s);

  ctx.font = `800 ${Math.round(30 * s)}px ${FONT_SANS}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(scene.headline || 'Ship Better Videos').slice(0, 26), 0, -ch / 2 + 76 * s);

  const perks = ['AI Director Script & Pacing', 'Pro Cinema Transitions', 'HD MP4 + Synced Voiceover'];
  perks.forEach((pk, i) => {
    const pe = easeOutCubic(clamp01((p - 0.18 - i * 0.1) / 0.2));
    ctx.globalAlpha = pe;
    ctx.font = `600 ${Math.round(13.5 * s)}px ${FONT_SANS}`;
    ctx.fillStyle = '#d1fae5';
    ctx.fillText(`✓  ${pk}`, 0, -ch / 2 + (120 + i * 28) * s + (1 - pe) * 8 * s);
  });

  ctx.globalAlpha = 1;
  const bw = 220 * s;
  const bh = 44 * s;
  const pulse = 1 + Math.sin(t * 4.5) * 0.025;
  ctx.save();
  ctx.translate(0, ch / 2 - 44 * s);
  ctx.scale(pulse, pulse);
  drawRoundedRect(ctx, -bw / 2, -bh / 2, bw, bh, 12 * s);
  const bg = ctx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
  bg.addColorStop(0, scene.accentColor);
  bg.addColorStop(1, theme.secondary || '#a855f7');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.font = `800 ${Math.round(14 * s)}px ${FONT_SANS}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('Try It Free  →', 0, 1);
  ctx.restore();

  ctx.restore();
}

function drawCinemaHeroStage(ctx, area, scene, theme, p, t, s) {
  const { cx, cy, aw, ah } = area;
  const R = Math.min(aw * 0.28, ah * 0.44);

  ctx.save();
  ctx.translate(cx, cy + 8 * s);

  // Volumetric diagonal cinema light shafts
  for (let i = 0; i < 3; i++) {
    const ang = -0.35 + i * 0.35 + Math.sin(t * 0.55 + i) * 0.08;
    ctx.save();
    ctx.rotate(ang);
    const beam = ctx.createLinearGradient(0, -ah, 0, ah);
    beam.addColorStop(0, 'rgba(0,0,0,0)');
    beam.addColorStop(0.5, hexToRgba(i === 1 ? scene.accentColor : theme.secondary || '#8b5cf6', 0.14));
    beam.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = beam;
    ctx.fillRect(-38 * s, -ah, 76 * s, ah * 2);
    ctx.restore();
  }

  // Soft depth bokeh orbs
  for (let i = 0; i < 12; i++) {
    const seed = i * 2.13;
    const bx = Math.cos(seed + t * 0.25) * aw * 0.38;
    const by = Math.sin(seed * 1.4 + t * 0.2) * ah * 0.34;
    const br = (14 + (i % 4) * 14) * s;
    const bg = ctx.createRadialGradient(bx, by, 1, bx, by, br);
    bg.addColorStop(0, hexToRgba(i % 2 === 0 ? scene.accentColor : theme.highlight || '#fbbf24', 0.26));
    bg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sculpted glowing cinema portal rings
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.rotate(t * (0.28 + i * 0.14) * (i % 2 === 0 ? 1 : -1));
    ctx.strokeStyle = hexToRgba(i === 0 ? scene.accentColor : i === 1 ? theme.secondary || '#8b5cf6' : theme.highlight || '#fbbf24', 0.72 - i * 0.16);
    ctx.lineWidth = (3.4 - i * 0.8) * s;
    ctx.beginPath();
    ctx.ellipse(0, 0, R * (0.98 - i * 0.18), R * (0.48 + i * 0.16), 0, 0, Math.PI * 1.65);
    ctx.stroke();
    ctx.restore();
  }

  // Glowing core eclipse sphere
  const coreG = ctx.createRadialGradient(-R * 0.12, -R * 0.12, R * 0.08, 0, 0, R * 0.56);
  coreG.addColorStop(0, '#ffffff');
  coreG.addColorStop(0.28, hexToRgba(scene.accentColor, 0.9));
  coreG.addColorStop(0.75, '#090b16');
  coreG.addColorStop(1, '#020308');
  ctx.fillStyle = coreG;
  ctx.beginPath();
  ctx.arc(0, 0, R * 0.52, 0, Math.PI * 2);
  ctx.fill();

  // Horizontal anamorphic lens flare streak
  const flareW = aw * (0.72 + Math.sin(t * 2.2) * 0.08);
  const fg = ctx.createLinearGradient(-flareW / 2, 0, flareW / 2, 0);
  fg.addColorStop(0, 'rgba(255,255,255,0)');
  fg.addColorStop(0.45, hexToRgba(scene.accentColor, 0.5));
  fg.addColorStop(0.5, 'rgba(255,255,255,0.92)');
  fg.addColorStop(0.55, hexToRgba('#22d3ee', 0.5));
  fg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = fg;
  ctx.fillRect(-flareW / 2, -2.2 * s, flareW, 4.4 * s);

  // Subtle center caption card / key phrase
  if (scene.keyPoint) {
    const ke = easeOutCubic(clamp01((p - 0.18) / 0.25));
    ctx.globalAlpha = ke;
    ctx.font = `700 ${Math.round(13.5 * s)}px ${FONT_MONO}`;
    ctx.fillStyle = '#e2e8f0';
    ctx.textAlign = 'center';
    const rawCaption = String(scene.keyPoint).trim();
    const caption = rawCaption.length <= 72 ? rawCaption : rawCaption.slice(0, 72).replace(/\s+\S*$/, '') + '…';
    ctx.fillText(caption, 0, R * 0.92, aw * 0.86);
  }

  ctx.restore();
}

function drawSceneVisual(ctx, area, scene, theme, sceneProgress, globalTime, scale) {
  switch (scene.template) {
    case 'saas_ui_showcase':
      drawSaasUiShowcase(ctx, area, scene, theme, sceneProgress, globalTime, scale);
      break;
    case 'saas_feature_bento':
      drawSaasFeatureBento(ctx, area, scene, theme, sceneProgress, globalTime, scale);
      break;
    case 'saas_metrics_dashboard':
      drawSaasMetricsDashboard(ctx, area, scene, theme, sceneProgress, globalTime, scale);
      break;
    case 'saas_pricing_cta':
      drawSaasPricingCta(ctx, area, scene, theme, sceneProgress, globalTime, scale);
      break;
    case 'cinema_hero_stage':
      drawCinemaHeroStage(ctx, area, scene, theme, sceneProgress, globalTime, scale);
      break;
    case 'heart_anatomy':
      drawHeartAnatomy(ctx, area, scene, theme, sceneProgress, globalTime, scale);
      break;
    case 'equation_transform':
      drawEquationTransform(ctx, area, scene, theme, sceneProgress, globalTime, scale);
      break;
    case 'function_graph':
      drawFunctionGraph(ctx, area, scene, theme, sceneProgress, globalTime, scale);
      break;
    case 'geometry_proof':
      drawGeometryProof(ctx, area, scene, theme, sceneProgress, globalTime, scale);
      break;
    case 'molecule_orbit':
      drawMoleculeOrbit(ctx, area, scene, theme, sceneProgress, globalTime, scale);
      break;
    case 'bio_process':
      drawBioProcess(ctx, area, scene, theme, sceneProgress, globalTime, scale);
      break;
    case 'particle_physics':
      drawParticlePhysics(ctx, area, scene, theme, sceneProgress, globalTime, scale);
      break;
    case 'animated_timeline':
    case 'geo_route':
      drawAnimatedTimeline(ctx, area, scene, theme, sceneProgress, globalTime, scale);
      break;
    case 'system_diagram':
      drawSystemDiagram(ctx, area, scene, theme, sceneProgress, globalTime, scale);
      break;
    case 'code_walkthrough':
      drawCodeWalkthrough(ctx, area, scene, theme, sceneProgress, globalTime, scale);
      break;
    case 'network_graph':
      drawNetworkGraph(ctx, area, scene, theme, sceneProgress, globalTime, scale);
      break;
    case 'comparison_bars':
      drawComparisonBars(ctx, area, scene, theme, sceneProgress, globalTime, scale);
      break;
    case 'kinetic_typography':
    case 'visual_metaphor':
    default:
      drawVisualMetaphor(ctx, area, scene, theme, sceneProgress, globalTime, scale);
      break;
  }
}

function findSceneAt(storyboard, timeSec) {
  const scenes = storyboard.scenes || [];
  const t = Math.max(0, Math.min(Math.max(0, storyboard.totalDurationSec - 0.001), timeSec));
  for (let i = 0; i < scenes.length; i++) {
    const s = scenes[i];
    if (t >= s.startSec && t < s.startSec + s.durationSec) {
      const local = t - s.startSec;
      return {
        scene: s,
        sceneIndex: i,
        sceneTime: local,
        sceneProgress: clamp01(local / Math.max(0.1, s.durationSec)),
      };
    }
  }
  const last = scenes[scenes.length - 1];
  return { scene: last, sceneIndex: scenes.length - 1, sceneTime: last.durationSec, sceneProgress: 1 };
}

function renderSingleExplainerScene(ctx, storyboard, scene, sceneIndex, sceneTime, sceneProgress, globalTime, width, height) {
  const theme = storyboard.theme;
  const isPortrait = height > width;
  const s = Math.min(width, height) / 720;

  // Higgsfield-style directed camera rigs
  const camP = easeInOutQuad(sceneProgress);
  const camScale =
    scene.cameraMove === 'crash_zoom'
      ? 1 + easeOutCubic(clamp01(sceneProgress / 0.45)) * 0.12
      : scene.cameraMove === 'dolly_in'
        ? 1 + camP * 0.105
        : scene.cameraMove === 'hero_push'
          ? 1 + camP * 0.085
          : scene.cameraMove === 'zoom_in'
            ? 1 + camP * 0.065
            : scene.cameraMove === 'zoom_out'
              ? 1.075 - camP * 0.065
              : 1.03;
  const camShiftX =
    scene.cameraMove === 'whip_pan'
      ? Math.sin(camP * Math.PI) * width * 0.045
      : scene.cameraMove === 'orbit_left'
        ? (0.5 - camP) * width * 0.052
        : scene.cameraMove === 'pan_left'
          ? (0.5 - camP) * width * 0.036
          : scene.cameraMove === 'pan_right'
            ? (camP - 0.5) * width * 0.036
            : 0;
  const camShiftY =
    scene.cameraMove === 'crane_up' ? (0.5 - camP) * height * 0.04 : 0;

  drawBackdrop(ctx, theme, scene.accentColor, width, height, globalTime, scene.template, camShiftX);

  ctx.save();
  ctx.translate(width / 2 + camShiftX, height / 2 + camShiftY);
  ctx.scale(camScale, camScale);
  ctx.translate(-width / 2, -height / 2);

  // Main visual area (generous safe margins for header & captions)
  const area = {
    cx: width / 2,
    cy: isPortrait ? height * 0.50 : height * 0.53,
    aw: isPortrait ? width * 0.90 : width * 0.88,
    ah: isPortrait ? height * 0.48 : height * 0.55,
  };
  drawSceneVisual(ctx, area, scene, theme, sceneProgress, globalTime, s);
  ctx.restore();

  // Subtle edge vignette for film-grade focus
  const vig = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    Math.min(width, height) * 0.36,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.74,
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);

  // ---- Header kicker + word-by-word kinetic headline ----
  const headEase = easeOutCubic(clamp01(sceneTime / 0.4));
  const padX = isPortrait ? 38 * s : 52 * s;
  const topY = isPortrait ? 78 * s : 40 * s;

  ctx.save();
  ctx.font = `700 ${Math.round(12.5 * s)}px ${FONT_MONO}`;
  ctx.fillStyle = scene.accentColor;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.globalAlpha = headEase;
  ctx.fillText(scene.kicker, padX, topY);

  ctx.font = `800 ${Math.round((isPortrait ? 38 : 36) * s)}px ${FONT_SANS}`;
  const headlineLines = wrapLines(ctx, scene.headline, width - padX * 2, 2);
  headlineLines.forEach((hl, li) => {
    const words = hl.split(/\s+/).filter(Boolean);
    let wx = padX;
    const wy = topY + 22 * s + li * (isPortrait ? 44 : 42) * s;
    words.forEach((word, wi) => {
      const wt = easeOutCubic(clamp01((sceneTime - (li * 4 + wi) * 0.045) / 0.28));
      ctx.globalAlpha = wt;
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(word, wx, wy + (1 - wt) * 10 * s);
      wx += ctx.measureText(`${word} `).width;
    });
  });

  // Animated accent bar
  ctx.globalAlpha = headEase;
  const barW = Math.min(180 * s, width * 0.24) * headEase;
  const barY = topY + 26 * s + headlineLines.length * (isPortrait ? 44 : 42) * s;
  ctx.fillStyle = scene.accentColor;
  ctx.fillRect(padX, barY, barW, 3.5 * s);
  ctx.restore();

  // Oxygen legend on heart_anatomy scenes (top-right, clean & crisp)
  if (scene.template === 'heart_anatomy') {
    const lw = isPortrait ? 200 * s : 244 * s;
    const lh = 30 * s;
    const lx = width - padX - lw;
    const ly = topY - 4 * s;
    ctx.save();
    drawRoundedRect(ctx, lx, ly, lw, lh, 8 * s);
    ctx.fillStyle = 'rgba(5, 8, 16, 0.78)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.2 * s;
    ctx.stroke();

    ctx.font = `600 ${Math.round(11.5 * s)}px ${FONT_SANS}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(lx + 14 * s, ly + lh / 2, 4.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(isPortrait ? 'CO₂ Blood' : 'CO₂ Low-O₂', lx + 25 * s, ly + lh / 2);

    const mid = lx + lw * 0.52;
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(mid, ly + lh / 2, 4.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(isPortrait ? 'O₂ Blood' : 'O₂ Rich Blood', mid + 11 * s, ly + lh / 2);
    ctx.restore();
  } else {
    // Brand watermark (subtle, corner)
    ctx.save();
    ctx.font = `700 ${Math.round(11.5 * s)}px ${FONT_MONO}`;
    ctx.fillStyle = 'rgba(226, 232, 240, 0.48)';
    ctx.textAlign = 'right';
    const badgeText =
      storyboard.domain === 'saas'
        ? 'CONAN SAAS STUDIO'
        : storyboard.domain === 'cinematic'
          ? 'CONAN CINEMA ENGINE'
          : 'CONAN EXPLAINER';
    ctx.fillText(badgeText, width - padX, topY + 2 * s);
    ctx.restore();
  }

  // ---- Karaoke active-word synchronized caption pill ----
  const caption = scene.caption || scene.narration;
  if (caption) {
    const capEase = easeOutCubic(clamp01(sceneTime / 0.25));
    ctx.save();
    ctx.globalAlpha = capEase;
    ctx.font = `600 ${Math.round((isPortrait ? 24 : 21.5) * s)}px ${FONT_SANS}`;
    const maxW = width - padX * 2.2;
    const capLines = wrapLines(ctx, caption, maxW, 2);
    const lineH = (isPortrait ? 32 : 28) * s;
    const boxW = Math.min(
      width - padX * 1.4,
      Math.max(180 * s, ...capLines.map((l) => ctx.measureText(l).width)) + 48 * s,
    );
    const boxH = capLines.length * lineH + 22 * s;
    const bx = (width - boxW) / 2;
    const by = height - boxH - (isPortrait ? 92 * s : 32 * s);

    drawRoundedRect(ctx, bx, by, boxW, boxH, 13 * s);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.84)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.4 * s;
    ctx.stroke();

    const allWords = capLines.join(' ').split(/\s+/).filter(Boolean);
    const activeIdx = Math.min(allWords.length - 1, Math.floor(Math.max(0, sceneProgress - 0.02) * allWords.length * 1.1));
    let wordCounter = 0;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    capLines.forEach((line, i) => {
      const lineW = ctx.measureText(line).width;
      let lx = width / 2 - lineW / 2;
      const ly = by + 11 * s + i * lineH;
      const lineWords = line.split(/\s+/).filter(Boolean);
      lineWords.forEach((w) => {
        const isActive = wordCounter === activeIdx;
        if (isActive) {
          const ww = ctx.measureText(w).width;
          drawRoundedRect(ctx, lx - 4 * s, ly - 2 * s, ww + 8 * s, lineH - 2 * s, 5 * s);
          ctx.fillStyle = hexToRgba(scene.accentColor, 0.28);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
        } else {
          ctx.fillStyle = wordCounter < activeIdx ? '#e2e8f0' : 'rgba(203, 213, 225, 0.72)';
        }
        ctx.fillText(w, lx, ly);
        lx += ctx.measureText(`${w} `).width;
        wordCounter++;
      });
    });
    ctx.restore();
  }

  // Subtle timeline progress bar along bottom edge
  const totalProg = clamp01(globalTime / Math.max(0.1, storyboard.totalDurationSec));
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(0, height - 5 * s, width, 5 * s);
  ctx.fillStyle = scene.accentColor;
  ctx.fillRect(0, height - 5 * s, width * totalProg, 5 * s);
}

function drawExplainerFrame(ctx, storyboard, globalTime, width, height, prevCanvas = null) {
  const { scene, sceneIndex, sceneTime, sceneProgress } = findSceneAt(storyboard, globalTime);
  const transDur = 0.44;
  const inTrans = prevCanvas && sceneIndex > 0 && sceneTime < transDur;

  if (!inTrans) {
    renderSingleExplainerScene(ctx, storyboard, scene, sceneIndex, sceneTime, sceneProgress, globalTime, width, height);
    return;
  }

  // Paint outgoing scene end-frame cleanly into prevCanvas so zero black flash ever occurs
  const prevScene = storyboard.scenes[sceneIndex - 1];
  const prevCtx = prevCanvas.getContext('2d');
  const transEase = easeOutCubic(clamp01(sceneTime / transDur));

  renderSingleExplainerScene(
    prevCtx,
    storyboard,
    prevScene,
    sceneIndex - 1,
    Math.max(0.05, prevScene.durationSec - 0.05),
    0.99,
    Math.max(0, prevScene.startSec + prevScene.durationSec - 0.05),
    width,
    height,
  );

  ctx.save();
  ctx.drawImage(prevCanvas, 0, 0, width, height);

  const tr = scene.transition || 'morph_crossfade';
  if (tr === 'whip_pan') {
    const dir = sceneIndex % 2 === 0 ? 1 : -1;
    const shift = (1 - transEase) * width * 0.65 * dir;
    ctx.translate(shift, 0);
    ctx.globalAlpha = 0.25 + 0.75 * transEase;
    renderSingleExplainerScene(ctx, storyboard, scene, sceneIndex, sceneTime, sceneProgress, globalTime, width, height);
    // Motion-streak shimmer bar
    ctx.globalAlpha = (1 - transEase) * 0.35;
    const mg = ctx.createLinearGradient(-width * 0.2, 0, width * 0.35, 0);
    mg.addColorStop(0, 'rgba(255,255,255,0)');
    mg.addColorStop(0.5, scene.accentColor);
    mg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = mg;
    ctx.fillRect(-width * 0.2, 0, width * 0.55, height);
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
    renderSingleExplainerScene(ctx, storyboard, scene, sceneIndex, sceneTime, sceneProgress, globalTime, width, height);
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
    renderSingleExplainerScene(ctx, storyboard, scene, sceneIndex, sceneTime, sceneProgress, globalTime, width, height);
    ctx.restore();
    return;
  }

  if (tr === 'glitch_rgb') {
    const intensity = Math.sin(clamp01(sceneTime / transDur) * Math.PI);
    const jitter = (Math.random() - 0.5) * 18 * intensity;
    ctx.globalAlpha = transEase;
    ctx.translate(jitter, 0);
    renderSingleExplainerScene(ctx, storyboard, scene, sceneIndex, sceneTime, sceneProgress, globalTime, width, height);
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = hexToRgba('#22d3ee', 0.16 * intensity);
    ctx.fillRect(-10, height * 0.34, width + 20, height * 0.11);
    ctx.fillStyle = hexToRgba('#f43f5e', 0.14 * intensity);
    ctx.fillRect(-10, height * 0.62, width + 20, height * 0.08);
    ctx.restore();
    return;
  }

  if (tr === 'light_leak') {
    ctx.globalAlpha = transEase;
    renderSingleExplainerScene(ctx, storyboard, scene, sceneIndex, sceneTime, sceneProgress, globalTime, width, height);
    const peak = Math.sin(clamp01(sceneTime / transDur) * Math.PI);
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = peak * 0.55;
    const lg = ctx.createRadialGradient(width * 0.2 + transEase * width * 0.6, height * 0.35, 10, width * 0.5, height * 0.5, Math.max(width, height) * 0.65);
    lg.addColorStop(0, '#fde68a');
    lg.addColorStop(0.35, hexToRgba(scene.accentColor, 0.72));
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
    return;
  }

  if (tr === 'slide_parallax' || tr === 'slide_left') {
    ctx.translate((1 - transEase) * width * 0.26, 0);
    ctx.globalAlpha = transEase;
  } else if (tr === 'zoom') {
    const z = 0.94 + 0.06 * transEase;
    ctx.translate(width / 2, height / 2);
    ctx.scale(z, z);
    ctx.translate(-width / 2, -height / 2);
    ctx.globalAlpha = transEase;
  } else if (tr === 'wipe') {
    ctx.beginPath();
    ctx.rect(0, 0, width * transEase, height);
    ctx.clip();
  } else {
    // morph_crossfade / fade
    const z = 1.03 - 0.03 * transEase;
    ctx.translate(width / 2, height / 2);
    ctx.scale(z, z);
    ctx.translate(-width / 2, -height / 2);
    ctx.globalAlpha = transEase;
  }

  renderSingleExplainerScene(ctx, storyboard, scene, sceneIndex, sceneTime, sceneProgress, globalTime, width, height);
  ctx.restore();
}

export async function renderExplainerToMp4({
  jobId,
  storyboard,
  masterWavBuffer,
  quality = '720p',
  fps = 24,
  maxDurationSec = 120,
  onProgress,
}) {
  if (!isFfmpegAvailable()) {
    const err = new Error(
      'FFmpeg is not available in this server environment. Deploy on a Node container with FFmpeg installed for server-side MP4 rendering.',
    );
    err.statusCode = 503;
    throw err;
  }

  const workDir = path.join(os.tmpdir(), 'conan-explainer-renders');
  await fs.mkdir(workDir, { recursive: true });

  const safeJobId = String(jobId).replace(/[^a-zA-Z0-9_-]/g, '');
  const wavPath = path.join(workDir, `${safeJobId}.wav`);
  const mp4Path = path.join(workDir, `${safeJobId}.mp4`);

  await fs.writeFile(wavPath, masterWavBuffer);

  const dims = getRenderDimensions(storyboard.aspectRatio, quality);
  const safeMax = Math.max(10, Math.min(120, Number(maxDurationSec) || 120));
  const durationSec = Math.min(safeMax, Math.max(2.0, Number(storyboard.totalDurationSec) || 10));
  const totalFrames = Math.ceil(durationSec * fps);

  const canvas = createCanvas(dims.width, dims.height);
  const ctx = canvas.getContext('2d');
  const prevCanvas = createCanvas(dims.width, dims.height);

  const ffmpegArgs = [
    '-y',
    '-f', 'rawvideo',
    '-pix_fmt', 'rgba',
    '-s', `${dims.width}x${dims.height}`,
    '-r', String(fps),
    '-i', 'pipe:0',
    '-i', wavPath,
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-crf', quality === '1080p' ? '21' : '22',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', '128k',
    '-ar', '44100',
    '-ac', '2',
    '-shortest',
    '-movflags', '+faststart',
    '-t', String(safeMax),
    mp4Path,
  ];

  const ff = spawn('ffmpeg', ffmpegArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
  let stderrTail = '';
  ff.stderr.on('data', (chunk) => {
    stderrTail = (stderrTail + chunk.toString()).slice(-1200);
  });

  const closePromise = new Promise((resolve, reject) => {
    ff.on('error', reject);
    ff.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg exited with code ${code}: ${stderrTail.slice(-260)}`));
    });
  });

  const timeoutTimer = setTimeout(() => {
    try {
      ff.kill('SIGKILL');
    } catch {
      // ignore
    }
  }, RENDER_TIMEOUT_MS);

  try {
    for (let f = 0; f < totalFrames; f++) {
      const timeSec = f / fps;
      drawExplainerFrame(ctx, storyboard, timeSec, dims.width, dims.height, prevCanvas);
      const imgData = ctx.getImageData(0, 0, dims.width, dims.height);
      const ok = ff.stdin.write(Buffer.from(imgData.data.buffer, imgData.data.byteOffset, imgData.data.byteLength));
      if (!ok) {
        await once(ff.stdin, 'drain');
      }
      if (onProgress && (f % Math.max(1, Math.floor(totalFrames / 20)) === 0 || f === totalFrames - 1)) {
        onProgress(Math.round(((f + 1) / totalFrames) * 100));
      }
    }

    ff.stdin.end();
    await closePromise;
  } finally {
    clearTimeout(timeoutTimer);
    // Clean up temporary WAV audio file right away
    await fs.unlink(wavPath).catch(() => {});
  }

  return {
    mp4Path,
    width: dims.width,
    height: dims.height,
    fps,
    totalFrames,
    durationSec,
    renderer: '@napi-rs/canvas (Skia) + FFmpeg libx264/aac',
  };
}
