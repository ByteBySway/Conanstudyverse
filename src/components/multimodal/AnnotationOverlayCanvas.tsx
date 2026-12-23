import { useMemo } from 'react';
import {
  computeContainedVideoRect,
  mapAnnotationToViewport,
} from '../../lib/multimodal/AnnotationRenderer';
import type { ScreenAnnotation } from '../../lib/multimodal/types';

interface AnnotationOverlayCanvasProps {
  annotations: ScreenAnnotation[];
  containerWidth: number;
  containerHeight: number;
  videoWidth: number;
  videoHeight: number;
  visible: boolean;
  opacity: number;
  showLabels: boolean;
  /** Shows the Freefall-inspired gliding AI companion cursor locked to the latest mark */
  showCompanionPointer?: boolean;
}

/**
 * Transparent SVG overlay + Freefall-inspired gliding AI companion cursor
 * rendered directly over the live screen/camera feed or highlighted snapshot.
 * Uses exact object-contain aspect-ratio math and compositor-only transforms.
 */
export function AnnotationOverlayCanvas({
  annotations,
  containerWidth,
  containerHeight,
  videoWidth,
  videoHeight,
  visible,
  opacity,
  showLabels,
  showCompanionPointer = true,
}: AnnotationOverlayCanvasProps) {
  const geometryList = useMemo(() => {
    if (!visible || annotations.length === 0 || containerWidth <= 0 || containerHeight <= 0) {
      return [];
    }
    const bounds = computeContainedVideoRect(
      containerWidth,
      containerHeight,
      videoWidth,
      videoHeight,
    );
    return annotations.map((ann) => mapAnnotationToViewport(ann, bounds));
  }, [annotations, containerHeight, containerWidth, videoHeight, videoWidth, visible]);

  const companionTarget = useMemo(() => {
    if (!showCompanionPointer || geometryList.length === 0) return null;
    const latestActive =
      [...geometryList].reverse().find((g) => g.active) || geometryList[geometryList.length - 1];
    if (!latestActive) return null;
    const tx = latestActive.type === 'arrow' ? latestActive.x2 : latestActive.cx;
    const ty = latestActive.type === 'arrow' ? latestActive.y2 : latestActive.cy;
    return {
      x: Math.max(8, Math.min(containerWidth - 16, tx)),
      y: Math.max(8, Math.min(containerHeight - 16, ty)),
      color: latestActive.palette.stroke,
      label: latestActive.label,
    };
  }, [containerHeight, containerWidth, geometryList, showCompanionPointer]);

  if (!visible || geometryList.length === 0) return null;

  return (
    <div
      className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden transition-opacity duration-200"
      style={{ opacity }}
    >
      <svg
        className="h-full w-full"
        viewBox={`0 0 ${Math.max(1, containerWidth)} ${Math.max(1, containerHeight)}`}
        aria-label="Live screen annotations overlay"
        role="img"
      >
        <defs>
          {(['blue', 'violet', 'emerald', 'sky', 'amber', 'rose'] as const).map((token) => {
            const fill =
              token === 'blue'
                ? '#3B82F6'
                : token === 'violet'
                  ? '#8B5CF6'
                  : token === 'sky'
                    ? '#38BDF8'
                    : token === 'amber'
                      ? '#F59E0B'
                      : token === 'rose'
                        ? '#F43F5E'
                        : '#10B981';
            return (
              <marker
                key={token}
                id={`neuro-arrow-${token}`}
                markerWidth="10"
                markerHeight="8"
                refX="8"
                refY="4"
                orient="auto"
                markerUnits="strokeWidth"
              >
                <polygon points="0 0, 10 4, 0 8" fill={fill} />
              </marker>
            );
          })}
        </defs>

        {geometryList.map((g, idx) => {
          const ann = annotations[idx];
          const markerId = `url(#neuro-arrow-${ann?.color || 'blue'})`;
          const strokeWidth = g.active ? 2.6 : 1.8;

          return (
            <g key={g.id} className="transition-opacity duration-200">
              {g.type === 'rect' && (
                <rect
                  x={g.rectX}
                  y={g.rectY}
                  width={g.rectW}
                  height={g.rectH}
                  rx={10}
                  fill={g.palette.fill}
                  stroke={g.palette.stroke}
                  strokeWidth={strokeWidth}
                  strokeDasharray={g.active ? undefined : '6 4'}
                />
              )}

              {g.type === 'highlight' && (
                <rect
                  x={g.rectX}
                  y={g.rectY}
                  width={g.rectW}
                  height={g.rectH}
                  rx={6}
                  fill={g.palette.fill}
                  stroke={g.palette.stroke}
                  strokeWidth={1.6}
                />
              )}

              {g.type === 'circle' && (
                <ellipse
                  cx={g.cx}
                  cy={g.cy}
                  rx={g.rx}
                  ry={g.ry}
                  fill={g.palette.fill}
                  stroke={g.palette.stroke}
                  strokeWidth={strokeWidth}
                />
              )}

              {g.type === 'arrow' && (
                <line
                  x1={g.x1}
                  y1={g.y1}
                  x2={g.x2}
                  y2={g.y2}
                  stroke={g.palette.stroke}
                  strokeWidth={strokeWidth + 0.5}
                  strokeLinecap="round"
                  markerEnd={markerId}
                />
              )}

              {g.type === 'pointer' && (
                <g>
                  <circle
                    cx={g.cx}
                    cy={g.cy}
                    r={g.active ? 18 : 13}
                    fill={g.palette.fill}
                    stroke={g.palette.stroke}
                    strokeWidth={2}
                  />
                  <circle cx={g.cx} cy={g.cy} r={4.5} fill={g.palette.stroke} />
                </g>
              )}

              {g.type === 'callout' && (
                <g>
                  <circle cx={g.cx} cy={g.cy} r={5.5} fill={g.palette.stroke} />
                  <line
                    x1={g.cx}
                    y1={g.cy}
                    x2={g.labelX}
                    y2={g.labelY}
                    stroke={g.palette.stroke}
                    strokeWidth={1.75}
                  />
                </g>
              )}

              {g.type === 'step_marker' && (
                <g>
                  <circle
                    cx={g.cx}
                    cy={g.cy}
                    r={g.active ? 18 : 15}
                    fill={g.palette.badgeBg}
                    stroke={g.palette.stroke}
                    strokeWidth={g.active ? 2.4 : 1.8}
                  />
                  <text
                    x={g.cx}
                    y={g.cy + 4.5}
                    textAnchor="middle"
                    fill={g.palette.badgeText}
                    fontSize="12.5"
                    fontWeight="700"
                    fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
                  >
                    {g.stepNumber ?? idx + 1}
                  </text>
                </g>
              )}

              {showLabels && g.label && (
                <g transform={`translate(${g.labelX}, ${g.labelY})`}>
                  <rect
                    x={-Math.min(130, Math.max(46, g.label.length * 3.8 + 14))}
                    y={-12}
                    width={Math.min(260, Math.max(92, g.label.length * 7.6 + 28))}
                    height={24}
                    rx={6}
                    fill={g.palette.badgeBg}
                    fillOpacity={0.94}
                    stroke={g.palette.stroke}
                    strokeWidth={1}
                  />
                  <text
                    x={0}
                    y={4}
                    textAnchor="middle"
                    fill={g.palette.badgeText}
                    fontSize="11.5"
                    fontWeight="600"
                    fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
                  >
                    {g.label.length > 34 ? `${g.label.slice(0, 31)}…` : g.label}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>

      {/* Freefall-inspired gliding AI companion cursor */}
      {companionTarget && (
        <div
          aria-hidden="true"
          className="absolute left-0 top-0 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none"
          style={{
            transform: `translate3d(${companionTarget.x}px, ${companionTarget.y}px, 0)`,
          }}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 20 20"
            fill="none"
            className="drop-shadow-[0_4px_10px_rgba(0,0,0,0.55)]"
          >
            <path
              d="M2.5 2L17 9.2L10.3 10.9L8.2 17.5L2.5 2Z"
              fill={companionTarget.color}
              stroke="#FFFFFF"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>
          <span
            className="ml-4 -mt-1 inline-block whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-md"
            style={{ backgroundColor: companionTarget.color }}
          >
            CONAN
          </span>
        </div>
      )}
    </div>
  );
}
