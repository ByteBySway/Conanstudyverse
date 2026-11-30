import type { VisualNotesSheet, VisualNotesStyle } from '../types/conan';

const CANVAS_W = 1200;
const CANVAS_H = 1600;

interface Palette {
  bg: string;
  bgAccent: string;
  cardBg: string;
  cardBorder: string;
  formulaBg: string;
  formulaBorder: string;
  titleColor: string;
  subtitleColor: string;
  headingColor: string;
  bodyColor: string;
  mutedColor: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  badgeBg: string;
  badgeText: string;
  tipBg: string;
  tipBorder: string;
  tipText: string;
  memoryBg: string;
  memoryBorder: string;
  memoryText: string;
  footerBg: string;
  isRuledPaper?: boolean;
  isMindMap?: boolean;
}

const PALETTES: Record<VisualNotesStyle, Palette> = {
  notebook: {
    bg: '#fcf8ee',
    bgAccent: '#f5ecd7',
    cardBg: '#ffffff',
    cardBorder: '#dfd3b8',
    formulaBg: '#fffbeb',
    formulaBorder: '#f59e0b',
    titleColor: '#1e293b',
    subtitleColor: '#475569',
    headingColor: '#1d4ed8',
    bodyColor: '#1f2937',
    mutedColor: '#64748b',
    accent: '#2563eb',
    accentSoft: '#fef08a',
    accentText: '#1e3a8a',
    badgeBg: '#dbeafe',
    badgeText: '#1d4ed8',
    tipBg: '#fef2f2',
    tipBorder: '#fca5a5',
    tipText: '#991b1b',
    memoryBg: '#ecfdf5',
    memoryBorder: '#6ee7b7',
    memoryText: '#065f46',
    footerBg: '#f3ebd8',
    isRuledPaper: true,
  },
  midnight: {
    bg: '#070b18',
    bgAccent: '#111936',
    cardBg: '#0f162c',
    cardBorder: '#26345f',
    formulaBg: '#161b3a',
    formulaBorder: '#6366f1',
    titleColor: '#ffffff',
    subtitleColor: '#cbd5e1',
    headingColor: '#a5b4fc',
    bodyColor: '#e2e8f0',
    mutedColor: '#94a3b8',
    accent: '#818cf8',
    accentSoft: 'rgba(99,102,241,0.22)',
    accentText: '#e0e7ff',
    badgeBg: 'rgba(129,140,248,0.2)',
    badgeText: '#c7d2fe',
    tipBg: 'rgba(245,158,11,0.12)',
    tipBorder: 'rgba(251,191,36,0.45)',
    tipText: '#fde68a',
    memoryBg: 'rgba(16,185,129,0.12)',
    memoryBorder: 'rgba(52,211,153,0.45)',
    memoryText: '#a7f3d0',
    footerBg: '#0b1022',
  },
  cheatsheet: {
    bg: '#ffffff',
    bgAccent: '#f1f5f9',
    cardBg: '#f8fafc',
    cardBorder: '#cbd5e1',
    formulaBg: '#eff6ff',
    formulaBorder: '#3b82f6',
    titleColor: '#0f172a',
    subtitleColor: '#475569',
    headingColor: '#0f172a',
    bodyColor: '#334155',
    mutedColor: '#64748b',
    accent: '#0284c7',
    accentSoft: '#e0f2fe',
    accentText: '#0369a1',
    badgeBg: '#0f172a',
    badgeText: '#ffffff',
    tipBg: '#fff7ed',
    tipBorder: '#fdba74',
    tipText: '#9a3412',
    memoryBg: '#f0fdf4',
    memoryBorder: '#86efac',
    memoryText: '#166534',
    footerBg: '#f1f5f9',
  },
  mindmap: {
    bg: '#09111f',
    bgAccent: '#10203a',
    cardBg: '#101b30',
    cardBorder: '#28406b',
    formulaBg: '#12243e',
    formulaBorder: '#38bdf8',
    titleColor: '#f8fafc',
    subtitleColor: '#bae6fd',
    headingColor: '#38bdf8',
    bodyColor: '#e2e8f0',
    mutedColor: '#94a3b8',
    accent: '#38bdf8',
    accentSoft: 'rgba(56,189,248,0.18)',
    accentText: '#e0f2fe',
    badgeBg: 'rgba(56,189,248,0.2)',
    badgeText: '#7dd3fc',
    tipBg: 'rgba(244,114,182,0.12)',
    tipBorder: 'rgba(244,114,182,0.4)',
    tipText: '#fbcfe8',
    memoryBg: 'rgba(167,139,250,0.14)',
    memoryBorder: 'rgba(167,139,250,0.45)',
    memoryText: '#ddd6fe',
    footerBg: '#060c17',
    isMindMap: true,
  },
};

const SANS_FONT = '"Plus Jakarta Sans", "Segoe UI", system-ui, -apple-system, sans-serif';
const DISPLAY_FONT = '"Space Grotesk", "Plus Jakarta Sans", system-ui, sans-serif';
const MONO_FONT = '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        if (lines.length >= maxLines) {
          let last = lines[maxLines - 1];
          while (last.length > 3 && ctx.measureText(`${last}…`).width > maxWidth) {
            last = last.slice(0, -1).trimEnd();
          }
          lines[maxLines - 1] = `${last}…`;
          return lines;
        }
      }
      current = word;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function drawTextBlock(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
): number {
  const lines = wrapLines(ctx, text, maxWidth, maxLines);
  for (let i = 0; i < lines.length; i += 1) {
    ctx.fillText(lines[i], x, y + i * lineHeight);
  }
  return y + lines.length * lineHeight;
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  bg: string,
  fg: string,
  font = `700 18px ${SANS_FONT}`,
): number {
  ctx.font = font;
  const tw = ctx.measureText(text).width;
  const padX = 16;
  const h = 34;
  const w = tw + padX * 2;
  drawRoundedRect(ctx, x, y, w, h, 17);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + padX, y + h / 2 + 1);
  ctx.textBaseline = 'top';
  return w;
}

function drawBackground(ctx: CanvasRenderingContext2D, p: Palette) {
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  if (p.isRuledPaper) {
    // Classic ruled Indian notebook lines + red left margin
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.13)';
    ctx.lineWidth = 1.5;
    for (let y = 110; y < CANVAS_H - 72; y += 36) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(CANVAS_W, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.36)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(58, 0);
    ctx.lineTo(58, CANVAS_H - 68);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(65, 0);
    ctx.lineTo(65, CANVAS_H - 68);
    ctx.stroke();
  } else if (p.isMindMap) {
    const grad = ctx.createRadialGradient(CANVAS_W / 2, 420, 40, CANVAS_W / 2, 420, 740);
    grad.addColorStop(0, 'rgba(56, 189, 248, 0.16)');
    grad.addColorStop(0.55, 'rgba(99, 102, 241, 0.08)');
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    // Subtle dot grid
    ctx.fillStyle = 'rgba(148, 163, 184, 0.12)';
    for (let gx = 40; gx < CANVAS_W; gx += 40) {
      for (let gy = 40; gy < CANVAS_H - 70; gy += 40) {
        ctx.fillRect(gx, gy, 2, 2);
      }
    }
  } else if (p.bg === '#070b18') {
    const grad = ctx.createRadialGradient(CANVAS_W * 0.5, 160, 30, CANVAS_W * 0.5, 220, 760);
    grad.addColorStop(0, 'rgba(124, 107, 242, 0.24)');
    grad.addColorStop(0.5, 'rgba(59, 130, 246, 0.08)');
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }
}

export function renderVisualNotesToPngDataUrl(
  sheet: VisualNotesSheet,
  style: VisualNotesStyle,
): string {
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D rendering is not available in this browser.');
  }

  const p = PALETTES[style];
  const padX = p.isRuledPaper ? 84 : 56;
  const contentW = CANVAS_W - padX - 56;

  ctx.textBaseline = 'top';
  drawBackground(ctx, p);

  // HEADER BAR
  let cursorY = 44;
  const pillW1 = drawPill(
    ctx,
    `${sheet.subject.toUpperCase()}`,
    padX,
    cursorY,
    p.badgeBg,
    p.badgeText,
  );
  const pillW2 = drawPill(
    ctx,
    `${sheet.classLabel} · ${sheet.boardLabel}`,
    padX + pillW1 + 12,
    cursorY,
    p.accentSoft,
    p.accentText,
  );

  // Top-right CONAN AI Premium Notes tag
  ctx.font = `700 17px ${DISPLAY_FONT}`;
  ctx.fillStyle = p.mutedColor;
  const brandTag = 'CONAN AI · VISUAL NOTES';
  const brandW = ctx.measureText(brandTag).width;
  if (padX + pillW1 + pillW2 + 32 < CANVAS_W - 56 - brandW) {
    ctx.fillText(brandTag, CANVAS_W - 56 - brandW, cursorY + 8);
  }

  cursorY += 50;

  // TITLE + NOTEBOOK HIGHLIGHTER BAR
  ctx.font = `700 44px ${DISPLAY_FONT}`;
  const titleLines = wrapLines(ctx, sheet.title, contentW, 2);
  if (p.isRuledPaper && titleLines.length > 0) {
    const firstLineW = Math.min(contentW, ctx.measureText(titleLines[0]).width + 14);
    ctx.fillStyle = 'rgba(253, 224, 71, 0.55)';
    ctx.fillRect(padX - 4, cursorY + 26, firstLineW, 22);
  }
  ctx.fillStyle = p.titleColor;
  for (let i = 0; i < titleLines.length; i += 1) {
    ctx.fillText(titleLines[i], padX, cursorY + i * 52);
  }
  cursorY += titleLines.length * 52 + 8;

  // SUBTITLE
  ctx.font = `500 20px ${SANS_FONT}`;
  ctx.fillStyle = p.subtitleColor;
  cursorY = drawTextBlock(ctx, sheet.subtitle, padX, cursorY, contentW, 28, 1) + 18;

  // CORE DEFINITION BANNER
  const defBoxH = 112;
  drawRoundedRect(ctx, padX, cursorY, contentW, defBoxH, 20);
  ctx.fillStyle = p.cardBg;
  ctx.fill();
  ctx.strokeStyle = p.accent;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Left accent bar
  drawRoundedRect(ctx, padX + 14, cursorY + 18, 6, defBoxH - 36, 3);
  ctx.fillStyle = p.accent;
  ctx.fill();

  ctx.font = `700 16px ${DISPLAY_FONT}`;
  ctx.fillStyle = p.accent;
  ctx.fillText('CORE CONCEPT DEFINITION', padX + 34, cursorY + 16);

  ctx.font = `500 21px ${SANS_FONT}`;
  ctx.fillStyle = p.bodyColor;
  drawTextBlock(ctx, sheet.coreDefinition, padX + 34, cursorY + 42, contentW - 56, 29, 2);

  cursorY += defBoxH + 24;

  // MIND-MAP CONNECTING LINES OR 2x2 CONCEPT GRID
  const gap = 22;
  const colW = (contentW - gap) / 2;
  const cardH = 226;
  const conceptStartY = cursorY;

  if (p.isMindMap) {
    const centerX = padX + contentW / 2;
    const centerY = conceptStartY + cardH + gap / 2;
    const branchColors = ['#38bdf8', '#a78bfa', '#34d399', '#fbbf24'];
    const targets = [
      [padX + colW * 0.72, conceptStartY + cardH * 0.5],
      [padX + colW + gap + colW * 0.28, conceptStartY + cardH * 0.5],
      [padX + colW * 0.72, conceptStartY + cardH + gap + cardH * 0.5],
      [padX + colW + gap + colW * 0.28, conceptStartY + cardH + gap + cardH * 0.5],
    ];
    for (let i = 0; i < 4; i += 1) {
      ctx.strokeStyle = branchColors[i];
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(centerX, centerY);
      ctx.quadraticCurveTo(centerX, targets[i][1], targets[i][0], targets[i][1]);
      ctx.stroke();
    }
  }

  const branchAccents = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b'];
  const concepts = sheet.keyConcepts.slice(0, 4);
  for (let i = 0; i < concepts.length; i += 1) {
    const item = concepts[i];
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = padX + col * (colW + gap);
    const y = conceptStartY + row * (cardH + gap);
    const accentCol = branchAccents[i % branchAccents.length];

    drawRoundedRect(ctx, x, y, colW, cardH, 20);
    ctx.fillStyle = p.cardBg;
    ctx.fill();
    ctx.strokeStyle = p.isMindMap ? accentCol : p.cardBorder;
    ctx.lineWidth = p.isMindMap ? 2 : 1.5;
    ctx.stroke();

    // Card number dot + heading
    ctx.beginPath();
    ctx.arc(x + 26, y + 30, 11, 0, Math.PI * 2);
    ctx.fillStyle = accentCol;
    ctx.fill();
    ctx.font = `700 14px ${DISPLAY_FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), x + 26, y + 31);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    ctx.font = `700 22px ${DISPLAY_FONT}`;
    ctx.fillStyle = p.headingColor;
    drawTextBlock(ctx, item.heading, x + 46, y + 18, colW - 64, 26, 1);

    // Highlight pill
    ctx.font = `700 14px ${SANS_FONT}`;
    const hlText = item.highlight.toUpperCase();
    const hlW = Math.min(colW - 40, ctx.measureText(hlText).width + 20);
    drawRoundedRect(ctx, x + 20, y + 52, hlW, 24, 12);
    ctx.fillStyle = p.accentSoft;
    ctx.fill();
    ctx.fillStyle = p.accentText;
    ctx.fillText(hlText.slice(0, 26), x + 30, y + 56);

    // Bullet points
    let ptY = y + 88;
    ctx.font = `500 18px ${SANS_FONT}`;
    for (const point of item.points.slice(0, 3)) {
      ctx.fillStyle = accentCol;
      ctx.beginPath();
      ctx.arc(x + 26, ptY + 11, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.bodyColor;
      ptY = drawTextBlock(ctx, point, x + 38, ptY, colW - 56, 24, 2) + 6;
      if (ptY > y + cardH - 22) break;
    }
  }

  // Central Mind-Map Hub Badge
  if (p.isMindMap) {
    const centerX = padX + contentW / 2;
    const centerY = conceptStartY + cardH + gap / 2;
    ctx.beginPath();
    ctx.arc(centerX, centerY, 44, 0, Math.PI * 2);
    ctx.fillStyle = '#0ea5e9';
    ctx.fill();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.font = `700 14px ${DISPLAY_FONT}`;
    ctx.fillStyle = '#061224';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MIND', centerX, centerY - 8);
    ctx.fillText('MAP', centerX, centerY + 10);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
  }

  cursorY = conceptStartY + cardH * 2 + gap + 24;

  // FORMULAS / KEY RULES STRIP
  if (sheet.formulas.length > 0) {
    ctx.font = `700 18px ${DISPLAY_FONT}`;
    ctx.fillStyle = p.headingColor;
    ctx.fillText('KEY FORMULAS, LAWS & QUICK RULES', padX, cursorY);
    cursorY += 30;

    const fItems = sheet.formulas.slice(0, 4);
    const fCols = fItems.length <= 2 ? fItems.length : 2;
    const fRows = Math.ceil(fItems.length / fCols);
    const fW = (contentW - (fCols - 1) * 18) / fCols;
    const fH = fRows === 1 ? 104 : 92;

    for (let i = 0; i < fItems.length; i += 1) {
      const f = fItems[i];
      const fc = i % fCols;
      const fr = Math.floor(i / fCols);
      const fx = padX + fc * (fW + 18);
      const fy = cursorY + fr * (fH + 14);

      drawRoundedRect(ctx, fx, fy, fW, fH, 16);
      ctx.fillStyle = p.formulaBg;
      ctx.fill();
      ctx.strokeStyle = p.formulaBorder;
      ctx.lineWidth = 1.75;
      ctx.stroke();

      ctx.font = `700 15px ${SANS_FONT}`;
      ctx.fillStyle = p.mutedColor;
      drawTextBlock(ctx, f.label.toUpperCase(), fx + 18, fy + 12, fW - 36, 18, 1);

      ctx.font = `700 22px ${MONO_FONT}`;
      ctx.fillStyle = p.titleColor;
      drawTextBlock(ctx, f.expression, fx + 18, fy + 34, fW - 36, 26, 1);

      if (f.unitOrNote) {
        ctx.font = `500 15px ${SANS_FONT}`;
        ctx.fillStyle = p.subtitleColor;
        drawTextBlock(ctx, f.unitOrNote, fx + 18, fy + 64, fW - 36, 20, 1);
      }
    }

    cursorY += fRows * fH + (fRows - 1) * 14 + 24;
  }

  // 4-STEP VISUAL FLOW / SOLVING PATH
  if (sheet.flowSteps.length > 0) {
    ctx.font = `700 18px ${DISPLAY_FONT}`;
    ctx.fillStyle = p.headingColor;
    ctx.fillText('STEP-BY-STEP VISUAL FLOW', padX, cursorY);
    cursorY += 30;

    const steps = sheet.flowSteps.slice(0, 4);
    const stepGap = 16;
    const stepW = (contentW - stepGap * (steps.length - 1)) / steps.length;
    const stepH = 122;

    for (let i = 0; i < steps.length; i += 1) {
      const st = steps[i];
      const sx = padX + i * (stepW + stepGap);
      drawRoundedRect(ctx, sx, cursorY, stepW, stepH, 16);
      ctx.fillStyle = p.cardBg;
      ctx.fill();
      ctx.strokeStyle = p.cardBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.font = `700 16px ${DISPLAY_FONT}`;
      ctx.fillStyle = p.accent;
      drawTextBlock(ctx, st.step, sx + 14, cursorY + 14, stepW - 28, 20, 1);

      ctx.font = `500 16px ${SANS_FONT}`;
      ctx.fillStyle = p.bodyColor;
      drawTextBlock(ctx, st.detail, sx + 14, cursorY + 42, stepW - 28, 22, 3);

      // Connecting arrow between steps
      if (i < steps.length - 1) {
        ctx.font = `700 20px ${SANS_FONT}`;
        ctx.fillStyle = p.accent;
        ctx.fillText('→', sx + stepW + 1, cursorY + stepH / 2 - 12);
      }
    }

    cursorY += stepH + 22;
  }

  // BOTTOM ROW: EXAM ALERTS + MEMORY TRICK (FIT CLEANLY ABOVE FOOTER)
  const footerH = 68;
  const availableBottomH = CANVAS_H - footerH - 22 - cursorY;
  const bottomH = Math.max(150, Math.min(230, availableBottomH));
  const leftW = Math.round(contentW * 0.6);
  const rightW = contentW - leftW - 20;

  // Exam Tips Box
  drawRoundedRect(ctx, padX, cursorY, leftW, bottomH, 18);
  ctx.fillStyle = p.tipBg;
  ctx.fill();
  ctx.strokeStyle = p.tipBorder;
  ctx.lineWidth = 1.75;
  ctx.stroke();

  ctx.font = `700 17px ${DISPLAY_FONT}`;
  ctx.fillStyle = p.tipText;
  ctx.fillText('★ BOARD EXAM TIPS & MISTAKES TO AVOID', padX + 20, cursorY + 16);

  let tipY = cursorY + 46;
  ctx.font = `500 17px ${SANS_FONT}`;
  for (const tip of sheet.examTips.slice(0, 3)) {
    ctx.fillStyle = p.tipText;
    tipY = drawTextBlock(ctx, `• ${tip}`, padX + 20, tipY, leftW - 40, 23, 2) + 8;
    if (tipY > cursorY + bottomH - 20) break;
  }

  // Memory Trick + Summary Box
  const rx = padX + leftW + 20;
  drawRoundedRect(ctx, rx, cursorY, rightW, bottomH, 18);
  ctx.fillStyle = p.memoryBg;
  ctx.fill();
  ctx.strokeStyle = p.memoryBorder;
  ctx.lineWidth = 1.75;
  ctx.stroke();

  ctx.font = `700 17px ${DISPLAY_FONT}`;
  ctx.fillStyle = p.memoryText;
  ctx.fillText('⚡ MEMORY TRICK', rx + 20, cursorY + 16);

  ctx.font = `600 18px ${SANS_FONT}`;
  ctx.fillStyle = p.memoryText;
  const afterTrickY = drawTextBlock(ctx, sheet.memoryTrick, rx + 20, cursorY + 46, rightW - 40, 24, 3);

  if (afterTrickY + 34 < cursorY + bottomH) {
    ctx.font = `500 15px ${SANS_FONT}`;
    ctx.fillStyle = p.mutedColor;
    drawTextBlock(
      ctx,
      `Takeaway: ${sheet.summaryLine}`,
      rx + 20,
      Math.max(afterTrickY + 12, cursorY + bottomH - 60),
      rightW - 40,
      20,
      2,
    );
  }

  // FOOTER BRAND BAR
  const footerY = CANVAS_H - footerH;
  ctx.fillStyle = p.footerBg;
  ctx.fillRect(0, footerY, CANVAS_W, footerH);
  ctx.strokeStyle = p.cardBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, footerY);
  ctx.lineTo(CANVAS_W, footerY);
  ctx.stroke();

  ctx.font = `700 19px ${DISPLAY_FONT}`;
  ctx.fillStyle = p.titleColor;
  ctx.fillText('CONAN AI  ·  conanstudy.co.in', padX, footerY + 23);

  ctx.font = `500 16px ${SANS_FONT}`;
  ctx.fillStyle = p.mutedColor;
  const rightFooter = `Premium Visual Study Sheet · ${sheet.classLabel} (${sheet.boardLabel})`;
  const rfW = ctx.measureText(rightFooter).width;
  ctx.fillText(rightFooter, CANVAS_W - 56 - rfW, footerY + 25);

  return canvas.toDataURL('image/png');
}

export function downloadVisualNotesPng(dataUrl: string, title: string) {
  const safeSlug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `conan-notes-${safeSlug || 'study-sheet'}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
