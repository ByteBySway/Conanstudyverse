import { useEffect, useId, useMemo, useRef, useState, type MouseEvent } from 'react';
import {
  ChevronRight,
  Download,
  Eye,
  Maximize2,
  Minimize2,
  RotateCcw,
  Volume2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { downloadBoardSvgAsPng } from '../../lib/learnBoardImageExport';
import { compileMathExpression } from '../../lib/safeMathEval';
import type {
  LearnBoardVisual,
  LearnDiagramNode,
  LearnDiagramVisual,
  LearnEquationsVisual,
  LearnFlowchartVisual,
  LearnGraphVisual,
  LearnLanguage,
  LearnMindMapBranch,
  LearnMindMapVisual,
  LearnStepsVisual,
  LearnTableVisual,
  LearnTimelineVisual,
} from '../../types/learn';
import { ConanMarkdownRenderer } from '../ConanMarkdownRenderer';

const MINDMAP_PALETTE: Record<
  NonNullable<LearnMindMapBranch['color']>,
  { stroke: string; fill: string; text: string; glow: string }
> = {
  blue: {
    stroke: '#60a5fa',
    fill: 'rgba(59,130,246,0.14)',
    text: '#dbeafe',
    glow: 'rgba(59,130,246,0.32)',
  },
  emerald: {
    stroke: '#34d399',
    fill: 'rgba(16,185,129,0.14)',
    text: '#d1fae5',
    glow: 'rgba(16,185,129,0.3)',
  },
  amber: {
    stroke: '#fbbf24',
    fill: 'rgba(245,158,11,0.14)',
    text: '#fef3c7',
    glow: 'rgba(245,158,11,0.3)',
  },
  violet: {
    stroke: '#a78bfa',
    fill: 'rgba(139,92,246,0.15)',
    text: '#ede9fe',
    glow: 'rgba(139,92,246,0.3)',
  },
  cyan: {
    stroke: '#22d3ee',
    fill: 'rgba(6,182,212,0.14)',
    text: '#cffafe',
    glow: 'rgba(6,182,212,0.3)',
  },
  rose: {
    stroke: '#fb7185',
    fill: 'rgba(244,63,94,0.14)',
    text: '#ffe4e6',
    glow: 'rgba(244,63,94,0.3)',
  },
};

function wrapSvgLines(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        if (lines.length >= maxLines) return lines;
      }
      current = word.length > maxChars ? `${word.slice(0, maxChars - 1)}…` : word;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length + 2) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = last.length >= maxChars ? `${last.slice(0, maxChars - 1)}…` : `${last}…`;
  }
  return lines;
}

function buildBranchSpokenLine(
  branch: LearnMindMapBranch,
  language: LearnLanguage,
): string {
  const childrenPart =
    branch.children.length > 0 ? branch.children.join(', ') : '';
  if (language === 'hindi') {
    return `${branch.label} dekho: ${branch.summary || branch.label}.${childrenPart ? ` Ismein main points hain: ${childrenPart}.` : ''}`;
  }
  if (language === 'english') {
    return `Look at ${branch.label}. ${branch.summary || ''}${childrenPart ? ` Key things to remember here are ${childrenPart}.` : ''}`;
  }
  return `Dekh yaar, ${branch.label} ka main idea yeh hai: ${branch.summary || branch.label}.${childrenPart ? ` Bas yeh points yaad rakhna: ${childrenPart}.` : ''}`;
}

function MindMapBoard({
  visual,
  language,
  onSpeakText,
}: {
  visual: LearnMindMapVisual;
  language: LearnLanguage;
  onSpeakText?: (text: string) => void;
}) {
  const uid = useId();
  const gridId = `mm-grid-${uid}`;
  const glowId = `mm-glow-${uid}`;
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [activeBranchId, setActiveBranchId] = useState<string | null>(null);

  useEffect(() => {
    setActiveBranchId(null);
  }, [visual]);

  const branches = visual.branches.slice(0, 6);
  const leftBranches = branches.filter((_, idx) => idx % 2 === 0);
  const rightBranches = branches.filter((_, idx) => idx % 2 === 1);

  const W = 860;
  const maxSideCount = Math.max(leftBranches.length, rightBranches.length, 1);
  const rowGap = maxSideCount >= 3 ? 156 : 185;
  const H = Math.max(460, maxSideCount * rowGap + 90);
  const cx = W / 2;
  const cy = H / 2;

  const centerW = 196;
  const centerH = visual.centerSublabel ? 86 : 68;
  const cardW = 248;
  const leftCardX = 28;
  const rightCardX = W - cardW - 28;

  const computeYPositions = (count: number) => {
    if (count === 1) return [cy];
    const span = (count - 1) * rowGap;
    const startY = cy - span / 2;
    return Array.from({ length: count }, (_, i) => startY + i * rowGap);
  };

  const leftYs = computeYPositions(leftBranches.length);
  const rightYs = computeYPositions(rightBranches.length);

  const placedBranches = [
    ...leftBranches.map((branch, idx) => ({
      branch,
      side: 'left' as const,
      x: leftCardX,
      y: leftYs[idx],
      index: idx * 2 + 1,
    })),
    ...rightBranches.map((branch, idx) => ({
      branch,
      side: 'right' as const,
      x: rightCardX,
      y: rightYs[idx],
      index: idx * 2 + 2,
    })),
  ];

  const activeBranch = placedBranches.find((b) => b.branch.id === activeBranchId)?.branch || null;
  const centerLines = wrapSvgLines(visual.centerLabel, 18, 2);
  const centerSubLines = visual.centerSublabel ? wrapSvgLines(visual.centerSublabel, 24, 2) : [];

  const handleSelectBranch = (branch: LearnMindMapBranch) => {
    setActiveBranchId(branch.id);
    onSpeakText?.(buildBranchSpokenLine(branch, language));
  };

  const handleSpeakFullMap = () => {
    const intro =
      language === 'english'
        ? `Hey, look at this ${visual.centerLabel} mind map on the board. `
        : `Dekh yaar, board pe ${visual.centerLabel} ka mind map dekho. `;
    const summary = branches
      .map((b, i) => `${i + 1}, ${b.label}: ${b.summary || b.children.join(', ')}.`)
      .join(' ');
    const outro = visual.takeaway ? ` Main takeaway: ${visual.takeaway}` : '';
    onSpeakText?.(`${intro}${summary}${outro}`);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white">{visual.title}</h3>
          {visual.subtitle && <p className="text-xs text-slate-400">{visual.subtitle}</p>}
        </div>
        <div className="flex items-center gap-1.5">
          {onSpeakText && (
            <button
              type="button"
              onClick={handleSpeakFullMap}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-400/35 bg-blue-500/12 px-2.5 text-[11px] font-medium text-blue-100 transition-colors hover:bg-blue-500/20"
            >
              <Volume2 className="h-3.5 w-3.5 text-blue-300" aria-hidden="true" />
              <span>Explain Map</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void downloadBoardSvgAsPng(svgRef.current, visual.title)}
            aria-label="Download mind map PNG"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/12 bg-white/[0.03] px-2.5 text-[11px] font-medium text-slate-200 transition-colors hover:border-white/25 hover:text-white"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Save PNG</span>
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-white/10 bg-[#06080d] p-2">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label={visual.title}
        >
          <defs>
            <pattern id={gridId} width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="1.2" cy="1.2" r="0.85" fill="rgba(255,255,255,0.08)" />
            </pattern>
            <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(59,130,246,0.28)" />
              <stop offset="100%" stopColor="rgba(59,130,246,0)" />
            </radialGradient>
          </defs>

          <rect width={W} height={H} fill={`url(#${gridId})`} />
          <circle cx={cx} cy={cy} r={165} fill={`url(#${glowId})`} />

          {/* Curved Mind-Map Connector Splines */}
          {placedBranches.map(({ branch, side, x, y }) => {
            const palette = MINDMAP_PALETTE[branch.color || 'blue'] || MINDMAP_PALETTE.blue;
            const isSelected = activeBranchId === branch.id;
            const startX = side === 'left' ? cx - centerW / 2 : cx + centerW / 2;
            const startY = cy;
            const endX = side === 'left' ? x + cardW : x;
            const endY = y;
            const midX = (startX + endX) / 2;

            return (
              <g key={`conn-${branch.id}`}>
                <path
                  d={`M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`}
                  fill="none"
                  stroke={palette.stroke}
                  strokeOpacity={isSelected ? 1 : 0.65}
                  strokeWidth={isSelected ? 3 : 2.1}
                  strokeLinecap="round"
                />
                <circle
                  cx={endX}
                  cy={endY}
                  r={isSelected ? 4.5 : 3.5}
                  fill={palette.stroke}
                />
              </g>
            );
          })}

          {/* Branch Cards with Sub-Nodes */}
          {placedBranches.map(({ branch, x, y, index }) => {
            const palette = MINDMAP_PALETTE[branch.color || 'blue'] || MINDMAP_PALETTE.blue;
            const isSelected = activeBranchId === branch.id;
            const titleLines = wrapSvgLines(branch.label, 25, 1);
            const summaryLines = wrapSvgLines(branch.summary, 33, 2);
            const hasChildren = branch.children.length > 0;
            const cardH = hasChildren ? 118 : 88;
            const topY = y - cardH / 2;

            return (
              <g
                key={branch.id}
                onClick={() => handleSelectBranch(branch)}
                className="cursor-pointer"
              >
                <rect
                  x={x}
                  y={topY}
                  width={cardW}
                  height={cardH}
                  rx={12}
                  fill={isSelected ? palette.fill : '#0b0f19'}
                  stroke={palette.stroke}
                  strokeOpacity={isSelected ? 1 : 0.55}
                  strokeWidth={isSelected ? 2.2 : 1.4}
                />

                {/* Step number + Branch title */}
                <text
                  x={x + 14}
                  y={topY + 24}
                  fill={palette.stroke}
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="ui-monospace, monospace"
                >
                  {String(index).padStart(2, '0')}
                </text>
                <text
                  x={x + 36}
                  y={topY + 24}
                  fill="#f8fafc"
                  fontSize="12.5"
                  fontWeight="700"
                  fontFamily="system-ui, -apple-system, sans-serif"
                >
                  {titleLines[0] || branch.label}
                </text>

                {/* Branch summary */}
                {summaryLines.map((line, lIdx) => (
                  <text
                    key={lIdx}
                    x={x + 14}
                    y={topY + 44 + lIdx * 15}
                    fill="#cbd5e1"
                    fontSize="10.8"
                    fontFamily="system-ui, -apple-system, sans-serif"
                  >
                    {line}
                  </text>
                ))}

                {/* Leaf child nodes inside card */}
                {hasChildren && (
                  <g>
                    <line
                      x1={x + 14}
                      y1={topY + 78}
                      x2={x + cardW - 14}
                      y2={topY + 78}
                      stroke="rgba(255,255,255,0.08)"
                      strokeWidth={1}
                    />
                    {branch.children.slice(0, 3).map((child, cIdx) => {
                      const colW = (cardW - 28) / Math.min(branch.children.length, 3);
                      const cxLeaf = x + 14 + cIdx * colW;
                      const labelShort =
                        child.length > 15 ? `${child.slice(0, 14)}…` : child;
                      return (
                        <g key={cIdx}>
                          <rect
                            x={cxLeaf}
                            y={topY + 86}
                            width={Math.max(46, colW - 6)}
                            height={22}
                            rx={6}
                            fill={palette.fill}
                            stroke={palette.stroke}
                            strokeOpacity={0.35}
                            strokeWidth={1}
                          />
                          <text
                            x={cxLeaf + Math.max(46, colW - 6) / 2}
                            y={topY + 100.5}
                            textAnchor="middle"
                            fill={palette.text}
                            fontSize="9.2"
                            fontWeight="600"
                            fontFamily="system-ui, -apple-system, sans-serif"
                          >
                            {labelShort}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                )}
              </g>
            );
          })}

          {/* Central Core Concept Hub */}
          <g
            onClick={handleSpeakFullMap}
            className="cursor-pointer"
          >
            <rect
              x={cx - centerW / 2}
              y={cy - centerH / 2}
              width={centerW}
              height={centerH}
              rx={16}
              fill="#0f172a"
              stroke="#60a5fa"
              strokeWidth={2.4}
            />
            {centerLines.map((line, idx) => (
              <text
                key={idx}
                x={cx}
                y={
                  cy -
                  (centerSubLines.length > 0 ? 12 : 0) -
                  ((centerLines.length - 1) * 9) +
                  idx * 18 +
                  4
                }
                textAnchor="middle"
                fill="#ffffff"
                fontSize="14"
                fontWeight="700"
                fontFamily="system-ui, -apple-system, sans-serif"
              >
                {line}
              </text>
            ))}
            {centerSubLines.map((line, idx) => (
              <text
                key={idx}
                x={cx}
                y={cy + 16 + idx * 13}
                textAnchor="middle"
                fill="#93c5fd"
                fontSize="10.2"
                fontWeight="500"
                fontFamily="ui-monospace, monospace"
              >
                {line}
              </text>
            ))}
          </g>
        </svg>
      </div>

      {/* Interactive Branch Inspection + Takeaway */}
      {activeBranch ? (
        <div className="rounded-xl border border-blue-400/30 bg-blue-500/10 px-3.5 py-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-white">{activeBranch.label}</p>
            {onSpeakText && (
              <button
                type="button"
                onClick={() => onSpeakText(buildBranchSpokenLine(activeBranch, language))}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-200 hover:text-white"
              >
                <Volume2 className="h-3 w-3" aria-hidden="true" />
                <span>Speak again</span>
              </button>
            )}
          </div>
          {activeBranch.summary && (
            <p className="mt-1 leading-relaxed text-slate-200">{activeBranch.summary}</p>
          )}
          {activeBranch.children.length > 0 && (
            <p className="mt-1 text-[11px] text-blue-200/90">
              Key links: {activeBranch.children.join(' · ')}
            </p>
          )}
        </div>
      ) : visual.takeaway ? (
        <p className="text-xs leading-relaxed text-slate-300">
          <span className="font-semibold text-blue-300">Remember: </span>
          {visual.takeaway}
        </p>
      ) : (
        <p className="text-xs text-slate-500">
          Tap any branch on the mind map to hear your friend explain that exact point aloud.
        </p>
      )}
    </div>
  );
}

function InteractiveGraphBoard({ visual }: { visual: LearnGraphVisual }) {
  const clipId = useId();
  const [scaleFactor, setScaleFactor] = useState(1);
  const [hoverCoord, setHoverCoord] = useState<{ x: number; y: number; curveY: number | null } | null>(
    null,
  );

  useEffect(() => {
    setScaleFactor(1);
    setHoverCoord(null);
  }, [visual]);

  const xCenter = (visual.xMin + visual.xMax) / 2;
  const yCenter = (visual.yMin + visual.yMax) / 2;
  const xHalf = ((visual.xMax - visual.xMin) / 2) / scaleFactor;
  const yHalf = ((visual.yMax - visual.yMin) / 2) / scaleFactor;

  const xMin = xCenter - xHalf;
  const xMax = xCenter + xHalf;
  const yMin = yCenter - yHalf;
  const yMax = yCenter + yHalf;

  const W = 580;
  const H = 340;
  const PAD = 42;
  const plotW = W - PAD * 2;
  const plotH = H - PAD * 2;

  const toSvgX = (x: number) => PAD + ((x - xMin) / (xMax - xMin)) * plotW;
  const toSvgY = (y: number) => PAD + ((yMax - y) / (yMax - yMin)) * plotH;

  const compiledCurves = useMemo(
    () =>
      visual.curves.map((curve) => ({
        ...curve,
        fn: compileMathExpression(curve.expression),
      })),
    [visual.curves],
  );

  const curvePaths = useMemo(() => {
    const samples = 280;
    return compiledCurves.map((c) => {
      if (!c.fn) return { ...c, d: '' };
      const segments: string[] = [];
      let inSegment = false;
      let prevY = 0;

      for (let i = 0; i <= samples; i += 1) {
        const x = xMin + (i / samples) * (xMax - xMin);
        const y = c.fn(x);
        const outOfRange = !Number.isFinite(y) || y < yMin - (yMax - yMin) * 2 || y > yMax + (yMax - yMin) * 2;
        const hugeJump = inSegment && Math.abs(y - prevY) > (yMax - yMin) * 1.4;

        if (outOfRange || hugeJump) {
          inSegment = false;
          continue;
        }

        const sx = toSvgX(x);
        const sy = toSvgY(y);
        segments.push(`${inSegment ? 'L' : 'M'} ${sx.toFixed(1)} ${sy.toFixed(1)}`);
        inSegment = true;
        prevY = y;
      }
      return { ...c, d: segments.join(' ') };
    });
  }, [compiledCurves, xMin, xMax, yMin, yMax]);

  const xTicks = useMemo(() => {
    const step = (xMax - xMin) / 6;
    return Array.from({ length: 7 }, (_, i) => Number((xMin + i * step).toFixed(2)));
  }, [xMin, xMax]);

  const yTicks = useMemo(() => {
    const step = (yMax - yMin) / 6;
    return Array.from({ length: 7 }, (_, i) => Number((yMin + i * step).toFixed(2)));
  }, [yMin, yMax]);

  const zeroX = xMin <= 0 && xMax >= 0 ? toSvgX(0) : null;
  const zeroY = yMin <= 0 && yMax >= 0 ? toSvgY(0) : null;

  const handleMouseMove = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const py = ((e.clientY - rect.top) / rect.height) * H;
    if (px < PAD || px > W - PAD || py < PAD || py > H - PAD) {
      setHoverCoord(null);
      return;
    }
    const mathX = xMin + ((px - PAD) / plotW) * (xMax - xMin);
    const mathY = yMax - ((py - PAD) / plotH) * (yMax - yMin);
    const primaryFn = compiledCurves[0]?.fn;
    const curveY = primaryFn ? primaryFn(mathX) : NaN;
    setHoverCoord({
      x: mathX,
      y: mathY,
      curveY: Number.isFinite(curveY) ? curveY : null,
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white">{visual.title}</h3>
          {visual.subtitle && <p className="text-xs text-slate-400">{visual.subtitle}</p>}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setScaleFactor((s) => Math.max(0.5, Number((s / 1.35).toFixed(2))))}
            aria-label="Zoom out graph"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:bg-white/[0.06] hover:text-white"
          >
            <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setScaleFactor((s) => Math.min(4, Number((s * 1.35).toFixed(2))))}
            aria-label="Zoom in graph"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:bg-white/[0.06] hover:text-white"
          >
            <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setScaleFactor(1)}
            aria-label="Reset graph zoom"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:bg-white/[0.06] hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-white/10 bg-[#06080d] p-2">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverCoord(null)}
          className="h-auto w-full select-none"
          role="img"
          aria-label={visual.title}
        >
          <defs>
            <clipPath id={clipId}>
              <rect x={PAD} y={PAD} width={plotW} height={plotH} />
            </clipPath>
          </defs>

          {/* Gridlines */}
          {xTicks.map((t) => {
            const sx = toSvgX(t);
            return (
              <g key={`gx-${t}`}>
                <line x1={sx} y1={PAD} x2={sx} y2={H - PAD} stroke="rgba(255,255,255,0.06)" strokeWidth={1} />
                <text
                  x={sx}
                  y={H - PAD + 16}
                  textAnchor="middle"
                  fill="#94a3b8"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {Math.abs(t) < 0.001 ? '0' : t}
                </text>
              </g>
            );
          })}
          {yTicks.map((t) => {
            const sy = toSvgY(t);
            return (
              <g key={`gy-${t}`}>
                <line x1={PAD} y1={sy} x2={W - PAD} y2={sy} stroke="rgba(255,255,255,0.06)" strokeWidth={1} />
                <text
                  x={PAD - 8}
                  y={sy + 3}
                  textAnchor="end"
                  fill="#94a3b8"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {Math.abs(t) < 0.001 ? '0' : t}
                </text>
              </g>
            );
          })}

          {/* Axes */}
          {zeroX !== null && (
            <line x1={zeroX} y1={PAD} x2={zeroX} y2={H - PAD} stroke="rgba(255,255,255,0.34)" strokeWidth={1.4} />
          )}
          {zeroY !== null && (
            <line x1={PAD} y1={zeroY} x2={W - PAD} y2={zeroY} stroke="rgba(255,255,255,0.34)" strokeWidth={1.4} />
          )}

          {/* Axis Labels */}
          <text x={W - PAD} y={H - 8} textAnchor="end" fill="#cbd5e1" fontSize="11" fontWeight="600">
            {visual.xLabel}
          </text>
          <text x={PAD} y={PAD - 14} textAnchor="start" fill="#cbd5e1" fontSize="11" fontWeight="600">
            {visual.yLabel}
          </text>

          {/* Plotted Curves */}
          <g clipPath={`url(#${clipId})`}>
            {curvePaths.map((curve, idx) =>
              curve.d ? (
                <path
                  key={`${curve.expression}-${idx}`}
                  d={curve.d}
                  fill="none"
                  stroke={curve.color || '#3b82f6'}
                  strokeWidth={2.4}
                  strokeDasharray={curve.dashed ? '6 5' : undefined}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null,
            )}

            {/* Marked Key Points */}
            {(visual.points || []).map((pt, idx) => {
              const sx = toSvgX(pt.x);
              const sy = toSvgY(pt.y);
              if (sx < PAD - 4 || sx > W - PAD + 4 || sy < PAD - 4 || sy > H - PAD + 4) return null;
              return (
                <g key={`pt-${idx}`}>
                  <circle cx={sx} cy={sy} r={5} fill="#06080d" stroke="#60a5fa" strokeWidth={2.2} />
                  {pt.label && (
                    <text
                      x={sx + 8}
                      y={sy - 8}
                      fill="#e2e8f0"
                      fontSize="10.5"
                      fontWeight="600"
                    >
                      {pt.label}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Interactive Hover Crosshair */}
            {hoverCoord && (
              <g>
                <line
                  x1={toSvgX(hoverCoord.x)}
                  y1={PAD}
                  x2={toSvgX(hoverCoord.x)}
                  y2={H - PAD}
                  stroke="rgba(96,165,250,0.45)"
                  strokeDasharray="3 3"
                />
                {hoverCoord.curveY !== null &&
                  hoverCoord.curveY >= yMin &&
                  hoverCoord.curveY <= yMax && (
                    <circle
                      cx={toSvgX(hoverCoord.x)}
                      cy={toSvgY(hoverCoord.curveY)}
                      r={4.5}
                      fill="#3b82f6"
                      stroke="#ffffff"
                      strokeWidth={1.5}
                    />
                  )}
              </g>
            )}
          </g>
        </svg>
      </div>

      {/* Curve Legend + Live Coordinate Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
        <div className="flex flex-wrap items-center gap-3">
          {visual.curves.map((c, idx) => (
            <span key={`${c.label}-${idx}`} className="inline-flex items-center gap-1.5 font-mono text-[11px]">
              <span
                className="inline-block h-2 w-4 rounded-sm"
                style={{ backgroundColor: c.color || '#3b82f6' }}
              />
              <span>{c.label}</span>
            </span>
          ))}
        </div>
        {hoverCoord && (
          <span className="font-mono text-[11px] text-blue-300 tabular-nums">
            x = {hoverCoord.x.toFixed(2)}
            {hoverCoord.curveY !== null ? ` · y = ${hoverCoord.curveY.toFixed(2)}` : ''}
          </span>
        )}
      </div>

      {visual.note && <p className="text-xs leading-relaxed text-slate-400">{visual.note}</p>}
    </div>
  );
}

function renderDiagramNodeShape(node: LearnDiagramNode, isFocused: boolean) {
  const stroke =
    isFocused || node.accent === 'primary'
      ? '#60a5fa'
      : node.accent === 'highlight'
        ? '#e2e8f0'
        : node.accent === 'warn'
          ? '#fbbf24'
          : 'rgba(255,255,255,0.28)';
  const fill =
    node.accent === 'primary'
      ? 'rgba(59,130,246,0.16)'
      : isFocused
        ? 'rgba(59,130,246,0.22)'
        : '#0e121b';

  const w = node.width || 118;
  const h = node.height || 52;

  switch (node.shape) {
    case 'battery':
      return (
        <g>
          <rect x={node.x - 44} y={node.y - 26} width={88} height={52} rx={8} fill={fill} stroke={stroke} strokeWidth={1.6} />
          <line x1={node.x - 10} y1={node.y - 14} x2={node.x - 10} y2={node.y + 14} stroke="#60a5fa" strokeWidth={2.5} />
          <line x1={node.x + 8} y1={node.y - 8} x2={node.x + 8} y2={node.y + 8} stroke="#e2e8f0" strokeWidth={3.2} />
          <text x={node.x - 24} y={node.y - 6} fill="#93c5fd" fontSize="11" fontWeight="700">+</text>
          <text x={node.x + 17} y={node.y - 6} fill="#94a3b8" fontSize="12" fontWeight="700">−</text>
        </g>
      );
    case 'resistor':
      return (
        <g>
          <rect x={node.x - 52} y={node.y - 22} width={104} height={44} rx={8} fill={fill} stroke={stroke} strokeWidth={1.5} />
          <polyline
            points={`${node.x - 36},${node.y} ${node.x - 26},${node.y} ${node.x - 20},${node.y - 10} ${node.x - 10},${node.y + 10} ${node.x},${node.y - 10} ${node.x + 10},${node.y + 10} ${node.x + 20},${node.y - 10} ${node.x + 26},${node.y} ${node.x + 36},${node.y}`}
            fill="none"
            stroke="#60a5fa"
            strokeWidth={2}
            strokeLinejoin="round"
          />
        </g>
      );
    case 'bulb':
      return (
        <g>
          <circle cx={node.x} cy={node.y} r={24} fill={fill} stroke={stroke} strokeWidth={1.8} />
          <line x1={node.x - 10} y1={node.y - 10} x2={node.x + 10} y2={node.y + 10} stroke="#e2e8f0" strokeWidth={1.8} />
          <line x1={node.x + 10} y1={node.y - 10} x2={node.x - 10} y2={node.y + 10} stroke="#e2e8f0" strokeWidth={1.8} />
        </g>
      );
    case 'lens':
      return (
        <path
          d={`M ${node.x} ${node.y - 44} Q ${node.x + 22} ${node.y} ${node.x} ${node.y + 44} Q ${node.x - 22} ${node.y} ${node.x} ${node.y - 44} Z`}
          fill="rgba(59,130,246,0.16)"
          stroke="#60a5fa"
          strokeWidth={2}
        />
      );
    case 'mirror':
      return (
        <path
          d={`M ${node.x - 12} ${node.y - 44} Q ${node.x + 18} ${node.y} ${node.x - 12} ${node.y + 44}`}
          fill="none"
          stroke="#60a5fa"
          strokeWidth={3}
        />
      );
    case 'circle':
      return <circle cx={node.x} cy={node.y} r={Math.min(w, h) * 0.62} fill={fill} stroke={stroke} strokeWidth={1.7} />;
    case 'ellipse':
      return <ellipse cx={node.x} cy={node.y} rx={w * 0.52} ry={h * 0.55} fill={fill} stroke={stroke} strokeWidth={1.7} />;
    case 'diamond':
      return (
        <polygon
          points={`${node.x},${node.y - h * 0.58} ${node.x + w * 0.54},${node.y} ${node.x},${node.y + h * 0.58} ${node.x - w * 0.54},${node.y}`}
          fill={fill}
          stroke={stroke}
          strokeWidth={1.7}
        />
      );
    case 'label':
      return null;
    default:
      return (
        <rect
          x={node.x - w / 2}
          y={node.y - h / 2}
          width={w}
          height={h}
          rx={10}
          fill={fill}
          stroke={stroke}
          strokeWidth={1.6}
        />
      );
  }
}

function InteractiveDiagramBoard({ visual }: { visual: LearnDiagramVisual }) {
  const rawUid = useId();
  const arrowId = `conan-arrow-${rawUid}`;
  const gridId = `conan-grid-${rawUid}`;
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
  const nodeMap = useMemo(() => new Map(visual.nodes.map((n) => [n.id, n])), [visual.nodes]);
  const focusedNode = focusedNodeId ? nodeMap.get(focusedNodeId) || null : null;

  useEffect(() => {
    setFocusedNodeId(null);
  }, [visual]);

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-white">{visual.title}</h3>
        {visual.subtitle && <p className="text-xs text-slate-400">{visual.subtitle}</p>}
      </div>

      <div className="overflow-hidden rounded-xl border border-white/10 bg-[#06080d] p-2">
        <svg viewBox="0 0 600 380" className="h-auto w-full select-none" role="img" aria-label={visual.title}>
          <defs>
            <marker
              id={arrowId}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#60a5fa" />
            </marker>
          </defs>

          {/* Subtle blueprint dot grid */}
          <pattern id={gridId} width="24" height="24" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="0.8" fill="rgba(255,255,255,0.08)" />
          </pattern>
          <rect width="600" height="380" fill={`url(#${gridId})`} />

          {/* Edges */}
          {visual.edges.map((edge, idx) => {
            const from = nodeMap.get(edge.from);
            const to = nodeMap.get(edge.to);
            if (!from || !to) return null;
            const dx = to.x - from.x;
            const dy = to.y - from.y;
            const dist = Math.hypot(dx, dy) || 1;
            const ux = dx / dist;
            const uy = dy / dist;
            const startOffset = 34;
            const endOffset = 36;
            const x1 = from.x + ux * Math.min(startOffset, dist * 0.35);
            const y1 = from.y + uy * Math.min(startOffset, dist * 0.35);
            const x2 = to.x - ux * Math.min(endOffset, dist * 0.35);
            const y2 = to.y - uy * Math.min(endOffset, dist * 0.35);
            const midX = (x1 + x2) / 2;
            const midY = (y1 + y2) / 2;
            const highlighted = focusedNodeId === edge.from || focusedNodeId === edge.to;

            return (
              <g key={`edge-${idx}`}>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={highlighted ? '#60a5fa' : 'rgba(148,163,184,0.65)'}
                  strokeWidth={highlighted ? 2.2 : 1.6}
                  strokeDasharray={edge.style === 'dashed' ? '5 4' : undefined}
                  markerEnd={
                    edge.style === 'arrow' || edge.style === 'double-arrow'
                      ? `url(#${arrowId})`
                      : undefined
                  }
                  markerStart={edge.style === 'double-arrow' ? `url(#${arrowId})` : undefined}
                />
                {edge.label && (
                  <g>
                    <rect
                      x={midX - Math.min(68, edge.label.length * 3.5 + 8)}
                      y={midY - 11}
                      width={Math.min(136, edge.label.length * 7 + 16)}
                      height={18}
                      rx={4}
                      fill="#06080d"
                      fillOpacity={0.9}
                    />
                    <text
                      x={midX}
                      y={midY + 2}
                      textAnchor="middle"
                      fill="#cbd5e1"
                      fontSize="10"
                      fontWeight="500"
                    >
                      {edge.label}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Nodes */}
          {visual.nodes.map((node) => {
            const isFocused = focusedNodeId === node.id;
            const isSymbolic =
              node.shape === 'battery' ||
              node.shape === 'resistor' ||
              node.shape === 'bulb' ||
              node.shape === 'lens' ||
              node.shape === 'mirror';

            return (
              <g
                key={node.id}
                onMouseEnter={() => setFocusedNodeId(node.id)}
                onMouseLeave={() => setFocusedNodeId(null)}
                onClick={() => setFocusedNodeId((cur) => (cur === node.id ? null : node.id))}
                className="cursor-pointer"
              >
                {renderDiagramNodeShape(node, isFocused)}
                <text
                  x={node.x}
                  y={isSymbolic ? node.y + 40 : node.sublabel ? node.y - 3 : node.y + 4}
                  textAnchor="middle"
                  fill="#f8fafc"
                  fontSize="11.5"
                  fontWeight="600"
                >
                  {node.label}
                </text>
                {node.sublabel && (
                  <text
                    x={node.x}
                    y={isSymbolic ? node.y + 54 : node.y + 13}
                    textAnchor="middle"
                    fill="#94a3b8"
                    fontSize="9.5"
                  >
                    {node.sublabel}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {focusedNode ? (
        <p className="text-xs text-blue-300">
          Selected: <span className="font-semibold text-white">{focusedNode.label}</span>
          {focusedNode.sublabel ? ` — ${focusedNode.sublabel}` : ''}
        </p>
      ) : visual.caption ? (
        <p className="text-xs leading-relaxed text-slate-400">{visual.caption}</p>
      ) : (
        <p className="text-xs text-slate-500">Hover or tap any component to inspect its connections.</p>
      )}
    </div>
  );
}

function StepsBoard({ visual }: { visual: LearnStepsVisual }) {
  const [visibleCount, setVisibleCount] = useState(visual.steps.length);

  useEffect(() => {
    setVisibleCount(visual.steps.length);
  }, [visual]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white">{visual.title}</h3>
          {visual.subtitle && <p className="text-xs text-slate-400">{visual.subtitle}</p>}
        </div>
        {visual.steps.length > 1 && (
          <div className="flex items-center gap-1.5">
            {visibleCount < visual.steps.length ? (
              <button
                type="button"
                onClick={() => setVisibleCount((c) => Math.min(visual.steps.length, c + 1))}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-blue-500 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-400"
              >
                <span>Next Step</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setVisibleCount(1)}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/12 px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-white/[0.06] hover:text-white"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Step-by-step Mode</span>
              </button>
            )}
          </div>
        )}
      </div>

      {visual.given && visual.given.length > 0 && (
        <div className="rounded-xl border border-white/10 bg-[#0b0e16] px-3.5 py-2.5">
          <p className="text-[11px] font-semibold text-slate-400">Given</p>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-slate-100">
            {visual.given.map((g, idx) => (
              <span key={idx}>{g}</span>
            ))}
          </div>
        </div>
      )}

      <ol className="space-y-2.5">
        {visual.steps.slice(0, visibleCount).map((step) => (
          <li
            key={step.stepNumber}
            className="rounded-xl border border-white/10 bg-[#0b0e16] p-3.5"
          >
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-xs font-semibold text-white">
                <span className="mr-2 font-mono text-blue-400 tabular-nums">
                  {String(step.stepNumber).padStart(2, '0')}.
                </span>
                {step.title}
              </p>
              {step.result && (
                <span className="font-mono text-xs font-medium text-blue-300">{step.result}</span>
              )}
            </div>
            {step.expression && (
              <div className="mt-2 rounded-lg border border-white/8 bg-[#06080d] px-3 py-2 text-sm text-slate-100">
                <ConanMarkdownRenderer content={`$$${step.expression.replace(/^\$\$|\$\$$/g, '')}$$`} />
              </div>
            )}
            <p className="mt-2 text-xs leading-relaxed text-slate-300">{step.explanation}</p>
          </li>
        ))}
      </ol>

      {visual.finalAnswer && visibleCount >= visual.steps.length && (
        <div className="rounded-xl border border-blue-400/35 bg-blue-500/10 px-4 py-3">
          <p className="text-[11px] font-semibold text-blue-300">Final Answer</p>
          <p className="mt-1 text-sm font-semibold text-white">{visual.finalAnswer}</p>
        </div>
      )}
    </div>
  );
}

function FlowchartBoard({
  visual,
  language,
  onSpeakText,
}: {
  visual: LearnFlowchartVisual;
  language: LearnLanguage;
  onSpeakText?: (text: string) => void;
}) {
  const uid = useId();
  const arrowId = `fc-arrow-${uid}`;
  const gridId = `fc-grid-${uid}`;
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  useEffect(() => {
    setActiveIdx(null);
  }, [visual]);

  const steps = visual.steps.slice(0, 8);
  const W = 680;
  const nodeW = 420;
  const nodeH = 74;
  const gapY = 38;
  const startTop = 28;
  const H = startTop * 2 + steps.length * nodeH + Math.max(0, steps.length - 1) * gapY;
  const nodeX = (W - nodeW) / 2;

  const paletteCycle: Array<NonNullable<LearnMindMapBranch['color']>> = [
    'blue',
    'cyan',
    'emerald',
    'amber',
    'violet',
    'rose',
  ];

  const speakStep = (idx: number) => {
    const s = steps[idx];
    if (!s || !onSpeakText) return;
    const prefix =
      language === 'english'
        ? `Step ${idx + 1}, ${s.title}. `
        : `Step ${idx + 1} dekho, ${s.title}. `;
    const branchText = s.branch ? ` (${s.branch})` : '';
    onSpeakText(`${prefix}${s.detail}${branchText}`);
  };

  const speakAllSteps = () => {
    if (!onSpeakText) return;
    const intro =
      language === 'english'
        ? `Hey, follow this flowchart for ${visual.title} from top to bottom. `
        : `Dekh yaar, ${visual.title} ka flowchart upar se neeche follow karo. `;
    const body = steps
      .map((s, idx) => `Step ${idx + 1}, ${s.title}: ${s.detail}.`)
      .join(' ');
    onSpeakText(`${intro}${body}`);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white">{visual.title}</h3>
          {visual.subtitle && <p className="text-xs text-slate-400">{visual.subtitle}</p>}
        </div>
        <div className="flex items-center gap-1.5">
          {onSpeakText && (
            <button
              type="button"
              onClick={speakAllSteps}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-400/35 bg-blue-500/12 px-2.5 text-[11px] font-medium text-blue-100 transition-colors hover:bg-blue-500/20"
            >
              <Volume2 className="h-3.5 w-3.5 text-blue-300" aria-hidden="true" />
              <span>Explain Flow</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void downloadBoardSvgAsPng(svgRef.current, visual.title)}
            aria-label="Download flowchart PNG"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/12 bg-white/[0.03] px-2.5 text-[11px] font-medium text-slate-200 transition-colors hover:border-white/25 hover:text-white"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Save PNG</span>
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-white/10 bg-[#06080d] p-2">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label={visual.title}
        >
          <defs>
            <pattern id={gridId} width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="1.2" cy="1.2" r="0.85" fill="rgba(255,255,255,0.08)" />
            </pattern>
            <marker
              id={arrowId}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto"
            >
              <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#60a5fa" />
            </marker>
          </defs>

          <rect width={W} height={H} fill={`url(#${gridId})`} />

          {steps.map((step, idx) => {
            const topY = startTop + idx * (nodeH + gapY);
            const palette = MINDMAP_PALETTE[paletteCycle[idx % paletteCycle.length]];
            const isSelected = activeIdx === idx;
            const isFirst = idx === 0;
            const isLast = idx === steps.length - 1;
            const titleLine = wrapSvgLines(step.title, 40, 1)[0] || step.title;
            const detailLines = wrapSvgLines(step.detail, 56, 2);

            return (
              <g key={step.id || idx}>
                {/* Flow Connector Arrow to Next Stage */}
                {idx < steps.length - 1 && (
                  <g>
                    <line
                      x1={W / 2}
                      y1={topY + nodeH}
                      x2={W / 2}
                      y2={topY + nodeH + gapY - 3}
                      stroke="#60a5fa"
                      strokeOpacity={0.8}
                      strokeWidth={2.2}
                      markerEnd={`url(#${arrowId})`}
                    />
                  </g>
                )}

                {/* Optional Branch / Condition Callout on Right */}
                {step.branch && (
                  <g>
                    <line
                      x1={nodeX + nodeW}
                      y1={topY + nodeH / 2}
                      x2={nodeX + nodeW + 18}
                      y2={topY + nodeH / 2}
                      stroke={palette.stroke}
                      strokeDasharray="3 3"
                      strokeWidth={1.4}
                    />
                    <rect
                      x={nodeX + nodeW + 18}
                      y={topY + nodeH / 2 - 14}
                      width={104}
                      height={28}
                      rx={8}
                      fill={palette.fill}
                      stroke={palette.stroke}
                      strokeOpacity={0.5}
                      strokeWidth={1.2}
                    />
                    <text
                      x={nodeX + nodeW + 70}
                      y={topY + nodeH / 2 + 3.5}
                      textAnchor="middle"
                      fill={palette.text}
                      fontSize="9.5"
                      fontWeight="600"
                      fontFamily="system-ui, -apple-system, sans-serif"
                    >
                      {step.branch.length > 15 ? `${step.branch.slice(0, 14)}…` : step.branch}
                    </text>
                  </g>
                )}

                {/* Stage Box */}
                <g
                  onClick={() => {
                    setActiveIdx(idx);
                    speakStep(idx);
                  }}
                  className="cursor-pointer"
                >
                  <rect
                    x={nodeX}
                    y={topY}
                    width={nodeW}
                    height={nodeH}
                    rx={isFirst || isLast ? 22 : 12}
                    fill={isSelected ? palette.fill : '#0b0f19'}
                    stroke={palette.stroke}
                    strokeOpacity={isSelected ? 1 : 0.65}
                    strokeWidth={isSelected ? 2.4 : 1.5}
                  />

                  <circle
                    cx={nodeX + 24}
                    cy={topY + 24}
                    r={11}
                    fill={palette.fill}
                    stroke={palette.stroke}
                    strokeWidth={1.3}
                  />
                  <text
                    x={nodeX + 24}
                    y={topY + 27.5}
                    textAnchor="middle"
                    fill={palette.text}
                    fontSize="10"
                    fontWeight="700"
                    fontFamily="ui-monospace, monospace"
                  >
                    {idx + 1}
                  </text>

                  <text
                    x={nodeX + 44}
                    y={topY + 28}
                    fill="#f8fafc"
                    fontSize="12.5"
                    fontWeight="700"
                    fontFamily="system-ui, -apple-system, sans-serif"
                  >
                    {titleLine}
                  </text>

                  {detailLines.map((line, lIdx) => (
                    <text
                      key={lIdx}
                      x={nodeX + 44}
                      y={topY + 46 + lIdx * 14}
                      fill="#cbd5e1"
                      fontSize="10.8"
                      fontFamily="system-ui, -apple-system, sans-serif"
                    >
                      {line}
                    </text>
                  ))}
                </g>
              </g>
            );
          })}
        </svg>
      </div>

      <p className="text-xs text-slate-500">
        Tap any flowchart step to hear that step explained aloud.
      </p>
    </div>
  );
}

function TableBoard({ visual }: { visual: LearnTableVisual }) {
  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-white">{visual.title}</h3>
        {visual.subtitle && <p className="text-xs text-slate-400">{visual.subtitle}</p>}
      </div>
      <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#0b0e16]">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-white/10 bg-white/[0.03]">
              {visual.headers.map((h, i) => (
                <th key={i} className="px-3.5 py-2.5 font-semibold text-white">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/8 text-slate-300">
            {visual.rows.map((row, rIdx) => (
              <tr key={rIdx} className="hover:bg-white/[0.02]">
                {row.map((cell, cIdx) => (
                  <td key={cIdx} className="px-3.5 py-2.5 align-top leading-relaxed">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {visual.caption && <p className="text-xs text-slate-400">{visual.caption}</p>}
    </div>
  );
}

function TimelineBoard({ visual }: { visual: LearnTimelineVisual }) {
  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-white">{visual.title}</h3>
        {visual.subtitle && <p className="text-xs text-slate-400">{visual.subtitle}</p>}
      </div>
      <ol className="relative space-y-4 border-l border-white/15 pl-5">
        {visual.events.map((ev, idx) => (
          <li key={idx} className="relative">
            <span
              aria-hidden="true"
              className="absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full border border-blue-400 bg-[#06080d]"
            />
            <p className="font-mono text-[11px] font-semibold text-blue-400 tabular-nums">
              {ev.period}
            </p>
            <p className="mt-0.5 text-xs font-semibold text-white">{ev.title}</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">{ev.detail}</p>
            {ev.significance && (
              <p className="mt-1 text-[11px] text-slate-400">Impact: {ev.significance}</p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function EquationsBoard({ visual }: { visual: LearnEquationsVisual }) {
  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-white">{visual.title}</h3>
        {visual.subtitle && <p className="text-xs text-slate-400">{visual.subtitle}</p>}
      </div>
      <div className="space-y-3">
        {visual.equations.map((eq, idx) => (
          <div key={idx} className="rounded-xl border border-white/10 bg-[#0b0e16] p-3.5">
            <p className="text-xs font-semibold text-white">{eq.name}</p>
            <div className="mt-2 rounded-lg border border-white/8 bg-[#06080d] px-3 py-2 text-slate-100">
              <ConanMarkdownRenderer content={`$$${eq.latex.replace(/^\$\$|\$\$$/g, '')}$$`} />
            </div>
            {eq.note && <p className="mt-2 text-xs text-slate-400">{eq.note}</p>}
            {eq.variables.length > 0 && (
              <div className="mt-2.5 divide-y divide-white/8 border-t border-white/8 pt-1 text-xs">
                {eq.variables.map((v, vIdx) => (
                  <div key={vIdx} className="flex items-baseline justify-between gap-3 py-1.5">
                    <span className="font-mono font-semibold text-blue-300">{v.symbol}</span>
                    <span className="flex-1 text-slate-300">{v.meaning}</span>
                    {v.unit && (
                      <span className="font-mono text-[11px] text-slate-400">{v.unit}</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

interface LearnTeachingBoardProps {
  visual: LearnBoardVisual;
  topic?: string;
  language?: LearnLanguage;
  hasLesson: boolean;
  isTeaching: boolean;
  onRequestDiagram: () => void;
  onSpeakBoardText?: (text: string) => void;
}

export function LearnTeachingBoard({
  visual,
  topic,
  language = 'hinglish',
  hasLesson,
  isTeaching,
  onRequestDiagram,
  onSpeakBoardText,
}: LearnTeachingBoardProps) {
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (visual.kind === 'none') {
      setExpanded(false);
    }
  }, [visual.kind]);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expanded]);

  const kindDisplayLabel =
    visual.kind === 'mindmap'
      ? 'Mind Map'
      : visual.kind === 'flowchart'
        ? 'Flowchart'
        : visual.kind.charAt(0).toUpperCase() + visual.kind.slice(1);

  const renderContent = () => {
    switch (visual.kind) {
      case 'mindmap':
        return (
          <MindMapBoard
            visual={visual}
            language={language}
            onSpeakText={onSpeakBoardText}
          />
        );
      case 'graph':
        return <InteractiveGraphBoard visual={visual} />;
      case 'diagram':
        return <InteractiveDiagramBoard visual={visual} />;
      case 'steps':
        return <StepsBoard visual={visual} />;
      case 'flowchart':
        return (
          <FlowchartBoard
            visual={visual}
            language={language}
            onSpeakText={onSpeakBoardText}
          />
        );
      case 'table':
        return <TableBoard visual={visual} />;
      case 'timeline':
        return <TimelineBoard visual={visual} />;
      case 'equations':
        return <EquationsBoard visual={visual} />;
      default:
        return (
          <div className="flex h-full min-h-[200px] flex-col items-center justify-center px-4 py-8 text-center">
            <p className="text-sm font-medium text-slate-200">
              {hasLesson ? 'Ready for a visual mind map' : 'Visual Mind-Map & Flowchart Board'}
            </p>
            <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-slate-400">
              {hasLesson
                ? `Want a mind map or flowchart image for ${topic || 'this topic'} right on the board?`
                : 'Mind maps, visual flowcharts, coordinate graphs, and step-by-step diagrams appear here automatically while CONAN teaches beside you by voice.'}
            </p>
            {hasLesson && (
              <button
                type="button"
                disabled={isTeaching}
                onClick={onRequestDiagram}
                className="mt-4 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-blue-400/40 bg-blue-500/12 px-3.5 py-1.5 text-xs font-medium text-blue-200 transition-colors hover:bg-blue-500/20 disabled:opacity-50"
              >
                <span>Generate Mind Map</span>
              </button>
            )}
          </div>
        );
    }
  };

  return (
    <>
      <div className="relative flex h-full min-h-0 flex-col bg-[#080a0f]">
        {visual.kind !== 'none' && (
          <div className="flex items-center justify-between border-b border-white/8 px-4 py-2">
            <span className="text-xs font-medium text-slate-400">
              Teaching Board · {kindDisplayLabel}
            </span>
            <button
              type="button"
              onClick={() => setExpanded(true)}
              aria-label="Expand teaching board"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 px-2 text-xs text-slate-300 hover:bg-white/[0.06] hover:text-white"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Expand</span>
            </button>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{renderContent()}</div>
      </div>

      {/* Fullscreen Board Modal */}
      {expanded && visual.kind !== 'none' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Expanded teaching board"
          onClick={() => setExpanded(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 sm:p-8"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#080a0f]"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
              <span className="text-xs font-semibold text-white">Tutor Display Mode · Teaching Board</span>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/12 px-2.5 text-xs text-slate-200 hover:bg-white/[0.08]"
              >
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Close</span>
              </button>
            </div>
            <div className="overflow-y-auto p-5">{renderContent()}</div>
          </div>
        </div>
      )}
    </>
  );
}
