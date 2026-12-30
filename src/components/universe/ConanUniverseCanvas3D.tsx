import { memo, useEffect, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import earthDayUrl from '../../assets/textures/earth-day.webp';
import earthNightUrl from '../../assets/textures/earth-night.webp';
import earthCloudsUrl from '../../assets/textures/earth-clouds.webp';
import galaxySkyUrl from '../../assets/textures/galaxy-sky.webp';
import cumulusCloudUrl from '../../assets/textures/cumulus-cloud.webp';
import jungleFloorUrl from '../../assets/textures/jungle-floor.webp';
import jungleBarkUrl from '../../assets/textures/jungle-bark.webp';
import mossyRockUrl from '../../assets/textures/mossy-rock.webp';
import leafBranchUrl from '../../assets/textures/leaf-branch-alpha.webp';
import fernFrondUrl from '../../assets/textures/fern-frond-alpha.webp';
import junglePanoramaUrl from '../../assets/textures/jungle-panorama-cine.webp';
import panelAiUrl from '../../assets/textures/panel-ai.webp';
import panelDuelUrl from '../../assets/textures/panel-duel.webp';
import panelStudyUrl from '../../assets/textures/panel-study.webp';
import panelPlayUrl from '../../assets/textures/panel-play.webp';
import panelArenaUrl from '../../assets/textures/panel-arena.webp';
import panelToolsUrl from '../../assets/textures/panel-tools.webp';
import {
  CONAN_UNIVERSE_WALL_MAP,
  type ConanMascotExpressionId,
  type ConanUniverseWall,
  type ConanWallId,
} from '../../data/conanUniverseWalls';
import {
  createContactShadowTexture,
  createEditorialPosterTexture,
  createGalleryPhotoCardTexture,
} from '../../lib/monolithTextures';
import {
  buildDawnForestIblScene,
  createGrassTuftTexture,
  createOfficialConanBadgeTexture,
  createPollenSpriteTexture,
  derivePbrMapsFromImage,
} from '../../lib/pbrTextures';

import {
  ARC_CAMERA_PRESETS,
  ARC_FEATURE_IDS,
  INITIAL_CAM_LOOK,
  INITIAL_CAM_POS,
  type ArcCameraPreset,
  type ArcFeatureId,
  type UniverseTimelineState,
} from '../../data/conanUniverseArc';

export const EARTH_CENTER = new THREE.Vector3(0, 12.2, 54.0);
export const EARTH_RADIUS = 12.5;
export const MASCOT_ANCHOR = new THREE.Vector3(0, 0, -1.6);

// =============================================================================
// DETERMINISTIC NOISE & NATURAL RAINFOREST TERRAIN HEIGHTFIELD
// =============================================================================
function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise2(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm2(x: number, z: number): number {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    v += amp * valueNoise2(x * freq, z * freq);
    freq *= 2.03;
    amp *= 0.5;
  }
  return v;
}

function sampleTerrainHeight(x: number, z: number): number {
  const dx = x - MASCOT_ANCHOR.x;
  const dz = z - MASCOT_ANCHOR.z;
  const r = Math.hypot(dx, dz);

  // Subtle flat-topped mossy knoll under CONAN's sneakers
  const knoll = Math.exp(-(r * r) / 5.5) * 0.28;
  const micro = (fbm2(x * 0.36 + 2.1, z * 0.36 + 5.7) - 0.48) * 0.22;
  const flatUnderMascot = THREE.MathUtils.smoothstep(r, 0.9, 2.8);

  const clearingSwell = (fbm2(x * 0.085 + 7.4, z * 0.085 - 3.2) - 0.35) * 1.15;
  const bankMask = THREE.MathUtils.smoothstep(r, 7.6, 17.0);
  const hills = bankMask * (0.95 + Math.pow(fbm2(x * 0.055 + 1.8, z * 0.055 + 9.1), 1.2) * 3.8);

  // Keep camera Z-corridor open so arrival flight from Earth has an unobstructed sightline
  let openFactor = 1;
  if (z > 1.5 && Math.abs(x) < 10.5) {
    const ox = 1 - THREE.MathUtils.smoothstep(Math.abs(x), 3.8, 10.5);
    const oz = THREE.MathUtils.smoothstep(z, 1.5, 9.5);
    openFactor = 1 - ox * oz * 0.78;
  }

  return knoll + micro * flatUnderMascot + clearingSwell * flatUnderMascot * 0.55 + hills * openFactor;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// =============================================================================
// CURVED SEMICIRCULAR 3D ARC GEOMETRY (Duel → Study → Play → Arena → Tools)
// =============================================================================
interface WallPlacement {
  wall: ConanUniverseWall;
  id: ArcFeatureId;
  pos: THREE.Vector3;
  basePos: THREE.Vector3;
  yaw: number;
  normal: THREE.Vector3;
  right: THREE.Vector3;
  camPreset: ArcCameraPreset;
  inspectCamPos: THREE.Vector3;
  inspectCamLook: THREE.Vector3;
  exploreCamPos: THREE.Vector3;
  exploreCamLook: THREE.Vector3;
}

function buildArcPlacements(): WallPlacement[] {
  return ARC_CAMERA_PRESETS.map((preset) => {
    const wall = CONAN_UNIVERSE_WALL_MAP[preset.id];
    const rad = THREE.MathUtils.degToRad(preset.angleDeg);
    const wx = MASCOT_ANCHOR.x + Math.sin(rad) * preset.radius;
    const wz = MASCOT_ANCHOR.z - Math.cos(rad) * preset.radius;
    const wy = sampleTerrainHeight(wx, wz);

    // Slightly angled inward toward the central Conan sanctuary
    const yaw = Math.atan2(MASCOT_ANCHOR.x - wx, MASCOT_ANCHOR.z + 1.8 - wz);
    const normal = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)).normalize();

    const faceCenter = new THREE.Vector3(wx, wy + 1.62, wz);
    const inspectCamPos = faceCenter
      .clone()
      .addScaledVector(normal, 4.15)
      .addScaledVector(right, 0.62);
    inspectCamPos.y = Math.max(
      sampleTerrainHeight(inspectCamPos.x, inspectCamPos.z) + 1.25,
      wy + 1.62,
    );
    const inspectCamLook = faceCenter.clone().addScaledVector(right, 0.58);

    const exploreCamPos = faceCenter.clone().addScaledVector(normal, 1.05);
    const exploreCamLook = faceCenter.clone();

    return {
      wall,
      id: preset.id,
      pos: new THREE.Vector3(wx, wy, wz),
      basePos: new THREE.Vector3(wx, wy, wz),
      yaw,
      normal,
      right,
      camPreset: preset,
      inspectCamPos,
      inspectCamLook,
      exploreCamPos,
      exploreCamLook,
    };
  });
}

// Unified physical morning sun vector
const SUN_DIR = new THREE.Vector3(16, 15, -14).normalize();

// =============================================================================
// SHADERS — Distance/Altitude-Driven Continuous Space → Atmosphere → Ground
// (Zero CSS opacity crossfades!)
// =============================================================================
const GALAXY_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GALAXY_FRAGMENT_SHADER = `
  uniform sampler2D uGalaxyMap;
  uniform float uSpaceFactor;
  varying vec2 vUv;
  void main() {
    vec3 col = pow(texture2D(uGalaxyMap, vUv).rgb, vec3(1.55)) * 0.42;
    gl_FragColor = vec4(col, uSpaceFactor);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const EARTH_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const EARTH_FRAGMENT_SHADER = `
  uniform sampler2D uDayMap;
  uniform sampler2D uNightMap;
  uniform vec3 uSunDir;
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndl = dot(N, normalize(uSunDir));
    float dayMix = smoothstep(-0.18, 0.30, ndl);
    vec3 dayCol = texture2D(uDayMap, vUv).rgb;
    vec3 nightCol = texture2D(uNightMap, vUv).rgb * vec3(1.0, 0.85, 0.58) * 1.15;
    vec3 col = mix(nightCol, dayCol * (0.42 + max(ndl, 0.0) * 1.08), dayMix);

    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.3);
    vec3 atmoRim = vec3(0.45, 0.72, 1.0) * fresnel * (0.55 + dayMix * 0.9);
    col += atmoRim;

    // Gentle sunlit specular sheen over oceans
    vec3 H = normalize(normalize(uSunDir) + V);
    float oceanSpec = pow(max(dot(N, H), 0.0), 22.0) * dayMix * 0.22;
    col += vec3(0.95, 0.97, 1.0) * oceanSpec;

    gl_FragColor = vec4(col, uOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const ATMOSPHERE_GLOW_VERTEX = `
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const ATMOSPHERE_GLOW_FRAGMENT = `
  uniform vec3 uSunDir;
  uniform float uOpacity;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;
  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float intensity = pow(clamp(0.68 - dot(N, V), 0.0, 1.0), 3.0);
    float sunBias = 0.48 + 0.52 * max(dot(N, normalize(uSunDir)), 0.0);
    gl_FragColor = vec4(vec3(0.46, 0.74, 1.0) * intensity * sunBias * 1.35, intensity * uOpacity);
  }
`;

const JUNGLE_SKY_VERTEX = `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const JUNGLE_SKY_FRAGMENT = `
  uniform vec3 uSunDir;
  uniform float uOpacity;
  uniform float uTime;
  varying vec3 vDir;

  float skyHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float skyNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = skyHash(i);
    float b = skyHash(i + vec2(1.0, 0.0));
    float c = skyHash(i + vec2(0.0, 1.0));
    float d = skyHash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float skyFbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 5; i++) {
      v += a * skyNoise(p);
      p = rot * p * 2.04 + vec2(11.3, 7.1);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 d = normalize(vDir);
    vec3 sunDir = normalize(uSunDir);
    float h = clamp(d.y, -0.25, 1.0);
    float sunCos = max(dot(d, sunDir), 0.0);

    // Rich Rayleigh sky gradient: luminous warm horizon -> azure mid -> crisp deep blue zenith
    vec3 zenith = vec3(0.08, 0.25, 0.58);
    vec3 midSky = vec3(0.28, 0.52, 0.80);
    vec3 horizonCool = vec3(0.68, 0.80, 0.90);
    vec3 horizonWarm = vec3(0.90, 0.84, 0.72);
    vec3 horizon = mix(horizonCool, horizonWarm, pow(sunCos, 2.2) * 0.58);

    vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.26, max(h, 0.0)));
    col = mix(col, zenith, smoothstep(0.22, 0.86, max(h, 0.0)));

    // Mie forward scattering halo & soft solar disc
    col += vec3(1.0, 0.86, 0.64) * pow(sunCos, 4.0) * 0.28;
    col += vec3(1.0, 0.94, 0.80) * pow(sunCos, 28.0) * 0.52;
    float sunDisc = smoothstep(0.9965, 0.9992, sunCos);
    col += vec3(1.6, 1.45, 1.18) * sunDisc;

    // Drifting multi-octave volumetric cumulus + high wispy cirrus clouds
    if (d.y > -0.02) {
      float cloudFade = smoothstep(-0.01, 0.14, d.y) * smoothstep(0.98, 0.55, d.y * 0.72);
      vec2 proj = d.xz / (max(d.y, 0.0) + 0.16);
      vec2 drift = vec2(uTime * 0.014, uTime * 0.005);

      // Primary cumulus deck with directional sun-offset self-shadowing
      vec2 cUv = proj * 1.15 + drift;
      float density = skyFbm(cUv);
      float cMask = smoothstep(0.47, 0.76, density) * cloudFade;

      vec2 sunStep = sunDir.xz * 0.18;
      float lightSample = skyFbm(cUv + sunStep);
      float sunLit = clamp((density - lightSample) * 3.0 + 0.58, 0.0, 1.0);
      float silverLining = pow(sunCos, 6.0) * smoothstep(0.76, 0.48, density) * 0.65;

      vec3 cloudShadow = vec3(0.48, 0.57, 0.69);
      vec3 cloudLit = vec3(0.99, 0.96, 0.90) + vec3(0.28, 0.20, 0.10) * pow(sunCos, 2.5);
      vec3 cumulusCol = mix(cloudShadow, cloudLit, sunLit) + vec3(1.0, 0.92, 0.76) * silverLining;
      col = mix(col, cumulusCol, cMask * 0.86);

      // High-altitude wispy cirrus streaks
      vec2 ciUv = proj * vec2(2.6, 0.95) + drift * 1.6 + vec2(4.2, -3.1);
      float cirrus = smoothstep(0.56, 0.82, skyFbm(ciUv)) * smoothstep(0.08, 0.34, d.y) * 0.32;
      vec3 cirrusCol = mix(vec3(0.84, 0.90, 0.97), vec3(1.0, 0.95, 0.86), pow(sunCos, 2.0) * 0.55);
      col = mix(col, cirrusCol, cirrus);
    }

    // Soft distant atmospheric valley mist below horizon
    col = mix(col, vec3(0.42, 0.52, 0.58), smoothstep(0.02, -0.22, h));

    gl_FragColor = vec4(col, uOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const VISTA_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const VISTA_FRAGMENT = `
  uniform sampler2D uVistaTex;
  uniform float uOpacity;
  uniform vec3 uMistColor;
  varying vec2 vUv;

  void main() {
    vec3 tex = texture2D(uVistaTex, vUv).rgb;
    float heightMist = smoothstep(0.32, 0.92, vUv.y);
    vec3 col = mix(tex, uMistColor, 0.28 + heightMist * 0.44);
    float topFade = smoothstep(1.0, 0.72, vUv.y);
    float botFade = smoothstep(0.0, 0.20, vUv.y);
    float sideFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
    gl_FragColor = vec4(col, uOpacity * topFade * botFade * sideFade);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const CLOUD_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CLOUD_FRAGMENT = `
  uniform sampler2D uCloudTex;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    vec3 col = texture2D(uCloudTex, vUv).rgb;
    vec2 p = (vUv - 0.5) * 2.0;
    float edge = 1.0 - smoothstep(0.38, 0.96, length(p));
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    float alpha = edge * smoothstep(0.14, 0.76, luma) * uOpacity;
    vec3 graded = mix(vec3(0.62, 0.72, 0.80), vec3(0.98, 0.96, 0.91), smoothstep(0.36, 0.9, luma));
    gl_FragColor = vec4(graded, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Subtle wind sway uniform shared by GPU vertex shaders across ferns, grass & canopy leaves
function attachWindSwayShader(
  mat: THREE.MeshStandardMaterial,
  uTime: { value: number },
  amplitude: number,
  speed: number,
): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = uTime;
    shader.uniforms.uWindAmp = { value: amplitude };
    shader.uniforms.uWindSpeed = { value: speed };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uWindTime;
         uniform float uWindAmp;
         uniform float uWindSpeed;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float windWeight = smoothstep(0.08, 0.92, uv.y);
         #ifdef USE_INSTANCING
           float windPhase = instanceMatrix[3][0] * 0.43 + instanceMatrix[3][2] * 0.37;
         #else
           float windPhase = position.x * 0.5;
         #endif
         float gust = sin(uWindTime * uWindSpeed + windPhase) * 0.68
                    + sin(uWindTime * uWindSpeed * 1.9 + windPhase * 1.6) * 0.32;
         transformed.x += gust * uWindAmp * windWeight;
         transformed.z += cos(uWindTime * uWindSpeed * 0.8 + windPhase * 0.9) * uWindAmp * 0.55 * windWeight;`,
      );
  };
  mat.customProgramCacheKey = () => `conan-wind-${amplitude}-${speed}`;
}

export interface ConanUniverseCanvas3DProps {
  timelineStateRef: MutableRefObject<UniverseTimelineState>;
  reducedMotion: boolean;
  selectedWallId: ConanWallId | null;
  hoveredWallId: ConanWallId | null;
  exploringWallId: ConanWallId | null;
  activeExpression: ConanMascotExpressionId;
  wallButtonElsRef?: MutableRefObject<Partial<Record<ArcFeatureId, HTMLButtonElement | null>>>;
  onHoverWall: (id: ConanWallId | null) => void;
  onSelectWall: (id: ConanWallId | null) => void;
  onTapMascot: () => void;
  onWebglUnavailable?: () => void;
}

// GC-free pre-allocated temporaries
const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
const _curLook = new THREE.Vector3(INITIAL_CAM_LOOK.x, INITIAL_CAM_LOOK.y, INITIAL_CAM_LOOK.z);
const _dummyObj = new THREE.Object3D();
const _projVec = new THREE.Vector3();
const _wallToCam = new THREE.Vector3();
const _cardPosTarget = new THREE.Vector3();
const _footTmpA = new THREE.Vector3();
const _footTmpB = new THREE.Vector3();
const _hipsTmp = new THREE.Vector3();
const _accentTargetColor = new THREE.Color(0x3b82f6);
const _accentTargetPos = new THREE.Vector3(0, 2.2, -8);

export const ConanUniverseCanvas3D = memo(function ConanUniverseCanvas3D({
  timelineStateRef,
  reducedMotion,
  selectedWallId,
  hoveredWallId,
  exploringWallId,
  activeExpression,
  wallButtonElsRef,
  onHoverWall,
  onSelectWall,
  onTapMascot,
  onWebglUnavailable,
}: ConanUniverseCanvas3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [contextLost, setContextLost] = useState(false);

  const tlRef = useRef(timelineStateRef);
  const reducedRef = useRef(reducedMotion);
  const selectedRef = useRef(selectedWallId);
  const hoveredExternalRef = useRef(hoveredWallId);
  const exploringRef = useRef(exploringWallId);
  const expressionRef = useRef(activeExpression);
  const btnElsRef = useRef(wallButtonElsRef);
  const callbacksRef = useRef({ onHoverWall, onSelectWall, onTapMascot, onWebglUnavailable });

  tlRef.current = timelineStateRef;
  reducedRef.current = reducedMotion;
  selectedRef.current = selectedWallId;
  hoveredExternalRef.current = hoveredWallId;
  exploringRef.current = exploringWallId;
  expressionRef.current = activeExpression;
  btnElsRef.current = wallButtonElsRef;
  callbacksRef.current = { onHoverWall, onSelectWall, onTapMascot, onWebglUnavailable };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isMobileViewport = window.innerWidth < 768;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2') || probe.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param) || '');
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      callbacksRef.current.onWebglUnavailable?.();
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    const dprCap = isSoftwareGl ? 1 : isMobileViewport ? 1.5 : 1.75;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight,
    );
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;

    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'pan-y';
    container.appendChild(renderer.domElement);

    const maxAnisotropy = Math.min(
      renderer.capabilities.getMaxAnisotropy(),
      isMobileViewport ? 4 : 8,
    );

    const scene = new THREE.Scene();
    const spaceBgColor = new THREE.Color(0x02040a);
    const cloudFogColor = new THREE.Color(0x9fb8ca);
    const jungleFogColor = new THREE.Color(0x7d9ab0);
    scene.background = new THREE.Color(0x02040a);
    const fog = new THREE.FogExp2(0x02040a, 0.0005);
    scene.fog = fog;

    // Outdoor Dawn Rainforest IBL environment (replaces indoor RoomEnvironment white-box!)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const iblBundle = buildDawnForestIblScene(SUN_DIR);
    const envTex = pmremGenerator.fromScene(iblBundle.scene, 0.035).texture;
    scene.environment = envTex;
    iblBundle.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      44,
      (container.clientWidth || window.innerWidth) /
        Math.max(1, container.clientHeight || window.innerHeight),
      0.1,
      360,
    );
    camera.position.set(INITIAL_CAM_POS.x, INITIAL_CAM_POS.y, INITIAL_CAM_POS.z);
    _curLook.set(INITIAL_CAM_LOOK.x, INITIAL_CAM_LOOK.y, INITIAL_CAM_LOOK.z);
    camera.lookAt(_curLook);

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      textures.push(t);
      return t;
    };
    let disposed = false;

    const loader = new THREE.TextureLoader();
    const cfgTex = (t: THREE.Texture, isColor = true) => {
      trackTex(t);
      if (isColor) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = maxAnisotropy;
      return t;
    };

    const galaxyTex = cfgTex(loader.load(galaxySkyUrl));
    const earthDayTex = cfgTex(loader.load(earthDayUrl));
    const earthNightTex = cfgTex(loader.load(earthNightUrl));
    const earthCloudsTex = cfgTex(loader.load(earthCloudsUrl));
    const cumulusTex = cfgTex(loader.load(cumulusCloudUrl));
    const floorTex = cfgTex(loader.load(jungleFloorUrl));
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(16, 16);
    const barkTex = cfgTex(loader.load(jungleBarkUrl));
    barkTex.wrapS = barkTex.wrapT = THREE.RepeatWrapping;
    barkTex.repeat.set(2, 4);
    const mossyRockTex = cfgTex(loader.load(mossyRockUrl));
    mossyRockTex.wrapS = mossyRockTex.wrapT = THREE.RepeatWrapping;
    mossyRockTex.repeat.set(2, 2);
    const leafBranchTex = cfgTex(loader.load(leafBranchUrl));
    const fernTex = cfgTex(loader.load(fernFrondUrl));
    const panoramaTex = cfgTex(loader.load(junglePanoramaUrl));

    // =========================================================================
    // LAYER 1: 3D EARTH IN DEEP SPACE (Positioned along +Z directly in front of start camera)
    // =========================================================================
    const spaceGroup = new THREE.Group();
    spaceGroup.position.copy(EARTH_CENTER);
    scene.add(spaceGroup);

    const galaxyUniforms = {
      uGalaxyMap: { value: galaxyTex },
      uSpaceFactor: { value: 1 },
    };
    const galaxySphere = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(165, 32, 20)),
      trackMat(
        new THREE.ShaderMaterial({
          uniforms: galaxyUniforms,
          vertexShader: GALAXY_VERTEX_SHADER,
          fragmentShader: GALAXY_FRAGMENT_SHADER,
          side: THREE.BackSide,
          transparent: true,
          depthWrite: false,
          fog: false,
        }),
      ),
    );
    spaceGroup.add(galaxySphere);

    const earthUniforms = {
      uDayMap: { value: earthDayTex },
      uNightMap: { value: earthNightTex },
      uSunDir: { value: new THREE.Vector3(0.85, 0.42, 0.5).normalize() },
      uOpacity: { value: 1 },
    };
    const earthMesh = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(EARTH_RADIUS, 60, 42)),
      trackMat(
        new THREE.ShaderMaterial({
          uniforms: earthUniforms,
          vertexShader: EARTH_VERTEX_SHADER,
          fragmentShader: EARTH_FRAGMENT_SHADER,
          transparent: true,
          fog: false,
        }),
      ),
    );
    earthMesh.rotation.y = 1.65;
    spaceGroup.add(earthMesh);

    const earthCloudsMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: earthCloudsTex,
        transparent: true,
        opacity: 0.46,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    const earthClouds = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(EARTH_RADIUS * 1.016, 44, 32)),
      earthCloudsMat,
    );
    spaceGroup.add(earthClouds);

    const atmoUniforms = {
      uSunDir: { value: earthUniforms.uSunDir.value },
      uOpacity: { value: 0.92 },
    };
    const atmoMesh = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(EARTH_RADIUS * 1.11, 48, 32)),
      trackMat(
        new THREE.ShaderMaterial({
          uniforms: atmoUniforms,
          vertexShader: ATMOSPHERE_GLOW_VERTEX,
          fragmentShader: ATMOSPHERE_GLOW_FRAGMENT,
          side: THREE.BackSide,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        }),
      ),
    );
    spaceGroup.add(atmoMesh);

    // =========================================================================
    // LAYER 2: PHYSICAL 3D VOLUMETRIC CLOUD CORRIDOR (Camera flies straight through Z=68 → Z=22!)
    // =========================================================================
    const cloudUniforms = {
      uCloudTex: { value: cumulusTex },
      uOpacity: { value: 0 },
    };
    const cloudMat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: cloudUniforms,
        vertexShader: CLOUD_VERTEX,
        fragmentShader: CLOUD_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
      }),
    );
    const cloudGeo = trackGeo(new THREE.PlaneGeometry(34, 20));
    const cloudCorridor = new THREE.Group();
    const corridorSpecs: Array<[number, number, number, number]> = [
      [-10, 12.6, 60, 1.15],
      [11, 13.0, 56, 1.2],
      [0, 11.4, 51, 1.45],
      [-9, 10.6, 46, 1.1],
      [9, 10.8, 44, 1.18],
      [0.8, 9.2, 38, 1.5],
      [-11, 7.6, 31, 1.12],
      [11, 7.8, 30, 1.16],
      [-0.5, 6.4, 24, 1.42],
      [-8, 5.2, 18, 1.0],
      [8.5, 5.4, 18, 1.05],
    ];
    corridorSpecs.forEach(([cx, cy, cz, cs], i) => {
      const m = new THREE.Mesh(cloudGeo, cloudMat);
      m.position.set(cx, cy, cz);
      m.scale.setScalar(cs);
      m.rotation.set(-0.18, ((i % 3) - 1) * 0.14, ((i % 2) - 0.5) * 0.09);
      cloudCorridor.add(m);
    });
    scene.add(cloudCorridor);

    // =========================================================================
    // LAYER 3: GROUNDED CONAN AI SANCTUARY ENVIRONMENT
    // =========================================================================
    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    const jungleSkyUniforms = {
      uSunDir: { value: SUN_DIR },
      uOpacity: { value: 1 },
      uTime: { value: 0 },
    };
    const jungleSky = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(120, 40, 24)),
      trackMat(
        new THREE.ShaderMaterial({
          uniforms: jungleSkyUniforms,
          vertexShader: JUNGLE_SKY_VERTEX,
          fragmentShader: JUNGLE_SKY_FRAGMENT,
          side: THREE.BackSide,
          transparent: true,
          depthWrite: false,
          fog: false,
        }),
      ),
    );
    worldGroup.add(jungleSky);

    // 2-tier 360° distant sunlit mountain ridges with normal-based lighting & aerial perspective
    const buildMountainRidge = (
      radius: number,
      baseHeight: number,
      peakAmp: number,
      yOffset: number,
      seed: number,
      baseHex: number,
      crestHex: number,
      sunTintHex: number,
      mistMix: number,
    ) => {
      const segs = 128;
      const geo = trackGeo(new THREE.CylinderGeometry(radius, radius * 1.04, baseHeight, segs, 3, true));
      const pos = geo.attributes.position as THREE.BufferAttribute;
      const cols = new Float32Array(pos.count * 3);
      const cBase = new THREE.Color(baseHex);
      const cCrest = new THREE.Color(crestHex);
      const cSun = new THREE.Color(sunTintHex);
      const cMist = new THREE.Color(0x8aa8be);
      const tmp = new THREE.Color();

      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const ang = Math.atan2(vz, vx);
        const hNorm = THREE.MathUtils.clamp((vy + baseHeight * 0.5) / baseHeight, 0, 1);
        const ridge =
          fbm2(Math.cos(ang) * 2.1 + seed, Math.sin(ang) * 2.1 + seed * 0.7) * 0.62 +
          fbm2(Math.cos(ang) * 5.4 - seed * 0.4, Math.sin(ang) * 5.4 + seed * 1.3) * 0.38;
        const slopeCrag = (valueNoise2(ang * 9.0 + seed, hNorm * 3.0) - 0.5) * 1.8 * hNorm;
        pos.setY(i, vy + (ridge * peakAmp - peakAmp * 0.28) * hNorm + slopeCrag);

        // Directional sunlit ridge face vs cool valley shadow + atmospheric mist fade
        const dirDot = Math.max(0, (vx * SUN_DIR.x + vz * SUN_DIR.z) / Math.max(1, radius));
        const sunSide = Math.max(0, (vx * SUN_DIR.x * -0.5 + vz * SUN_DIR.z * -0.5) / Math.max(1, radius));
        tmp.lerpColors(cBase, cCrest, Math.pow(hNorm, 0.85));
        tmp.lerp(cSun, (Math.pow(dirDot, 1.8) * 0.38 + Math.pow(sunSide, 3.0) * 0.14) * hNorm);
        tmp.lerp(cMist, mistMix * (1 - hNorm * 0.45));
        cols[i * 3] = tmp.r;
        cols[i * 3 + 1] = tmp.g;
        cols[i * 3 + 2] = tmp.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      geo.computeVertexNormals();
      const mat = trackMat(
        new THREE.MeshBasicMaterial({
          vertexColors: true,
          side: THREE.BackSide,
          fog: true,
          depthWrite: true,
        }),
      );
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, yOffset, 0);
      worldGroup.add(mesh);
      return mesh;
    };
    buildMountainRidge(64, 15, 20, 4.4, 11.4, 0x263b47, 0x4c687a, 0x9aa4a0, 0.24);
    buildMountainRidge(92, 23, 28, 7.8, 27.8, 0x456074, 0x7392a8, 0xd8cdb8, 0.46);

    const vistaUniforms = {
      uVistaTex: { value: panoramaTex },
      uOpacity: { value: 1 },
      uMistColor: { value: new THREE.Color(0x7c9cb2) },
    };
    const vistaGeo = trackGeo(
      new THREE.CylinderGeometry(42, 42, 24, 48, 1, true, Math.PI * 0.36, Math.PI * 1.28),
    );
    vistaGeo.scale(-1, 1, 1);
    const vistaMesh = new THREE.Mesh(
      vistaGeo,
      trackMat(
        new THREE.ShaderMaterial({
          uniforms: vistaUniforms,
          vertexShader: VISTA_VERTEX,
          fragmentShader: VISTA_FRAGMENT,
          transparent: true,
          depthWrite: false,
          fog: false,
        }),
      ),
    );
    vistaMesh.position.set(0, 6.2, -2.5);
    worldGroup.add(vistaMesh);

    // Golden-hour outdoor lighting rig (warm directional sun vs crisp blue skylight)
    const hemiLight = new THREE.HemisphereLight(0xa2cdf2, 0x2c3a25, 1.36);
    worldGroup.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xffdcb0, 2.65);
    sunLight.position.copy(SUN_DIR).multiplyScalar(28);
    if (!isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.width = isMobileViewport ? 512 : 1024;
      sunLight.shadow.mapSize.height = isMobileViewport ? 512 : 1024;
      sunLight.shadow.camera.near = 2;
      sunLight.shadow.camera.far = 64;
      const d = 22;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
      sunLight.shadow.bias = -0.0005;
      sunLight.shadow.normalBias = 0.035;
    }
    worldGroup.add(sunLight);

    const coolFill = new THREE.DirectionalLight(0x8fc0ea, 0.78);
    coolFill.position.set(-16, 10, 14);
    worldGroup.add(coolFill);

    // Ground terrain
    const tSegs = isMobileViewport ? 64 : 104;
    const terrainGeo = trackGeo(new THREE.PlaneGeometry(86, 86, tSegs, tSegs));
    terrainGeo.rotateX(-Math.PI / 2);

    const tPos = terrainGeo.attributes.position;
    const tCols = new Float32Array(tPos.count * 3);
    const colOpenMoss = new THREE.Color(0xc4c9b8);
    const colDeepHumus = new THREE.Color(0x555e4c);
    const colMistEdge = new THREE.Color(0x707f78);
    const colAoDark = new THREE.Color(0x283024);
    const tmpC = new THREE.Color();

    for (let i = 0; i < tPos.count; i++) {
      const x = tPos.getX(i);
      const z = tPos.getZ(i);
      const y = sampleTerrainHeight(x, z);
      tPos.setY(i, y);

      const r = Math.hypot(x - MASCOT_ANCHOR.x, z - MASCOT_ANCHOR.z);
      const patch = fbm2(x * 0.22 + 3.4, z * 0.22 + 8.1);
      tmpC.lerpColors(colDeepHumus, colOpenMoss, patch * 0.85);
      if (r > 10.5) {
        tmpC.lerp(colAoDark, THREE.MathUtils.smoothstep(r, 10.5, 19.5) * 0.42);
      }
      if (r > 20) {
        tmpC.lerp(colMistEdge, THREE.MathUtils.smoothstep(r, 20, 38) * 0.65);
      }
      tCols[i * 3] = tmpC.r;
      tCols[i * 3 + 1] = tmpC.g;
      tCols[i * 3 + 2] = tmpC.b;
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(tCols, 3));
    terrainGeo.computeVertexNormals();

    const terrainMesh = new THREE.Mesh(
      terrainGeo,
      trackMat(
        new THREE.MeshStandardMaterial({
          map: floorTex,
          bumpMap: floorTex,
          bumpScale: 0.16,
          vertexColors: true,
          roughness: 0.94,
          metalness: 0.02,
        }),
      ),
    );
    terrainMesh.receiveShadow = !isSoftwareGl;
    worldGroup.add(terrainMesh);

    const rockMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: mossyRockTex,
        bumpMap: mossyRockTex,
        bumpScale: 0.12,
        color: 0xa4a99d,
        roughness: 0.88,
        metalness: 0.06,
      }),
    );
    const rand = seededRand(20261229);

    for (let s = 0; s < 6; s++) {
      const sx = Math.sin(s * 0.65) * 0.55;
      const sz = 4.6 - s * 1.05;
      const sy = sampleTerrainHeight(sx, sz);
      const slab = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.45 + rand() * 0.25, 0.58 + rand() * 0.22, 0.14, 9)),
        rockMat,
      );
      slab.scale.set(1.25 + rand() * 0.3, 1, 0.82 + rand() * 0.28);
      slab.rotation.set((rand() - 0.5) * 0.06, rand() * Math.PI, (rand() - 0.5) * 0.06);
      slab.position.set(sx, sy - 0.02, sz);
      slab.receiveShadow = !isSoftwareGl;
      worldGroup.add(slab);
    }

    const mascotGroundY = sampleTerrainHeight(MASCOT_ANCHOR.x, MASCOT_ANCHOR.z);
    // Wide, flush recessed natural stone clearing apron so the walking human's shoes
    // never sink into a raised lip or step off an edge during the 6-wall stroll.
    const clearingApron = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(2.85, 3.35, 0.08, 28)),
      rockMat,
    );
    clearingApron.position.set(MASCOT_ANCHOR.x, mascotGroundY - 0.032, MASCOT_ANCHOR.z);
    clearingApron.receiveShadow = !isSoftwareGl;
    worldGroup.add(clearingApron);

    // Weathered mossy stone border pebbles soften the circular clearing apron edge naturally
    const rimPebbleGeo = trackGeo(new THREE.DodecahedronGeometry(0.18, 0));
    const rimPebbleCount = 28;
    const rimPebbleInst = new THREE.InstancedMesh(rimPebbleGeo, rockMat, rimPebbleCount);
    for (let i = 0; i < rimPebbleCount; i++) {
      const a = (i / rimPebbleCount) * Math.PI * 2 + (rand() - 0.5) * 0.16;
      const rad = 2.86 + (rand() - 0.5) * 0.24;
      const px = MASCOT_ANCHOR.x + Math.cos(a) * rad;
      const pz = MASCOT_ANCHOR.z + Math.sin(a) * rad;
      const py = sampleTerrainHeight(px, pz);
      const sx = 0.8 + rand() * 0.9;
      _dummyObj.position.set(px, py - 0.02, pz);
      _dummyObj.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
      _dummyObj.scale.set(sx, 0.42 + rand() * 0.34, sx * (0.7 + rand() * 0.5));
      _dummyObj.updateMatrix();
      rimPebbleInst.setMatrixAt(i, _dummyObj.matrix);
    }
    rimPebbleInst.instanceMatrix.needsUpdate = true;
    rimPebbleInst.receiveShadow = !isSoftwareGl;
    worldGroup.add(rimPebbleInst);

    // Derive real Sobel PBR normal + roughness maps from loaded terrain, rock & bark textures
    const pbrImgLoader = new THREE.ImageLoader();
    const terrainStdMat = terrainMesh.material as THREE.MeshStandardMaterial;
    pbrImgLoader.load(jungleFloorUrl, (img) => {
      if (disposed) return;
      const maps = derivePbrMapsFromImage(img, {
        size: 256,
        strength: 2.2,
        roughMin: 0.72,
        roughMax: 0.96,
        repeatX: 16,
        repeatY: 16,
        anisotropy: maxAnisotropy,
      });
      trackTex(maps.normalMap);
      trackTex(maps.roughnessMap);
      terrainStdMat.bumpMap = null;
      terrainStdMat.normalMap = maps.normalMap;
      terrainStdMat.normalScale.set(0.85, 0.85);
      terrainStdMat.roughnessMap = maps.roughnessMap;
      terrainStdMat.roughness = 1.0;
      terrainStdMat.needsUpdate = true;
    });
    pbrImgLoader.load(mossyRockUrl, (img) => {
      if (disposed) return;
      const maps = derivePbrMapsFromImage(img, {
        size: 256,
        strength: 2.8,
        roughMin: 0.56,
        roughMax: 0.92,
        repeatX: 2,
        repeatY: 2,
        anisotropy: maxAnisotropy,
      });
      trackTex(maps.normalMap);
      trackTex(maps.roughnessMap);
      rockMat.bumpMap = null;
      rockMat.normalMap = maps.normalMap;
      rockMat.normalScale.set(0.95, 0.95);
      rockMat.roughnessMap = maps.roughnessMap;
      rockMat.roughness = 1.0;
      rockMat.needsUpdate = true;
    });

    const boulderGeo = trackGeo(new THREE.DodecahedronGeometry(0.65, 1));
    const bPosAttr = boulderGeo.attributes.position;
    for (let i = 0; i < bPosAttr.count; i++) {
      const vx = bPosAttr.getX(i);
      const vy = bPosAttr.getY(i);
      const vz = bPosAttr.getZ(i);
      const disp = 0.78 + valueNoise2(vx * 3.1 + 1.2, vz * 3.1 + vy * 2.3) * 0.38;
      bPosAttr.setXYZ(i, vx * disp, vy * disp * 0.68, vz * disp);
    }
    boulderGeo.computeVertexNormals();

    const boulderCount = isMobileViewport ? 18 : 26;
    const boulderInst = new THREE.InstancedMesh(boulderGeo, rockMat, boulderCount);
    let bPlaced = 0;
    let bAttempts = 0;
    while (bPlaced < boulderCount && bAttempts < 300) {
      bAttempts++;
      const a = rand() * Math.PI * 2;
      const rad = 4.6 + rand() * 14;
      const bx = MASCOT_ANCHOR.x + Math.cos(a) * rad;
      const bz = MASCOT_ANCHOR.z + Math.sin(a) * rad;
      if (bz > 1.6 && Math.abs(bx) < 4.2) continue;
      const by = sampleTerrainHeight(bx, bz);
      const s = 0.55 + rand() * 1.45;
      _dummyObj.position.set(bx, by - s * 0.22, bz);
      _dummyObj.scale.set(
        s * (0.9 + rand() * 0.45),
        s * (0.65 + rand() * 0.4),
        s * (0.8 + rand() * 0.45),
      );
      _dummyObj.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
      _dummyObj.updateMatrix();
      boulderInst.setMatrixAt(bPlaced, _dummyObj.matrix);
      bPlaced++;
    }
    boulderInst.count = bPlaced;
    boulderInst.instanceMatrix.needsUpdate = true;
    boulderInst.computeBoundingSphere();
    boulderInst.castShadow = !isSoftwareGl;
    boulderInst.receiveShadow = !isSoftwareGl;
    worldGroup.add(boulderInst);

    // -------------------------------------------------------------------------
    // 5 FEATURE CARDS IN CURVED SEMICIRCULAR 3D ARC: Duel → Study → Play → Arena → Tools
    // -------------------------------------------------------------------------
    const wallPlacements = buildArcPlacements();
    const bronzeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b352d,
        roughness: 0.42,
        metalness: 0.68,
      }),
    );
    const panelBackMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x161918,
        roughness: 0.65,
        metalness: 0.25,
      }),
    );

    const photoUrls: Record<ArcFeatureId, string> = {
      ai: panelAiUrl,
      duel: panelDuelUrl,
      study: panelStudyUrl,
      play: panelPlayUrl,
      arena: panelArenaUrl,
      tools: panelToolsUrl,
    };

    interface WallRig {
      placement: WallPlacement;
      group: THREE.Group;
      faceMat: THREE.MeshStandardMaterial;
      glowFrameMat: THREE.MeshBasicMaterial;
      trimBarMat: THREE.MeshBasicMaterial;
      hitMesh: THREE.Mesh;
      focusAmt: number;
    }

    const wallRigs: WallRig[] = [];
    const wallHitMeshes: THREE.Object3D[] = [];
    const shadowDiscTex = cfgTex(createContactShadowTexture());

    // Single roving dynamic accent PointLight giving every focused feature wall real cinematic bounce light
    const wallAccentLight = new THREE.PointLight(0x3b82f6, 0, 11.5, 1.8);
    wallAccentLight.position.set(0, 2.2, -8);
    worldGroup.add(wallAccentLight);

    const wallW = 3.05;
    const wallH = 1.94;
    const plinthGeo = trackGeo(new THREE.BoxGeometry(wallW + 0.56, 0.9, 0.72));
    const pierGeo = trackGeo(new THREE.BoxGeometry(0.16, wallH + 0.42, 0.4));
    const hoodGeo = trackGeo(new THREE.BoxGeometry(wallW + 0.46, 0.14, 0.64));
    const trimGeo = trackGeo(new THREE.BoxGeometry(wallW + 0.14, 0.045, 0.05));
    const bodyGeo = trackGeo(new THREE.BoxGeometry(wallW + 0.14, wallH + 0.14, 0.28));
    const faceGeo = trackGeo(new THREE.PlaneGeometry(wallW, wallH * 0.88));
    const glowFrameGeo = trackGeo(new THREE.PlaneGeometry(wallW + 0.24, wallH * 0.88 + 0.24));
    const hitGeo = trackGeo(new THREE.BoxGeometry(wallW + 0.35, wallH + 0.6, 0.5));
    const aoGeo = trackGeo(new THREE.PlaneGeometry(wallW + 1.8, 2.2));
    aoGeo.rotateX(-Math.PI / 2);

    for (const placement of wallPlacements) {
      const { wall, pos, yaw } = placement;
      const g = new THREE.Group();
      g.position.copy(pos);
      g.rotation.y = yaw;
      worldGroup.add(g);

      const ao = new THREE.Mesh(
        aoGeo,
        trackMat(
          new THREE.MeshBasicMaterial({
            map: shadowDiscTex,
            transparent: true,
            opacity: 0.62,
            depthWrite: false,
          }),
        ),
      );
      ao.position.set(0, 0.03, 0.05);
      g.add(ao);

      const plinth = new THREE.Mesh(plinthGeo, rockMat);
      plinth.position.set(0, 0.28, 0);
      plinth.castShadow = !isSoftwareGl;
      plinth.receiveShadow = !isSoftwareGl;
      g.add(plinth);

      const leftPier = new THREE.Mesh(pierGeo, bronzeMat);
      leftPier.position.set(-(wallW * 0.5 + 0.11), 1.66, 0);
      leftPier.castShadow = !isSoftwareGl;
      g.add(leftPier);

      const rightPier = new THREE.Mesh(pierGeo, bronzeMat);
      rightPier.position.set(wallW * 0.5 + 0.11, 1.66, 0);
      rightPier.castShadow = !isSoftwareGl;
      g.add(rightPier);

      const hood = new THREE.Mesh(hoodGeo, bronzeMat);
      hood.position.set(0, 2.76, 0.06);
      hood.castShadow = !isSoftwareGl;
      g.add(hood);

      // Unique per-wall signature architectural accent trim bars (top hood + plinth lip)
      const trimBarMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(wall.accentHex),
          transparent: true,
          opacity: 0.42,
        }),
      );
      const topTrim = new THREE.Mesh(trimGeo, trimBarMat);
      topTrim.position.set(0, 2.67, 0.25);
      g.add(topTrim);
      const botTrim = new THREE.Mesh(trimGeo, trimBarMat);
      botTrim.position.set(0, 0.72, 0.34);
      g.add(botTrim);

      const body = new THREE.Mesh(bodyGeo, panelBackMat);
      body.position.set(0, 1.66, -0.04);
      body.castShadow = !isSoftwareGl;
      body.receiveShadow = !isSoftwareGl;
      g.add(body);

      // Subtle architectural accent halo frame brightens cleanly on active focused card
      const glowFrameMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(wall.accentHex),
          transparent: true,
          opacity: 0.06,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const glowFrame = new THREE.Mesh(glowFrameGeo, glowFrameMat);
      glowFrame.position.set(0, 1.66, 0.095);
      g.add(glowFrame);

      const fallbackFaceTex = cfgTex(
        createEditorialPosterTexture(
          {
            id: wall.id,
            kicker: `Stage ${placement.wall.indexLabel} · CONAN`,
            title: wall.name.replace('CONAN ', ''),
            subtitle: wall.subtitle,
            theme: wall.id === 'study' ? 'light' : wall.id === 'play' ? 'amber' : 'obsidian',
            accent: wall.accentHex,
            pattern: 'arc',
          },
          maxAnisotropy,
        ),
      );
      const faceMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: fallbackFaceTex,
          emissiveMap: fallbackFaceTex,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.2,
          roughness: 0.26,
          metalness: 0.1,
        }),
      );
      const face = new THREE.Mesh(faceGeo, faceMat);
      face.position.set(0, 1.66, 0.118);
      g.add(face);

      const hitMesh = new THREE.Mesh(
        hitGeo,
        trackMat(new THREE.MeshBasicMaterial({ visible: false })),
      );
      hitMesh.position.set(0, 1.66, 0.1);
      hitMesh.userData = { wallId: wall.id };
      g.add(hitMesh);
      wallHitMeshes.push(hitMesh);

      wallRigs.push({ placement, group: g, faceMat, glowFrameMat, trimBarMat, hitMesh, focusAmt: 0 });
    }

    const imgLoader = new THREE.ImageLoader();
    wallRigs.forEach((rig, idx) => {
      const { wall, id } = rig.placement;
      imgLoader.load(photoUrls[id], (img) => {
        if (disposed) return;
        const photoTex = cfgTex(
          createGalleryPhotoCardTexture(
            img,
            {
              indexLabel: `0${idx + 1} · ${wall.shortLabel.toUpperCase()}`,
              title: wall.name,
              subtitle: wall.subtitle,
              accentHex: wall.accentHex,
              ctaLabel: wall.ctaLabel,
              lightTheme: wall.id === 'study',
            },
            maxAnisotropy,
          ),
        );
        rig.faceMat.map = photoTex;
        rig.faceMat.emissiveMap = photoTex;
        rig.faceMat.emissiveIntensity = 0.22;
        rig.faceMat.needsUpdate = true;
      });
    });

    // -------------------------------------------------------------------------
    // BRANCHED RAINFOREST TREES & ALPHA-CUTOUT FERNS
    // -------------------------------------------------------------------------
    const uWindTime = { value: 0 };

    const barkMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: barkTex,
        bumpMap: barkTex,
        bumpScale: 0.14,
        color: 0x8d8274,
        roughness: 0.94,
        metalness: 0.02,
      }),
    );
    pbrImgLoader.load(jungleBarkUrl, (img) => {
      if (disposed) return;
      const maps = derivePbrMapsFromImage(img, {
        size: 256,
        strength: 3.1,
        roughMin: 0.78,
        roughMax: 0.98,
        repeatX: 2,
        repeatY: 4,
        anisotropy: maxAnisotropy,
      });
      trackTex(maps.normalMap);
      trackTex(maps.roughnessMap);
      barkMat.bumpMap = null;
      barkMat.normalMap = maps.normalMap;
      barkMat.normalScale.set(1.05, 1.05);
      barkMat.roughnessMap = maps.roughnessMap;
      barkMat.roughness = 1.0;
      barkMat.needsUpdate = true;
    });

    const leafMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: leafBranchTex,
        alphaTest: 0.3,
        side: THREE.DoubleSide,
        roughness: 0.72,
        metalness: 0.02,
      }),
    );
    attachWindSwayShader(leafMat, uWindTime, 0.09, 1.15);

    const treeCount = isMobileViewport ? 18 : 28;
    const leafCards: Array<{ matrix: THREE.Matrix4; color: THREE.Color }> = [];
    const colLeafDark = new THREE.Color(0x6d7d63);
    const colLeafMid = new THREE.Color(0x9aa687);
    const colLeafWarm = new THREE.Color(0xc2c69a);

    let tPlaced = 0;
    let tAttempts = 0;
    while (tPlaced < treeCount && tAttempts < 500) {
      tAttempts++;
      const a = rand() * Math.PI * 2;
      const rad = 12.0 + rand() * 14.5;
      const tx = MASCOT_ANCHOR.x + Math.cos(a) * rad;
      const tz = MASCOT_ANCHOR.z + Math.sin(a) * rad;
      if (tz > 1.8 && Math.abs(tx) < 9.5) continue;
      if (wallPlacements.some((wp) => Math.hypot(tx - wp.basePos.x, tz - wp.basePos.z) < 3.4))
        continue;

      const ty = sampleTerrainHeight(tx, tz);
      const height = 6.2 + rand() * 5.2;
      const leanX = (rand() - 0.5) * 1.1;
      const leanZ = (rand() - 0.5) * 1.1;

      const trunkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(tx, ty - 0.35, tz),
        new THREE.Vector3(tx + leanX * 0.25, ty + height * 0.36, tz + leanZ * 0.25),
        new THREE.Vector3(tx + leanX * 0.72, ty + height * 0.74, tz + leanZ * 0.72),
        new THREE.Vector3(tx + leanX, ty + height, tz + leanZ),
      ]);
      const baseR = 0.22 + rand() * 0.16;
      const trunkGeo = trackGeo(new THREE.TubeGeometry(trunkCurve, 8, baseR, 7, false));
      const tp = trunkGeo.attributes.position;
      const tmpP = new THREE.Vector3();
      for (let vi = 0; vi < tp.count; vi++) {
        const ringIdx = Math.floor(vi / 8);
        const u = Math.min(1, ringIdx / 8);
        const centerPt = trunkCurve.getPoint(u);
        tmpP.set(tp.getX(vi), tp.getY(vi), tp.getZ(vi)).sub(centerPt);
        const taper = u < 0.14 ? 1.55 - u * 3.8 : 1 - u * 0.68;
        tmpP.multiplyScalar(Math.max(0.22, taper)).add(centerPt);
        tp.setXYZ(vi, tmpP.x, tmpP.y, tmpP.z);
      }
      trunkGeo.computeVertexNormals();
      const trunkMesh = new THREE.Mesh(trunkGeo, barkMat);
      trunkMesh.castShadow = !isSoftwareGl;
      trunkMesh.receiveShadow = !isSoftwareGl;
      worldGroup.add(trunkMesh);

      const branchCount = 2 + (tPlaced % 2);
      for (let b = 0; b < branchCount; b++) {
        const bHeight = 0.56 + rand() * 0.32;
        const startPt = trunkCurve.getPoint(bHeight);
        const bAng = (b / branchCount) * Math.PI * 2 + rand() * 1.1;
        const bLen = 1.9 + rand() * 1.8;
        const endPt = new THREE.Vector3(
          startPt.x + Math.cos(bAng) * bLen,
          startPt.y + 0.9 + rand() * 1.1,
          startPt.z + Math.sin(bAng) * bLen,
        );
        const midPt = startPt.clone().lerp(endPt, 0.5).add(new THREE.Vector3(0, 0.4, 0));
        const bCurve = new THREE.CatmullRomCurve3([startPt, midPt, endPt]);
        worldGroup.add(
          new THREE.Mesh(trackGeo(new THREE.TubeGeometry(bCurve, 4, baseR * 0.34, 5, false)), barkMat),
        );

        const cSize = 2.6 + rand() * 1.4;
        for (let k = 0; k < 3; k++) {
          _dummyObj.position
            .copy(endPt)
            .add(new THREE.Vector3((rand() - 0.5) * 0.7, (rand() - 0.5) * 0.5, (rand() - 0.5) * 0.7));
          _dummyObj.rotation.set(
            (rand() - 0.5) * 0.9,
            (k * Math.PI) / 3 + rand() * 0.8,
            (rand() - 0.5) * 0.7,
          );
          _dummyObj.scale.set(cSize, cSize, cSize);
          _dummyObj.updateMatrix();
          const tint = new THREE.Color().lerpColors(colLeafDark, colLeafMid, rand());
          if (k === 2 && endPt.x > 0) tint.lerp(colLeafWarm, 0.45);
          leafCards.push({ matrix: _dummyObj.matrix.clone(), color: tint });
        }
      }

      const crownTip = trunkCurve.getPoint(1);
      const topSize = 3.1 + rand() * 1.5;
      for (let k = 0; k < 3; k++) {
        _dummyObj.position.copy(crownTip).add(new THREE.Vector3(0, 0.35 + rand() * 0.4, 0));
        _dummyObj.rotation.set(
          (rand() - 0.5) * 0.6,
          (k * Math.PI) / 3 + rand() * 0.5,
          (rand() - 0.5) * 0.5,
        );
        _dummyObj.scale.setScalar(topSize);
        _dummyObj.updateMatrix();
        leafCards.push({
          matrix: _dummyObj.matrix.clone(),
          color: new THREE.Color().lerpColors(colLeafMid, colLeafWarm, rand() * 0.65),
        });
      }
      tPlaced++;
    }

    if (leafCards.length > 0) {
      const leafInst = new THREE.InstancedMesh(
        trackGeo(new THREE.PlaneGeometry(1, 1)),
        leafMat,
        leafCards.length,
      );
      leafCards.forEach((lc, i) => {
        leafInst.setMatrixAt(i, lc.matrix);
        leafInst.setColorAt(i, lc.color);
      });
      leafInst.instanceMatrix.needsUpdate = true;
      if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;
      leafInst.computeBoundingSphere();
      worldGroup.add(leafInst);
    }

    // Distant perimeter misty tree silhouettes (1 single InstancedMesh draw call) bridging foreground jungle into mountains
    const distantTreeCount = isMobileViewport ? 32 : 48;
    const distantTreeGeo = trackGeo(new THREE.ConeGeometry(2.1, 10.5, 6));
    distantTreeGeo.translate(0, 4.9, 0);
    const distantTreeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x354d48,
        roughness: 0.96,
        metalness: 0.0,
      }),
    );
    const distantTreeInst = new THREE.InstancedMesh(distantTreeGeo, distantTreeMat, distantTreeCount);
    let dPlaced = 0;
    for (let i = 0; i < distantTreeCount; i++) {
      const a = (i / distantTreeCount) * Math.PI * 2 + (rand() - 0.5) * 0.12;
      const rad = 26.5 + rand() * 13.5;
      const dx = MASCOT_ANCHOR.x + Math.cos(a) * rad;
      const dz = MASCOT_ANCHOR.z + Math.sin(a) * rad;
      if (dz > 6 && Math.abs(dx) < 11) continue;
      const dy = sampleTerrainHeight(dx, dz);
      const s = 0.8 + rand() * 0.78;
      _dummyObj.position.set(dx, dy - 0.4, dz);
      _dummyObj.rotation.set(0, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
      _dummyObj.scale.set(s * (0.9 + rand() * 0.35), s * (0.85 + rand() * 0.5), s * (0.9 + rand() * 0.35));
      _dummyObj.updateMatrix();
      distantTreeInst.setMatrixAt(dPlaced, _dummyObj.matrix);
      distantTreeInst.setColorAt(
        dPlaced,
        new THREE.Color().lerpColors(colLeafDark, new THREE.Color(0x526e75), 0.25 + rand() * 0.45),
      );
      dPlaced++;
    }
    distantTreeInst.count = dPlaced;
    distantTreeInst.instanceMatrix.needsUpdate = true;
    if (distantTreeInst.instanceColor) distantTreeInst.instanceColor.needsUpdate = true;
    distantTreeInst.computeBoundingSphere();
    worldGroup.add(distantTreeInst);

    const fernMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: fernTex,
        alphaTest: 0.28,
        side: THREE.DoubleSide,
        roughness: 0.76,
        metalness: 0.02,
      }),
    );
    attachWindSwayShader(fernMat, uWindTime, 0.065, 1.42);
    const fernGeo = trackGeo(new THREE.PlaneGeometry(1.15, 1.05));
    fernGeo.translate(0, 0.48, 0);

    const fernCount = isMobileViewport ? 60 : 112;
    const fernInst = new THREE.InstancedMesh(fernGeo, fernMat, fernCount);
    let fPlaced = 0;
    let fAttempts = 0;
    while (fPlaced < fernCount && fAttempts < 600) {
      fAttempts++;
      const a = rand() * Math.PI * 2;
      const rad = 2.6 + rand() * 16.5;
      const fx = MASCOT_ANCHOR.x + Math.cos(a) * rad;
      const fz = MASCOT_ANCHOR.z + Math.sin(a) * rad;
      if (fz > 1.2 && Math.abs(fx) < 2.2) continue;
      if (Math.hypot(fx - MASCOT_ANCHOR.x, fz - MASCOT_ANCHOR.z) < 2.1) continue;
      const fy = sampleTerrainHeight(fx, fz);
      const fs = 0.65 + rand() * 0.95;

      for (let p = 0; p < 2 && fPlaced < fernCount; p++) {
        _dummyObj.position.set(fx, fy - 0.04, fz);
        _dummyObj.rotation.set(
          (rand() - 0.5) * 0.26,
          a + p * 1.45 + (rand() - 0.5) * 0.4,
          (rand() - 0.5) * 0.16,
        );
        _dummyObj.scale.set(fs, fs * (0.88 + rand() * 0.24), fs);
        _dummyObj.updateMatrix();
        fernInst.setMatrixAt(fPlaced, _dummyObj.matrix);
        fernInst.setColorAt(
          fPlaced,
          new THREE.Color().lerpColors(colLeafDark, colLeafMid, 0.25 + rand() * 0.65),
        );
        fPlaced++;
      }
    }
    fernInst.count = fPlaced;
    fernInst.instanceMatrix.needsUpdate = true;
    if (fernInst.instanceColor) fernInst.instanceColor.needsUpdate = true;
    fernInst.computeBoundingSphere();
    worldGroup.add(fernInst);

    // Subtle sunlight shafts
    const beamMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffe4b3,
        transparent: true,
        opacity: 0.036,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    const beamGeo = trackGeo(new THREE.PlaneGeometry(3.8, 22));
    [
      [5.5, 9.2, -9.5],
      [9.5, 10.2, -6.5],
      [1.2, 8.8, -12.0],
    ].forEach(([bx, by, bz], i) => {
      const bm = new THREE.Mesh(beamGeo, beamMat);
      bm.position.set(bx, by, bz);
      bm.rotation.set(0.18, -0.3 + i * 0.22, -0.58);
      worldGroup.add(bm);
    });

    // Instanced meadow grass tufts around clearing rim & monument bases to soften horizon seam
    const grassTex = cfgTex(createGrassTuftTexture());
    const grassMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: grassTex,
        alphaTest: 0.32,
        side: THREE.DoubleSide,
        roughness: 0.84,
        metalness: 0.0,
      }),
    );
    attachWindSwayShader(grassMat, uWindTime, 0.055, 1.85);
    const grassGeo = trackGeo(new THREE.PlaneGeometry(0.85, 0.58));
    grassGeo.translate(0, 0.26, 0);
    const grassCount = isMobileViewport ? 90 : 180;
    const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
    let gPlaced = 0;
    let gAttempts = 0;
    while (gPlaced < grassCount && gAttempts < 900) {
      gAttempts++;
      const a = rand() * Math.PI * 2;
      const rad = 3.1 + rand() * 19.0;
      const gx = MASCOT_ANCHOR.x + Math.cos(a) * rad;
      const gz = MASCOT_ANCHOR.z + Math.sin(a) * rad;
      if (gz > 2.2 && Math.abs(gx) < 2.4) continue;
      const gy = sampleTerrainHeight(gx, gz);
      const gs = 0.72 + rand() * 0.85;
      _dummyObj.position.set(gx, gy - 0.04, gz);
      _dummyObj.rotation.set((rand() - 0.5) * 0.14, rand() * Math.PI, (rand() - 0.5) * 0.12);
      _dummyObj.scale.set(gs, gs * (0.75 + rand() * 0.55), gs);
      _dummyObj.updateMatrix();
      grassInst.setMatrixAt(gPlaced, _dummyObj.matrix);
      grassInst.setColorAt(
        gPlaced,
        new THREE.Color().lerpColors(colLeafDark, colLeafWarm, 0.15 + rand() * 0.55),
      );
      gPlaced++;
    }
    grassInst.count = gPlaced;
    grassInst.instanceMatrix.needsUpdate = true;
    if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
    grassInst.computeBoundingSphere();
    worldGroup.add(grassInst);

    // Subtle drifting warm forest pollen / dust motes catching morning sun rays
    const moteCount = isMobileViewport ? 55 : 110;
    const motePositions = new Float32Array(moteCount * 3);
    const moteSeeds = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const mx = (rand() - 0.5) * 20;
      const my = 0.6 + rand() * 5.8;
      const mz = -12.5 + rand() * 18.5;
      motePositions[i * 3] = mx;
      motePositions[i * 3 + 1] = my;
      motePositions[i * 3 + 2] = mz;
      moteSeeds[i * 3] = mx;
      moteSeeds[i * 3 + 1] = my;
      moteSeeds[i * 3 + 2] = rand() * Math.PI * 2;
    }
    const moteGeo = trackGeo(new THREE.BufferGeometry());
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    const moteTex = cfgTex(createPollenSpriteTexture());
    const motePoints = new THREE.Points(
      moteGeo,
      trackMat(
        new THREE.PointsMaterial({
          map: moteTex,
          color: 0xffecd0,
          size: 0.14,
          transparent: true,
          opacity: 0.52,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          sizeAttenuation: true,
        }),
      ),
    );
    worldGroup.add(motePoints);

    // =========================================================================
    // REALISTIC 3D RIGGED HUMAN CHARACTER (CC0 MPFB/MakeHuman GLB + Mixamo Clips)
    // =========================================================================
    const mascotGroup = new THREE.Group();
    mascotGroup.position.set(MASCOT_ANCHOR.x, mascotGroundY + 0.008, MASCOT_ANCHOR.z);
    worldGroup.add(mascotGroup);

    // Soft overall ambient ground AO beneath body hips (per-foot contact shadows carry the crisp grounding!)
    const contactShadow = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(1.12, 0.78)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: shadowDiscTex,
          transparent: true,
          opacity: 0.32,
          depthWrite: false,
        }),
      ),
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, 0.011, 0.02);
    mascotGroup.add(contactShadow);

    const castShadow = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.92, 1.95)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: shadowDiscTex,
          transparent: true,
          opacity: 0.26,
          depthWrite: false,
        }),
      ),
    );
    // Attach castShadow to worldGroup so it always points physically away from SUN_DIR regardless of character yaw!
    const sunShadowAzimuth = Math.atan2(-SUN_DIR.x, -SUN_DIR.z);
    castShadow.rotation.x = -Math.PI / 2;
    castShadow.rotation.z = sunShadowAzimuth;
    castShadow.position.set(MASCOT_ANCHOR.x - 0.48, mascotGroundY + 0.016, MASCOT_ANCHOR.z + 0.42);
    worldGroup.add(castShadow);

    // Per-foot grounded AO contact shadow discs tracked directly beneath each animated shoe sole
    const leftFootShadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowDiscTex,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      }),
    );
    const leftFootShadow = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.32, 0.48)),
      leftFootShadowMat,
    );
    leftFootShadow.rotation.x = -Math.PI / 2;
    leftFootShadow.position.set(MASCOT_ANCHOR.x - 0.12, mascotGroundY + 0.018, MASCOT_ANCHOR.z);
    worldGroup.add(leftFootShadow);

    const rightFootShadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowDiscTex,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      }),
    );
    const rightFootShadow = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.32, 0.48)),
      rightFootShadowMat,
    );
    rightFootShadow.rotation.x = -Math.PI / 2;
    rightFootShadow.position.set(MASCOT_ANCHOR.x + 0.12, mascotGroundY + 0.018, MASCOT_ANCHOR.z);
    worldGroup.add(rightFootShadow);

    const characterHeight = 1.82;
    const mascotHit = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.72, characterHeight, 0.56)),
      trackMat(new THREE.MeshBasicMaterial({ visible: false })),
    );
    mascotHit.position.set(0, characterHeight * 0.5, 0);
    mascotHit.userData = { isMascot: true };
    mascotGroup.add(mascotHit);

    // Crisp sunlit key + cool blue-sky rim lighting for photoreal skin, hair & obsidian suit separation
    const charKeyLight = new THREE.DirectionalLight(0xffebd2, isSoftwareGl ? 0.85 : 1.15);
    charKeyLight.position.set(3.2, 4.6, 4.8);
    charKeyLight.target = mascotGroup;
    worldGroup.add(charKeyLight);

    const charRimLight = new THREE.DirectionalLight(0xaad6ff, 0.72);
    charRimLight.position.set(-3.8, 3.4, -3.5);
    charRimLight.target = mascotGroup;
    worldGroup.add(charRimLight);

    // Skeletal character runtime handles
    interface MorphBinding {
      mesh: THREE.SkinnedMesh;
      index: number;
    }
    // Exact unscaled sole offsets measured from conan-human.glb bind-pose mesh bounds
    const TOE_SOLE_OFFSET = 0.0096;
    const HEEL_SOLE_OFFSET = 0.073;

    let charModel: THREE.Object3D | null = null;
    let charScale = 1;
    let footGroundedInit = false;
    let charMixer: THREE.AnimationMixer | null = null;
    let idleAction: THREE.AnimationAction | null = null;
    let walkAction: THREE.AnimationAction | null = null;
    let agreeAction: THREE.AnimationAction | null = null;
    let hipsBone: THREE.Object3D | null = null;
    let spine0Bone: THREE.Object3D | null = null;
    let spineBone: THREE.Object3D | null = null;
    let spine2Bone: THREE.Object3D | null = null;
    let neckBone: THREE.Object3D | null = null;
    let headBone: THREE.Object3D | null = null;
    let leftShoulderBone: THREE.Object3D | null = null;
    let rightShoulderBone: THREE.Object3D | null = null;
    let leftArmBone: THREE.Object3D | null = null;
    let rightArmBone: THREE.Object3D | null = null;
    let leftForeArmBone: THREE.Object3D | null = null;
    let rightForeArmBone: THREE.Object3D | null = null;
    let leftEyeBone: THREE.Object3D | null = null;
    let rightEyeBone: THREE.Object3D | null = null;
    let leftFootBone: THREE.Object3D | null = null;
    let rightFootBone: THREE.Object3D | null = null;
    let leftToeBone: THREE.Object3D | null = null;
    let rightToeBone: THREE.Object3D | null = null;
    let ponytailBone: THREE.Object3D | null = null;
    let ponytail2Bone: THREE.Object3D | null = null;
    let ponytail3Bone: THREE.Object3D | null = null;
    let ponytailRestRotZ = 0;
    let ponytail2RestRotZ = 0;
    let ponytail3RestRotZ = 0;
    let agreeTimer = 0;

    const blinkBindings: MorphBinding[] = [];
    const smileBindings: MorphBinding[] = [];
    const browBindings: MorphBinding[] = [];

    const triggerAgreeGesture = () => {
      if (!agreeAction || agreeTimer > 0.2) return;
      agreeAction.reset();
      agreeAction.setLoop(THREE.LoopOnce, 1);
      agreeAction.clampWhenFinished = false;
      agreeAction.enabled = true;
      agreeAction.setEffectiveWeight(0.82);
      agreeAction.fadeIn(0.24);
      agreeAction.play();
      agreeTimer = Math.max(1.2, agreeAction.getClip().duration - 0.15);
    };

    const gltfLoader = new GLTFLoader();
    // Use official CONAN AI logo inside the sleek matte suit chest badge
    const emblemTex = trackTex(createOfficialConanBadgeTexture(null));
    pbrImgLoader.load('/conan-logo.webp', (logoImg) => {
      if (disposed) return;
      const updated = createOfficialConanBadgeTexture(logoImg);
      emblemTex.image = updated.image;
      emblemTex.needsUpdate = true;
      updated.dispose();
    });

    gltfLoader.load(
      '/assets/models/conan-human.glb?v=2',
      (gltf) => {
        if (disposed) {
          gltf.scene.traverse((obj) => {
            if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
            const mat = (obj as THREE.Mesh).material;
            if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
            else mat?.dispose();
          });
          return;
        }

        const model = gltf.scene;
        // Scale cleanly to natural human height; dynamic foot-sole solver aligns shoes flush every frame
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        box.getSize(size);
        const scale = size.y > 0.1 ? characterHeight / size.y : 1;
        charScale = scale;
        model.scale.setScalar(scale);
        model.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(model);
        // Baseline y=0 matches the patched GLB where every animation clip has LowestSoleY === 0.0000
        model.position.y = 0;
        const center = new THREE.Vector3();
        scaledBox.getCenter(center);
        model.position.x -= center.x;

        model.traverse((obj) => {
          const mesh = obj as THREE.SkinnedMesh;
          if (mesh.isMesh || mesh.isSkinnedMesh) {
            trackGeo(mesh.geometry);
            mesh.castShadow = !isSoftwareGl;
            mesh.receiveShadow = !isSoftwareGl;
            if (mesh.isSkinnedMesh) {
              mesh.frustumCulled = false;
            }
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            mats.forEach((rawMat) => {
              if (!rawMat) return;
              trackMat(rawMat);
              const std = rawMat as THREE.MeshStandardMaterial;
              if (std.map) {
                std.map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
                textures.push(std.map);
              }
              if (std.normalMap) {
                textures.push(std.normalMap);
              }
              if (std.name === 'Human.body') {
                // Natural warm skin shading with subtle subsurface terminator glow under golden sunlight
                std.roughness = 0.48;
                std.metalness = 0.0;
                std.envMapIntensity = 0.56;
                std.emissive.setHex(0x28100a);
                std.emissiveIntensity = 0.14;
              } else if (std.name === 'Human.female_casualsuit01') {
                // Sleek matte obsidian-black futuristic tech suit with subtle crisp specular rim
                std.color.setHex(0x1e242e);
                std.roughness = 0.52;
                std.metalness = 0.28;
                std.envMapIntensity = 0.9;
                std.needsUpdate = true;
              } else if (std.name === 'Human.ponytail01') {
                std.alphaTest = 0.42;
                std.side = THREE.DoubleSide;
                std.roughness = 0.46;
                std.envMapIntensity = 0.68;
              } else if (std.name === 'Human.high-poly') {
                // Glossy natural human corneas catching sharp outdoor sky/sun reflections
                std.roughness = 0.08;
                std.metalness = 0.02;
                std.envMapIntensity = 1.25;
              }
            });

            // Collect ARKit facial blendshape bindings for natural blink & subtle expression
            if (mesh.isSkinnedMesh && mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
              const dict = mesh.morphTargetDictionary;
              ['eyeBlinkLeft', 'eyeBlinkRight'].forEach((k) => {
                if (dict[k] != null) blinkBindings.push({ mesh, index: dict[k] });
              });
              ['mouthSmileLeft', 'mouthSmileRight'].forEach((k) => {
                if (dict[k] != null) smileBindings.push({ mesh, index: dict[k] });
              });
              ['browInnerUp', 'browOuterUpLeft', 'browOuterUpRight'].forEach((k) => {
                if (dict[k] != null) browBindings.push({ mesh, index: dict[k] });
              });
            }
          }

          if (obj.name === 'Hips') hipsBone = obj;
          else if (obj.name === 'Spine') spine0Bone = obj;
          else if (obj.name === 'Spine1') spineBone = obj;
          else if (obj.name === 'Spine2') spine2Bone = obj;
          else if (obj.name === 'Neck') neckBone = obj;
          else if (obj.name === 'Head') headBone = obj;
          else if (obj.name === 'LeftShoulder') leftShoulderBone = obj;
          else if (obj.name === 'RightShoulder') rightShoulderBone = obj;
          else if (obj.name === 'LeftArm') leftArmBone = obj;
          else if (obj.name === 'RightArm') rightArmBone = obj;
          else if (obj.name === 'LeftForeArm') leftForeArmBone = obj;
          else if (obj.name === 'RightForeArm') rightForeArmBone = obj;
          else if (obj.name === 'LeftEye') leftEyeBone = obj;
          else if (obj.name === 'RightEye') rightEyeBone = obj;
          else if (obj.name === 'LeftFoot') leftFootBone = obj;
          else if (obj.name === 'RightFoot') rightFootBone = obj;
          else if (obj.name === 'LeftToeBase') leftToeBone = obj;
          else if (obj.name === 'RightToeBase') rightToeBone = obj;
          else if (obj.name === 'Ponytail1') {
            ponytailBone = obj;
            ponytailRestRotZ = obj.rotation.z;
          } else if (obj.name === 'Ponytail2') {
            ponytail2Bone = obj;
            ponytail2RestRotZ = obj.rotation.z;
          } else if (obj.name === 'Ponytail3') {
            ponytail3Bone = obj;
            ponytail3RestRotZ = obj.rotation.z;
          }
        });

        // Subtle precision CONAN chest emblem attached to upper torso bone (Spine2)
        if (spine2Bone) {
          const emblemMesh = new THREE.Mesh(
            trackGeo(new THREE.PlaneGeometry(0.115, 0.043)),
            trackMat(
              new THREE.MeshStandardMaterial({
                map: emblemTex,
                transparent: true,
                opacity: 0.9,
                roughness: 0.34,
                metalness: 0.45,
                depthWrite: false,
              }),
            ),
          );
          // Positioned on upper-left chest front relative to Spine2 local axes
          emblemMesh.position.set(0.068, 0.092, 0.118);
          emblemMesh.rotation.set(-0.08, 0.22, 0);
          (spine2Bone as THREE.Object3D).add(emblemMesh);
        }

        // Initialize skeletal AnimationMixer with baked CC0/Mixamo clips
        const mixer = new THREE.AnimationMixer(model);
        const byName = (n: string) =>
          gltf.animations.find((c) => c.name.toLowerCase() === n.toLowerCase()) || null;

        const idleClip = byName('Idle');
        const walkClip = byName('Walk');
        const agreeClip = byName('Agree');

        if (idleClip) {
          idleAction = mixer.clipAction(idleClip);
          idleAction.setLoop(THREE.LoopRepeat, Infinity);
          idleAction.setEffectiveWeight(1);
          idleAction.play();
        }
        if (walkClip) {
          walkAction = mixer.clipAction(walkClip);
          walkAction.setLoop(THREE.LoopRepeat, Infinity);
          walkAction.setEffectiveWeight(0);
          walkAction.play();
        }
        if (agreeClip) {
          agreeAction = mixer.clipAction(agreeClip);
          agreeAction.setLoop(THREE.LoopOnce, 1);
          agreeAction.setEffectiveWeight(0);
        }

        charMixer = mixer;
        charModel = model;
        mascotGroup.add(model);
        if (!isSoftwareGl) {
          renderer.shadowMap.needsUpdate = true;
        }
      },
      undefined,
      () => {
        // Silent graceful degradation if asset fails to fetch on offline/flaky mobile networks
      },
    );

    if (!isSoftwareGl) {
      renderer.shadowMap.needsUpdate = true;
      renderer.compile(scene, camera);
    }

    // =========================================================================
    // INTERACTION, RAYCASTING & RESIZE
    // =========================================================================
    const pointerNdc = new THREE.Vector2(0, 0);
    const raycaster = new THREE.Raycaster();
    let pointerDownPos = { x: 0, y: 0 };
    let lastRaycastMs = 0;
    let lastHoveredId: ConanWallId | null = null;

    const updatePointer = (cx: number, cy: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerNdc.x = ((cx - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((cy - rect.top) / rect.height) * 2 + 1;
    };

    const pickObject = () => {
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects([...wallHitMeshes, mascotHit], false);
      return hits[0] ?? null;
    };

    let parallaxTargetX = 0;
    let parallaxTargetY = 0;
    let parallaxX = 0;
    let parallaxY = 0;
    const isFinePointer =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(pointer: fine)').matches &&
      !isMobileViewport;

    const onPointerMove = (e: PointerEvent) => {
      updatePointer(e.clientX, e.clientY);
      if (isFinePointer) {
        parallaxTargetX = THREE.MathUtils.clamp(pointerNdc.x, -1, 1);
        parallaxTargetY = THREE.MathUtils.clamp(pointerNdc.y, -1, 1);
      }
      const now = performance.now();
      if (now - lastRaycastMs < 70) return;
      lastRaycastMs = now;
      const hit = pickObject();
      if (!hit) {
        if (lastHoveredId !== null) {
          lastHoveredId = null;
          callbacksRef.current.onHoverWall(null);
        }
        renderer.domElement.style.cursor = 'grab';
        return;
      }
      if (hit.object.userData?.isMascot) {
        if (lastHoveredId !== null) {
          lastHoveredId = null;
          callbacksRef.current.onHoverWall(null);
        }
        renderer.domElement.style.cursor = 'pointer';
        return;
      }
      const wId = hit.object.userData?.wallId as ConanWallId | undefined;
      if (wId && wId !== lastHoveredId) {
        lastHoveredId = wId;
        callbacksRef.current.onHoverWall(wId);
      }
      renderer.domElement.style.cursor = 'pointer';
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
      updatePointer(e.clientX, e.clientY);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 8) return;
      updatePointer(e.clientX, e.clientY);
      const hit = pickObject();
      if (!hit) return;
      if (hit.object.userData?.isMascot) {
        triggerAgreeGesture();
        callbacksRef.current.onTapMascot();
        return;
      }
      const wId = hit.object.userData?.wallId as ConanWallId | undefined;
      if (wId) callbacksRef.current.onSelectWall(wId);
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove, { passive: true });
    renderer.domElement.addEventListener('pointerdown', onPointerDown, { passive: true });
    renderer.domElement.addEventListener('pointerup', onPointerUp, { passive: true });

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    let isVisible = true;
    let tabActive = !document.hidden;
    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.01 },
    );
    io.observe(container);
    const onVisibility = () => {
      tabActive = !document.hidden;
    };
    document.addEventListener('visibilitychange', onVisibility);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // =========================================================================
    // SINGLE CONTINUOUS rAF LOOP DRIVEN BY MASTER GSAP SCROLLTRIGGER STATE
    // =========================================================================
    let frameId = 0;
    let lastTime = performance.now();
    let elapsedTime = 0;
    let blinkTimer = 3.2;
    let blinkActive = false;
    let doubleBlinkQueued = false;
    let blinkAmt = 0;

    let headYaw = 0;
    let headPitch = 0;
    let headTiltZ = 0;
    let bodyYaw = 0;
    let prevBodyYaw = 0;
    let turnVel = 0;
    let charX = MASCOT_ANCHOR.x;
    let charZ = MASCOT_ANCHOR.z;
    let charVelX = 0;
    let charVelZ = 0;
    let walkBlend = 0;
    let lastAttentionWall: ConanWallId | null = null;
    let shadowUpdateTimer = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) frameId = window.setTimeout(poll, 6);
        else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (!isVisible || !tabActive || contextLost) {
        if (isSoftwareGl) frameId = window.setTimeout(tick, 180);
        else frameId = requestAnimationFrame(tick);
        return;
      }

      const isReduced = reducedRef.current;
      elapsedTime += isReduced ? 0 : dt;

      const tl = tlRef.current.current;
      const p = tl.progress;

      // Determine active focused feature wall (click inspect > hover > GSAP scroll segment)
      const selectedWall = selectedRef.current;
      const hoveredWall = hoveredExternalRef.current;
      const exploringWall = exploringRef.current;
      const scrubbedWall: ArcFeatureId | null =
        tl.activeFeatureIndex >= 0 && tl.activeFeatureIndex < ARC_FEATURE_IDS.length
          ? ARC_FEATURE_IDS[tl.activeFeatureIndex]
          : null;
      const activeFocusWall: ConanWallId | null = selectedWall || hoveredWall || scrubbedWall;

      // -----------------------------------------------------------------------
      // CAMERA: Master GSAP ScrollTrigger target (smooth lerp) OR Inspect/Explore Zoom
      // -----------------------------------------------------------------------
      let targetFov = isMobileViewport ? tl.fov + 7 : tl.fov;
      let camDamp = isReduced ? 40 : 6.0;

      if (exploringWall) {
        const wp = wallPlacements.find((w) => w.id === exploringWall);
        if (wp) {
          _camTargetPos.copy(wp.exploreCamPos);
          _camTargetLook.copy(wp.exploreCamLook);
          targetFov = (isMobileViewport ? 44 : 34) - 6;
          camDamp = 6.5;
        }
      } else if (selectedWall) {
        const wp = wallPlacements.find((w) => w.id === selectedWall);
        if (wp) {
          if (isMobileViewport) {
            _camTargetPos
              .copy(wp.pos)
              .add(new THREE.Vector3(0, 1.62, 0))
              .addScaledVector(wp.normal, 5.15);
            _camTargetPos.y = Math.max(
              sampleTerrainHeight(_camTargetPos.x, _camTargetPos.z) + 1.25,
              wp.pos.y + 1.56,
            );
            _camTargetLook.copy(wp.pos).add(new THREE.Vector3(0, 1.5, 0));
          } else {
            _camTargetPos.copy(wp.inspectCamPos);
            _camTargetLook.copy(wp.inspectCamLook);
          }
          targetFov = (isMobileViewport ? 44 : 35);
          camDamp = 4.8;
        }
      } else {
        _camTargetPos.set(tl.camX, tl.camY, tl.camZ);
        _camTargetLook.set(tl.lookX, tl.lookY, tl.lookZ);
      }

      // Subtle pointer-driven camera parallax layered softly over scrubbed GSAP target
      const enableParallax = isFinePointer && !isReduced && !selectedWall && !exploringWall && p >= 0.16;
      parallaxX = THREE.MathUtils.damp(parallaxX, enableParallax ? parallaxTargetX * 0.34 : 0, 3.2, dt);
      parallaxY = THREE.MathUtils.damp(parallaxY, enableParallax ? parallaxTargetY * 0.16 : 0, 3.2, dt);

      // Smooth damped cinema-gimbal camera position & slightly softer look-lead
      const alpha = isReduced ? 1 : 1 - Math.exp(-camDamp * dt);
      const lookAlpha = isReduced ? 1 : 1 - Math.exp(-(camDamp * 0.88) * dt);
      camera.position.lerp(_camTargetPos, alpha);
      if (enableParallax || Math.abs(parallaxX) > 0.001) {
        camera.position.x += parallaxX * dt * 2.2;
        camera.position.y += parallaxY * dt * 2.0;
      }
      if (!isReduced && !selectedWall && !exploringWall && p >= 0.19) {
        // Subtle organic handheld cinema breathing sway when framed inside the clearing
        camera.position.x += Math.sin(elapsedTime * 0.48) * 0.014 * dt * 12;
        camera.position.y += Math.cos(elapsedTime * 0.36) * 0.01 * dt * 12;
      }
      _curLook.lerp(_camTargetLook, lookAlpha);
      camera.lookAt(_curLook);
      camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 5.2, dt);
      camera.updateProjectionMatrix();

      // -----------------------------------------------------------------------
      // TRUE 3D Z-POSITION DRIVEN SPACE → CLOUDS → GROUND TRANSITION (No CSS crossfades!)
      // -----------------------------------------------------------------------
      const camZ = camera.position.z;

      // Subtle continuous Earth rotation while in orbit
      if (!isReduced) {
        earthMesh.rotation.y += dt * 0.036;
        earthClouds.rotation.y += dt * 0.052;
      }

      // Physical altitude progression derived directly from camera.position.z (84 → 24 → 8.6)
      const earthClear = THREE.MathUtils.smoothstep(camZ, 52, 68); // 1 in space → 0 once inside cloud deck
      const spaceSkyFactor = THREE.MathUtils.smoothstep(camZ, 36, 72);
      const cloudPeak =
        THREE.MathUtils.smoothstep(camZ, 70, 54) * THREE.MathUtils.smoothstep(camZ, 12, 34);
      const worldAtmosphere = 1 - THREE.MathUtils.smoothstep(camZ, 26, 62);

      spaceGroup.visible = camZ > 40 || spaceSkyFactor > 0.01;
      worldGroup.visible = camZ < 68;
      earthUniforms.uOpacity.value = earthClear;
      earthCloudsMat.opacity = 0.46 * earthClear;
      atmoUniforms.uOpacity.value = 0.92 * earthClear;
      galaxyUniforms.uSpaceFactor.value = spaceSkyFactor;

      cloudCorridor.visible = cloudPeak > 0.01;
      cloudUniforms.uOpacity.value = cloudPeak * 0.92;

      jungleSkyUniforms.uOpacity.value = Math.max(0.0, worldAtmosphere);
      if (!isReduced) jungleSkyUniforms.uTime.value = elapsedTime;
      vistaUniforms.uOpacity.value = THREE.MathUtils.smoothstep(camZ, 44, 18);

      // Drive GPU vertex wind sway on ferns, meadow grass & canopy foliage + pollen drift
      if (!isReduced && worldGroup.visible) {
        uWindTime.value = elapsedTime;
        const mPos = moteGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < moteCount; i++) {
          const sx = moteSeeds[i * 3];
          const sy = moteSeeds[i * 3 + 1];
          const sp = moteSeeds[i * 3 + 2];
          mPos.setX(i, sx + Math.sin(elapsedTime * 0.28 + sp) * 0.65);
          mPos.setY(i, sy + Math.sin(elapsedTime * 0.2 + sp * 1.3) * 0.4);
        }
        mPos.needsUpdate = true;
      }

      // Continuous Three.js FogExp2 color & density sweep: Space → Cloud Fog → Rainforest Mist!
      if (cloudPeak > 0.05) {
        const bg = scene.background as THREE.Color;
        bg.lerpColors(spaceBgColor, cloudFogColor, THREE.MathUtils.smoothstep(camZ, 74, 48));
        bg.lerp(jungleFogColor, THREE.MathUtils.smoothstep(camZ, 38, 12));
      } else if (camZ >= 48) {
        (scene.background as THREE.Color).copy(spaceBgColor);
      } else {
        (scene.background as THREE.Color).copy(jungleFogColor);
      }
      fog.color.copy(scene.background as THREE.Color);
      fog.density =
        THREE.MathUtils.lerp(0.0004, 0.0112, worldAtmosphere) + cloudPeak * 0.036;

      // -----------------------------------------------------------------------
      // ACTIVE FEATURE CARD HIGHLIGHT: Bring forward, brighten glow/contrast; dim inactive!
      // -----------------------------------------------------------------------
      const inShowcaseStage = p >= 0.18 || selectedWall !== null || hoveredWall !== null;
      for (const rig of wallRigs) {
        const isActive = inShowcaseStage && activeFocusWall === rig.placement.id;
        rig.focusAmt = THREE.MathUtils.damp(rig.focusAmt, isActive ? 1 : 0, 5.2, dt);

        // Push active card forward along its inward-facing normal (+0.85m), recede inactive slightly (-0.36m)
        const zPush = inShowcaseStage
          ? THREE.MathUtils.lerp(-0.36, 0.85, rig.focusAmt)
          : 0;
        const yLift = inShowcaseStage ? rig.focusAmt * 0.12 : 0;
        const sScale = inShowcaseStage
          ? THREE.MathUtils.lerp(0.96, 1.06, rig.focusAmt)
          : 1;

        _cardPosTarget
          .copy(rig.placement.basePos)
          .addScaledVector(rig.placement.normal, zPush);
        _cardPosTarget.y += yLift;

        rig.group.position.lerp(_cardPosTarget, isReduced ? 1 : 0.16);
        rig.group.scale.setScalar(THREE.MathUtils.damp(rig.group.scale.x, sScale, 5.2, dt));

        // Brighten active contrast/glow & subtly dim inactive cards when focused
        const baseEmissive = inShowcaseStage
          ? THREE.MathUtils.lerp(0.11, 0.62, rig.focusAmt)
          : 0.22;
        rig.faceMat.emissiveIntensity = baseEmissive;
        rig.faceMat.color.setScalar(
          inShowcaseStage ? THREE.MathUtils.lerp(0.76, 1.08, rig.focusAmt) : 1.0,
        );
        rig.glowFrameMat.opacity = inShowcaseStage
          ? THREE.MathUtils.lerp(0.03, 0.42, rig.focusAmt)
          : 0.06;
        rig.trimBarMat.opacity = inShowcaseStage
          ? THREE.MathUtils.lerp(0.24, 0.96, rig.focusAmt)
          : 0.42;
      }

      // Smoothly glide the single roving cinematic accent light to the focused feature wall
      if (inShowcaseStage && activeFocusWall) {
        const activeWp = wallPlacements.find((w) => w.id === activeFocusWall);
        if (activeWp) {
          _accentTargetColor.set(activeWp.wall.accentHex);
          _accentTargetPos.copy(activeWp.basePos).addScaledVector(activeWp.normal, 2.55);
          _accentTargetPos.y += 2.25;
          wallAccentLight.position.lerp(_accentTargetPos, isReduced ? 1 : Math.min(1, dt * 4.5));
          wallAccentLight.color.lerp(_accentTargetColor, isReduced ? 1 : Math.min(1, dt * 5.0));
          wallAccentLight.intensity = THREE.MathUtils.damp(wallAccentLight.intensity, 4.2, 4.0, dt);
        }
      } else {
        wallAccentLight.intensity = THREE.MathUtils.damp(wallAccentLight.intensity, 0, 3.5, dt);
      }

      // -----------------------------------------------------------------------
      // REALISTIC HUMAN SKELETAL LOCOMOTION, TURNING, LOOK-AT & BLINKING
      // -----------------------------------------------------------------------
      let targetCharX = MASCOT_ANCHOR.x;
      let targetCharZ = MASCOT_ANCHOR.z;
      let targetBodyYaw = 0;
      let targetHeadYaw = 0;
      let targetHeadPitch = 0;
      let targetTiltZ = 0;

      if (activeFocusWall && inShowcaseStage) {
        const wp = wallPlacements.find((w) => w.id === activeFocusWall);
        if (wp) {
          const dx = wp.basePos.x - MASCOT_ANCHOR.x;
          const normX = THREE.MathUtils.clamp(dx / 8.5, -1, 1);
          // Subtle grounded stroll across the mossy clearing to accompany active feature card
          targetCharX = MASCOT_ANCHOR.x + normX * 1.15;
          targetCharZ = MASCOT_ANCHOR.z + Math.abs(normX) * 0.28 - 0.14;

          // Presenter 3/4 stance: face toward active card & viewer so face/branding stay clear
          const cardDirYaw = Math.atan2(wp.basePos.x - charX, wp.basePos.z - charZ);
          targetBodyYaw = THREE.MathUtils.clamp(
            THREE.MathUtils.clamp(normX * 0.62, -0.68, 0.68) + cardDirYaw * 0.04,
            -0.78,
            0.78,
          );
          targetHeadYaw = THREE.MathUtils.clamp(normX * 0.34, -0.38, 0.38);
          targetHeadPitch = -0.05;
          targetTiltZ = -normX * 0.04;
        }
        if (activeFocusWall !== lastAttentionWall) {
          lastAttentionWall = activeFocusWall;
          if (!isReduced) triggerAgreeGesture();
        }
      } else {
        targetHeadYaw = isReduced ? 0 : Math.sin(elapsedTime * 0.27) * 0.14 + Math.sin(elapsedTime * 0.63 + 1.4) * 0.07;
        targetHeadPitch = isReduced ? 0 : Math.sin(elapsedTime * 0.21) * 0.038 + Math.cos(elapsedTime * 0.49) * 0.018;
        targetBodyYaw = isReduced ? 0 : Math.sin(elapsedTime * 0.16) * 0.08 + Math.sin(elapsedTime * 0.37) * 0.03;
      }

      // Smooth human velocity-damped acceleration & deceleration (momentum without robotic snapping)
      if (isReduced) {
        charX = targetCharX;
        charZ = targetCharZ;
        charVelX = 0;
        charVelZ = 0;
      } else {
        const dxTarget = targetCharX - charX;
        const dzTarget = targetCharZ - charZ;
        const distTarget = Math.hypot(dxTarget, dzTarget);
        let desiredVelX = 0;
        let desiredVelZ = 0;
        if (distTarget > 0.02) {
          const desiredSpeed = Math.min(1.22, distTarget * 1.48);
          desiredVelX = (dxTarget / distTarget) * desiredSpeed;
          desiredVelZ = (dzTarget / distTarget) * desiredSpeed;
        }
        const accelLambda = distTarget > 0.15 ? 4.2 : 6.4;
        charVelX = THREE.MathUtils.damp(charVelX, desiredVelX, accelLambda, dt);
        charVelZ = THREE.MathUtils.damp(charVelZ, desiredVelZ, accelLambda, dt);
        charX += charVelX * dt;
        charZ += charVelZ * dt;
      }
      const groundSpeed = Math.hypot(charVelX, charVelZ);

      // Smooth walking-vs-settled facing direction (shortest angular arc)
      const desiredYaw =
        groundSpeed > 0.16 ? Math.atan2(charVelX, charVelZ) : targetBodyYaw;
      let yawDelta = desiredYaw - bodyYaw;
      while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
      while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
      prevBodyYaw = bodyYaw;
      bodyYaw += yawDelta * Math.min(1, dt * (groundSpeed > 0.16 ? 4.0 : 2.8));
      turnVel = THREE.MathUtils.damp(turnVel, (bodyYaw - prevBodyYaw) / Math.max(dt, 0.001), 6, dt);

      const sampleSurfaceY = (wx: number, wz: number): number => {
        const ty = sampleTerrainHeight(wx, wz);
        return Math.hypot(wx - MASCOT_ANCHOR.x, wz - MASCOT_ANCHOR.z) < 2.82
          ? Math.max(ty, mascotGroundY + 0.008)
          : ty;
      };
      const charGroundY = sampleSurfaceY(charX, charZ);
      mascotGroup.position.set(charX, charGroundY, charZ);
      mascotGroup.rotation.set(0, bodyYaw, 0);

      // Keep real cast shadow synced smoothly while the human walks (zero heavy per-frame bake when idle)
      if (!isSoftwareGl && worldGroup.visible && charModel) {
        shadowUpdateTimer -= dt;
        const needsShadowMove = groundSpeed > 0.04 || agreeTimer > 0 || walkBlend > 0.04;
        if (needsShadowMove && shadowUpdateTimer <= 0) {
          renderer.shadowMap.needsUpdate = true;
          shadowUpdateTimer = isMobileViewport ? 0.09 : 0.05;
        }
      }

      // Crossfade genuine skeletal Idle <-> Walk synced to velocity with cubic ease
      const rawMove = !isReduced && groundSpeed > 0.06 ? THREE.MathUtils.smoothstep(groundSpeed, 0.06, 0.58) : 0;
      walkBlend = THREE.MathUtils.damp(walkBlend, rawMove, 5.8, dt);

      if (charMixer) {
        if (agreeTimer > 0) {
          agreeTimer = Math.max(0, agreeTimer - dt);
          if (agreeTimer === 0 && agreeAction) {
            agreeAction.fadeOut(0.35);
          }
        }
        if (idleAction && walkAction) {
          idleAction.setEffectiveWeight(Math.max(0.001, 1 - walkBlend));
          walkAction.setEffectiveWeight(Math.max(0.001, walkBlend));
          walkAction.timeScale = THREE.MathUtils.clamp(0.76 + groundSpeed * 0.48, 0.72, 1.24);
        }
        charMixer.update(isReduced ? 0 : dt);
      }

      // Subtle post-mixer additive bone offsets for alive human glances, breathing & relaxed arms
      headYaw = THREE.MathUtils.damp(headYaw, targetHeadYaw, 4.2, dt);
      headPitch = THREE.MathUtils.damp(headPitch, targetHeadPitch, 3.8, dt);
      headTiltZ = THREE.MathUtils.damp(headTiltZ, targetTiltZ, 3.6, dt);

      if (neckBone) {
        neckBone.rotation.y += headYaw * 0.36;
        neckBone.rotation.x += headPitch * 0.32;
      }
      if (headBone) {
        headBone.rotation.y += headYaw * 0.64;
        headBone.rotation.x += headPitch * 0.68 + (isReduced ? 0 : Math.sin(elapsedTime * 1.15) * 0.014);
        headBone.rotation.z += headTiltZ + (isReduced ? 0 : Math.sin(elapsedTime * 0.42 + 0.8) * 0.018);
      }
      if (!isReduced) {
        const breath = Math.sin(elapsedTime * 1.38);
        const breathDeep = Math.sin(elapsedTime * 0.69 + 1.1) * 0.35;
        const idleAmt = 1 - walkBlend;
        if (spine0Bone) {
          spine0Bone.rotation.z += Math.sin(elapsedTime * 0.48) * 0.014 * idleAmt;
        }
        if (spineBone) {
          spineBone.rotation.x += (breath * 0.016 + breathDeep * 0.008) * (0.4 + 0.6 * idleAmt);
        }
        if (leftShoulderBone) {
          leftShoulderBone.rotation.z -= breath * 0.014 * idleAmt;
        }
        if (rightShoulderBone) {
          rightShoulderBone.rotation.z += breath * 0.014 * idleAmt;
        }
        if (leftArmBone) {
          leftArmBone.rotation.x += Math.sin(elapsedTime * 0.88 + 0.5) * 0.024 * idleAmt;
          leftArmBone.rotation.z += Math.sin(elapsedTime * 1.12) * 0.015 * idleAmt;
        }
        if (rightArmBone) {
          rightArmBone.rotation.x += Math.sin(elapsedTime * 0.88 + 2.4) * 0.024 * idleAmt;
          if (activeFocusWall && inShowcaseStage) {
            const gesturePulse = Math.sin(elapsedTime * 1.32) * 0.026 + idleAmt * 0.075;
            rightArmBone.rotation.z -= gesturePulse * 0.32;
          }
        }
        if (leftForeArmBone) {
          leftForeArmBone.rotation.x += Math.sin(elapsedTime * 0.72 + 1.2) * 0.032 * idleAmt;
        }
        if (rightForeArmBone) {
          rightForeArmBone.rotation.x += Math.sin(elapsedTime * 0.72 + 2.8) * 0.032 * idleAmt;
        }
      }
      // Subtle living eye-gaze tracking leading head direction slightly (plus micro-saccade drift)
      if (leftEyeBone && rightEyeBone) {
        const saccade = isReduced ? 0 : Math.sin(elapsedTime * 0.83) * 0.035 + Math.sin(elapsedTime * 2.17) * 0.014;
        const eyeYaw = THREE.MathUtils.clamp(headYaw * 0.45 + saccade, -0.22, 0.22);
        const eyePitch = THREE.MathUtils.clamp(headPitch * 0.4, -0.14, 0.14);
        leftEyeBone.rotation.y = eyeYaw;
        leftEyeBone.rotation.x = eyePitch;
        rightEyeBone.rotation.y = eyeYaw;
        rightEyeBone.rotation.x = eyePitch;
      }
      if (ponytailBone && !isReduced) {
        // Cascading secondary hair swing reacting softly to turning velocity, stride bob & breeze
        const swing = THREE.MathUtils.clamp(-turnVel * 0.14, -0.22, 0.22);
        const breeze = Math.sin(elapsedTime * 1.65) * 0.028;
        ponytailBone.rotation.z = ponytailRestRotZ + swing + breeze;
        if (ponytail2Bone) {
          ponytail2Bone.rotation.z =
            ponytail2RestRotZ + swing * 0.72 + Math.sin(elapsedTime * 1.65 - 0.6) * 0.04;
        }
        if (ponytail3Bone) {
          ponytail3Bone.rotation.z =
            ponytail3RestRotZ + swing * 0.55 + Math.sin(elapsedTime * 1.65 - 1.2) * 0.055;
        }
      }

      // Live dynamic foot-sole-to-ground alignment + dual per-foot contact AO shadows
      if (charModel && leftFootBone && rightFootBone && leftToeBone && rightToeBone) {
        charModel.updateMatrixWorld(true);
        const toeOff = TOE_SOLE_OFFSET * charScale;
        const heelOff = HEEL_SOLE_OFFSET * charScale;

        leftToeBone.getWorldPosition(_footTmpA);
        const ltSoleY = _footTmpA.y - toeOff;
        leftFootBone.getWorldPosition(_footTmpB);
        const lfSoleY = _footTmpB.y - heelOff;
        const lMidX = (_footTmpA.x + _footTmpB.x) * 0.5;
        const lMidZ = (_footTmpA.z + _footTmpB.z) * 0.5;
        const lFootMinY = Math.min(ltSoleY, lfSoleY);
        const lSurfY = sampleSurfaceY(lMidX, lMidZ);

        rightToeBone.getWorldPosition(_footTmpA);
        const rtSoleY = _footTmpA.y - toeOff;
        rightFootBone.getWorldPosition(_footTmpB);
        const rfSoleY = _footTmpB.y - heelOff;
        const rMidX = (_footTmpA.x + _footTmpB.x) * 0.5;
        const rMidZ = (_footTmpA.z + _footTmpB.z) * 0.5;
        const rFootMinY = Math.min(rtSoleY, rfSoleY);
        const rSurfY = sampleSurfaceY(rMidX, rMidZ);

        // Lowest planted sole always rests flush on the exact terrain/stone surface
        const soleErr = Math.max(lSurfY - lFootMinY, rSurfY - rFootMinY);
        let appliedCorr = 0;
        if (!footGroundedInit) {
          appliedCorr = THREE.MathUtils.clamp(charModel.position.y + soleErr, -0.35, 0.35) - charModel.position.y;
          charModel.position.y += appliedCorr;
          footGroundedInit = true;
        } else {
          const maxStep = Math.min(1, dt * 18);
          const corr = THREE.MathUtils.clamp(soleErr * maxStep, -0.06, 0.06);
          appliedCorr = THREE.MathUtils.clamp(charModel.position.y + corr, -0.35, 0.35) - charModel.position.y;
          charModel.position.y += appliedCorr;
        }

        // Update crisp per-foot AO shadows beneath each animated shoe sole
        const lClear = Math.max(0, lFootMinY + appliedCorr - lSurfY);
        const rClear = Math.max(0, rFootMinY + appliedCorr - rSurfY);
        leftFootShadow.position.set(lMidX, lSurfY + 0.015, lMidZ);
        leftFootShadow.rotation.z = bodyYaw;
        leftFootShadowMat.opacity = 0.58 * (1 - THREE.MathUtils.smoothstep(lClear, 0.0, 0.24));

        rightFootShadow.position.set(rMidX, rSurfY + 0.015, rMidZ);
        rightFootShadow.rotation.z = bodyYaw;
        rightFootShadowMat.opacity = 0.58 * (1 - THREE.MathUtils.smoothstep(rClear, 0.0, 0.24));

        if (hipsBone) {
          hipsBone.getWorldPosition(_hipsTmp);
          contactShadow.position.set(
            (_hipsTmp.x - charX) * 0.35,
            0.011,
            (_hipsTmp.z - charZ) * 0.35 + 0.02,
          );
        }
      }

      // Organic human eye blinking + soft welcoming micro-smile via ARKit morph targets
      if (!isReduced && blinkBindings.length > 0) {
        blinkTimer -= dt;
        if (blinkTimer <= 0 && !blinkActive) {
          blinkActive = true;
          blinkTimer = 0.11;
        } else if (blinkTimer <= 0 && blinkActive) {
          blinkActive = false;
          if (!doubleBlinkQueued && hash2(elapsedTime, 9.2) > 0.74) {
            doubleBlinkQueued = true;
            blinkTimer = 0.13;
          } else {
            doubleBlinkQueued = false;
            blinkTimer = 2.9 + hash2(elapsedTime, 4.7) * 3.3;
          }
        }
        blinkAmt = THREE.MathUtils.damp(blinkAmt, blinkActive ? 1 : 0, 22.0, dt);
        for (const b of blinkBindings) {
          if (b.mesh.morphTargetInfluences) b.mesh.morphTargetInfluences[b.index] = blinkAmt;
        }
      }
      const smileTarget = activeFocusWall ? 0.2 : 0.12;
      for (const s of smileBindings) {
        if (s.mesh.morphTargetInfluences) {
          s.mesh.morphTargetInfluences[s.index] = THREE.MathUtils.damp(
            s.mesh.morphTargetInfluences[s.index],
            smileTarget,
            3.2,
            dt,
          );
        }
      }
      const browTarget = activeFocusWall ? 0.14 : 0.04;
      for (const br of browBindings) {
        if (br.mesh.morphTargetInfluences) {
          br.mesh.morphTargetInfluences[br.index] = THREE.MathUtils.damp(
            br.mesh.morphTargetInfluences[br.index],
            browTarget,
            3.4,
            dt,
          );
        }
      }

      // Keep directional sun castShadow anchored physically away from SUN_DIR in world space
      const shDist = 0.64;
      const shX = charX - SUN_DIR.x * shDist;
      const shZ = charZ - SUN_DIR.z * shDist;
      const shSurfY = sampleSurfaceY(shX, shZ);
      castShadow.position.set(shX, shSurfY + 0.013, shZ);

      renderer.render(scene, camera);

      // Zero-re-render DOM screen-space projection for clickable buttons anchored onto each 3D card
      const btnMap = btnElsRef.current?.current;
      if (btnMap) {
        const vw = container?.clientWidth || window.innerWidth;
        const vh = container?.clientHeight || window.innerHeight;
        const showAny = p >= 0.18 && camZ < 24 && !selectedWall && !exploringWall;

        for (const rig of wallRigs) {
          const id = rig.placement.id;
          const el = btnMap[id];
          if (!el) continue;

          if (!showAny) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
            continue;
          }

          _projVec.set(0, 0.99, 0.16);
          rig.group.localToWorld(_projVec);

          _wallToCam.subVectors(camera.position, _projVec);
          const dist = _wallToCam.length();
          _wallToCam.normalize();
          const facing = _wallToCam.dot(rig.placement.normal);

          _projVec.project(camera);
          const sx = (_projVec.x * 0.5 + 0.5) * vw;
          const sy = (-_projVec.y * 0.5 + 0.5) * vh;

          const inFront = _projVec.z > -1 && _projVec.z < 1 && facing > 0.16 && dist < 21;
          const inBounds = sx > -60 && sx < vw + 60 && sy > -40 && sy < vh + 40;

          if (!inFront || !inBounds) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          } else {
            const isPrimary = activeFocusWall === id;
            const scale = THREE.MathUtils.clamp(9.4 / Math.max(4.8, dist), 0.72, 1.12);
            const alpha = isPrimary
              ? 1
              : THREE.MathUtils.clamp(
                  THREE.MathUtils.mapLinear(dist, 18.0, 8.5, 0.35, 0.85),
                  0.35,
                  0.85,
                );
            el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
            el.style.opacity = alpha.toFixed(2);
            el.style.pointerEvents = 'auto';
            el.style.zIndex = isPrimary ? '18' : '14';
          }
        }
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    if (isSoftwareGl) frameId = window.setTimeout(tick, 16);
    else frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      if (charMixer && charModel) {
        charMixer.stopAllAction();
        charMixer.uncacheRoot(charModel);
      }
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="h-full w-full"
      aria-label="Continuous 3D scroll journey from Earth in space through clouds into CONAN AI semicircle showcase"
    />
  );
});
