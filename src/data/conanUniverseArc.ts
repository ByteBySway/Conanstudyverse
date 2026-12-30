export const ARC_FEATURE_IDS = ['ai', 'duel', 'study', 'play', 'arena', 'tools'] as const;
export type ArcFeatureId = (typeof ARC_FEATURE_IDS)[number];

/**
 * Single mutable state object scrubbed directly by the master GSAP ScrollTrigger timeline
 * (pin: true, scrub: 1). Zero React re-renders per scroll frame.
 */
export interface UniverseTimelineState {
  /** Normalized master scroll progress 0 -> 1 */
  progress: number;
  /** Scrubbed Three.js camera position driven by GSAP timeline */
  camX: number;
  camY: number;
  camZ: number;
  /** Scrubbed Three.js camera look-at target driven by GSAP timeline */
  lookX: number;
  lookY: number;
  lookZ: number;
  /** Scrubbed camera FOV */
  fov: number;
  /** Active feature index (-1 during Earth-to-Ground zoom, 0..5 for AI..Tools) */
  activeFeatureIndex: number;
}

export interface ArcCameraPreset {
  id: ArcFeatureId;
  angleDeg: number;
  radius: number;
  pos: { x: number; y: number; z: number };
  look: { x: number; y: number; z: number };
  fov: number;
  /** Normalized scroll range inside the master 0 -> 1 GSAP timeline */
  scrollRange: [number, number];
}

export const INITIAL_CAM_POS = { x: 0, y: 14.2, z: 84.0 };
export const INITIAL_CAM_LOOK = { x: 0, y: 12.2, z: 54.0 };
export const INITIAL_CAM_FOV = 44;

export const CLOUD_PASS_CAM = {
  pos: { x: 0, y: 8.6, z: 36.0 },
  look: { x: 0, y: 3.4, z: -2.0 },
  fov: 50,
};

export const ESTABLISHING_CAM = {
  pos: { x: 0, y: 2.55, z: 9.2 },
  look: { x: 0, y: 1.55, z: -3.2 },
  fov: 43,
};

const MASCOT_X = 0;
const MASCOT_Z = -1.6;

/**
 * Shared pure-math presets (zero Three.js import so initial bundle stays lean).
 * Matches the exact curved semicircular 3D arc built inside ConanUniverseCanvas3D:
 *   Stage 1 (0–20%):    Earth-to-Ground zoom through atmosphere & clouds
 *   Stage 2 (20–33.3%): CONAN AI
 *   Stage 3 (33.3–46.7%): Duel
 *   Stage 4 (46.7–60%): Study
 *   Stage 5 (60–73.3%): Play
 *   Stage 6 (73.3–86.7%): Arena
 *   Stage 7 (86.7–100%): Tools
 */
const SEG = 0.8 / 6;
export const ARC_SPECS: readonly {
  id: ArcFeatureId;
  angleDeg: number;
  radius: number;
  camSideOffset: number;
  camDist: number;
  camHeight: number;
  scrollRange: [number, number];
}[] = [
  { id: 'ai', angleDeg: -58, radius: 9.4, camSideOffset: 1.65, camDist: 6.3, camHeight: 1.9, scrollRange: [0.2, 0.2 + SEG] },
  { id: 'duel', angleDeg: -35, radius: 10.1, camSideOffset: 1.32, camDist: 6.35, camHeight: 1.88, scrollRange: [0.2 + SEG, 0.2 + SEG * 2] },
  { id: 'study', angleDeg: -11.5, radius: 10.6, camSideOffset: 0.95, camDist: 6.45, camHeight: 1.94, scrollRange: [0.2 + SEG * 2, 0.2 + SEG * 3] },
  { id: 'play', angleDeg: 11.5, radius: 10.6, camSideOffset: -0.95, camDist: 6.45, camHeight: 1.94, scrollRange: [0.2 + SEG * 3, 0.2 + SEG * 4] },
  { id: 'arena', angleDeg: 35, radius: 10.1, camSideOffset: -1.32, camDist: 6.35, camHeight: 1.88, scrollRange: [0.2 + SEG * 4, 0.2 + SEG * 5] },
  { id: 'tools', angleDeg: 58, radius: 9.4, camSideOffset: -1.65, camDist: 6.3, camHeight: 1.9, scrollRange: [0.2 + SEG * 5, 1.01] },
];

export const ARC_CAMERA_PRESETS: readonly ArcCameraPreset[] = ARC_SPECS.map((s) => {
  const rad = (s.angleDeg * Math.PI) / 180;
  const wx = MASCOT_X + Math.sin(rad) * s.radius;
  const wz = MASCOT_Z - Math.cos(rad) * s.radius;

  const camAngle = rad * 0.54;
  const camX = MASCOT_X - Math.sin(camAngle) * 1.85 + s.camSideOffset * 0.62;
  const camZ = MASCOT_Z + s.camDist * Math.cos(camAngle * 0.48);

  const lookX = MASCOT_X + (wx - MASCOT_X) * 0.66;
  const lookZ = MASCOT_Z + (wz - MASCOT_Z) * 0.62;

  return {
    id: s.id,
    angleDeg: s.angleDeg,
    radius: s.radius,
    pos: { x: camX, y: s.camHeight, z: camZ },
    look: { x: lookX, y: 1.62, z: lookZ },
    fov: 38,
    scrollRange: s.scrollRange,
  };
});

export function getFeatureIndexForProgress(progress: number): number {
  if (progress < 0.2) return -1;
  return Math.min(ARC_FEATURE_IDS.length - 1, Math.floor((progress - 0.2) / SEG));
}

export function createInitialTimelineState(): UniverseTimelineState {
  return {
    progress: 0,
    camX: INITIAL_CAM_POS.x,
    camY: INITIAL_CAM_POS.y,
    camZ: INITIAL_CAM_POS.z,
    lookX: INITIAL_CAM_LOOK.x,
    lookY: INITIAL_CAM_LOOK.y,
    lookZ: INITIAL_CAM_LOOK.z,
    fov: INITIAL_CAM_FOV,
    activeFeatureIndex: -1,
  };
}
