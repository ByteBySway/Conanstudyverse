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
}

/**
 * Transparent SVG overlay rendered directly over the live screen/camera feed.
 * Uses exact object-contain aspect-ratio math so AI-placed arrows, circles,
 * boxes, highlights, pointers, and callouts lock accurately onto target regions.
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

  if (!visible || geometryList.length === 0) return null;

  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-200"
      style={{ opacity }}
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
        const strokeWidth = g.active ? 3.2 : 2.2;

        return (
          <g key={g.id} className="transition-all duration-200">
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
                <circle cx={g.cx} cy={g.cy} r={5} fill={g.palette.stroke} />
              </g>
            )}

            {g.type === 'callout' && (
              <g>
                <circle cx={g.cx} cy={g.cy} r={6} fill={g.palette.stroke} />
                <line
                  x1={g.cx}
                  y1={g.cy}
                  x2={g.labelX}
                  y2={g.labelY}
                  stroke={g.palette.stroke}
                  strokeWidth={1.8}
                />
              </g>
            )}

            {g.type === 'step_marker' && (
              <g>
                <circle
                  cx={g.cx}
                  cy={g.cy}
                  r={g.active ? 19 : 16}
                  fill={g.palette.badgeBg}
                  stroke={g.palette.stroke}
                  strokeWidth={g.active ? 2.8 : 2}
                />
                <text
                  x={g.cx}
                  y={g.cy + 5}
                  textAnchor="middle"
                  fill={g.palette.badgeText}
                  fontSize="13"
                  fontWeight="700"
                  fontFamily="Inter, system-ui, sans-serif"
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
                  fontFamily="Inter, system-ui, sans-serif"
                >
                  {g.label.length > 34 ? `${g.label.slice(0, 31)}…` : g.label}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}
