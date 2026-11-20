import { useState } from 'react';
import { motion } from 'motion/react';
import { Eye, Layers, Sparkles } from 'lucide-react';
import type { ChapterNotesData, SubjectId } from '../types/studyverse';

interface ChapterDiagramViewerProps {
  subjectId: SubjectId;
  notes: ChapterNotesData;
}

const SUBJECT_ACCENT: Record<SubjectId, { stroke: string; fillSoft: string; badge: string }> = {
  maths: {
    stroke: '#60a5fa',
    fillSoft: 'rgba(59, 130, 246, 0.16)',
    badge: '#93c5fd',
  },
  science: {
    stroke: '#34d399',
    fillSoft: 'rgba(16, 185, 129, 0.16)',
    badge: '#6ee7b7',
  },
  'social-science': {
    stroke: '#e5c158',
    fillSoft: 'rgba(229, 193, 88, 0.16)',
    badge: '#f8e7b0',
  },
};

// Accurate simplified geographic SVG silhouette of India in 0..640 x 0..340 viewport (centred x=170..470)
const INDIA_OUTLINE_PATH =
  'M 294 26 L 318 22 L 336 32 L 328 52 L 344 64 L 352 78 L 368 88 L 386 94 L 392 104 L 414 102 L 424 94 L 444 96 L 456 84 L 468 92 L 460 112 L 450 124 L 444 142 L 434 134 L 426 116 L 404 114 L 392 126 L 398 144 L 390 160 L 372 174 L 356 196 L 334 216 L 316 242 L 312 276 L 296 306 L 284 316 L 274 298 L 266 266 L 258 232 L 248 198 L 242 164 L 222 158 L 204 146 L 214 132 L 226 124 L 214 112 L 228 96 L 244 82 L 262 66 L 274 44 Z';

interface PinPoint {
  x: number;
  y: number;
  name: string;
  sub?: string;
  calloutIdx?: string;
}

function CalloutBadge({
  x,
  y,
  num,
  active,
  accent,
}: {
  x: number | string;
  y: number | string;
  num: string;
  active: boolean;
  accent: string;
}) {
  const cx = Number(x);
  const cy = Number(y);
  return (
    <g>
      <circle
        cx={cx}
        cy={cy}
        r={active ? 11 : 9}
        fill={active ? accent : '#0a0d16'}
        stroke={accent}
        strokeWidth={active ? 2 : 1.5}
      />
      <text
        x={cx}
        y={cy + 3.5}
        textAnchor="middle"
        fontSize="10"
        fontWeight="700"
        fill={active ? '#05070d' : accent}
        fontFamily="monospace"
      >
        {num}
      </text>
    </g>
  );
}

function IndiaMapGraphic({
  title,
  pins,
  regions,
  activeId,
  accent,
}: {
  title: string;
  pins: PinPoint[];
  regions?: { cx: number; cy: number; rx: number; ry: number; label: string; color: string }[];
  activeId: string | null;
  accent: string;
}) {
  return (
    <g>
      <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent} letterSpacing="1.6">
        {title}
      </text>
      <text x="20" y="42" fontSize="10" fill="#94a3b8">
        CBSE Board Map Schematic
      </text>

      {/* Subtle lat/long lines */}
      <line x1="175" y1="70" x2="485" y2="70" stroke="#1e293b" strokeDasharray="3 4" />
      <line x1="175" y1="170" x2="485" y2="170" stroke="#1e293b" strokeDasharray="3 4" />
      <line x1="175" y1="265" x2="485" y2="265" stroke="#1e293b" strokeDasharray="3 4" />

      {/* India Outline */}
      <path
        d={INDIA_OUTLINE_PATH}
        fill="rgba(229, 193, 88, 0.06)"
        stroke={accent}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />

      {/* Optional soil / crop shaded zones */}
      {regions?.map((reg) => (
        <g key={reg.label}>
          <ellipse
            cx={reg.cx}
            cy={reg.cy}
            rx={reg.rx}
            ry={reg.ry}
            fill={reg.color}
            opacity="0.32"
            stroke={reg.color}
            strokeDasharray="3 2"
          />
          <text
            x={reg.cx}
            y={reg.cy + 3}
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="600"
            fill="#f4f1ea"
          >
            {reg.label}
          </text>
        </g>
      ))}

      {/* Pins */}
      {pins.map((pin, idx) => {
        const isActive = Boolean(activeId && pin.calloutIdx === activeId);
        const alignLeft = pin.x < 290;
        const labelX = alignLeft ? pin.x - 10 : pin.x + 10;
        return (
          <g key={`${pin.name}-${idx}`}>
            <circle
              cx={pin.x}
              cy={pin.y}
              r={isActive ? 6 : 4.2}
              fill={isActive ? '#f8e7b0' : accent}
              stroke="#05070d"
              strokeWidth="1.5"
            />
            <text
              x={labelX}
              y={pin.y + 3}
              textAnchor={alignLeft ? 'end' : 'start'}
              fontSize={isActive ? '10.5' : '9.5'}
              fontWeight={isActive ? '700' : '600'}
              fill={isActive ? '#f8e7b0' : '#e2e8f0'}
            >
              {pin.name}
            </text>
            {pin.sub && (
              <text
                x={labelX}
                y={pin.y + 13}
                textAnchor={alignLeft ? 'end' : 'start'}
                fontSize="8"
                fill="#94a3b8"
              >
                {pin.sub}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}

function FlowCardsGraphic({
  nodes,
  edges,
  activeId,
  accent,
}: {
  nodes: { x: number; y: number; w: number; h: number; title: string; sub: string; calloutIdx?: string }[];
  edges: [number, number][];
  activeId: string | null;
  accent: string;
}) {
  return (
    <g>
      <defs>
        <marker
          id="sv-arrow"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 10 5 L 0 9 z" fill={accent} />
        </marker>
      </defs>

      {edges.map(([fromIdx, toIdx], idx) => {
        const a = nodes[fromIdx];
        const b = nodes[toIdx];
        if (!a || !b) return null;
        const x1 = a.x + a.w / 2;
        const y1 = a.y + a.h / 2;
        const x2 = b.x + b.w / 2;
        const y2 = b.y + b.h / 2;
        return (
          <line
            key={idx}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={accent}
            strokeOpacity="0.55"
            strokeWidth="1.6"
            markerEnd="url(#sv-arrow)"
          />
        );
      })}

      {nodes.map((node, idx) => {
        const isActive = Boolean(activeId && node.calloutIdx === activeId);
        return (
          <g key={idx}>
            <rect
              x={node.x}
              y={node.y}
              width={node.w}
              height={node.h}
              rx="10"
              fill={isActive ? 'rgba(229, 193, 88, 0.16)' : '#0a0d16'}
              stroke={isActive ? '#f8e7b0' : accent}
              strokeWidth={isActive ? 2 : 1.2}
            />
            <text
              x={node.x + node.w / 2}
              y={node.y + 24}
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="700"
              fill={isActive ? '#f8e7b0' : '#f4f1ea'}
            >
              {node.title}
            </text>
            <text
              x={node.x + node.w / 2}
              y={node.y + 42}
              textAnchor="middle"
              fontSize="9.5"
              fill="#cbd5e1"
            >
              {node.sub}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function renderChapterSpecificSvg(
  chapterId: string,
  accent: string,
  activeId: string | null,
) {
  switch (chapterId) {
    // ======================== MATHS (14 CHAPTERS) ========================
    case 'm-1':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>PRIME FACTOR TREE & IRRATIONALITY LOGIC</text>
          {/* Factor tree for 510 */}
          <circle cx="170" cy="65" r="22" fill="#0a0d16" stroke={accent} strokeWidth="2" />
          <text x="170" y="69" textAnchor="middle" fontSize="12" fontWeight="700" fill="#f4f1ea">510</text>
          <line x1="154" y1="82" x2="105" y2="122" stroke={accent} />
          <line x1="186" y1="82" x2="235" y2="122" stroke={accent} />
          <circle cx="100" cy="136" r="18" fill="rgba(16,185,129,0.2)" stroke="#34d399" strokeWidth="1.6" />
          <text x="100" y="140" textAnchor="middle" fontSize="12" fontWeight="700" fill="#6ee7b7">2</text>
          <circle cx="240" cy="136" r="20" fill="#0a0d16" stroke={accent} />
          <text x="240" y="140" textAnchor="middle" fontSize="11.5" fill="#f4f1ea">255</text>
          <line x1="226" y1="152" x2="180" y2="194" stroke={accent} />
          <line x1="254" y1="152" x2="295" y2="194" stroke={accent} />
          <circle cx="175" cy="208" r="18" fill="rgba(16,185,129,0.2)" stroke="#34d399" />
          <text x="175" y="212" textAnchor="middle" fontSize="12" fontWeight="700" fill="#6ee7b7">3</text>
          <circle cx="300" cy="208" r="18" fill="#0a0d16" stroke={accent} />
          <text x="300" y="212" textAnchor="middle" fontSize="11.5" fill="#f4f1ea">85</text>
          <line x1="288" y1="223" x2="245" y2="265" stroke={accent} />
          <line x1="312" y1="223" x2="352" y2="265" stroke={accent} />
          <circle cx="242" cy="280" r="18" fill="rgba(16,185,129,0.2)" stroke="#34d399" />
          <text x="242" y="284" textAnchor="middle" fontSize="12" fontWeight="700" fill="#6ee7b7">5</text>
          <circle cx="355" cy="280" r="18" fill="rgba(16,185,129,0.2)" stroke="#34d399" />
          <text x="355" y="284" textAnchor="middle" fontSize="12" fontWeight="700" fill="#6ee7b7">17</text>
          {/* Contradiction box on right */}
          <rect x="415" y="70" width="200" height="205" rx="12" fill="#0a0d16" stroke={accent} strokeWidth="1.4" />
          <text x="515" y="96" textAnchor="middle" fontSize="11" fontWeight="700" fill="#e5c158">√p IRRATIONALITY FLOW</text>
          <text x="430" y="124" fontSize="10" fill="#e2e8f0">1. Assume √5 = a/b (coprime)</text>
          <text x="430" y="152" fontSize="10" fill="#e2e8f0">2. a² = 5b² ⇒ 5 | a² ⇒ 5 | a</text>
          <text x="430" y="180" fontSize="10" fill="#e2e8f0">3. Put a = 5c ⇒ b² = 5c²</text>
          <text x="430" y="208" fontSize="10" fill="#e2e8f0">4. 5 | b² ⇒ 5 | b (Contradiction!)</text>
          <text x="430" y="244" fontSize="10" fontWeight="700" fill="#6ee7b7">∴ HCF(a,b) ≥ 5 ≠ 1 ⇒ Irrational</text>
          <CalloutBadge x="170" y="34" num="1" active={activeId === '1'} accent={accent} />
          <CalloutBadge x="100" y="172" num="2" active={activeId === '2'} accent={accent} />
          <CalloutBadge x="355" y="314" num="3" active={activeId === '3'} accent={accent} />
          <CalloutBadge x="598" y="84" num="4" active={activeId === '4'} accent={accent} />
        </g>
      );

    case 'm-2':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>PARABOLA y = ax² + bx + c (UPWARD, a &gt; 0)</text>
          {/* Axes */}
          <line x1="70" y1="220" x2="570" y2="220" stroke="#64748b" strokeWidth="1.5" />
          <line x1="250" y1="45" x2="250" y2="310" stroke="#64748b" strokeWidth="1.5" />
          <text x="562" y="212" fontSize="10" fill="#94a3b8">X</text>
          <text x="258" y="55" fontSize="10" fill="#94a3b8">Y</text>
          {/* Parabola path crossing x-axis at x=190 (alpha) and x=430 (beta), vertex at (310, 290) */}
          <path
            d="M 135 55 Q 310 520 485 55"
            fill="none"
            stroke={accent}
            strokeWidth="2.8"
          />
          {/* Axis of symmetry */}
          <line x1="310" y1="60" x2="310" y2="305" stroke="#e5c158" strokeDasharray="4 4" />
          {/* Key points */}
          <circle cx="195" cy="220" r="6" fill="#34d399" />
          <text x="165" y="206" fontSize="10.5" fontWeight="700" fill="#6ee7b7">(α, 0)</text>
          <circle cx="425" cy="220" r="6" fill="#34d399" />
          <text x="435" y="206" fontSize="10.5" fontWeight="700" fill="#6ee7b7">(β, 0)</text>
          <circle cx="310" cy="288" r="6" fill="#e5c158" />
          <text x="318" y="302" fontSize="10" fontWeight="700" fill="#f8e7b0">Vertex (-b/2a, -D/4a)</text>
          <circle cx="250" cy="255" r="5" fill="#f43f5e" />
          <text x="258" y="260" fontSize="9.5" fill="#fda4af">(0, c)</text>
          <CalloutBadge x="195" y="242" num="1" active={activeId === '1'} accent={accent} />
          <CalloutBadge x="425" y="242" num="2" active={activeId === '2'} accent={accent} />
          <CalloutBadge x="310" y="320" num="3" active={activeId === '3'} accent={accent} />
          <CalloutBadge x="225" y="260" num="4" active={activeId === '4'} accent={accent} />
        </g>
      );

    case 'm-3':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>PAIR OF LINEAR EQUATIONS: 3 CONSISTENCY CASES</text>
          {/* Panel 1: Intersecting */}
          <rect x="24" y="55" width="180" height="230" rx="10" fill="#0a0d16" stroke={activeId === '1' ? '#f8e7b0' : '#334155'} strokeWidth={activeId === '1' ? 2 : 1} />
          <line x1="40" y1="185" x2="188" y2="185" stroke="#475569" />
          <line x1="114" y1="80" x2="114" y2="225" stroke="#475569" />
          <line x1="48" y1="100" x2="180" y2="210" stroke="#34d399" strokeWidth="2.4" />
          <line x1="48" y1="205" x2="180" y2="105" stroke={accent} strokeWidth="2.4" />
          <circle cx="116" cy="154" r="5" fill="#e5c158" />
          <text x="114" y="248" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#6ee7b7">1. Unique Solution</text>
          <text x="114" y="268" textAnchor="middle" fontSize="9.5" fill="#cbd5e1">a₁/a₂ ≠ b₁/b₂</text>
          {/* Panel 2: Parallel */}
          <rect x="230" y="55" width="180" height="230" rx="10" fill="#0a0d16" stroke={activeId === '2' ? '#f8e7b0' : '#334155'} strokeWidth={activeId === '2' ? 2 : 1} />
          <line x1="246" y1="185" x2="394" y2="185" stroke="#475569" />
          <line x1="320" y1="80" x2="320" y2="225" stroke="#475569" />
          <line x1="255" y1="190" x2="380" y2="95" stroke="#f43f5e" strokeWidth="2.4" />
          <line x1="255" y1="220" x2="380" y2="125" stroke={accent} strokeWidth="2.4" />
          <text x="320" y="248" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#fda4af">2. No Solution (Parallel)</text>
          <text x="320" y="268" textAnchor="middle" fontSize="9.5" fill="#cbd5e1">a₁/a₂ = b₁/b₂ ≠ c₁/c₂</text>
          {/* Panel 3: Coincident */}
          <rect x="436" y="55" width="180" height="230" rx="10" fill="#0a0d16" stroke={activeId === '3' ? '#f8e7b0' : '#334155'} strokeWidth={activeId === '3' ? 2 : 1} />
          <line x1="452" y1="185" x2="600" y2="185" stroke="#475569" />
          <line x1="526" y1="80" x2="526" y2="225" stroke="#475569" />
          <line x1="460" y1="200" x2="590" y2="100" stroke="#e5c158" strokeWidth="5" strokeOpacity="0.45" />
          <line x1="460" y1="200" x2="590" y2="100" stroke={accent} strokeWidth="2" />
          <text x="526" y="248" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#f8e7b0">3. Infinite (Coincident)</text>
          <text x="526" y="268" textAnchor="middle" fontSize="9.5" fill="#cbd5e1">a₁/a₂ = b₁/b₂ = c₁/c₂</text>
        </g>
      );

    case 'm-4':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>DISCRIMINANT D = b² − 4ac & NATURE OF ROOTS</text>
          <line x1="40" y1="210" x2="600" y2="210" stroke="#64748b" strokeWidth="1.5" />
          {/* D > 0 */}
          <path d="M 60 80 Q 125 320 190 80" fill="none" stroke="#34d399" strokeWidth="2.5" />
          <circle cx="92" cy="210" r="4.5" fill="#34d399" />
          <circle cx="158" cy="210" r="4.5" fill="#34d399" />
          <text x="125" y="268" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#6ee7b7">D &gt; 0 (2 Real Roots)</text>
          {/* D = 0 */}
          <path d="M 255 80 Q 320 340 385 80" fill="none" stroke="#e5c158" strokeWidth="2.5" />
          <circle cx="320" cy="210" r="5" fill="#e5c158" />
          <text x="320" y="268" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#f8e7b0">D = 0 (Equal: -b/2a)</text>
          {/* D < 0 */}
          <path d="M 450 65 Q 515 265 580 65" fill="none" stroke="#f43f5e" strokeWidth="2.5" />
          <text x="515" y="268" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#fda4af">D &lt; 0 (No Real Roots)</text>
          <CalloutBadge x="125" y="294" num="1" active={activeId === '1'} accent={accent} />
          <CalloutBadge x="320" y="294" num="2" active={activeId === '2'} accent={accent} />
          <CalloutBadge x="515" y="294" num="3" active={activeId === '3'} accent={accent} />
        </g>
      );

    case 'm-5':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>ARITHMETIC PROGRESSION STEP STAIRCASE & GAUSS SUM</text>
          {/* Step bars */}
          {[0, 1, 2, 3, 4].map((i) => {
            const h = 46 + i * 32;
            const x = 68 + i * 105;
            const y = 248 - h;
            return (
              <g key={i}>
                <rect
                  x={x}
                  y={y}
                  width="56"
                  height={h}
                  rx="6"
                  fill="rgba(59, 130, 246, 0.16)"
                  stroke={accent}
                  strokeWidth="1.5"
                />
                <text x={x + 28} y={y + 20} textAnchor="middle" fontSize="10" fontWeight="700" fill="#f4f1ea">
                  {i === 0 ? 'a' : i === 4 ? 'a+(n-1)d' : `a+${i}d`}
                </text>
                {i < 4 && (
                  <path
                    d={`M ${x + 58} ${y - 6} Q ${x + 81} ${y - 26} ${x + 104} ${y - 34}`}
                    fill="none"
                    stroke="#e5c158"
                    strokeWidth="1.4"
                    strokeDasharray="3 2"
                  />
                )}
              </g>
            );
          })}
          {/* Gauss pairing arc */}
          <path d="M 96 266 Q 306 318 516 266" fill="none" stroke="#34d399" strokeWidth="1.8" />
          <text x="306" y="308" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#6ee7b7">
            Sₙ = (n/2)(a + l) = (n/2)[2a + (n − 1)d]
          </text>
          <CalloutBadge x="96" y="185" num="1" active={activeId === '1'} accent={accent} />
          <CalloutBadge x="275" y="110" num="2" active={activeId === '2'} accent={accent} />
          <CalloutBadge x="516" y="55" num="3" active={activeId === '3'} accent={accent} />
          <CalloutBadge x="306" y="280" num="4" active={activeId === '4'} accent={accent} />
        </g>
      );

    case 'm-6':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>THALES THEOREM (BPT): ΔABC WITH DE ∥ BC</text>
          {/* Main triangle A(310, 46), B(140, 290), C(490, 290) */}
          <polygon points="310,46 140,290 490,290" fill="rgba(59,130,246,0.08)" stroke={accent} strokeWidth="2.2" />
          {/* DE parallel line at y=168: D(225,168), E(400,168) */}
          <line x1="225" y1="168" x2="400" y2="168" stroke="#e5c158" strokeWidth="2.4" />
          {/* Join BE and CD */}
          <line x1="140" y1="290" x2="400" y2="168" stroke="#94a3b8" strokeDasharray="4 3" />
          <line x1="490" y1="290" x2="225" y2="168" stroke="#94a3b8" strokeDasharray="4 3" />
          {/* Altitudes EN and DM */}
          <line x1="400" y1="168" x2="256" y2="123" stroke="#34d399" strokeDasharray="3 3" strokeWidth="1.5" />
          <line x1="225" y1="168" x2="365" y2="123" stroke="#34d399" strokeDasharray="3 3" strokeWidth="1.5" />
          <text x="310" y="38" textAnchor="middle" fontSize="12" fontWeight="700" fill="#f4f1ea">A</text>
          <text x="126" y="302" fontSize="12" fontWeight="700" fill="#f4f1ea">B</text>
          <text x="498" y="302" fontSize="12" fontWeight="700" fill="#f4f1ea">C</text>
          <text x="206" y="172" fontSize="12" fontWeight="700" fill="#e5c158">D</text>
          <text x="408" y="172" fontSize="12" fontWeight="700" fill="#e5c158">E</text>
          <text x="242" y="116" fontSize="10" fill="#6ee7b7">N</text>
          <text x="372" y="116" fontSize="10" fill="#6ee7b7">M</text>
          <text x="312" y="318" textAnchor="middle" fontSize="11" fontWeight="700" fill="#e5c158">
            DE ∥ BC  ⇒  AD / DB = AE / EC
          </text>
          <CalloutBadge x="312" y="168" num="1" active={activeId === '1'} accent={accent} />
          <CalloutBadge x="256" y="123" num="2" active={activeId === '2'} accent={accent} />
          <CalloutBadge x="312" y="232" num="3" active={activeId === '3'} accent={accent} />
        </g>
      );

    case 'm-7':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>COORDINATE DISTANCE & SECTION SPLIT (m₁ : m₂)</text>
          <line x1="80" y1="280" x2="570" y2="280" stroke="#64748b" />
          <line x1="100" y1="45" x2="100" y2="300" stroke="#64748b" />
          {/* Points A(170, 230), B(490, 85) */}
          <line x1="170" y1="230" x2="490" y2="230" stroke="#34d399" strokeDasharray="4 3" strokeWidth="1.6" />
          <line x1="490" y1="230" x2="490" y2="85" stroke="#34d399" strokeDasharray="4 3" strokeWidth="1.6" />
          <line x1="170" y1="230" x2="490" y2="85" stroke={accent} strokeWidth="2.6" />
          <circle cx="170" cy="230" r="5.5" fill={accent} />
          <circle cx="490" cy="85" r="5.5" fill={accent} />
          {/* Section point P (298, 172) */}
          <circle cx="298" cy="172" r="6" fill="#e5c158" />
          <text x="155" y="252" fontSize="10.5" fontWeight="700" fill="#f4f1ea">A (x₁, y₁)</text>
          <text x="498" y="88" fontSize="10.5" fontWeight="700" fill="#f4f1ea">B (x₂, y₂)</text>
          <text x="275" y="155" fontSize="10.5" fontWeight="700" fill="#f8e7b0">P (x, y)</text>
          <text x="225" y="192" fontSize="9.5" fill="#e5c158">m₁</text>
          <text x="392" y="122" fontSize="9.5" fill="#e5c158">m₂</text>
          <text x="330" y="248" textAnchor="middle" fontSize="10" fill="#6ee7b7">Δx = x₂ − x₁</text>
          <text x="502" y="160" fontSize="10" fill="#6ee7b7">Δy = y₂ − y₁</text>
          <CalloutBadge x="170" y="210" num="1" active={activeId === '1'} accent={accent} />
          <CalloutBadge x="490" y="65" num="2" active={activeId === '2'} accent={accent} />
          <CalloutBadge x="298" y="192" num="3" active={activeId === '3'} accent={accent} />
        </g>
      );

    case 'm-8':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>RIGHT-TRIANGLE TRIGONOMETRIC RATIOS</text>
          <polygon points="120,275 400,275 400,75" fill="rgba(59,130,246,0.1)" stroke={accent} strokeWidth="2.4" />
          <rect x="382" y="257" width="18" height="18" fill="none" stroke="#e5c158" />
          <path d="M 175 275 A 55 55 0 0 0 163 243" fill="none" stroke="#34d399" strokeWidth="2" />
          <text x="182" y="260" fontSize="12" fontWeight="700" fill="#6ee7b7">θ</text>
          <text x="106" y="285" fontSize="12" fontWeight="700" fill="#f4f1ea">A</text>
          <text x="410" y="285" fontSize="12" fontWeight="700" fill="#f4f1ea">B (90°)</text>
          <text x="408" y="75" fontSize="12" fontWeight="700" fill="#f4f1ea">C</text>
          <text x="412" y="178" fontSize="10.5" fontWeight="700" fill="#e5c158">Perpendicular (P)</text>
          <text x="260" y="296" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#6ee7b7">Base (B)</text>
          <text x="235" y="160" textAnchor="middle" transform="rotate(-35 235 160)" fontSize="10.5" fontWeight="700" fill={accent}>Hypotenuse (H)</text>
          <rect x="445" y="70" width="172" height="190" rx="10" fill="#0a0d16" stroke={accent} strokeWidth="1.2" />
          <text x="531" y="96" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#e5c158">P-B-P / H-H-B</text>
          <text x="462" y="126" fontSize="10" fill="#e2e8f0">sin θ = P / H</text>
          <text x="462" y="150" fontSize="10" fill="#e2e8f0">cos θ = B / H</text>
          <text x="462" y="174" fontSize="10" fill="#e2e8f0">tan θ = P / B</text>
          <text x="462" y="206" fontSize="10" fontWeight="700" fill="#6ee7b7">sin²θ + cos²θ = 1</text>
          <text x="462" y="230" fontSize="10" fontWeight="700" fill="#6ee7b7">1 + tan²θ = sec²θ</text>
          <CalloutBadge x="400" y="140" num="1" active={activeId === '1'} accent={accent} />
          <CalloutBadge x="260" y="275" num="2" active={activeId === '2'} accent={accent} />
          <CalloutBadge x="255" y="178" num="3" active={activeId === '3'} accent={accent} />
        </g>
      );

    case 'm-9':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>ANGLE OF ELEVATION vs ANGLE OF DEPRESSION</text>
          {/* Ground */}
          <line x1="60" y1="285" x2="580" y2="285" stroke="#64748b" strokeWidth="2" />
          {/* Tower on right */}
          <rect x="455" y="80" width="38" height="205" fill="rgba(229,193,88,0.12)" stroke="#e5c158" strokeWidth="2" />
          <text x="474" y="68" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#e5c158">Tower Top (A)</text>
          {/* Horizontal line from top */}
          <line x1="120" y1="80" x2="455" y2="80" stroke="#94a3b8" strokeDasharray="4 4" strokeWidth="1.5" />
          {/* Line of sight */}
          <line x1="125" y1="285" x2="455" y2="80" stroke={accent} strokeWidth="2.4" />
          {/* Arc depression at top */}
          <path d="M 385 80 A 70 70 0 0 0 398 116" fill="none" stroke="#f43f5e" strokeWidth="2" />
          <text x="330" y="106" fontSize="10" fontWeight="700" fill="#fda4af">Depression (β)</text>
          {/* Arc elevation at ground */}
          <path d="M 195 285 A 70 70 0 0 0 183 249" fill="none" stroke="#34d399" strokeWidth="2" />
          <text x="202" y="268" fontSize="10" fontWeight="700" fill="#6ee7b7">Elevation (α = β)</text>
          <CalloutBadge x="250" y="80" num="1" active={activeId === '1'} accent={accent} />
          <CalloutBadge x="172" y="270" num="2" active={activeId === '2'} accent={accent} />
          <CalloutBadge x="395" y="98" num="3" active={activeId === '3'} accent={accent} />
        </g>
      );

    case 'm-10':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>CIRCLES: RADIUS ⊥ TANGENT & EQUAL TANGENTS PQ = PR</text>
          <circle cx="240" cy="175" r="85" fill="rgba(59,130,246,0.08)" stroke={accent} strokeWidth="2.2" />
          <circle cx="240" cy="175" r="4" fill="#f4f1ea" />
          <text x="222" y="179" fontSize="11" fontWeight="700" fill="#f4f1ea">O</text>
          {/* External point P(495, 175) -> tangent contact approx Q(273,97), R(273,253) */}
          <line x1="240" y1="175" x2="273" y2="97" stroke="#34d399" strokeWidth="1.8" />
          <line x1="240" y1="175" x2="273" y2="253" stroke="#34d399" strokeWidth="1.8" />
          <line x1="240" y1="175" x2="495" y2="175" stroke="#94a3b8" strokeDasharray="4 4" />
          <line x1="495" y1="175" x2="273" y2="97" stroke="#e5c158" strokeWidth="2.4" />
          <line x1="495" y1="175" x2="273" y2="253" stroke="#e5c158" strokeWidth="2.4" />
          <text x="268" y="84" fontSize="11" fontWeight="700" fill="#6ee7b7">Q (90°)</text>
          <text x="268" y="274" fontSize="11" fontWeight="700" fill="#6ee7b7">R (90°)</text>
          <text x="506" y="179" fontSize="12" fontWeight="700" fill="#e5c158">P (Ext.)</text>
          <text x="395" y="125" fontSize="10.5" fontWeight="700" fill="#f8e7b0">PQ = PR</text>
          <CalloutBadge x="273" y="97" num="1" active={activeId === '1'} accent={accent} />
          <CalloutBadge x="395" y="140" num="2" active={activeId === '2'} accent={accent} />
          <CalloutBadge x="495" y="198" num="3" active={activeId === '3'} accent={accent} />
        </g>
      );

    case 'm-11':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>SECTOR OAPB vs CHORD SEGMENT APB</text>
          <circle cx="265" cy="180" r="105" fill="#0a0d16" stroke="#334155" strokeWidth="2" />
          {/* Sector wedge 60 degrees downward right */}
          <path d="M 265 180 L 356 232 A 105 105 0 0 1 265 285 Z" fill="rgba(59,130,246,0.22)" stroke={accent} strokeWidth="2" />
          {/* Chord */}
          <line x1="356" y1="232" x2="265" y2="285" stroke="#e5c158" strokeWidth="2.4" />
          <text x="255" y="172" fontSize="11" fontWeight="700" fill="#f4f1ea">O</text>
          <text x="282" y="210" fontSize="11" fontWeight="700" fill="#6ee7b7">θ</text>
          <text x="364" y="242" fontSize="11" fontWeight="700" fill="#f4f1ea">A</text>
          <text x="256" y="302" fontSize="11" fontWeight="700" fill="#f4f1ea">B</text>
          <rect x="415" y="90" width="200" height="170" rx="10" fill="#0a0d16" stroke={accent} />
          <text x="430" y="120" fontSize="10.5" fontWeight="700" fill="#e5c158">Area Formulas</text>
          <text x="430" y="148" fontSize="10" fill="#e2e8f0">Sector = (θ/360) × πr²</text>
          <text x="430" y="174" fontSize="10" fill="#e2e8f0">Arc l = (θ/360) × 2πr</text>
          <text x="430" y="202" fontSize="10" fill="#6ee7b7">Segment = Sector − ΔOAB</text>
          <text x="430" y="230" fontSize="10" fill="#fda4af">Major = πr² − Minor</text>
          <CalloutBadge x="305" y="232" num="1" active={activeId === '1'} accent={accent} />
          <CalloutBadge x="292" y="255" num="2" active={activeId === '2'} accent={accent} />
          <CalloutBadge x="322" y="275" num="3" active={activeId === '3'} accent={accent} />
        </g>
      );

    case 'm-12':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>COMBINATION OF SOLIDS: CONE ON HEMISPHERE</text>
          {/* Cone top (240, 55) to base (160..320, 190) */}
          <path d="M 240 55 L 160 190 L 320 190 Z" fill="rgba(59,130,246,0.15)" stroke={accent} strokeWidth="2.2" />
          {/* Hidden seam ellipse */}
          <ellipse cx="240" cy="190" rx="80" ry="18" fill="none" stroke="#f43f5e" strokeDasharray="4 3" strokeWidth="1.8" />
          {/* Hemisphere */}
          <path d="M 160 190 A 80 80 0 0 0 320 190" fill="rgba(229,193,88,0.14)" stroke="#e5c158" strokeWidth="2.2" />
          {/* Height & radius */}
          <line x1="240" y1="55" x2="240" y2="190" stroke="#34d399" strokeDasharray="3 3" />
          <line x1="240" y1="190" x2="320" y2="190" stroke="#34d399" />
          <text x="246" y="130" fontSize="10.5" fill="#6ee7b7">h</text>
          <text x="280" y="185" fontSize="10.5" fill="#6ee7b7">r</text>
          <text x="182" y="115" fontSize="11" fontWeight="700" fill={accent}>l = √(r² + h²)</text>
          <rect x="375" y="82" width="240" height="175" rx="10" fill="#0a0d16" stroke={accent} />
          <text x="392" y="112" fontSize="10.5" fontWeight="700" fill="#e5c158">Board Golden Rule</text>
          <text x="392" y="140" fontSize="10" fill="#e2e8f0">Visible TSA = CSA(Cone) + CSA(Hemi)</text>
          <text x="392" y="164" fontSize="10" fill="#6ee7b7">= πrl + 2πr²</text>
          <text x="392" y="198" fontSize="10" fill="#e2e8f0">Total Vol = (1/3)πr²h + (2/3)πr³</text>
          <text x="392" y="226" fontSize="9.5" fill="#fda4af">Never count internal seam πr²!</text>
          <CalloutBadge x="285" y="120" num="1" active={activeId === '1'} accent={accent} />
          <CalloutBadge x="240" y="206" num="2" active={activeId === '2'} accent={accent} />
          <CalloutBadge x="240" y="268" num="3" active={activeId === '3'} accent={accent} />
        </g>
      );

    case 'm-13':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>MODAL CLASS PEAK (f₀, f₁, f₂) & MEDIAN THRESHOLD</text>
          <line x1="70" y1="265" x2="430" y2="265" stroke="#64748b" strokeWidth="1.6" />
          {[
            { x: 95, h: 65, label: '0–10' },
            { x: 155, h: 105, label: 'f₀' },
            { x: 215, h: 175, label: 'f₁ (Modal)', modal: true },
            { x: 275, h: 118, label: 'f₂' },
            { x: 335, h: 60, label: '40–50' },
          ].map((b, i) => (
            <g key={i}>
              <rect
                x={b.x}
                y={265 - b.h}
                width="58"
                height={b.h}
                fill={b.modal ? 'rgba(229,193,88,0.28)' : 'rgba(59,130,246,0.16)'}
                stroke={b.modal ? '#e5c158' : accent}
                strokeWidth={b.modal ? 2.2 : 1.4}
              />
              <text x={b.x + 29} y={265 - b.h - 8} textAnchor="middle" fontSize="10" fontWeight="700" fill={b.modal ? '#f8e7b0' : '#cbd5e1'}>
                {b.label}
              </text>
            </g>
          ))}
          <rect x="445" y="75" width="175" height="190" rx="10" fill="#0a0d16" stroke={accent} />
          <text x="460" y="105" fontSize="10.5" fontWeight="700" fill="#e5c158">Empirical Check</text>
          <text x="460" y="135" fontSize="10" fontWeight="700" fill="#6ee7b7">3 Median = Mode + 2 Mean</text>
          <text x="460" y="170" fontSize="9.5" fill="#e2e8f0">cf = cumulative freq of</text>
          <text x="460" y="186" fontSize="9.5" fill="#e2e8f0">PRECEDING class!</text>
          <CalloutBadge x="244" y="150" num="1" active={activeId === '1'} accent={accent} />
          <CalloutBadge x="184" y="195" num="2" active={activeId === '2'} accent={accent} />
          <CalloutBadge x="530" y="160" num="3" active={activeId === '3'} accent={accent} />
        </g>
      );

    case 'm-14':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>52 PLAYING CARDS HIERARCHY & TWO-DICE MATRIX</text>
          <FlowCardsGraphic
            activeId={activeId}
            accent={accent}
            nodes={[
              { x: 210, y: 45, w: 220, h: 48, title: '52 Standard Deck', sub: '26 Red + 26 Black', calloutIdx: '1' },
              { x: 45, y: 132, w: 125, h: 52, title: '♥ 13 Hearts', sub: 'Red · K Q J (Face)', calloutIdx: '2' },
              { x: 185, y: 132, w: 125, h: 52, title: '♦ 13 Diamonds', sub: 'Red · K Q J (Face)', calloutIdx: '2' },
              { x: 330, y: 132, w: 125, h: 52, title: '♠ 13 Spades', sub: 'Black · K Q J (Face)', calloutIdx: '2' },
              { x: 470, y: 132, w: 125, h: 52, title: '♣ 13 Clubs', sub: 'Black · K Q J (Face)', calloutIdx: '2' },
              { x: 135, y: 230, w: 370, h: 58, title: '2 Dice Sample Space = 6 × 6 = 36 Outcomes', sub: '6 Doublets (1,1)...(6,6)  |  P(Sum 7) = 6/36 = 1/6', calloutIdx: '3' },
            ]}
            edges={[[0, 1], [0, 2], [0, 3], [0, 4]]}
          />
        </g>
      );

    // ======================== SCIENCE (13 CHAPTERS) ========================
    case 's-1':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>ELECTROLYSIS OF WATER (2H₂O → 2H₂ + O₂)</text>
          {/* Plastic Mug Beaker */}
          <path d="M 165 95 L 175 265 L 365 265 L 375 95" fill="rgba(16,185,129,0.06)" stroke={accent} strokeWidth="2.2" />
          <line x1="172" y1="165" x2="368" y2="165" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="5 3" />
          {/* Test tubes + Graphite electrodes */}
          <rect x="205" y="105" width="32" height="125" rx="12" fill="rgba(56,189,248,0.1)" stroke="#94a3b8" />
          <rect x="303" y="105" width="32" height="125" rx="12" fill="rgba(56,189,248,0.1)" stroke="#94a3b8" />
          {/* Gas levels: Cathode (left) 2x bigger gas pocket */}
          <rect x="207" y="107" width="28" height="46" rx="10" fill="rgba(229,193,88,0.3)" />
          <rect x="305" y="107" width="28" height="23" rx="10" fill="rgba(16,185,129,0.3)" />
          <rect x="217" y="185" width="8" height="75" fill="#475569" />
          <rect x="315" y="185" width="8" height="75" fill="#475569" />
          {/* 6V Battery */}
          <rect x="242" y="286" width="56" height="24" rx="4" fill="#0a0d16" stroke="#e5c158" />
          <text x="270" y="302" textAnchor="middle" fontSize="10" fontWeight="700" fill="#e5c158">6V DC</text>
          <text x="195" y="92" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#f8e7b0">Cathode (−): 2 Vol H₂</text>
          <text x="345" y="92" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#6ee7b7">Anode (+): 1 Vol O₂</text>
          <text x="415" y="160" fontSize="10.5" fontWeight="700" fill="#38bdf8">Acidulated Water (+ H₂SO₄)</text>
          <CalloutBadge x="221" y="220" num="1" active={activeId === '1'} accent={accent} />
          <CalloutBadge x="170" y="128" num="2" active={activeId === '2'} accent={accent} />
          <CalloutBadge x="360" y="120" num="3" active={activeId === '3'} accent={accent} />
          <CalloutBadge x="395" y="190" num="4" active={activeId === '4'} accent={accent} />
        </g>
      );

    case 's-2':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>UNIVERSAL pH SCALE (0–14) & CHLOR-ALKALI CELL</text>
          <defs>
            <linearGradient id="phGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#ef4444" />
              <stop offset="35%" stopColor="#f59e0b" />
              <stop offset="50%" stopColor="#22c55e" />
              <stop offset="72%" stopColor="#06b6d4" />
              <stop offset="100%" stopColor="#6366f1" />
            </linearGradient>
          </defs>
          <rect x="45" y="58" width="550" height="32" rx="8" fill="url(#phGrad)" stroke="#ffffff33" />
          {[0, 2, 5.5, 7, 10, 14].map((v) => {
            const x = 45 + (v / 14) * 550;
            return (
              <g key={v}>
                <line x1={x} y1="90" x2={x} y2="102" stroke="#f4f1ea" />
                <text x={x} y="116" textAnchor="middle" fontSize="10" fontWeight="700" fill="#f4f1ea">
                  {v}
                </text>
              </g>
            );
          })}
          <text x="115" y="140" textAnchor="middle" fontSize="10" fill="#fda4af">H⁺(aq) Increases · Acidic</text>
          <text x="320" y="140" textAnchor="middle" fontSize="10" fill="#6ee7b7">Neutral (pH 7)</text>
          <text x="515" y="140" textAnchor="middle" fontSize="10" fill="#93c5fd">OH⁻(aq) Increases · Basic</text>
          {/* Chlor-Alkali Schematic */}
          <rect x="55" y="175" width="530" height="122" rx="12" fill="#0a0d16" stroke={accent} strokeWidth="1.4" />
          <text x="320" y="198" textAnchor="middle" fontSize="11" fontWeight="700" fill="#e5c158">
            CHLOR-ALKALI PROCESS: 2NaCl(aq) + 2H₂O(l) → 2NaOH + Cl₂ + H₂
          </text>
          <text x="145" y="238" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#6ee7b7">Anode (+): Cl₂ Gas</text>
          <text x="145" y="256" textAnchor="middle" fontSize="9.5" fill="#94a3b8">Water treatment, PVC, CFCs</text>
          <text x="320" y="238" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#f8e7b0">Cathode (−): H₂ Gas</text>
          <text x="320" y="256" textAnchor="middle" fontSize="9.5" fill="#94a3b8">Fuels, Ammonia fertilisers</text>
          <text x="495" y="238" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#93c5fd">Near Cathode: NaOH</text>
          <text x="495" y="256" textAnchor="middle" fontSize="9.5" fill="#94a3b8">Soaps, paper, de-greasing</text>
          <CalloutBadge x="120" y="45" num="1" active={activeId === '1'} accent={accent} />
          <CalloutBadge x="320" y="45" num="2" active={activeId === '2'} accent={accent} />
          <CalloutBadge x="520" y="45" num="3" active={activeId === '3'} accent={accent} />
          <CalloutBadge x="565" y="190" num="4" active={activeId === '4'} accent={accent} />
        </g>
      );

    case 's-3':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>ELECTROLYTIC REFINING OF COPPER (NCERT FIG 3.12)</text>
          {/* Tank */}
          <rect x="140" y="88" width="360" height="205" rx="10" fill="rgba(56,189,248,0.12)" stroke={accent} strokeWidth="2" />
          {/* Impure Anode (thick) */}
          <rect x="200" y="104" width="34" height="135" fill="#b45309" stroke="#f59e0b" />
          {/* Pure Cathode (thin) */}
          <rect x="410" y="104" width="14" height="135" fill="#fb923c" stroke="#fed7aa" />
          {/* Cu2+ arrow */}
          <path d="M 244 165 L 398 165" stroke="#38bdf8" strokeWidth="2.2" strokeDasharray="5 3" />
          <text x="321" y="156" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#38bdf8">Cu²⁺ →</text>
          {/* Anode Mud */}
          <ellipse cx="217" cy="275" rx="34" ry="10" fill="#475569" stroke="#94a3b8" />
          <text x="217" y="76" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#fbbf24">Impure Cu Anode (+)</text>
          <text x="417" y="76" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#6ee7b7">Pure Cu Cathode (−)</text>
          <text x="321" y="218" textAnchor="middle" fontSize="10" fill="#e2e8f0">Acidified CuSO₄ Electrolyte</text>
          <text x="295" y="279" fontSize="9.5" fontWeight="700" fill="#cbd5e1">Anode Mud (Ag, Au)</text>
          <CalloutBadge x="175" y="140" num="1" active={activeId === '1'} accent={accent} />
          <CalloutBadge x="445" y="140" num="2" active={activeId === '2'} accent={accent} />
          <CalloutBadge x="321" y="240" num="3" active={activeId === '3'} accent={accent} />
          <CalloutBadge x="170" y="275" num="4" active={activeId === '4'} accent={accent} />
        </g>
      );

    case 's-4':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>SOAP MICELLE STRUCTURE & HYDROPHOBIC/PHILIC ENDS</text>
          {/* Oil core */}
          <circle cx="250" cy="175" r="32" fill="rgba(229,193,88,0.45)" stroke="#e5c158" strokeWidth="2" />
          <text x="250" y="179" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#fef3c7">OIL / DIRT</text>
          {/* 12 Radial soap molecules */}
          {Array.from({ length: 12 }).map((_, i) => {
            const ang = (i * Math.PI * 2) / 12;
            const x1 = 250 + Math.cos(ang) * 34;
            const y1 = 175 + Math.sin(ang) * 34;
            const x2 = 250 + Math.cos(ang) * 96;
            const y2 = 175 + Math.sin(ang) * 96;
            return (
              <g key={i}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={accent} strokeWidth="2" />
                <circle cx={x2} cy={y2} r="7" fill="#0a0d16" stroke="#38bdf8" strokeWidth="1.8" />
                <text x={x2} y={y2 + 3} textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#38bdf8">Na⁺</text>
              </g>
            );
          })}
          <rect x="405" y="82" width="210" height="185" rx="10" fill="#0a0d16" stroke={accent} />
          <text x="422" y="112" fontSize="10.5" fontWeight="700" fill="#e5c158">Cleansing Mechanism</text>
          <text x="422" y="142" fontSize="10" fill="#e2e8f0">Tail: Hydrophobic (oil-soluble)</text>
          <text x="422" y="168" fontSize="10" fill="#38bdf8">Head: Hydrophilic (−COO⁻Na⁺)</text>
          <text x="422" y="200" fontSize="9.5" fill="#cbd5e1">Like charges repel micelles,</text>
          <text x="422" y="216" fontSize="9.5" fill="#cbd5e1">keeping oil suspended as</text>
          <text x="422" y="232" fontSize="9.5" fill="#6ee7b7">an emulsion that rinses clean.</text>
          <CalloutBadge x="295" y="145" num="1" active={activeId === '1'} accent={accent} />
          <CalloutBadge x="345" y="175" num="2" active={activeId === '2'} accent={accent} />
          <CalloutBadge x="250" y="140" num="3" active={activeId === '3'} accent={accent} />
        </g>
      );

    case 's-5':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>HUMAN HEART DOUBLE CIRCULATION & NEPHRON FLOW</text>
          {/* Heart 4-chamber block */}
          <rect x="195" y="105" width="95" height="65" rx="8" fill="rgba(56,189,248,0.16)" stroke="#38bdf8" />
          <text x="242" y="142" textAnchor="middle" fontSize="10" fontWeight="700" fill="#7dd3fc">Right Atrium</text>
          <rect x="195" y="178" width="95" height="65" rx="8" fill="rgba(56,189,248,0.22)" stroke="#38bdf8" />
          <text x="242" y="215" textAnchor="middle" fontSize="10" fontWeight="700" fill="#7dd3fc">Right Ventricle</text>
          <rect x="330" y="105" width="95" height="65" rx="8" fill="rgba(244,63,94,0.16)" stroke="#fb7185" />
          <text x="377" y="142" textAnchor="middle" fontSize="10" fontWeight="700" fill="#fda4af">Left Atrium</text>
          <rect x="330" y="178" width="95" height="65" rx="8" fill="rgba(244,63,94,0.26)" stroke="#fb7185" strokeWidth="2.2" />
          <text x="377" y="215" textAnchor="middle" fontSize="10" fontWeight="700" fill="#fda4af">Left Ventricle</text>
          {/* Septum */}
          <line x1="310" y1="100" x2="310" y2="250" stroke="#e5c158" strokeWidth="3" />
          {/* Top Lungs & Bottom Body */}
          <rect x="245" y="38" width="130" height="36" rx="14" fill="#0a0d16" stroke={accent} />
          <text x="310" y="60" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#6ee7b7">LUNGS (Gas Exchange)</text>
          <rect x="235" y="274" width="150" height="36" rx="14" fill="#0a0d16" stroke="#e5c158" />
          <text x="310" y="296" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#f8e7b0">BODY ORGANS</text>
          {/* Circulation labels */}
          <text x="115" y="110" textAnchor="middle" fontSize="9.5" fill="#7dd3fc">Pulmonary Artery →</text>
          <text x="115" y="245" textAnchor="middle" fontSize="9.5" fill="#7dd3fc">← Vena Cava (Deoxy.)</text>
          <text x="515" y="110" textAnchor="middle" fontSize="9.5" fill="#fda4af">← Pulmonary Vein (O₂)</text>
          <text x="515" y="245" textAnchor="middle" fontSize="9.5" fill="#fda4af">Aorta (O₂ to Body) →</text>
          <CalloutBadge x="242" y="100" num="1" active={activeId === '1'} accent={accent} />
          <CalloutBadge x="377" y="100" num="2" active={activeId === '2'} accent={accent} />
          <CalloutBadge x="310" y="175" num="3" active={activeId === '3'} accent={accent} />
          <CalloutBadge x="565" y="60" num="4" active={activeId === '4'} accent={accent} />
        </g>
      );

    case 's-6':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>REFLEX ARC PATHWAY & NEURON SYNAPSE</text>
          <FlowCardsGraphic
            activeId={activeId}
            accent={accent}
            nodes={[
              { x: 25, y: 80, w: 125, h: 64, title: '1. Receptor', sub: 'Skin Heat/Pain → Dendrite', calloutIdx: '1' },
              { x: 175, y: 80, w: 135, h: 64, title: '2. Sensory Neuron', sub: 'Axon impulse → Spinal', calloutIdx: '2' },
              { x: 335, y: 72, w: 145, h: 80, title: '3. Spinal Cord (CNS)', sub: 'Relay Interneuron Arc', calloutIdx: '3' },
              { x: 335, y: 205, w: 145, h: 64, title: '4. Motor Neuron', sub: 'Command → Effector', calloutIdx: '4' },
              { x: 145, y: 205, w: 155, h: 64, title: '5. Effector Muscle', sub: 'Hand pulls away instantly', calloutIdx: '4' },
            ]}
            edges={[[0, 1], [1, 2], [2, 3], [3, 4]]}
          />
          <text x="555" y="110" textAnchor="middle" fontSize="9.5" fill="#e5c158">Message also goes</text>
          <text x="555" y="126" textAnchor="middle" fontSize="9.5" fill="#e5c158">to Brain AFTER reflex</text>
        </g>
      );

    case 's-7':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>L.S. OF BISEXUAL FLOWER & DOUBLE FERTILISATION</text>
          {/* Ovary & Style & Stigma */}
          <ellipse cx="320" cy="235" rx="52" ry="44" fill="rgba(16,185,129,0.16)" stroke="#34d399" strokeWidth="2" />
          <rect x="307" y="108" width="26" height="90" fill="rgba(16,185,129,0.1)" stroke="#34d399" />
          <ellipse cx="320" cy="100" rx="28" ry="11" fill="#0a0d16" stroke="#34d399" strokeWidth="2" />
          {/* Ovule & Pollen tube */}
          <ellipse cx="320" cy="240" rx="22" ry="18" fill="rgba(229,193,88,0.2)" stroke="#e5c158" />
          <path d="M 320 100 L 320 225" stroke="#e5c158" strokeWidth="2.2" strokeDasharray="4 2" />
          {/* Stamens */}
          <path d="M 268 235 Q 205 165 215 118" fill="none" stroke={accent} strokeWidth="2" />
          <ellipse cx="215" cy="112" rx="14" ry="8" fill="#e5c158" />
          <path d="M 372 235 Q 435 165 425 118" fill="none" stroke={accent} strokeWidth="2" />
          <ellipse cx="425" cy="112" rx="14" ry="8" fill="#e5c158" />
          {/* Petals */}
          <path d="M 275 265 Q 140 205 170 90 Q 230 140 285 250" fill="none" stroke="#fb7185" strokeWidth="1.8" />
          <path d="M 365 265 Q 500 205 470 90 Q 410 140 355 250" fill="none" stroke="#fb7185" strokeWidth="1.8" />
          <text x="155" y="115" fontSize="10.5" fontWeight="700" fill="#f8e7b0">Anther (Pollen)</text>
          <text x="362" y="96" fontSize="10.5" fontWeight="700" fill="#6ee7b7">Stigma & Style</text>
          <text x="415" y="235" fontSize="10.5" fontWeight="700" fill="#6ee7b7">Ovary → Fruit</text>
          <text x="415" y="255" fontSize="10.5" fontWeight="700" fill="#f8e7b0">Ovule → Seed</text>
          <CalloutBadge x="215" y="92" num="1" active={activeId === '1'} accent={accent} />
          <CalloutBadge x="320" y="76" num="2" active={activeId === '2'} accent={accent} />
          <CalloutBadge x="320" y="185" num="3" active={activeId === '3'} accent={accent} />
          <CalloutBadge x="385" y="238" num="4" active={activeId === '4'} accent={accent} />
        </g>
      );

    case 's-8':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>MENDEL F₂ PUNNETT SQUARE (3:1) & HUMAN XX/XY CROSS</text>
          {/* Left: Punnett Square */}
          <text x="155" y="64" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#6ee7b7">F₁ Selfing: Tt × Tt</text>
          <rect x="85" y="95" width="75" height="75" fill="rgba(16,185,129,0.22)" stroke={accent} />
          <rect x="160" y="95" width="75" height="75" fill="rgba(16,185,129,0.14)" stroke={accent} />
          <rect x="85" y="170" width="75" height="75" fill="rgba(16,185,129,0.14)" stroke={accent} />
          <rect x="160" y="170" width="75" height="75" fill="rgba(229,193,88,0.18)" stroke="#e5c158" />
          <text x="122" y="86" textAnchor="middle" fontSize="11" fontWeight="700" fill="#f4f1ea">T</text>
          <text x="197" y="86" textAnchor="middle" fontSize="11" fontWeight="700" fill="#f4f1ea">t</text>
          <text x="70" y="138" fontSize="11" fontWeight="700" fill="#f4f1ea">T</text>
          <text x="70" y="213" fontSize="11" fontWeight="700" fill="#f4f1ea">t</text>
          <text x="122" y="138" textAnchor="middle" fontSize="13" fontWeight="700" fill="#6ee7b7">TT (Tall)</text>
          <text x="197" y="138" textAnchor="middle" fontSize="13" fontWeight="700" fill="#6ee7b7">Tt (Tall)</text>
          <text x="122" y="213" textAnchor="middle" fontSize="13" fontWeight="700" fill="#6ee7b7">Tt (Tall)</text>
          <text x="197" y="213" textAnchor="middle" fontSize="13" fontWeight="700" fill="#f8e7b0">tt (Dwarf)</text>
          <text x="160" y="274" textAnchor="middle" fontSize="10" fontWeight="700" fill="#e2e8f0">Phenotype 3:1 | Genotype 1:2:1</text>
          {/* Right: Sex Determination */}
          <rect x="330" y="68" width="115" height="44" rx="8" fill="#0a0d16" stroke="#fb7185" />
          <text x="387" y="94" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fda4af">Mother (XX)</text>
          <rect x="480" y="68" width="115" height="44" rx="8" fill="#0a0d16" stroke="#38bdf8" />
          <text x="537" y="94" textAnchor="middle" fontSize="11" fontWeight="700" fill="#7dd3fc">Father (XY)</text>
          <line x1="387" y1="112" x2="387" y2="175" stroke="#fb7185" />
          <line x1="537" y1="112" x2="500" y2="175" stroke="#38bdf8" />
          <line x1="537" y1="112" x2="575" y2="175" stroke="#38bdf8" />
          <rect x="355" y="182" width="110" height="58" rx="8" fill="rgba(244,63,94,0.16)" stroke="#fb7185" />
          <text x="410" y="207" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fda4af">50% XX (Girl)</text>
          <text x="410" y="224" textAnchor="middle" fontSize="9.5" fill="#cbd5e1">X from Father</text>
          <rect x="490" y="182" width="110" height="58" rx="8" fill="rgba(56,189,248,0.16)" stroke="#38bdf8" />
          <text x="545" y="207" textAnchor="middle" fontSize="11" fontWeight="700" fill="#7dd3fc">50% XY (Boy)</text>
          <text x="545" y="224" textAnchor="middle" fontSize="9.5" fill="#cbd5e1">Y from Father</text>
          <CalloutBadge x="160" y="50" num="1" active={activeId === '1'} accent={accent} />
          <CalloutBadge x="160" y="298" num="2" active={activeId === '2'} accent={accent} />
          <CalloutBadge x="537" y="50" num="3" active={activeId === '3'} accent={accent} />
        </g>
      );

    case 's-9':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>CONCAVE MIRROR RAY DIAGRAM (OBJECT BEYOND C)</text>
          {/* Principal Axis */}
          <line x1="45" y1="190" x2="565" y2="190" stroke="#64748b" strokeWidth="1.6" />
          {/* Concave mirror arc on right (vertex P at 510, 190) */}
          <path d="M 480 65 Q 535 190 480 315" fill="none" stroke={accent} strokeWidth="3.5" />
          {/* Pole P(507,190), Focus F(405,190), Centre C(300,190) */}
          <circle cx="507" cy="190" r="4" fill="#f4f1ea" />
          <circle cx="405" cy="190" r="4" fill="#e5c158" />
          <circle cx="300" cy="190" r="4" fill="#e5c158" />
          <text x="515" y="206" fontSize="11" fontWeight="700" fill="#f4f1ea">P</text>
          <text x="401" y="208" fontSize="11" fontWeight="700" fill="#e5c158">F</text>
          <text x="296" y="208" fontSize="11" fontWeight="700" fill="#e5c158">C</text>
          {/* Object AB at x=165, top B(165, 100) */}
          <line x1="165" y1="190" x2="165" y2="100" stroke="#38bdf8" strokeWidth="3" />
          <text x="155" y="206" fontSize="10.5" fill="#7dd3fc">A</text>
          <text x="155" y="92" fontSize="10.5" fill="#7dd3fc">B</text>
          {/* Ray 1: Parallel to mirror (503,100) then through F(405,190) to B'(355,235) */}
          <line x1="165" y1="100" x2="500" y2="100" stroke="#34d399" strokeWidth="1.8" />
          <line x1="500" y1="100" x2="335" y2="254" stroke="#34d399" strokeWidth="1.8" />
          {/* Ray 2: Through C(300,190) */}
          <line x1="165" y1="100" x2="493" y2="305" stroke="#fb7185" strokeWidth="1.6" />
          {/* Image A'B' inverted at x=355, y=190..235 */}
          <line x1="355" y1="190" x2="355" y2="236" stroke="#e5c158" strokeWidth="3" />
          <text x="348" y="252" fontSize="10" fontWeight="700" fill="#f8e7b0">B′ (Real, Inverted)</text>
          <CalloutBadge x="330" y="85" num="1" active={activeId === '1'} accent={accent} />
          <CalloutBadge x="240" y="138" num="2" active={activeId === '2'} accent={accent} />
          <CalloutBadge x="355" y="274" num="3" active={activeId === '3'} accent={accent} />
          <CalloutBadge x="110" y="190" num="4" active={activeId === '4'} accent={accent} />
        </g>
      );

    case 's-10':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>MYOPIA CORRECTION (CONCAVE LENS) & PRISM DISPERSION</text>
          {/* Left: Myopic Eye Corrected */}
          <ellipse cx="220" cy="175" rx="68" ry="52" fill="rgba(16,185,129,0.08)" stroke={accent} strokeWidth="2" />
          {/* Concave Lens */}
          <path d="M 105 125 Q 116 175 105 225 L 122 225 Q 112 175 122 125 Z" fill="rgba(56,189,248,0.28)" stroke="#38bdf8" />
          <line x1="38" y1="150" x2="112" y2="150" stroke="#e5c158" strokeWidth="1.8" />
          <line x1="38" y1="200" x2="112" y2="200" stroke="#e5c158" strokeWidth="1.8" />
          <line x1="112" y1="150" x2="288" y2="175" stroke="#34d399" strokeWidth="1.8" />
          <line x1="112" y1="200" x2="288" y2="175" stroke="#34d399" strokeWidth="1.8" />
          <circle cx="288" cy="175" r="4.5" fill="#e5c158" />
          <text x="180" y="255" textAnchor="middle" fontSize="10" fontWeight="700" fill="#7dd3fc">Concave Lens Focuses onto Retina</text>
          {/* Right: Prism Dispersion */}
          <polygon points="405,235 465,105 525,235" fill="rgba(56,189,248,0.12)" stroke="#94a3b8" strokeWidth="2" />
          <line x1="355" y1="185" x2="432" y2="172" stroke="#f4f1ea" strokeWidth="2.4" />
          <line x1="432" y1="172" x2="585" y2="145" stroke="#ef4444" strokeWidth="2" />
          <line x1="432" y1="172" x2="585" y2="180" stroke="#eab308" strokeWidth="2" />
          <line x1="432" y1="172" x2="585" y2="215" stroke="#8b5cf6" strokeWidth="2" />
          <text x="592" y="149" fontSize="10" fontWeight="700" fill="#fca5a5">Red (Min δ)</text>
          <text x="592" y="218" fontSize="10" fontWeight="700" fill="#c4b5fd">Violet (Max δ)</text>
          <CalloutBadge x="114" y="108" num="1" active={activeId === '1'} accent={accent} />
          <CalloutBadge x="288" y="150" num="2" active={activeId === '2'} accent={accent} />
          <CalloutBadge x="465" y="88" num="3" active={activeId === '3'} accent={accent} />
        </g>
      );

    case 's-11':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>OHM’S LAW CIRCUIT (AMMETER IN SERIES, VOLTMETER PARALLEL)</text>
          {/* Outer loop */}
          <rect x="135" y="95" width="370" height="165" fill="none" stroke={accent} strokeWidth="2" />
          {/* Resistor R zig-zag */}
          <rect x="260" y="82" width="120" height="26" rx="4" fill="#0a0d16" stroke="#e5c158" strokeWidth="2" />
          <text x="320" y="99" textAnchor="middle" fontSize="11" fontWeight="700" fill="#e5c158">Resistor (R)</text>
          {/* Parallel Voltmeter */}
          <polyline points="235,95 235,44 405,44 405,95" fill="none" stroke="#38bdf8" strokeWidth="1.8" />
          <circle cx="320" cy="44" r="16" fill="#0a0d16" stroke="#38bdf8" strokeWidth="2" />
          <text x="320" y="48" textAnchor="middle" fontSize="12" fontWeight="700" fill="#38bdf8">V</text>
          {/* Series Ammeter */}
          <circle cx="135" cy="175" r="17" fill="#0a0d16" stroke="#34d399" strokeWidth="2" />
          <text x="135" y="179" textAnchor="middle" fontSize="12" fontWeight="700" fill="#6ee7b7">A</text>
          {/* Battery */}
          <rect x="280" y="246" width="80" height="28" rx="5" fill="#0a0d16" stroke="#e5c158" />
          <text x="320" y="264" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#f8e7b0">Battery (+ −)</text>
          <text x="320" y="305" textAnchor="middle" fontSize="11" fontWeight="700" fill="#6ee7b7">V = I × R   |   H = I²Rt   |   1 kWh = 3.6 × 10⁶ J</text>
          <CalloutBadge x="102" y="175" num="1" active={activeId === '1'} accent={accent} />
          <CalloutBadge x="355" y="44" num="2" active={activeId === '2'} accent={accent} />
          <CalloutBadge x="455" y="95" num="3" active={activeId === '3'} accent={accent} />
        </g>
      );

    case 's-12':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>SOLENOID UNIFORM MAGNETIC FIELD & FLEMING’S LEFT-HAND RULE</text>
          {/* Solenoid loops */}
          <rect x="95" y="118" width="215" height="90" rx="10" fill="rgba(16,185,129,0.08)" stroke="#475569" strokeDasharray="4 4" />
          {[120, 155, 190, 225, 260, 290].map((cx) => (
            <ellipse key={cx} cx={cx} cy="163" rx="11" ry="44" fill="none" stroke="#e5c158" strokeWidth="2" />
          ))}
          {/* Uniform parallel lines inside */}
          <line x1="55" y1="145" x2="355" y2="145" stroke={accent} strokeWidth="1.8" />
          <line x1="55" y1="163" x2="355" y2="163" stroke={accent} strokeWidth="2.2" />
          <line x1="55" y1="181" x2="355" y2="181" stroke={accent} strokeWidth="1.8" />
          <text x="72" y="135" fontSize="12" fontWeight="700" fill="#fda4af">S</text>
          <text x="328" y="135" fontSize="12" fontWeight="700" fill="#6ee7b7">N →</text>
          {/* Fleming Orthogonal Triad on right */}
          <circle cx="460" cy="225" r="5" fill="#f4f1ea" />
          <line x1="460" y1="225" x2="460" y2="95" stroke="#e5c158" strokeWidth="2.8" />
          <line x1="460" y1="225" x2="585" y2="225" stroke="#38bdf8" strokeWidth="2.8" />
          <line x1="460" y1="225" x2="395" y2="285" stroke="#fb7185" strokeWidth="2.8" />
          <text x="468" y="96" fontSize="10.5" fontWeight="700" fill="#f8e7b0">Thumb: FORCE (F)</text>
          <text x="530" y="213" fontSize="10.5" fontWeight="700" fill="#7dd3fc">Fore: FIELD (B)</text>
          <text x="395" y="302" fontSize="10.5" fontWeight="700" fill="#fda4af">Middle: CURRENT (I)</text>
          <CalloutBadge x="200" y="163" num="1" active={activeId === '1'} accent={accent} />
          <CalloutBadge x="330" y="102" num="2" active={activeId === '2'} accent={accent} />
          <CalloutBadge x="460" y="165" num="3" active={activeId === '3'} accent={accent} />
        </g>
      );

    case 's-13':
      return (
        <g>
          <text x="20" y="26" fontSize="11" fontWeight="700" fill={accent}>10% ENERGY FLOW PYRAMID vs BIOMAGNIFICATION</text>
          {/* 4 Pyramid Tiers */}
          <polygon points="270,58 215,112 325,112" fill="rgba(244,63,94,0.22)" stroke="#fb7185" strokeWidth="1.6" />
          <polygon points="215,112 175,168 365,168 325,112" fill="rgba(229,193,88,0.2)" stroke="#e5c158" strokeWidth="1.6" />
          <polygon points="175,168 135,224 405,224 365,168" fill="rgba(56,189,248,0.18)" stroke="#38bdf8" strokeWidth="1.6" />
          <polygon points="135,224 95,280 445,280 405,224" fill="rgba(16,185,129,0.22)" stroke={accent} strokeWidth="2" />
          <text x="270" y="95" textAnchor="middle" fontSize="10" fontWeight="700" fill="#fda4af">T4 · 0.1 J</text>
          <text x="270" y="145" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#f8e7b0">T3 · Secondary (1 J)</text>
          <text x="270" y="201" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#7dd3fc">T2 · Herbivores (10 J)</text>
          <text x="270" y="257" textAnchor="middle" fontSize="11" fontWeight="700" fill="#6ee7b7">T1 · Producers (100 J ← 1% of Sunlight)</text>
          {/* Upward toxic arrow */}
          <line x1="500" y1="270" x2="500" y2="75" stroke="#fb7185" strokeWidth="2.4" />
          <text x="515" y="135" fontSize="10.5" fontWeight="700" fill="#fda4af">DDT Toxicity</text>
          <text x="515" y="152" fontSize="10" fill="#cbd5e1">INCREASES ↑</text>
          <text x="515" y="170" fontSize="9.5" fill="#94a3b8">(Biomagnification)</text>
          <CalloutBadge x="115" y="255" num="1" active={activeId === '1'} accent={accent} />
          <CalloutBadge x="155" y="198" num="2" active={activeId === '2'} accent={accent} />
          <CalloutBadge x="270" y="45" num="3" active={activeId === '3'} accent={accent} />
        </g>
      );

    // ======================== SOCIAL SCIENCE (22 CHAPTERS) ========================
    case 'sst-1':
      return (
        <FlowCardsGraphic
          activeId={activeId}
          accent={accent}
          nodes={[
            { x: 30, y: 65, w: 175, h: 65, title: '1789 · French Rev.', sub: 'La Patrie & 1804 Civil Code', calloutIdx: '1' },
            { x: 235, y: 65, w: 175, h: 65, title: '1815 · Treaty of Vienna', sub: 'Metternich & 1834 Zollverein', calloutIdx: '2' },
            { x: 435, y: 65, w: 175, h: 65, title: '1861–71 · Unification', sub: 'Cavour (Italy) · Bismarck (Ger)', calloutIdx: '3' },
            { x: 165, y: 195, w: 310, h: 68, title: '1871–1914 · Balkan Crisis', sub: 'Slavic Nationalism + Big Power Rivalry → WWI', calloutIdx: '4' },
          ]}
          edges={[[0, 1], [1, 2], [2, 3]]}
        />
      );

    case 'sst-2':
      return (
        <IndiaMapGraphic
          title="NATIONALISM IN INDIA (1917–1930) BOARD MAP"
          activeId={activeId}
          accent={accent}
          pins={[
            { x: 256, y: 80, name: 'Amritsar (1919)', sub: 'Jallianwala Bagh', calloutIdx: '1' },
            { x: 365, y: 118, name: 'Champaran (1917)', sub: 'Indigo Planters', calloutIdx: '2' },
            { x: 228, y: 136, name: 'Ahmedabad & Kheda', sub: '1918 Mill / 1917 Peasant', calloutIdx: '3' },
            { x: 235, y: 158, name: 'Dandi (1930)', sub: 'Salt March', calloutIdx: '3' },
            { x: 392, y: 152, name: 'Calcutta (Sep 1920)', calloutIdx: '4' },
            { x: 302, y: 174, name: 'Nagpur (Dec 1920)', sub: 'NCM Adopted', calloutIdx: '4' },
            { x: 325, y: 248, name: 'Madras (1927)', calloutIdx: '4' },
          ]}
        />
      );

    case 'sst-3':
      return (
        <FlowCardsGraphic
          activeId={activeId}
          accent={accent}
          nodes={[
            { x: 35, y: 70, w: 180, h: 72, title: 'Silk Routes (Asia–EU)', sub: 'Silk, Pottery, Spices & Faiths', calloutIdx: '1' },
            { x: 235, y: 70, w: 180, h: 72, title: 'Food Travels (1492+)', sub: 'Potato, Maize, Chilli, Spaghetti', calloutIdx: '2' },
            { x: 435, y: 70, w: 175, h: 72, title: '16th C. Conquest', sub: 'Smallpox Germs > Guns', calloutIdx: '3' },
            { x: 145, y: 200, w: 350, h: 62, title: 'CBSE 2026–27 Focus: Sec 1 to 1.3 Only', sub: 'Pre-modern globalisation & Europe’s rise via American Silver', calloutIdx: '3' },
          ]}
          edges={[[0, 1], [1, 2], [2, 3]]}
        />
      );

    case 'sst-4':
      return (
        <FlowCardsGraphic
          activeId={activeId}
          accent={accent}
          nodes={[
            { x: 40, y: 70, w: 175, h: 70, title: 'Proto-Industrial', sub: 'Rural peasants & merchants', calloutIdx: '1' },
            { x: 235, y: 70, w: 175, h: 70, title: 'Gomasthas (EIC)', sub: 'Monopoly loans & supervision', calloutIdx: '2' },
            { x: 430, y: 70, w: 175, h: 70, title: 'Indian Factories', sub: 'Bombay 1854 · Tata · Tagore', calloutIdx: '3' },
            { x: 140, y: 198, w: 360, h: 64, title: 'Jobbers & Swadeshi Ads', sub: 'Village labour recruitment + nationalist cloth labels', calloutIdx: '3' },
          ]}
          edges={[[0, 1], [1, 2], [2, 3]]}
        />
      );

    case 'sst-5':
      return (
        <FlowCardsGraphic
          activeId={activeId}
          accent={accent}
          nodes={[
            { x: 35, y: 72, w: 175, h: 68, title: '594–868 AD East Asia', sub: 'China Woodblocks & Diamond Sutra', calloutIdx: '1' },
            { x: 235, y: 72, w: 175, h: 68, title: '1448 · Gutenberg', sub: 'Movable Type & 180 Bibles', calloutIdx: '2' },
            { x: 435, y: 72, w: 175, h: 68, title: '1517 · Reformation', sub: 'Martin Luther & Print Debates', calloutIdx: '2' },
            { x: 130, y: 196, w: 380, h: 68, title: 'Colonial India Print Awakening', sub: 'Bengal Gazette · Sambad Kaumudi · Amar Jiban · 1878 VPA', calloutIdx: '3' },
          ]}
          edges={[[0, 1], [1, 2], [2, 3]]}
        />
      );

    case 'sst-6':
      return (
        <IndiaMapGraphic
          title="MAJOR SOIL TYPES OF INDIA (MAP IDENTIFICATION)"
          activeId={activeId}
          accent={accent}
          regions={[
            { cx: 315, cy: 112, rx: 68, ry: 20, label: 'ALLUVIAL SOIL', color: '#34d399' },
            { cx: 280, cy: 178, rx: 42, ry: 28, label: 'BLACK (REGUR)', color: '#64748b' },
            { cx: 332, cy: 215, rx: 35, ry: 35, label: 'RED & YELLOW', color: '#ef4444' },
            { cx: 235, cy: 108, rx: 24, ry: 20, label: 'ARID', color: '#f59e0b' },
          ]}
          pins={[
            { x: 306, y: 45, name: 'Forest & Mountain', calloutIdx: '1' },
            { x: 266, y: 245, name: 'Western Ghats Laterite', calloutIdx: '3' },
          ]}
        />
      );

    case 'sst-7':
      return (
        <FlowCardsGraphic
          activeId={activeId}
          accent={accent}
          nodes={[
            { x: 35, y: 68, w: 175, h: 72, title: 'Reserved (>50%)', sub: 'Strictest timber/wildlife tier', calloutIdx: '1' },
            { x: 235, y: 68, w: 175, h: 72, title: 'Protected (~33%)', sub: 'Prevented from depletion', calloutIdx: '2' },
            { x: 435, y: 68, w: 175, h: 72, title: 'Unclassed Forests', sub: 'Community/Private (NE India)', calloutIdx: '2' },
            { x: 115, y: 196, w: 410, h: 68, title: 'Wildlife Act 1972 · Project Tiger 1973 · JFM 1988', sub: 'Chipko, Sariska, Bhairodev Sonchuri & Sacred Groves', calloutIdx: '3' },
          ]}
          edges={[[0, 3], [1, 3], [2, 3]]}
        />
      );

    case 'sst-8':
      return (
        <IndiaMapGraphic
          title="8 MANDATORY CBSE BOARD DAMS (LOCATING & LABELLING)"
          activeId={activeId}
          accent={accent}
          pins={[
            { x: 274, y: 46, name: 'Salal (Chenab)', calloutIdx: '1' },
            { x: 282, y: 68, name: 'Bhakra Nangal (Sutlej)', calloutIdx: '1' },
            { x: 308, y: 74, name: 'Tehri (Bhagirathi)', calloutIdx: '1' },
            { x: 256, y: 124, name: 'Rana Pratap Sagar', calloutIdx: '2' },
            { x: 244, y: 152, name: 'Sardar Sarovar (Narmada)', calloutIdx: '2' },
            { x: 374, y: 162, name: 'Hirakud (Mahanadi)', calloutIdx: '3' },
            { x: 318, y: 215, name: 'Nagarjuna Sagar', calloutIdx: '3' },
            { x: 284, y: 232, name: 'Tungabhadra', calloutIdx: '3' },
          ]}
        />
      );

    case 'sst-9':
      return (
        <IndiaMapGraphic
          title="MAJOR CROP BELTS & PRODUCER STATES (MAP ID)"
          activeId={activeId}
          accent={accent}
          pins={[
            { x: 306, y: 98, name: 'UP: Wheat & Sugarcane', calloutIdx: '1' },
            { x: 394, y: 145, name: 'West Bengal: Rice & Jute', calloutIdx: '1' },
            { x: 432, y: 108, name: 'Assam: Tea', calloutIdx: '2' },
            { x: 235, y: 145, name: 'Gujarat/MH: Cotton', calloutIdx: '2' },
            { x: 275, y: 242, name: 'Karnataka: Coffee', calloutIdx: '2' },
            { x: 278, y: 284, name: 'Kerala: Rubber', calloutIdx: '2' },
          ]}
        />
      );

    case 'sst-10':
      return (
        <IndiaMapGraphic
          title="MINERAL MINES & THERMAL/NUCLEAR POWER PLANTS MAP"
          activeId={activeId}
          accent={accent}
          pins={[
            { x: 298, y: 96, name: 'Narora (Nuclear)', calloutIdx: '3' },
            { x: 378, y: 146, name: 'Bokaro & Raniganj (Coal)', calloutIdx: '1' },
            { x: 372, y: 168, name: 'Mayurbhanj & Talcher', calloutIdx: '1' },
            { x: 335, y: 175, name: 'Durg & Bailadila (Iron)', calloutIdx: '1' },
            { x: 452, y: 96, name: 'Digboi & Namrup', calloutIdx: '2' },
            { x: 224, y: 178, name: 'Mumbai High (Oil) & Tarapur', calloutIdx: '2' },
            { x: 282, y: 248, name: 'Kudremukh & Bellary', calloutIdx: '1' },
            { x: 325, y: 256, name: 'Kalpakkam (Nuc.) & Neyveli', calloutIdx: '3' },
          ]}
        />
      );

    case 'sst-11':
      return (
        <IndiaMapGraphic
          title="COTTON, IRON-STEEL & 8 SOFTWARE TECH PARKS MAP"
          activeId={activeId}
          accent={accent}
          pins={[
            { x: 295, y: 95, name: 'Noida (IT) · Kanpur (Cotton)', calloutIdx: '3' },
            { x: 234, y: 132, name: 'Gandhinagar (IT) · Surat', calloutIdx: '3' },
            { x: 378, y: 148, name: 'Bokaro · Jamshedpur · Durgapur', calloutIdx: '2' },
            { x: 342, y: 168, name: 'Bhilai & Rourkela (Steel)', calloutIdx: '2' },
            { x: 250, y: 184, name: 'Mumbai & Pune (IT/Cotton)', calloutIdx: '1' },
            { x: 306, y: 212, name: 'Hyderabad (IT)', calloutIdx: '3' },
            { x: 292, y: 252, name: 'Bengaluru (IT) · Salem', calloutIdx: '3' },
            { x: 326, y: 256, name: 'Chennai (IT) · Coimbatore', calloutIdx: '3' },
            { x: 284, y: 300, name: 'Thiruvananthapuram (IT)', calloutIdx: '3' },
          ]}
        />
      );

    case 'sst-12':
      return (
        <IndiaMapGraphic
          title="10 MAJOR SEA PORTS & 7 INTERNATIONAL AIRPORTS"
          activeId={activeId}
          accent={accent}
          pins={[
            { x: 256, y: 78, name: 'Amritsar (Raja Sansi Air)', calloutIdx: '3' },
            { x: 286, y: 95, name: 'Delhi (IGI Airport)', calloutIdx: '3' },
            { x: 214, y: 138, name: 'Kandla (Tidal Port)', calloutIdx: '1' },
            { x: 245, y: 185, name: 'Mumbai (Port + Airport)', calloutIdx: '1' },
            { x: 258, y: 222, name: 'Marmagao · New Mangalore', calloutIdx: '1' },
            { x: 274, y: 285, name: 'Kochi & Trivandrum Air', calloutIdx: '1' },
            { x: 392, y: 152, name: 'Kolkata (NSCB Air) · Haldia', calloutIdx: '2' },
            { x: 372, y: 175, name: 'Paradip Port', calloutIdx: '2' },
            { x: 346, y: 204, name: 'Visakhapatnam (Deepest)', calloutIdx: '2' },
            { x: 325, y: 252, name: 'Chennai (Port + Meenambakkam)', calloutIdx: '2' },
            { x: 302, y: 292, name: 'Tuticorin Port', calloutIdx: '2' },
          ]}
        />
      );

    case 'sst-13':
      return (
        <FlowCardsGraphic
          activeId={activeId}
          accent={accent}
          nodes={[
            { x: 35, y: 58, w: 265, h: 72, title: 'Belgium: Accommodation', sub: 'Equal Dutch/French Ministers + Community Govt', calloutIdx: '3' },
            { x: 340, y: 58, w: 265, h: 72, title: 'Sri Lanka: Majoritarianism', sub: '1956 Sinhala-Only Act → Ethnic Civil War', calloutIdx: '3' },
            { x: 40, y: 180, w: 255, h: 78, title: 'Horizontal (Checks & Balances)', sub: 'Legislature ⇄ Executive ⇄ Judiciary', calloutIdx: '1' },
            { x: 345, y: 180, w: 255, h: 78, title: 'Vertical (Federal Division)', sub: 'Union Govt → State Govt → Local Bodies', calloutIdx: '2' },
          ]}
          edges={[[0, 2], [0, 3]]}
        />
      );

    case 'sst-14':
      return (
        <FlowCardsGraphic
          activeId={activeId}
          accent={accent}
          nodes={[
            { x: 185, y: 42, w: 270, h: 58, title: 'Tier 1: Union Government', sub: 'Union List (100) + Residuary (IT/Cyber)', calloutIdx: '1' },
            { x: 155, y: 132, w: 330, h: 58, title: 'Tier 2: 28 State Governments', sub: 'State List (Police/Agri) + Shared Concurrent List', calloutIdx: '2' },
            { x: 95, y: 222, w: 450, h: 66, title: 'Tier 3: 1992 Decentralisation (73rd/74th Amend.)', sub: 'Gram Panchayat / Municipality · SEC Polls · 33% Women Quota', calloutIdx: '3' },
          ]}
          edges={[[0, 1], [1, 2]]}
        />
      );

    case 'sst-15':
      return (
        <FlowCardsGraphic
          activeId={activeId}
          accent={accent}
          nodes={[
            { x: 30, y: 78, w: 180, h: 78, title: 'Gender Representation', sub: '1976 Equal Wage + Nari Shakti 33%', calloutIdx: '1' },
            { x: 230, y: 78, w: 180, h: 78, title: 'Secular State Shield', sub: 'No Official Religion · Art 15/17/25', calloutIdx: '2' },
            { x: 430, y: 78, w: 180, h: 78, title: 'Caste ⇄ Politics', sub: 'Two-Way Coalition Bargaining', calloutIdx: '3' },
            { x: 135, y: 205, w: 370, h: 62, title: 'Core Democratic Rule', sub: 'Social expressions turn dangerous only via exclusivist Communalism', calloutIdx: '2' },
          ]}
          edges={[[0, 3], [1, 3], [2, 3]]}
        />
      );

    case 'sst-16':
      return (
        <FlowCardsGraphic
          activeId={activeId}
          accent={accent}
          nodes={[
            { x: 45, y: 68, w: 245, h: 72, title: 'State Party EC Rule', sub: '≥ 6% Assembly Votes + ≥ 2 MLA Seats', calloutIdx: '1' },
            { x: 350, y: 68, w: 245, h: 72, title: 'National Party EC Rule', sub: '≥ 6% LS/4-State Votes + ≥ 4 LS Seats', calloutIdx: '2' },
            { x: 115, y: 192, w: 410, h: 74, title: '4 Challenges & Active Reforms', sub: 'Anti-Defection Law · Mandatory Affidavit · EC Tax/Org Rules', calloutIdx: '3' },
          ]}
          edges={[[0, 2], [1, 2]]}
        />
      );

    case 'sst-17':
      return (
        <FlowCardsGraphic
          activeId={activeId}
          accent={accent}
          nodes={[
            { x: 35, y: 64, w: 180, h: 72, title: 'Accountable & Legit', sub: 'Free Polls + RTI Transparency', calloutIdx: '1' },
            { x: 230, y: 64, w: 180, h: 72, title: 'Inequality Paradox', sub: 'Political Equal ≠ Wealth Equal', calloutIdx: '2' },
            { x: 425, y: 64, w: 180, h: 72, title: 'Dignity & Diversity', sub: 'Majority–Minority Accommodation', calloutIdx: '3' },
            { x: 140, y: 192, w: 360, h: 68, title: 'Continuous Democratic Test', sub: 'Complaints prove citizens are aware and hold power accountable', calloutIdx: '3' },
          ]}
          edges={[[0, 3], [1, 3], [2, 3]]}
        />
      );

    case 'sst-18':
      return (
        <FlowCardsGraphic
          activeId={activeId}
          accent={accent}
          nodes={[
            { x: 40, y: 68, w: 245, h: 74, title: 'World Bank (WDR)', sub: 'Per Capita Income Only (Hides Gap)', calloutIdx: '1' },
            { x: 355, y: 68, w: 245, h: 74, title: 'UNDP HDI (3 Pillars)', sub: 'GNI + Life Expectancy + Schooling', calloutIdx: '2' },
            { x: 120, y: 194, w: 400, h: 70, title: 'Public Facilities & Sustainability', sub: 'Kerala IMR Victory · BMI = kg/m² · Groundwater Limits', calloutIdx: '3' },
          ]}
          edges={[[0, 2], [1, 2]]}
        />
      );

    case 'sst-19':
      return (
        <FlowCardsGraphic
          activeId={activeId}
          accent={accent}
          nodes={[
            { x: 30, y: 70, w: 180, h: 76, title: 'Primary (~44% Jobs)', sub: 'Natural Goods · Disguised Unemp.', calloutIdx: '1' },
            { x: 230, y: 70, w: 180, h: 76, title: 'Secondary (Industry)', sub: 'Transforms Raw → Final Goods', calloutIdx: '2' },
            { x: 430, y: 70, w: 180, h: 76, title: 'Tertiary (>50% GDP)', sub: 'Banking, Health, IT & Transport', calloutIdx: '3' },
            { x: 120, y: 198, w: 400, h: 68, title: 'MGNREGA 2005 & Organised Shield', sub: '100-Day Legal Work Guarantee · Exclude Intermediate Goods in GDP', calloutIdx: '1' },
          ]}
          edges={[[0, 1], [1, 2]]}
        />
      );

    case 'sst-20':
      return (
        <FlowCardsGraphic
          activeId={activeId}
          accent={accent}
          nodes={[
            { x: 35, y: 66, w: 175, h: 74, title: 'Depositors', sub: 'Put Surplus · Earn Deposit %', calloutIdx: '1' },
            { x: 235, y: 66, w: 170, h: 74, title: 'Banks (15% Cash)', sub: 'RBI Supervised · Spread = Profit', calloutIdx: '2' },
            { x: 430, y: 66, w: 175, h: 74, title: 'Borrowers', sub: 'Pay Higher Loan % + Collateral', calloutIdx: '2' },
            { x: 130, y: 194, w: 380, h: 68, title: 'Women Self-Help Groups (SHGs)', sub: '15–20 Members Pool Savings → Unlock Collateral-Free Bank Loans', calloutIdx: '3' },
          ]}
          edges={[[0, 1], [1, 2], [1, 3]]}
        />
      );

    case 'sst-21':
      return (
        <FlowCardsGraphic
          activeId={activeId}
          accent={accent}
          nodes={[
            { x: 30, y: 72, w: 180, h: 76, title: 'MNC Integration', sub: 'Joint Ventures, Buyouts & FDI', calloutIdx: '1' },
            { x: 230, y: 72, w: 180, h: 76, title: 'Tech & Containers', sub: 'Rapid Shipping + Instant ICT', calloutIdx: '2' },
            { x: 430, y: 72, w: 180, h: 76, title: '1991 Liberalisation', sub: 'Lifting Import Tariffs & Quotas', calloutIdx: '3' },
            { x: 140, y: 198, w: 360, h: 66, title: 'GLOBALISATION OF INDIAN ECONOMY', sub: 'Interconnected Markets, Supply Chains & Services', calloutIdx: '2' },
          ]}
          edges={[[0, 3], [1, 3], [2, 3]]}
        />
      );

    case 'sst-22':
      return (
        <FlowCardsGraphic
          activeId={activeId}
          accent={accent}
          nodes={[
            { x: 35, y: 66, w: 175, h: 76, title: '6 Consumer Rights', sub: 'Safety · Info · Choice · Redressal', calloutIdx: '1' },
            { x: 235, y: 66, w: 175, h: 76, title: 'COPRA 3-Tier Courts', sub: 'District → State → NCDRC National', calloutIdx: '2' },
            { x: 435, y: 66, w: 175, h: 76, title: 'Quality Logos', sub: 'ISI · AGMARK · HALLMARK', calloutIdx: '3' },
            { x: 150, y: 198, w: 340, h: 64, title: '24 December · National Consumers’ Day', sub: 'COPRA 1986 Enactment Milestone', calloutIdx: '2' },
          ]}
          edges={[[0, 1], [1, 3], [2, 3]]}
        />
      );

    default:
      return null;
  }
}

export function ChapterDiagramViewer({ subjectId, notes }: ChapterDiagramViewerProps) {
  const [activeCalloutId, setActiveCalloutId] = useState<string | null>(
    notes.diagramCallouts[0]?.id ?? null,
  );
  const theme = SUBJECT_ACCENT[subjectId];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.16em] text-[#e5c158]">
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>INTERACTIVE LABELED NCERT DIAGRAM</span>
          </p>
          <h4 className="font-display mt-1 text-xl font-semibold text-[#f4f1ea]">
            {notes.diagramTitle}
          </h4>
          <p className="mt-0.5 text-xs text-slate-400">{notes.diagramSubtitle}</p>
        </div>

        <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
          <Eye className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
          <span>Click any numbered label below to highlight</span>
        </span>
      </div>

      {/* Crisp Dark Blueprint SVG Stage */}
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="overflow-hidden rounded-2xl border border-white/15 bg-[#05070d]"
      >
        <svg
          viewBox="0 0 640 330"
          role="img"
          aria-label={notes.diagramTitle}
          className="h-auto w-full select-none"
        >
          <title>{notes.diagramTitle}</title>
          <desc>{notes.diagramSubtitle}</desc>
          {/* Subtle Blueprint Grid */}
          <defs>
            <pattern id="bp-grid" width="32" height="32" patternUnits="userSpaceOnUse">
              <path
                d="M 32 0 L 0 0 0 32"
                fill="none"
                stroke="rgba(255,255,255,0.035)"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="640" height="330" fill="url(#bp-grid)" />
          {renderChapterSpecificSvg(notes.chapterId, theme.stroke, activeCalloutId)}
        </svg>
      </motion.div>

      {/* Interactive Numbered Callout Legend */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {notes.diagramCallouts.map((c) => {
          const isActive = activeCalloutId === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setActiveCalloutId(c.id)}
              onMouseEnter={() => setActiveCalloutId(c.id)}
              className={`flex items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                isActive
                  ? 'border-[#e5c158]/70 bg-[#e5c158]/10'
                  : 'border-white/10 bg-[#05070d] hover:border-white/25'
              }`}
            >
              <span
                className={`font-mono-tabular mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold ${
                  isActive
                    ? 'bg-[#e5c158] text-[#05070d]'
                    : 'border border-white/15 bg-[#0a0d16] text-[#e5c158]'
                }`}
              >
                {c.id}
              </span>
              <div>
                <p className="flex items-center gap-1.5 text-xs font-semibold text-[#f4f1ea]">
                  <span>{c.label}</span>
                  {isActive && <Sparkles className="h-3 w-3 text-[#e5c158]" aria-hidden="true" />}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{c.detail}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
