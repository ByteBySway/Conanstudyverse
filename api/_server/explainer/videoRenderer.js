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

function drawBackdrop(ctx, theme, accent, w, h, t) {
  const bg = ctx.createLinearGradient(0, 0, w * 0.6, h);
  bg.addColorStop(0, theme.bgTop);
  bg.addColorStop(1, theme.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Soft moving atmospheric glow orb
  const orbX = w * (0.55 + Math.sin(t * 0.35) * 0.14);
  const orbY = h * (0.45 + Math.cos(t * 0.28) * 0.08);
  const glow = ctx.createRadialGradient(orbX, orbY, w * 0.04, orbX, orbY, Math.max(w, h) * 0.56);
  glow.addColorStop(0, hexToRgba(accent, 0.20));
  glow.addColorStop(0.55, hexToRgba(theme.secondary, 0.07));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural grid
  const step = Math.round(Math.min(w, h) / 14);
  ctx.strokeStyle = theme.gridColor || 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x < w; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = 0; y < h; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();

  // Gentle drifting depth particles
  for (let i = 0; i < 20; i++) {
    const px = ((i * 173.3 + t * (12 + (i % 4) * 5)) % (w + 40)) - 20;
    const py = (((i * 97.1 + Math.sin(t * 0.7 + i) * 26) % h) + h) % h;
    const r = 1.5 + (i % 4) * 1.1;
    ctx.fillStyle = i % 3 === 0 ? hexToRgba(accent, 0.35) : 'rgba(226, 232, 240, 0.16)';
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

function drawSceneVisual(ctx, area, scene, theme, sceneProgress, globalTime, scale) {
  switch (scene.template) {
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

function drawExplainerFrame(ctx, storyboard, globalTime, width, height) {
  const { scene, sceneIndex, sceneTime, sceneProgress } = findSceneAt(storyboard, globalTime);
  const theme = storyboard.theme;
  const isPortrait = height > width;
  const s = Math.min(width, height) / 720;

  ctx.save();
  drawBackdrop(ctx, theme, scene.accentColor, width, height, globalTime);

  // Subtle camera Ken Burns motion
  const camP = easeInOutQuad(sceneProgress);
  const camScale =
    scene.cameraMove === 'zoom_in' || scene.cameraMove === 'hero_push'
      ? 1 + camP * 0.035
      : scene.cameraMove === 'zoom_out'
        ? 1.035 - camP * 0.035
        : 1.015;
  const camShiftX =
    scene.cameraMove === 'pan_left'
      ? (0.5 - camP) * width * 0.02
      : scene.cameraMove === 'pan_right'
        ? (camP - 0.5) * width * 0.02
        : 0;

  // Entrance transition (first 0.36s)
  const transT = clamp01(sceneTime / 0.36);
  const transEase = easeOutCubic(transT);

  ctx.save();
  if (sceneIndex > 0 && transT < 1) {
    if (scene.transition === 'slide_left') {
      ctx.translate((1 - transEase) * width * 0.14, 0);
      ctx.globalAlpha = transEase;
    } else if (scene.transition === 'zoom') {
      const z = 0.96 + 0.04 * transEase;
      ctx.translate(width / 2, height / 2);
      ctx.scale(z, z);
      ctx.translate(-width / 2, -height / 2);
      ctx.globalAlpha = transEase;
    } else {
      ctx.globalAlpha = transEase;
    }
  }

  ctx.save();
  ctx.translate(width / 2 + camShiftX, height / 2);
  ctx.scale(camScale, camScale);
  ctx.translate(-width / 2, -height / 2);

  // Main visual area (generous safe margins for header & captions)
  const area = {
    cx: width / 2,
    cy: isPortrait ? height * 0.51 : height * 0.53,
    aw: isPortrait ? width * 0.88 : width * 0.84,
    ah: isPortrait ? height * 0.44 : height * 0.50,
  };
  drawSceneVisual(ctx, area, scene, theme, sceneProgress, globalTime, s);
  ctx.restore();

  // ---- Header kicker + kinetic headline ----
  const headEase = easeOutCubic(clamp01(sceneTime / 0.38));
  const padX = isPortrait ? 40 * s : 56 * s;
  const topY = isPortrait ? 90 * s : 48 * s;

  ctx.save();
  ctx.globalAlpha = headEase;
  ctx.translate(0, (1 - headEase) * 14 * s);

  ctx.font = `700 ${Math.round(13 * s)}px ${FONT_MONO}`;
  ctx.fillStyle = scene.accentColor;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(scene.kicker, padX, topY);

  ctx.font = `800 ${Math.round((isPortrait ? 42 : 38) * s)}px ${FONT_SANS}`;
  ctx.fillStyle = '#f8fafc';
  const headlineLines = wrapLines(ctx, scene.headline, width - padX * 2, 2);
  headlineLines.forEach((hl, i) => {
    ctx.fillText(hl, padX, topY + 24 * s + i * (isPortrait ? 48 : 44) * s);
  });

  // Animated accent bar
  const barW = Math.min(180 * s, width * 0.25) * headEase;
  const barY = topY + 28 * s + headlineLines.length * (isPortrait ? 48 : 44) * s;
  ctx.fillStyle = scene.accentColor;
  ctx.fillRect(padX, barY, barW, 4 * s);
  ctx.restore();

  // Brand watermark (subtle, corner)
  ctx.save();
  ctx.font = `700 ${Math.round(12 * s)}px ${FONT_MONO}`;
  ctx.fillStyle = 'rgba(226, 232, 240, 0.45)';
  ctx.textAlign = 'right';
  ctx.fillText('CONAN EXPLAINER', width - padX, topY + 2 * s);
  ctx.restore();

  // ---- Crisp synchronized caption pill ----
  const caption = scene.caption || scene.narration;
  if (caption) {
    const capEase = easeOutCubic(clamp01(sceneTime / 0.25));
    ctx.save();
    ctx.globalAlpha = capEase;
    ctx.font = `600 ${Math.round((isPortrait ? 26 : 23) * s)}px ${FONT_SANS}`;
    const maxW = width - padX * 2.2;
    const capLines = wrapLines(ctx, caption, maxW, 2);
    const lineH = (isPortrait ? 34 : 30) * s;
    const boxW = Math.min(
      width - padX * 1.4,
      Math.max(180 * s, ...capLines.map((l) => ctx.measureText(l).width)) + 48 * s,
    );
    const boxH = capLines.length * lineH + 26 * s;
    const bx = (width - boxW) / 2;
    const by = height - boxH - (isPortrait ? 110 * s : 40 * s);

    drawRoundedRect(ctx, bx, by, boxW, boxH, 14 * s);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.80)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5 * s;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    capLines.forEach((line, i) => {
      ctx.fillText(line, width / 2, by + 13 * s + i * lineH);
    });
    ctx.restore();
  }

  // Subtle timeline progress bar along bottom edge
  const totalProg = clamp01(globalTime / Math.max(0.1, storyboard.totalDurationSec));
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(0, height - 6 * s, width, 6 * s);
  ctx.fillStyle = scene.accentColor;
  ctx.fillRect(0, height - 6 * s, width * totalProg, 6 * s);

  ctx.restore();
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
      drawExplainerFrame(ctx, storyboard, timeSec, dims.width, dims.height);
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
