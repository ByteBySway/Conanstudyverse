/**
 * CONAN MOTION 2.0 — Shared Offscreen Three.js PBR Stage Compositor
 *
 * Renders true 3D anatomical/scientific models on a dedicated transparent WebGL canvas
 * and composites cleanly onto the main 2D motion-graphics canvas (both live preview AND
 * deterministic WebM video export!).
 *
 * Follows every Three.js studio rendering & stability rule:
 *  - Software WebGL detection via GPU renderer string (never UA)
 *  - Studio reflections via RoomEnvironment + PMREMGenerator
 *  - Balanced 3-point warm/cool/rim lighting rig
 *  - ACESFilmic tone mapping + SRGBColorSpace
 *  - Projects 3D anatomical anchor points directly into 2D canvas coordinates so leader
 *    lines and typography labels stay motion-tracked to the rotating 3D model!
 */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { MotionFocusTarget, MotionVisualMode } from '../../../types/conanMotion';
import { createHeartAnatomy3D, type HeartAnatomyRig } from './heartAnatomy3D';
import {
  createMathGraph3DRig,
  createMolecule3DRig,
  createPhysics3DRig,
  type StemModel3DRig,
} from './scienceModels3D';

export interface ProjectedAnchor {
  id: string;
  label: string;
  sublabel: string;
  side: 'left' | 'right';
  color: string;
  screenX: number; // in main canvas pixel coords
  screenY: number;
  visible: boolean;
}

export interface Stage3DRenderParams {
  visualMode: MotionVisualMode;
  timeSec: number;
  sceneProgress: number;
  targetCanvasWidth: number;
  targetCanvasHeight: number;
  centerX: number; // where on the 2D canvas the 3D subject is centered
  centerY: number;
  stageSize: number; // pixel diameter on 2D canvas
  cameraOrbitDeg?: number;
  cameraElevationDeg?: number;
  cutawayAmount?: number;
  showBloodFlow?: boolean;
  focusTarget?: MotionFocusTarget;
  heartRateBpm?: number;
}

export interface Stage3DRenderResult {
  canvas: HTMLCanvasElement;
  drawX: number;
  drawY: number;
  drawW: number;
  drawH: number;
  anchors: ProjectedAnchor[];
}

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function is3DVisualMode(mode?: MotionVisualMode): boolean {
  return Boolean(mode && mode.startsWith('3d_'));
}

const _proj = new THREE.Vector3();

class ConanStage3DEngine {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private heartRig: HeartAnatomyRig | null = null;
  private moleculeRig: StemModel3DRig | null = null;
  private physicsRig: StemModel3DRig | null = null;
  private mathRig: StemModel3DRig | null = null;
  private keyLight: THREE.DirectionalLight | null = null;
  private rimLight: THREE.DirectionalLight | null = null;
  private fillLight: THREE.HemisphereLight | null = null;
  private isSoftwareGl = false;
  private initFailed = false;
  private size = 640;

  private ensureInit(): boolean {
    if (this.initFailed) return false;
    if (this.renderer && this.scene && this.camera) return true;
    if (typeof document === 'undefined') return false;

    try {
      this.isSoftwareGl = detectSoftwareWebGL();
      const canvas = document.createElement('canvas');
      canvas.width = this.size;
      canvas.height = this.size;

      const renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
      renderer.setClearColor(0x000000, 0);
      renderer.setSize(this.size, this.size, false);
      renderer.setPixelRatio(1);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.18;
      renderer.shadowMap.enabled = !this.isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const scene = new THREE.Scene();

      // Mandatory procedural studio reflection map (RoomEnvironment)
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmrem.dispose();

      // Balanced 3-point warm/cool/rim studio lighting rig
      const key = new THREE.DirectionalLight(0xfff1e0, 2.35);
      key.position.set(3.5, 4.5, 4.2);
      key.castShadow = !this.isSoftwareGl;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.bias = -0.0005;
      key.shadow.normalBias = 0.02;
      scene.add(key);

      const fill = new THREE.HemisphereLight(0x93c5fd, 0x3b0d18, 0.85);
      scene.add(fill);

      const rim = new THREE.DirectionalLight(0x60a5fa, 1.35);
      rim.position.set(-3.8, 2.2, -3.5);
      scene.add(rim);

      const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);
      camera.position.set(0, 0.2, 5.2);

      // Instantiate reusable composite 3D models
      this.heartRig = createHeartAnatomy3D();
      this.heartRig.group.visible = false;
      scene.add(this.heartRig.group);

      this.moleculeRig = createMolecule3DRig();
      this.moleculeRig.group.visible = false;
      scene.add(this.moleculeRig.group);

      this.physicsRig = createPhysics3DRig();
      this.physicsRig.group.visible = false;
      scene.add(this.physicsRig.group);

      this.mathRig = createMathGraph3DRig();
      this.mathRig.group.visible = false;
      scene.add(this.mathRig.group);

      this.renderer = renderer;
      this.scene = scene;
      this.camera = camera;
      this.keyLight = key;
      this.rimLight = rim;
      this.fillLight = fill;
      return true;
    } catch {
      this.initFailed = true;
      return false;
    }
  }

  public render(params: Stage3DRenderParams): Stage3DRenderResult | null {
    if (!this.ensureInit()) return null;
    const {
      renderer,
      scene,
      camera,
      heartRig,
      moleculeRig,
      physicsRig,
      mathRig,
      rimLight,
      fillLight,
    } = this;
    if (!renderer || !scene || !camera || !heartRig || !moleculeRig || !physicsRig || !mathRig) {
      return null;
    }

    // Resize internal canvas cleanly for sharpness without overspending GPU on software GL
    const desired = this.isSoftwareGl
      ? 480
      : Math.max(480, Math.min(820, Math.round(params.stageSize * 1.35)));
    if (desired !== this.size) {
      this.size = desired;
      renderer.setSize(this.size, this.size, false);
    }

    const mode = params.visualMode;
    const isHeart = mode.startsWith('3d_heart');
    const isMol = mode === '3d_molecule';
    const isPhys = mode === '3d_physics';
    const isMath = mode === '3d_math_graph';

    heartRig.group.visible = isHeart;
    moleculeRig.group.visible = isMol;
    physicsRig.group.visible = isPhys;
    mathRig.group.visible = isMath;

    // Smooth camera orbit, elevation, and hero dolly
    const orbitBase = ((params.cameraOrbitDeg ?? 0) * Math.PI) / 180;
    const elevBase = ((params.cameraElevationDeg ?? 8) * Math.PI) / 180;
    const sway = Math.sin(params.timeSec * 0.42) * 0.14;
    const yaw = orbitBase + sway + (params.sceneProgress - 0.5) * 0.34;
    const pitch = elevBase + Math.cos(params.timeSec * 0.35) * 0.04;

    const baseDist = isHeart ? 5.15 : isMol ? 5.2 : 5.4;
    const focusZoom =
      isHeart && params.focusTarget && params.focusTarget !== 'overview' ? -0.62 : 0;
    const dist = baseDist + focusZoom - Math.sin(params.sceneProgress * Math.PI) * 0.25;

    let lookX = 0;
    let lookY = 0;
    let lookZ = 0;

    if (isHeart) {
      const autoCutaway =
        mode === '3d_heart_cutaway'
          ? 0.88
          : mode === '3d_heart_valves'
            ? 0.96
            : mode === '3d_heart_circulation'
              ? 0.72
              : 0.08;
      const cutaway = params.cutawayAmount ?? autoCutaway;
      const flowIntensity =
        params.showBloodFlow === false
          ? 0
          : mode === '3d_heart_circulation'
            ? 1.0
            : mode === '3d_heart_cutaway'
              ? 0.88
              : 0.65;

      // Subtle clinical warm-crimson key + cool venous rim contrast
      if (rimLight) rimLight.color.setHex(0x60a5fa);
      if (fillLight) fillLight.groundColor.setHex(0x3f0a17);

      heartRig.update({
        timeSec: params.timeSec,
        cutawayAmount: cutaway,
        flowIntensity,
        highlightTarget: params.focusTarget || 'overview',
        heartRateBpm: params.heartRateBpm || 72,
      });

      if (params.focusTarget && params.focusTarget !== 'overview') {
        if (heartRig.getAnchorWorldPos(params.focusTarget, _proj)) {
          lookX = _proj.x * 0.42;
          lookY = _proj.y * 0.42;
          lookZ = _proj.z * 0.42;
        }
      }
    } else if (isMol) {
      if (rimLight) rimLight.color.setHex(0x38bdf8);
      if (fillLight) fillLight.groundColor.setHex(0x0f172a);
      moleculeRig.update(params.timeSec, params.sceneProgress);
    } else if (isPhys) {
      if (rimLight) rimLight.color.setHex(0x818cf8);
      if (fillLight) fillLight.groundColor.setHex(0x0a1026);
      physicsRig.update(params.timeSec, params.sceneProgress);
    } else if (isMath) {
      if (rimLight) rimLight.color.setHex(0x2dd4bf);
      if (fillLight) fillLight.groundColor.setHex(0x0f172a);
      mathRig.update(params.timeSec, params.sceneProgress);
    }

    camera.position.set(
      lookX + Math.sin(yaw) * Math.cos(pitch) * dist,
      lookY + Math.sin(pitch) * dist,
      lookZ + Math.cos(yaw) * Math.cos(pitch) * dist,
    );
    camera.lookAt(lookX, lookY, lookZ);
    camera.updateMatrixWorld(true);
    scene.updateMatrixWorld(true);

    renderer.render(scene, camera);

    const drawW = params.stageSize;
    const drawH = params.stageSize;
    const drawX = params.centerX - drawW / 2;
    const drawY = params.centerY - drawH / 2;

    // Project real 3D anchors directly into 2D canvas space for motion-tracked leader lines!
    const anchors: ProjectedAnchor[] = [];
    const pushProjected = (
      id: string,
      label: string,
      sublabel: string,
      side: 'left' | 'right',
      color: string,
      worldVec: THREE.Vector3,
    ) => {
      worldVec.project(camera);
      const visible = worldVec.z >= -1 && worldVec.z <= 1;
      const sx = drawX + (worldVec.x * 0.5 + 0.5) * drawW;
      const sy = drawY + (-worldVec.y * 0.5 + 0.5) * drawH;
      anchors.push({ id, label, sublabel, side, color, screenX: sx, screenY: sy, visible });
    };

    if (isHeart) {
      for (const a of heartRig.anchors) {
        heartRig.getAnchorWorldPos(a.id, _proj);
        pushProjected(a.id, a.label, a.sublabel, a.side, a.color, _proj);
      }
    } else if (isMol) {
      moleculeRig.anchors.forEach((a, i) => {
        moleculeRig.getAnchorWorldPos(i, _proj);
        pushProjected(`mol_${i}`, a.label, a.sublabel, a.side, a.color, _proj);
      });
    } else if (isPhys) {
      physicsRig.anchors.forEach((a, i) => {
        physicsRig.getAnchorWorldPos(i, _proj);
        pushProjected(`phys_${i}`, a.label, a.sublabel, a.side, a.color, _proj);
      });
    } else if (isMath) {
      mathRig.anchors.forEach((a, i) => {
        mathRig.getAnchorWorldPos(i, _proj);
        pushProjected(`math_${i}`, a.label, a.sublabel, a.side, a.color, _proj);
      });
    }

    return {
      canvas: renderer.domElement,
      drawX,
      drawY,
      drawW,
      drawH,
      anchors,
    };
  }
}

let singletonEngine: ConanStage3DEngine | null = null;

export function getSharedStage3DEngine(): ConanStage3DEngine {
  if (!singletonEngine) {
    singletonEngine = new ConanStage3DEngine();
  }
  return singletonEngine;
}
