import React, { useMemo } from 'react';
import type {
  BioStructureElement,
  BioStructurePart,
  GeoMapElement,
  GeoMapMarker,
  HandwritingElement,
  PhysicsElement,
} from '../../lib/classroom/types';

const CHALK_ACCENT: Record<
  NonNullable<HandwritingElement['accent']>,
  { line: string; dot: string; label: string }
> = {
  emerald: {
    line: 'text-emerald-300',
    dot: 'bg-emerald-400 shadow-[0_0_10px_#34d399]',
    label: 'text-emerald-400/90',
  },
  amber: {
    line: 'text-amber-200',
    dot: 'bg-amber-300 shadow-[0_0_10px_#fcd34d]',
    label: 'text-amber-300/90',
  },
  sky: {
    line: 'text-sky-200',
    dot: 'bg-sky-400 shadow-[0_0_10px_#38bdf8]',
    label: 'text-sky-300/90',
  },
};

export const HandwritingBoardView = React.memo(function HandwritingBoardView({
  el,
  active,
  progress,
}: {
  el: HandwritingElement;
  active: boolean;
  progress: number;
}) {
  const accent = CHALK_ACCENT[el.accent || 'emerald'];
  const totalLines = Math.max(1, el.lines.length);
  const clamped = active ? Math.max(0, Math.min(1, progress)) : 1;
  const totalChars = useMemo(
    () => Math.max(1, el.lines.reduce((sum, l) => sum + l.length, 0)),
    [el.lines],
  );
  const revealedBudget = active ? Math.ceil(totalChars * Math.max(0.08, clamped)) : totalChars;

  let consumed = 0;
  return (
    <div className="relative overflow-hidden rounded-xl border border-zinc-700/80 bg-[#101815] px-4 py-3.5 text-zinc-100 shadow-inner dark:border-emerald-900/60 dark:bg-[#0b1310]">
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'repeating-linear-gradient(0deg, transparent, transparent 27px, rgba(255,255,255,0.45) 28px)',
        }}
      />
      <div className="relative flex flex-col gap-2.5 font-serif italic tracking-[0.01em]">
        {el.lines.map((line, i) => {
          const lineStart = consumed;
          consumed += line.length;
          const visibleCount = Math.max(0, Math.min(line.length, revealedBudget - lineStart));
          const isFullyWritten = visibleCount >= line.length;
          const isWritingThisLine = active && visibleCount > 0 && !isFullyWritten;
          const display = line.slice(0, visibleCount);
          const isLastActive =
            active &&
            isFullyWritten &&
            i === totalLines - 1 &&
            clamped < 1;

          return (
            <div
              key={`${el.id}_hw_${i}`}
              className={`flex min-h-[24px] items-baseline gap-2.5 text-[15px] leading-snug transition-opacity duration-200 ${
                visibleCount === 0 ? 'opacity-15' : 'opacity-100'
              }`}
            >
              <span className={`font-mono text-[11px] not-italic ${accent.label}`}>
                0{i + 1}
              </span>
              <span className={`${i === 0 ? accent.line : 'text-zinc-100/95'}`}>
                {display || '\u00A0'}
                {(isWritingThisLine || isLastActive) && (
                  <span
                    className={`ml-0.5 inline-block h-2.5 w-2.5 rounded-full align-middle ${accent.dot}`}
                  />
                )}
              </span>
            </div>
          );
        })}
      </div>
      <div className="relative mt-3 flex items-center justify-between border-t border-white/10 pt-2 text-[10px] tracking-wide text-zinc-400">
        <span>Chalkboard Notes</span>
        <span className="font-mono-tabular">
          {Math.round(clamped * 100)}% written
        </span>
      </div>
    </div>
  );
});

export const PhysicsSimulationView = React.memo(function PhysicsSimulationView({
  el,
  active,
  progress,
}: {
  el: PhysicsElement;
  active: boolean;
  progress: number;
}) {
  const t = active ? Math.max(0, Math.min(1, progress)) : 0.62;

  const pendulumAngle = Math.sin(t * Math.PI * 3) * 0.58;
  const pivotX = 160;
  const pivotY = 20;
  const armLen = 96;
  const bobX = pivotX + Math.sin(pendulumAngle) * armLen;
  const bobY = pivotY + Math.cos(pendulumAngle) * armLen;

  const projPoints = useMemo(() => {
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= 24; i += 1) {
      const u = i / 24;
      pts.push({
        x: 34 + u * 252,
        y: 122 - 4 * 88 * u * (1 - u),
      });
    }
    return pts;
  }, []);
  const projPath = projPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const ballX = 34 + t * 252;
  const ballY = 122 - 4 * 88 * t * (1 - t);
  const vySlope = -4 * 88 * (1 - 2 * t);

  const wavePath = useMemo(() => {
    const phase = t * Math.PI * 4;
    const pts: string[] = [];
    for (let i = 0; i <= 48; i += 1) {
      const u = i / 48;
      const x = 22 + u * 276;
      const y = 76 + Math.sin(u * Math.PI * 4 - phase) * 32;
      pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    return pts.join(' ');
  }, [t]);

  const electronPositions = useMemo(() => {
    const offsets = [0, 0.2, 0.4, 0.6, 0.8];
    return offsets.map((off) => {
      const s = (t * 1.4 + off) % 1;
      if (s < 0.25) return { x: 46 + (s / 0.25) * 228, y: 28 };
      if (s < 0.5) return { x: 274, y: 28 + ((s - 0.25) / 0.25) * 86 };
      if (s < 0.75) return { x: 274 - ((s - 0.5) / 0.25) * 228, y: 114 };
      return { x: 46, y: 114 - ((s - 0.75) / 0.25) * 86 };
    });
  }, [t]);

  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-950 p-2 dark:border-zinc-800">
        <svg viewBox="0 0 320 144" className="h-auto w-full select-none">
          <defs>
            <pattern id={`grid_${el.id}`} width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#27272a" strokeWidth="0.6" />
            </pattern>
          </defs>
          <rect x="0" y="0" width="320" height="144" fill={`url(#grid_${el.id})`} />

          {el.simulation === 'pendulum' && (
            <>
              <line x1="110" y1="20" x2="210" y2="20" stroke="#71717a" strokeWidth="3" strokeLinecap="round" />
              <line x1={pivotX} y1={pivotY} x2={pivotX} y2="124" stroke="#3f3f46" strokeWidth="1" strokeDasharray="3 3" />
              <path
                d="M 108 100 A 96 96 0 0 0 212 100"
                fill="none"
                stroke="#059669"
                strokeOpacity="0.35"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
              <line x1={pivotX} y1={pivotY} x2={bobX} y2={bobY} stroke="#e4e4e7" strokeWidth="2" />
              <circle cx={pivotX} cy={pivotY} r="3.5" fill="#10b981" />
              <circle cx={bobX} cy={bobY} r="13" fill="#10b981" fillOpacity="0.18" />
              <circle cx={bobX} cy={bobY} r="9" fill="#10b981" stroke="#ecfdf5" strokeWidth="1.5" />
              <text x="160" y="137" textAnchor="middle" fill="#a1a1aa" fontSize="9">
                Equilibrium · θ = {Math.round((pendulumAngle * 180) / Math.PI)}°
              </text>
            </>
          )}

          {el.simulation === 'projectile' && (
            <>
              <line x1="20" y1="122" x2="300" y2="122" stroke="#52525b" strokeWidth="1.5" />
              <line x1="34" y1="24" x2="34" y2="122" stroke="#52525b" strokeWidth="1" strokeDasharray="3 3" />
              <path d={projPath} fill="none" stroke="#10b981" strokeOpacity="0.45" strokeWidth="2" strokeDasharray="5 4" />
              <line x1="160" y1="34" x2="160" y2="122" stroke="#f59e0b" strokeOpacity="0.4" strokeWidth="1" strokeDasharray="3 3" />
              <text x="164" y="42" fill="#fcd34d" fontSize="8.5">H max</text>
              <line x1={ballX} y1={ballY} x2={ballX + 26} y2={ballY} stroke="#38bdf8" strokeWidth="1.6" />
              <line x1={ballX} y1={ballY} x2={ballX} y2={ballY + Math.max(-24, Math.min(24, vySlope * 0.08))} stroke="#fbbf24" strokeWidth="1.6" />
              <circle cx={ballX} cy={ballY} r="10" fill="#10b981" fillOpacity="0.22" />
              <circle cx={ballX} cy={ballY} r="6" fill="#34d399" stroke="#ecfdf5" strokeWidth="1.5" />
              <text x="275" y="135" textAnchor="end" fill="#a1a1aa" fontSize="8.5">Range (R)</text>
            </>
          )}

          {el.simulation === 'wave' && (
            <>
              <line x1="18" y1="76" x2="302" y2="76" stroke="#52525b" strokeWidth="1" strokeDasharray="3 3" />
              <path d={wavePath} fill="none" stroke="#10b981" strokeWidth="2.6" strokeLinecap="round" />
              <line x1="91" y1="24" x2="229" y2="24" stroke="#38bdf8" strokeWidth="1.5" />
              <circle cx="91" cy="24" r="2.5" fill="#38bdf8" />
              <circle cx="229" cy="24" r="2.5" fill="#38bdf8" />
              <text x="160" y="18" textAnchor="middle" fill="#7dd3fc" fontSize="9">Wavelength (λ)</text>
              <line x1="36" y1="44" x2="36" y2="76" stroke="#fbbf24" strokeWidth="1.5" />
              <text x="41" y="61" fill="#fcd34d" fontSize="8.5">A</text>
              <text x="160" y="133" textAnchor="middle" fill="#a1a1aa" fontSize="8.5">
                Transverse Wave · v = f × λ
              </text>
            </>
          )}

          {el.simulation === 'circuit' && (
            <>
              <rect
                x="46"
                y="28"
                width="228"
                height="86"
                rx="8"
                fill="none"
                stroke="#52525b"
                strokeWidth="2.5"
              />
              {/* Battery */}
              <rect x="34" y="54" width="24" height="34" fill="#09090b" />
              <line x1="34" y1="63" x2="58" y2="63" stroke="#f59e0b" strokeWidth="3" />
              <line x1="39" y1="77" x2="53" y2="77" stroke="#f59e0b" strokeWidth="2" />
              <text x="20" y="74" textAnchor="middle" fill="#fcd34d" fontSize="8">V</text>
              {/* Resistor */}
              <rect x="128" y="18" width="64" height="20" fill="#09090b" />
              <path
                d="M 128 28 L 136 20 L 146 36 L 156 20 L 166 36 L 176 20 L 184 36 L 192 28"
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <text x="160" y="13" textAnchor="middle" fill="#7dd3fc" fontSize="8.5">R</text>
              {/* Bulb */}
              <circle cx="274" cy="71" r="18" fill="#fbbf24" fillOpacity={active ? 0.16 + 0.14 * Math.sin(t * Math.PI * 2) : 0.2} />
              <circle cx="274" cy="71" r="12" fill="#09090b" stroke="#fbbf24" strokeWidth="2" />
              <path d="M 268 71 Q 274 61 280 71" fill="none" stroke="#fde68a" strokeWidth="1.6" />
              {/* Flowing electrons */}
              {electronPositions.map((ep, idx) => (
                <circle key={`${el.id}_e_${idx}`} cx={ep.x} cy={ep.y} r="3.4" fill="#34d399" />
              ))}
              <text x="160" y="134" textAnchor="middle" fill="#a1a1aa" fontSize="8.5">
                Current Flow (I) · V = I × R
              </text>
            </>
          )}
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="text-zinc-600 dark:text-zinc-400">
          {el.caption || 'Timeline-driven physics simulation'}
        </span>
        {el.formula && (
          <code className="rounded bg-emerald-500/10 px-2 py-0.5 font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-300">
            {el.formula}
          </code>
        )}
      </div>

      {el.labels && el.labels.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {el.labels.map((lbl, li) => (
            <span
              key={`${el.id}_lbl_${li}`}
              className="rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400"
            >
              {lbl}
            </span>
          ))}
        </div>
      )}
    </div>
  );
});

export const BiologyStructureView = React.memo(function BiologyStructureView({
  el,
  active,
  pointerTargetId,
  onSelectPart,
}: {
  el: BioStructureElement;
  active: boolean;
  pointerTargetId?: string | null;
  onSelectPart?: (part: BioStructurePart) => void;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-950 p-2 dark:border-zinc-800">
        <svg viewBox="0 0 100 62" className="h-auto w-full select-none">
          {el.structure === 'chloroplast' && (
            <g>
              <ellipse cx="50" cy="31" rx="41" ry="23" fill="#064e3b" fillOpacity="0.45" stroke="#10b981" strokeWidth="1.4" />
              <ellipse cx="50" cy="31" rx="37.5" ry="19.5" fill="#022c22" fillOpacity="0.7" stroke="#34d399" strokeWidth="0.7" strokeDasharray="1.8 1.2" />
              {/* Grana stacks */}
              {[28, 48, 68].map((gx, gi) => (
                <g key={gx}>
                  {[0, 1, 2, 3].map((stack) => (
                    <ellipse
                      key={`${gx}_${stack}`}
                      cx={gx}
                      cy={36 - stack * 4.2 + (gi === 1 ? -2 : 0)}
                      rx="6.2"
                      ry="2"
                      fill="#10b981"
                      fillOpacity="0.82"
                      stroke="#a7f3d0"
                      strokeWidth="0.45"
                    />
                  ))}
                </g>
              ))}
              {/* Stromal lamellae bridges */}
              <path d="M 34 31 L 42 29 M 54 27 L 62 30 M 34 25 L 42 24" stroke="#6ee7b7" strokeWidth="0.9" />
            </g>
          )}

          {el.structure === 'plant_cell' && (
            <g>
              <rect x="10" y="6" width="80" height="50" rx="10" fill="#064e3b" fillOpacity="0.45" stroke="#10b981" strokeWidth="2.2" />
              <rect x="14" y="10" width="72" height="42" rx="8" fill="#022c22" fillOpacity="0.75" stroke="#34d399" strokeWidth="0.8" />
              <ellipse cx="54" cy="32" rx="18" ry="13" fill="#0ea5e9" fillOpacity="0.28" stroke="#38bdf8" strokeWidth="0.9" />
              <circle cx="28" cy="24" r="7.5" fill="#f59e0b" fillOpacity="0.35" stroke="#fbbf24" strokeWidth="0.9" />
              <ellipse cx="26" cy="42" rx="5.5" ry="2.6" fill="#10b981" fillOpacity="0.8" />
              <ellipse cx="76" cy="18" rx="5" ry="2.4" fill="#10b981" fillOpacity="0.8" />
              <ellipse cx="76" cy="43" rx="4.5" ry="2.2" fill="#f59e0b" fillOpacity="0.55" stroke="#fde68a" strokeWidth="0.6" />
            </g>
          )}

          {el.structure === 'heart' && (
            <g>
              <path
                d="M 50 53 C 24 41 20 18 35 14 C 43 12 48 18 50 22 C 52 18 57 12 65 14 C 80 18 76 41 50 53 Z"
                fill="#7f1d1d"
                fillOpacity="0.5"
                stroke="#f87171"
                strokeWidth="1.4"
              />
              <line x1="50" y1="22" x2="50" y2="51" stroke="#fca5a5" strokeWidth="1" />
              <line x1="30" y1="30" x2="70" y2="30" stroke="#fca5a5" strokeWidth="0.7" strokeDasharray="1.6 1.2" />
              <rect x="44" y="6" width="5" height="10" rx="2" fill="#ef4444" fillOpacity="0.7" />
              <rect x="52" y="7" width="5" height="9" rx="2" fill="#38bdf8" fillOpacity="0.7" />
            </g>
          )}

          {el.structure === 'leaf' && (
            <g>
              <path
                d="M 12 31 Q 38 6 88 31 Q 38 56 12 31 Z"
                fill="#065f46"
                fillOpacity="0.6"
                stroke="#34d399"
                strokeWidth="1.4"
              />
              <line x1="12" y1="31" x2="86" y2="31" stroke="#a7f3d0" strokeWidth="1.1" />
              {[28, 42, 56, 70].map((vx) => (
                <g key={vx}>
                  <line x1={vx} y1="31" x2={vx + 8} y2="21" stroke="#6ee7b7" strokeWidth="0.65" />
                  <line x1={vx} y1="31" x2={vx + 8} y2="41" stroke="#6ee7b7" strokeWidth="0.65" />
                </g>
              ))}
            </g>
          )}

          {/* Organelle pins + laser pointer ring */}
          {el.parts.map((part) => {
            const px = Math.max(8, Math.min(92, part.x));
            const py = Math.max(8, Math.min(54, (part.y / 100) * 62));
            const isPointed = active && pointerTargetId === part.id;
            return (
              <g
                key={part.id}
                onClick={() => onSelectPart?.(part)}
                className="cursor-pointer"
              >
                {isPointed && (
                  <>
                    <circle cx={px} cy={py} r="6.2" fill="none" stroke="#34d399" strokeWidth="0.9" strokeOpacity="0.75" />
                    <circle cx={px} cy={py} r="3.9" fill="#10b981" fillOpacity="0.28" />
                  </>
                )}
                <circle
                  cx={px}
                  cy={py}
                  r={isPointed ? 2.4 : 1.9}
                  fill={isPointed ? '#34d399' : '#f4f4f5'}
                  stroke="#09090b"
                  strokeWidth="0.7"
                />
                <text
                  x={px}
                  y={py < 18 ? py + 5.8 : py - 3.6}
                  textAnchor="middle"
                  fill={isPointed ? '#a7f3d0' : '#e4e4e7'}
                  fontSize="3.2"
                  fontWeight={isPointed ? '700' : '500'}
                >
                  {part.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Synchronized Part Legend */}
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {el.parts.map((part) => {
          const isPointed = active && pointerTargetId === part.id;
          return (
            <button
              key={`${el.id}_leg_${part.id}`}
              type="button"
              onClick={() => onSelectPart?.(part)}
              className={`rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                isPointed
                  ? 'border-emerald-500 bg-emerald-500/15'
                  : 'border-zinc-200 bg-zinc-50 hover:border-emerald-500/40 dark:border-zinc-800 dark:bg-zinc-950'
              }`}
            >
              <p className="text-[11px] font-semibold text-zinc-900 dark:text-zinc-100">
                {part.label}
              </p>
              <p className="text-[10px] leading-snug text-zinc-600 dark:text-zinc-400">
                {part.detail}
              </p>
            </button>
          );
        })}
      </div>

      {el.caption && (
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{el.caption}</p>
      )}
    </div>
  );
});

export const GeographyMapView = React.memo(function GeographyMapView({
  el,
  active,
  pointerTargetId,
  pulsingEdges,
  onSelectMarker,
}: {
  el: GeoMapElement;
  active: boolean;
  pointerTargetId?: string | null;
  pulsingEdges?: Set<string>;
  onSelectMarker?: (marker: GeoMapMarker) => void;
}) {
  const markerById = useMemo(() => {
    const map = new Map<string, GeoMapMarker>();
    el.markers.forEach((m) => map.set(m.id, m));
    return map;
  }, [el.markers]);

  const toneColor = (tone?: GeoMapMarker['tone']) =>
    tone === 'amber' ? '#f59e0b' : tone === 'sky' ? '#38bdf8' : '#10b981';

  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-[#0b1220] p-2 dark:border-zinc-800">
        <svg viewBox="0 0 100 66" className="h-auto w-full select-none">
          {/* Schematic base map */}
          {el.region === 'india' && (
            <path
              d="M 46 6 L 56 8 L 60 17 L 70 21 L 78 26 L 73 34 L 63 36 L 57 49 L 50 61 L 43 49 L 36 37 L 28 29 L 31 21 L 41 18 Z"
              fill="#0f3a2e"
              fillOpacity="0.65"
              stroke="#34d399"
              strokeWidth="0.9"
            />
          )}
          {el.region === 'world' && (
            <g fill="#123047" fillOpacity="0.85" stroke="#38bdf8" strokeWidth="0.55">
              <path d="M 10 18 L 28 14 L 31 29 L 20 32 Z" />
              <path d="M 22 35 L 32 39 L 28 57 L 21 50 Z" />
              <path d="M 43 16 L 58 14 L 60 25 L 44 26 Z" />
              <path d="M 44 29 L 57 31 L 54 51 L 46 47 Z" />
              <path d="M 59 15 L 87 19 L 83 36 L 62 34 Z" />
              <path d="M 75 43 L 89 45 L 86 55 L 75 52 Z" />
            </g>
          )}
          {el.region === 'water_cycle' && (
            <g>
              <rect x="0" y="45" width="100" height="21" fill="#0369a1" fillOpacity="0.45" />
              <path d="M 0 46 L 26 20 L 42 36 L 62 28 L 76 46 Z" fill="#1e293b" stroke="#64748b" strokeWidth="0.7" />
              <ellipse cx="32" cy="14" rx="14" ry="5.5" fill="#cbd5e1" fillOpacity="0.78" />
              <ellipse cx="70" cy="16" rx="12" ry="4.5" fill="#e2e8f0" fillOpacity="0.7" />
              <circle cx="88" cy="10" r="5" fill="#fbbf24" fillOpacity="0.88" />
            </g>
          )}

          {/* Route arcs */}
          {el.routes?.map((r) => {
            const from = markerById.get(r.from);
            const to = markerById.get(r.to);
            if (!from || !to) return null;
            const x1 = from.x;
            const y1 = (from.y / 100) * 66;
            const x2 = to.x;
            const y2 = (to.y / 100) * 66;
            const key = `${r.from}->${r.to}`;
            const isPulsing = Boolean(pulsingEdges?.has(key));
            return (
              <g key={key}>
                <path
                  d={`M ${x1} ${y1} Q ${(x1 + x2) / 2} ${Math.min(y1, y2) - 8} ${x2} ${y2}`}
                  fill="none"
                  stroke={isPulsing ? '#34d399' : '#94a3b8'}
                  strokeWidth={isPulsing ? 1.4 : 0.75}
                  strokeDasharray={isPulsing ? '2.5 1.5' : '1.8 1.8'}
                />
                {r.label && (
                  <text
                    x={(x1 + x2) / 2}
                    y={Math.min(y1, y2) - 4.5}
                    textAnchor="middle"
                    fill="#cbd5e1"
                    fontSize="2.7"
                  >
                    {r.label}
                  </text>
                )}
              </g>
            );
          })}

          {/* Markers */}
          {el.markers.map((m) => {
            const mx = Math.max(8, Math.min(92, m.x));
            const my = Math.max(8, Math.min(58, (m.y / 100) * 66));
            const isPointed = active && pointerTargetId === m.id;
            const color = toneColor(m.tone);
            return (
              <g key={m.id} onClick={() => onSelectMarker?.(m)} className="cursor-pointer">
                {isPointed && (
                  <circle cx={mx} cy={my} r="5.5" fill={color} fillOpacity="0.22" stroke={color} strokeWidth="0.9" />
                )}
                <circle cx={mx} cy={my} r={isPointed ? 2.4 : 1.9} fill={color} stroke="#020617" strokeWidth="0.6" />
                <text
                  x={mx}
                  y={my < 16 ? my + 5.6 : my - 3.4}
                  textAnchor="middle"
                  fill={isPointed ? '#ffffff' : '#e2e8f0'}
                  fontSize="3.1"
                  fontWeight={isPointed ? '700' : '500'}
                >
                  {m.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {el.caption && (
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{el.caption}</p>
      )}
    </div>
  );
});
