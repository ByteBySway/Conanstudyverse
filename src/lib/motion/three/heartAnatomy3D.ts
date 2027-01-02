/**
 * CONAN MOTION 2.0 — Procedural 3D Anatomical Human Heart (Three.js PBR)
 *
 * Sculpted composite multi-part anatomical model:
 *  - Left & Right Ventricles with muscular apex tilted left-anterior
 *  - Left & Right Atria with auricular appendages
 *  - Superior & Inferior Vena Cava (venous blue-slate)
 *  - Ascending Aorta, Aortic Arch, 3 arch branches & Descending Aorta (arterial crimson)
 *  - Pulmonary Trunk bifurcating into Left & Right Pulmonary Arteries
 *  - 4 Pulmonary Veins returning oxygenated blood to Left Atrium
 *  - Coronary arteries (LAD + LCX + RCA) wrapping across myocardial surface
 *  - Interior cross-section shell: 4 hollow chamber cavities, interventricular septum,
 *    and animated Tricuspid, Pulmonary, Mitral (Bicuspid), and Aortic valve leaflets
 *  - InstancedMesh biconcave red/blue blood cells flowing smoothly along exact anatomical
 *    CatmullRomCurve3 splines synced to a physiological "lub-dub" cardiac cycle
 *  - Procedural myocardial fiber CanvasTexture (albedo + bump) — zero external 404 assets
 *  - World-space callout anchors projected to 2D for motion-tracked typography labels
 */

import * as THREE from 'three';
import type { MotionFocusTarget } from '../../../types/conanMotion';

export interface HeartAnchorPoint {
  id: MotionFocusTarget;
  label: string;
  sublabel: string;
  side: 'left' | 'right';
  color: string;
  localPos: THREE.Vector3;
}

export interface HeartUpdateParams {
  timeSec: number;
  cutawayAmount: number; // 0 = intact exterior, 1 = full interior cross-section
  flowIntensity: number; // 0..1 blood cell brightness/speed
  highlightTarget?: MotionFocusTarget;
  heartRateBpm?: number;
}

export interface HeartAnatomyRig {
  group: THREE.Group;
  anchors: HeartAnchorPoint[];
  update: (params: HeartUpdateParams) => void;
  getAnchorWorldPos: (id: MotionFocusTarget, out: THREE.Vector3) => boolean;
  dispose: () => void;
}

// Reusable scratch objects (zero GC per frame)
const _pos = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _col = new THREE.Color();

/**
 * Generates seamless procedural myocardial muscle-fiber color & bump textures.
 */
function createMyocardiumTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Rich organic crimson-burgundy base
  cCtx.fillStyle = '#991b22';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Subtle helical myocardial striations
  for (let i = 0; i < 64; i++) {
    const yBase = (i / 64) * size;
    const tone = i % 3 === 0 ? 'rgba(136, 19, 36, 0.42)' : i % 3 === 1 ? 'rgba(185, 40, 52, 0.34)' : 'rgba(92, 12, 22, 0.32)';
    cCtx.strokeStyle = tone;
    cCtx.lineWidth = 2.6 + (i % 3);
    cCtx.beginPath();
    for (let x = 0; x <= size; x += 8) {
      const y = yBase + Math.sin((x / size) * Math.PI * 2 + i * 0.4) * 5;
      if (x === 0) cCtx.moveTo(x, y);
      else cCtx.lineTo(x, y);
    }
    cCtx.stroke();

    bCtx.strokeStyle = i % 2 === 0 ? 'rgba(215,215,215,0.45)' : 'rgba(60,60,60,0.45)';
    bCtx.lineWidth = 2.4;
    bCtx.beginPath();
    for (let x = 0; x <= size; x += 8) {
      const y = yBase + Math.sin((x / size) * Math.PI * 2 + i * 0.4) * 5;
      if (x === 0) bCtx.moveTo(x, y);
      else bCtx.lineTo(x, y);
    }
    bCtx.stroke();
  }

  // Fine capillary micro-veins
  cCtx.strokeStyle = 'rgba(220, 90, 95, 0.22)';
  cCtx.lineWidth = 1.2;
  for (let k = 0; k < 18; k++) {
    let px = ((k * 47) % size);
    let py = ((k * 73) % size);
    cCtx.beginPath();
    cCtx.moveTo(px, py);
    for (let s = 0; s < 7; s++) {
      px += Math.sin(k + s * 1.4) * 14;
      py += 18;
      cCtx.lineTo(px, py);
    }
    cCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);

  return { map, bumpMap };
}

/**
 * Generates subtle longitudinal sheen texture for blood vessels.
 */
function createVesselTexture(hexBase: string, hexStripe: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = hexBase;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = hexStripe;
  ctx.lineWidth = 3;
  for (let x = 0; x < 128; x += 12) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Sculpted anatomical ventricle/heart body geometry (deformed high-res sphere with apex).
 */
function buildSculptedVentricleGeo(
  rx: number,
  ry: number,
  rz: number,
  apexShiftX: number,
  flattenFront: boolean,
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 36, 28);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Taper smoothly toward bottom apex (y < 0)
    const taper = y < 0 ? Math.max(0.28, 1 + y * 0.62) : 1 + Math.sin(y * Math.PI * 0.5) * 0.06;
    x *= rx * taper;
    z *= rz * taper * (flattenFront && z > 0 ? 0.72 : 1);
    if (y < 0) {
      x += (-y) * (-y) * apexShiftX;
      z += (-y) * 0.08;
    }
    y *= ry;

    // Gentle organic myocardial ripple
    const bump = Math.sin(x * 4.2 + y * 3.1) * Math.cos(z * 4.0) * 0.025;
    pos.setXYZ(i, x + bump, y, z + bump * 0.6);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a biconcave red blood cell profile for InstancedMesh flow streams.
 */
function buildBloodCellGeo(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const segs = 12;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI;
    const r = Math.sin(a) * 0.062;
    // Indent center to form true erythrocyte biconcave disc
    const pinch = 1 - 0.52 * Math.sin(a) * Math.sin(a);
    const y = Math.cos(a) * 0.026 * (1.2 - 0.45 * pinch);
    pts.push(new THREE.Vector2(Math.max(0.002, r), y));
  }
  const geo = new THREE.LatheGeometry(pts, 14);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function createHeartAnatomy3D(): HeartAnatomyRig {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const { map: myoMap, bumpMap: myoBump } = createMyocardiumTextures();
  track(myoMap);
  track(myoBump);
  const venousTex = track(createVesselTexture('#25539e', 'rgba(96, 165, 250, 0.25)'));
  const arterialTex = track(createVesselTexture('#b81e2c', 'rgba(248, 113, 113, 0.28)'));

  // ---- PBR Materials (varied roughness & clearcoat for wet living tissue) ----
  const exteriorMuscleMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xd13842,
      map: myoMap,
      bumpMap: myoBump,
      bumpScale: 0.045,
      roughness: 0.34,
      metalness: 0.02,
      clearcoat: 0.58,
      clearcoatRoughness: 0.24,
      sheen: 0.25,
      sheenColor: new THREE.Color(0xff9aa2),
      transparent: true,
      opacity: 1,
      side: THREE.FrontSide,
    }),
  );

  const rightAtriumMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x3b6cb8,
      map: myoMap,
      bumpMap: myoBump,
      bumpScale: 0.03,
      roughness: 0.38,
      metalness: 0.02,
      clearcoat: 0.45,
      clearcoatRoughness: 0.3,
      transparent: true,
      opacity: 0.94,
    }),
  );

  const leftAtriumMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xc92c37,
      map: myoMap,
      bumpMap: myoBump,
      bumpScale: 0.03,
      roughness: 0.35,
      metalness: 0.02,
      clearcoat: 0.52,
      clearcoatRoughness: 0.26,
      transparent: true,
      opacity: 0.95,
    }),
  );

  const venousVesselMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x3a76d4,
      map: venousTex,
      roughness: 0.32,
      metalness: 0.04,
      clearcoat: 0.62,
      clearcoatRoughness: 0.22,
      emissive: new THREE.Color(0x0b254f),
      emissiveIntensity: 0.22,
    }),
  );

  const arterialVesselMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xdc2626,
      map: arterialTex,
      roughness: 0.3,
      metalness: 0.04,
      clearcoat: 0.65,
      clearcoatRoughness: 0.2,
      emissive: new THREE.Color(0x450a0a),
      emissiveIntensity: 0.24,
    }),
  );

  const coronaryMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xff5a66,
      roughness: 0.28,
      metalness: 0.05,
      emissive: new THREE.Color(0x6b0f1a),
      emissiveIntensity: 0.3,
    }),
  );

  const septumMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4b6b8,
      roughness: 0.52,
      metalness: 0.0,
      clearcoat: 0.2,
      emissive: new THREE.Color(0x3a1015),
      emissiveIntensity: 0.15,
    }),
  );

  const chamberRightMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x1e40af,
      roughness: 0.42,
      metalness: 0.04,
      emissive: new THREE.Color(0x1d4ed8),
      emissiveIntensity: 0.42,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    }),
  );

  const chamberLeftMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xb91c1c,
      roughness: 0.4,
      metalness: 0.04,
      emissive: new THREE.Color(0xef4444),
      emissiveIntensity: 0.42,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    }),
  );

  const valveMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xfff1dc,
      roughness: 0.26,
      metalness: 0.0,
      clearcoat: 0.4,
      side: THREE.DoubleSide,
      emissive: new THREE.Color(0xfde68a),
      emissiveIntensity: 0.18,
    }),
  );

  // Subtle anatomical highlight ring (moves to focused structure!)
  const focusRingGeo = track(new THREE.TorusGeometry(0.42, 0.022, 12, 48));
  const focusRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  const focusRing = new THREE.Mesh(focusRingGeo, focusRingMat);
  focusRing.renderOrder = 20;
  group.add(focusRing);

  // ---- 1. PRIMARY VENTRICULAR MASS (Anatomically viewer-left = Right Heart, viewer-right = Left Heart) ----
  const ventricleGroup = new THREE.Group();
  group.add(ventricleGroup);

  const lvGeo = track(buildSculptedVentricleGeo(0.76, 1.05, 0.68, 0.44, true));
  const lvMesh = new THREE.Mesh(lvGeo, exteriorMuscleMat);
  lvMesh.position.set(0.24, -0.34, -0.02);
  lvMesh.rotation.z = 0.2;
  lvMesh.castShadow = true;
  lvMesh.receiveShadow = true;
  ventricleGroup.add(lvMesh);

  const rvGeo = track(buildSculptedVentricleGeo(0.68, 0.88, 0.6, 0.22, true));
  const rvMesh = new THREE.Mesh(rvGeo, rightAtriumMat);
  rvMesh.position.set(-0.28, -0.26, 0.16);
  rvMesh.rotation.z = 0.16;
  rvMesh.castShadow = true;
  rvMesh.receiveShadow = true;
  ventricleGroup.add(rvMesh);

  // ---- 2. INTERIOR CUTAWAY CHAMBERS + SEPTUM + 4 VALVES ----
  const interiorGroup = new THREE.Group();
  group.add(interiorGroup);

  // Muscular Interventricular Septum
  const septumGeo = track(new THREE.CapsuleGeometry(0.085, 1.15, 8, 18));
  const septumMesh = new THREE.Mesh(septumGeo, septumMat);
  septumMesh.position.set(0.02, -0.26, 0.08);
  septumMesh.rotation.z = 0.19;
  septumMesh.scale.set(1, 1, 3.8);
  interiorGroup.add(septumMesh);

  // Glowing interior cavities (clearly revealed in cutaway mode!)
  const makeCavity = (r: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, mat: THREE.Material) => {
    const g = track(new THREE.SphereGeometry(r, 24, 20));
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.renderOrder = 4;
    interiorGroup.add(m);
    return m;
  };
  const raCavity = makeCavity(0.32, -0.52, 0.42, 0.06, 1.0, 0.92, 0.95, chamberRightMat);
  const rvCavity = makeCavity(0.34, -0.24, -0.34, 0.16, 0.88, 1.32, 0.88, chamberRightMat);
  const laCavity = makeCavity(0.3, 0.48, 0.46, -0.06, 1.02, 0.88, 0.92, chamberLeftMat);
  const lvCavity = makeCavity(0.36, 0.34, -0.4, 0.02, 0.86, 1.44, 0.88, chamberLeftMat);

  // 4 Animated Heart Valves (Tricuspid, Pulmonary, Mitral, Aortic)
  const valvePivots: Array<{ pivot: THREE.Group; phase: 'av' | 'sl'; side: number }> = [];
  const createValveRing = (pos: THREE.Vector3, rotX: number, rotZ: number, phase: 'av' | 'sl', radius: number) => {
    const holder = new THREE.Group();
    holder.position.copy(pos);
    holder.rotation.set(rotX, 0, rotZ);

    const ringGeo = track(new THREE.TorusGeometry(radius, 0.028, 10, 24));
    const ring = new THREE.Mesh(ringGeo, septumMat);
    ring.rotation.x = Math.PI / 2;
    holder.add(ring);

    const leafletGeo = track(new THREE.CircleGeometry(radius * 0.92, 16, 0, Math.PI));
    const numLeaflets = phase === 'sl' ? 3 : 2;
    for (let i = 0; i < numLeaflets; i++) {
      const lp = new THREE.Group();
      lp.rotation.y = (i / numLeaflets) * Math.PI * 2;
      const leaf = new THREE.Mesh(leafletGeo, valveMat);
      leaf.rotation.x = -Math.PI / 2;
      leaf.position.z = 0.0;
      lp.add(leaf);
      holder.add(lp);
      valvePivots.push({ pivot: lp, phase, side: i % 2 === 0 ? 1 : -1 });
    }
    interiorGroup.add(holder);
  };

  createValveRing(new THREE.Vector3(-0.4, 0.08, 0.14), 0.12, 0.18, 'av', 0.18); // Tricuspid
  createValveRing(new THREE.Vector3(0.4, 0.08, 0.02), 0.12, -0.15, 'av', 0.17); // Mitral / Bicuspid
  createValveRing(new THREE.Vector3(-0.14, 0.28, 0.26), -0.35, 0.12, 'sl', 0.14); // Pulmonary
  createValveRing(new THREE.Vector3(0.16, 0.34, 0.04), -0.18, -0.1, 'sl', 0.15); // Aortic

  // ---- 3. ATRIA (Right Atrium & Left Atrium) ----
  const atriaGroup = new THREE.Group();
  group.add(atriaGroup);

  const raGeo = track(new THREE.SphereGeometry(0.48, 28, 24));
  const raMesh = new THREE.Mesh(raGeo, rightAtriumMat);
  raMesh.position.set(-0.58, 0.44, 0.06);
  raMesh.scale.set(0.95, 0.96, 0.92);
  raMesh.castShadow = true;
  atriaGroup.add(raMesh);

  const laGeo = track(new THREE.SphereGeometry(0.44, 28, 24));
  const laMesh = new THREE.Mesh(laGeo, leftAtriumMat);
  laMesh.position.set(0.54, 0.48, -0.14);
  laMesh.scale.set(1.02, 0.88, 0.92);
  laMesh.castShadow = true;
  atriaGroup.add(laMesh);

  // ---- 4. GREAT VESSELS ----
  const makeTube = (pts: THREE.Vector3[], radius: number, mat: THREE.Material, segs = 40) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = track(new THREE.TubeGeometry(curve, segs, radius, 16, false));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return { curve, mesh };
  };

  // Superior Vena Cava (venous blue)
  const svc = makeTube(
    [
      new THREE.Vector3(-0.62, 1.52, -0.04),
      new THREE.Vector3(-0.6, 1.02, 0.02),
      new THREE.Vector3(-0.58, 0.56, 0.06),
    ],
    0.19,
    venousVesselMat,
  );

  // Inferior Vena Cava (rising from lower body)
  const ivc = makeTube(
    [
      new THREE.Vector3(-0.62, -1.25, -0.22),
      new THREE.Vector3(-0.6, -0.5, -0.18),
      new THREE.Vector3(-0.56, 0.28, -0.08),
    ],
    0.17,
    venousVesselMat,
  );

  // Pulmonary Trunk -> Left & Right Pulmonary Arteries (deoxygenated blue out to lungs!)
  const pulmTrunk = makeTube(
    [
      new THREE.Vector3(-0.18, 0.1, 0.34),
      new THREE.Vector3(-0.1, 0.58, 0.32),
      new THREE.Vector3(0.06, 0.92, 0.18),
      new THREE.Vector3(0.32, 0.96, 0.04),
    ],
    0.165,
    venousVesselMat,
  );
  // Right pulmonary artery branch (crossing behind aorta toward viewer-left)
  makeTube(
    [
      new THREE.Vector3(0.04, 0.9, 0.16),
      new THREE.Vector3(-0.42, 0.94, -0.06),
      new THREE.Vector3(-0.98, 0.92, -0.14),
    ],
    0.125,
    venousVesselMat,
  );
  // Left pulmonary artery branch (extending viewer-right)
  makeTube(
    [
      new THREE.Vector3(0.22, 0.95, 0.08),
      new THREE.Vector3(0.76, 0.96, -0.06),
      new THREE.Vector3(1.12, 0.9, -0.14),
    ],
    0.125,
    venousVesselMat,
  );

  // Ascending Aorta, Aortic Arch & Descending Aorta (oxygenated crimson!)
  const aorta = makeTube(
    [
      new THREE.Vector3(0.14, 0.2, 0.05),
      new THREE.Vector3(0.04, 0.78, 0.08),
      new THREE.Vector3(0.12, 1.32, -0.04),
      new THREE.Vector3(0.46, 1.44, -0.22),
      new THREE.Vector3(0.68, 1.12, -0.34),
      new THREE.Vector3(0.56, 0.32, -0.44),
      new THREE.Vector3(0.4, -1.28, -0.42),
    ],
    0.205,
    arterialVesselMat,
    56,
  );

  // 3 Superior Aortic Arch Branches (Brachiocephalic, L. Common Carotid, L. Subclavian)
  makeTube(
    [new THREE.Vector3(0.06, 1.28, -0.02), new THREE.Vector3(-0.08, 1.72, -0.02)],
    0.078,
    arterialVesselMat,
    16,
  );
  makeTube(
    [new THREE.Vector3(0.24, 1.4, -0.12), new THREE.Vector3(0.24, 1.82, -0.12)],
    0.066,
    arterialVesselMat,
    16,
  );
  makeTube(
    [new THREE.Vector3(0.42, 1.4, -0.22), new THREE.Vector3(0.5, 1.78, -0.24)],
    0.066,
    arterialVesselMat,
    16,
  );

  // 4 Pulmonary Veins (bright oxygenated red returning from lungs into Left Atrium!)
  makeTube(
    [new THREE.Vector3(1.16, 0.56, -0.2), new THREE.Vector3(0.64, 0.54, -0.16)],
    0.08,
    arterialVesselMat,
    18,
  );
  makeTube(
    [new THREE.Vector3(1.14, 0.38, -0.24), new THREE.Vector3(0.62, 0.42, -0.18)],
    0.078,
    arterialVesselMat,
    18,
  );
  makeTube(
    [new THREE.Vector3(-0.98, 0.54, -0.28), new THREE.Vector3(0.18, 0.52, -0.34), new THREE.Vector3(0.42, 0.5, -0.22)],
    0.072,
    arterialVesselMat,
    22,
  );

  // ---- 5. CORONARY ARTERIES (Anterior Surface Relief) ----
  const lad = makeTube(
    [
      new THREE.Vector3(0.06, 0.16, 0.56),
      new THREE.Vector3(0.02, -0.14, 0.66),
      new THREE.Vector3(0.12, -0.56, 0.54),
      new THREE.Vector3(0.26, -0.96, 0.32),
    ],
    0.032,
    coronaryMat,
    28,
  );
  makeTube(
    [
      new THREE.Vector3(0.02, -0.12, 0.66),
      new THREE.Vector3(0.32, -0.24, 0.62),
      new THREE.Vector3(0.56, -0.44, 0.46),
    ],
    0.022,
    coronaryMat,
    18,
  );
  makeTube(
    [
      new THREE.Vector3(-0.18, 0.14, 0.52),
      new THREE.Vector3(-0.46, -0.18, 0.48),
      new THREE.Vector3(-0.42, -0.62, 0.34),
    ],
    0.025,
    coronaryMat,
    18,
  );
  void svc;
  void ivc;
  void pulmTrunk;
  void aorta;
  void lad;

  // ---- 6. ANATOMICAL BLOOD CIRCULATION FLOW (InstancedMesh RBCs!) ----
  const deoxPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.62, 1.5, -0.04),
    new THREE.Vector3(-0.58, 0.9, 0.04),
    new THREE.Vector3(-0.54, 0.42, 0.12), // RA
    new THREE.Vector3(-0.38, 0.04, 0.18), // Tricuspid
    new THREE.Vector3(-0.24, -0.46, 0.22), // RV
    new THREE.Vector3(-0.15, 0.12, 0.36), // Pulmonary Valve
    new THREE.Vector3(-0.04, 0.68, 0.28),
    new THREE.Vector3(0.14, 0.94, 0.12), // Pulmonary Trunk
    new THREE.Vector3(0.95, 0.93, -0.1), // Lungs (Left branch)
  ]);

  const deoxPathRight = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.62, -1.18, -0.2), // IVC from body
    new THREE.Vector3(-0.56, -0.28, -0.12),
    new THREE.Vector3(-0.5, 0.38, 0.06), // RA
    new THREE.Vector3(-0.34, -0.06, 0.16), // Tricuspid
    new THREE.Vector3(-0.2, -0.4, 0.24), // RV
    new THREE.Vector3(-0.12, 0.32, 0.32),
    new THREE.Vector3(0.02, 0.88, 0.16),
    new THREE.Vector3(-0.92, 0.92, -0.12), // Lungs (Right branch)
  ]);

  const oxyPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.12, 0.52, -0.2), // Pulmonary Vein from lungs
    new THREE.Vector3(0.68, 0.5, -0.14),
    new THREE.Vector3(0.46, 0.46, -0.02), // LA
    new THREE.Vector3(0.38, 0.04, 0.06), // Mitral
    new THREE.Vector3(0.34, -0.52, 0.08), // LV
    new THREE.Vector3(0.18, 0.22, 0.1), // Aortic Valve
    new THREE.Vector3(0.06, 0.86, 0.06), // Ascending Aorta
    new THREE.Vector3(0.24, 1.38, -0.08), // Aortic Arch
    new THREE.Vector3(0.64, 1.12, -0.32),
    new THREE.Vector3(0.44, -1.15, -0.4), // Descending Aorta -> Body
  ]);

  const cellGeo = track(buildBloodCellGeo());
  const deoxCount = 44;
  const oxyCount = 36;
  const deoxMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x60a5fa,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    }),
  );
  const oxyMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    }),
  );

  const deoxInst = new THREE.InstancedMesh(cellGeo, deoxMat, deoxCount);
  deoxInst.renderOrder = 10;
  deoxInst.frustumCulled = false;
  group.add(deoxInst);

  const oxyInst = new THREE.InstancedMesh(cellGeo, oxyMat, oxyCount);
  oxyInst.renderOrder = 10;
  oxyInst.frustumCulled = false;
  group.add(oxyInst);

  // Subtle glowing stream guide tubes (always legible even in exterior cutaway)
  const makeFlowGuide = (curve: THREE.CatmullRomCurve3, color: number) => {
    const g = track(new THREE.TubeGeometry(curve, 64, 0.022, 8, false));
    const m = track(
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = 8;
    group.add(mesh);
    return m;
  };
  const deoxGuideMat = makeFlowGuide(deoxPath, 0x38bdf8);
  const oxyGuideMat = makeFlowGuide(oxyPath, 0xfb7185);

  // ---- 7. WORLD-SPACE CALLOUT ANCHORS (Motion-Tracked to Rotating 3D Heart!) ----
  const anchors: HeartAnchorPoint[] = [
    {
      id: 'vena_cava',
      label: 'Vena Cava',
      sublabel: 'CO₂ Blood In',
      side: 'left',
      color: '#38bdf8',
      localPos: new THREE.Vector3(-0.6, 1.18, 0.02),
    },
    {
      id: 'right_atrium',
      label: 'Right Atrium',
      sublabel: 'Receives Deox. Blood',
      side: 'left',
      color: '#60a5fa',
      localPos: new THREE.Vector3(-0.62, 0.44, 0.2),
    },
    {
      id: 'right_ventricle',
      label: 'Right Ventricle',
      sublabel: 'Pumps → Lungs',
      side: 'left',
      color: '#2563eb',
      localPos: new THREE.Vector3(-0.34, -0.4, 0.34),
    },
    {
      id: 'pulmonary',
      label: 'Pulmonary Artery',
      sublabel: 'To Lungs (O₂)',
      side: 'left',
      color: '#818cf8',
      localPos: new THREE.Vector3(-0.55, 0.94, 0.0),
    },
    {
      id: 'aorta',
      label: 'Aortic Arch',
      sublabel: 'O₂ Blood → Body',
      side: 'right',
      color: '#f87171',
      localPos: new THREE.Vector3(0.32, 1.4, -0.14),
    },
    {
      id: 'left_atrium',
      label: 'Left Atrium',
      sublabel: 'From Lungs (O₂)',
      side: 'right',
      color: '#fb7185',
      localPos: new THREE.Vector3(0.58, 0.48, -0.02),
    },
    {
      id: 'left_ventricle',
      label: 'Left Ventricle',
      sublabel: 'Thick Muscular Wall',
      side: 'right',
      color: '#ef4444',
      localPos: new THREE.Vector3(0.46, -0.42, 0.2),
    },
    {
      id: 'valves',
      label: 'Heart Valves',
      sublabel: 'Prevent Backflow',
      side: 'right',
      color: '#fbbf24',
      localPos: new THREE.Vector3(0.06, 0.14, 0.22),
    },
    {
      id: 'septum',
      label: 'Septum',
      sublabel: 'Separates O₂ & CO₂',
      side: 'right',
      color: '#f4b6b8',
      localPos: new THREE.Vector3(0.02, -0.48, 0.26),
    },
    {
      id: 'apex',
      label: 'Apex',
      sublabel: 'Tilted Left-Down',
      side: 'right',
      color: '#fda4af',
      localPos: new THREE.Vector3(0.44, -1.04, 0.12),
    },
  ];

  // Center the anatomical heart vertically around origin
  group.position.set(0, -0.05, 0);

  const update = ({
    timeSec,
    cutawayAmount,
    flowIntensity,
    highlightTarget = 'overview',
    heartRateBpm = 72,
  }: HeartUpdateParams) => {
    const beatHz = heartRateBpm / 60;
    const phase = (timeSec * beatHz) % 1;

    // Physiological cardiac cycle: Atrial kick (lub pre-wave) -> Ventricular systole ("lub") -> recoil ("dub")
    const atrialPulse = Math.exp(-Math.pow((phase - 0.12) / 0.065, 2));
    const ventSystole = Math.exp(-Math.pow((phase - 0.28) / 0.08, 2));
    const ventDub = Math.exp(-Math.pow((phase - 0.52) / 0.055, 2)) * 0.42;
    const vBeat = ventSystole + ventDub;

    // Atria contract first, then relax as ventricles squeeze
    const aScaleXZ = 1 - atrialPulse * 0.065 + ventSystole * 0.022;
    const aScaleY = 1 - atrialPulse * 0.04;
    atriaGroup.scale.set(aScaleXZ, aScaleY, aScaleXZ);

    // Ventricles contract briskly inward & upward ("lub-dub")
    const vScaleXZ = 1 - vBeat * 0.072;
    const vScaleY = 1 + vBeat * 0.028 - ventDub * 0.015;
    ventricleGroup.scale.set(vScaleXZ, vScaleY, vScaleXZ);

    // Animate cutaway transparency (exterior fades into crisp translucent glass shell!)
    const cw = Math.max(0, Math.min(1, cutawayAmount));
    exteriorMuscleMat.opacity = 1 - cw * 0.72;
    exteriorMuscleMat.depthWrite = cw < 0.25;
    rightAtriumMat.opacity = 0.94 - cw * 0.68;
    rightAtriumMat.depthWrite = cw < 0.25;
    leftAtriumMat.opacity = 0.95 - cw * 0.68;
    leftAtriumMat.depthWrite = cw < 0.25;

    chamberRightMat.opacity = cw * 0.72;
    chamberLeftMat.opacity = cw * 0.76;
    deoxGuideMat.opacity = cw * flowIntensity * 0.55;
    oxyGuideMat.opacity = cw * flowIntensity * 0.58;

    // Valve leaflets open/close in exact opposite phases (AV opens in diastole, SL opens in systole!)
    const avOpen = Math.max(0, 1 - ventSystole * 1.15);
    const slOpen = Math.min(1, ventSystole * 1.35);
    for (let i = 0; i < valvePivots.length; i++) {
      const v = valvePivots[i];
      const openAmt = v.phase === 'av' ? avOpen : slOpen;
      v.pivot.children[0].rotation.x = -Math.PI / 2 - (v.phase === 'av' ? 1 : -1) * openAmt * 0.72;
    }

    // Surge blood cell flow slightly faster during systole!
    const flowSpeed = 0.24 + flowIntensity * 0.22;
    const pulseBoost = 1 + vBeat * 0.26;
    const showFlow = flowIntensity > 0.05;
    deoxInst.visible = showFlow;
    oxyInst.visible = showFlow;
    if (showFlow) {
      deoxMat.opacity = Math.min(1, 0.35 + cw * 0.65) * Math.min(1, flowIntensity + 0.15);
      oxyMat.opacity = Math.min(1, 0.35 + cw * 0.65) * Math.min(1, flowIntensity + 0.15);

      for (let i = 0; i < deoxCount; i++) {
        const half = i < deoxCount / 2;
        const curve = half ? deoxPath : deoxPathRight;
        const u = ((timeSec * flowSpeed + i / (deoxCount / 2)) % 1 + 1) % 1;
        curve.getPointAt(u, _pos);
        curve.getTangentAt(u, _tan).normalize();
        _quat.setFromUnitVectors(_up, _tan);
        const sz = (0.85 + 0.28 * Math.sin(u * Math.PI)) * pulseBoost * (0.65 + 0.35 * cw);
        _scale.set(sz, sz, sz);
        _mat4.compose(_pos, _quat, _scale);
        deoxInst.setMatrixAt(i, _mat4);
        // Subtle blue-to-cyan pulse along pulmonary path
        _col.setHSL(0.56 + u * 0.04, 0.92, 0.64 + vBeat * 0.1);
        deoxInst.setColorAt(i, _col);
      }
      deoxInst.instanceMatrix.needsUpdate = true;
      if (deoxInst.instanceColor) deoxInst.instanceColor.needsUpdate = true;

      for (let i = 0; i < oxyCount; i++) {
        const u = ((timeSec * (flowSpeed * 1.06) + i / oxyCount) % 1 + 1) % 1;
        oxyPath.getPointAt(u, _pos);
        oxyPath.getTangentAt(u, _tan).normalize();
        _quat.setFromUnitVectors(_up, _tan);
        const sz = (0.88 + 0.3 * Math.sin(u * Math.PI)) * pulseBoost * (0.68 + 0.32 * cw);
        _scale.set(sz, sz, sz);
        _mat4.compose(_pos, _quat, _scale);
        oxyInst.setMatrixAt(i, _mat4);
        _col.setHSL(0.01 + u * 0.02, 0.95, 0.62 + vBeat * 0.14);
        oxyInst.setColorAt(i, _col);
      }
      oxyInst.instanceMatrix.needsUpdate = true;
      if (oxyInst.instanceColor) oxyInst.instanceColor.needsUpdate = true;
    }

    // Highlight ring smoothly pulses around focused anatomical target
    const targetAnchor =
      highlightTarget && highlightTarget !== 'overview'
        ? anchors.find((a) => a.id === highlightTarget)
        : null;
    if (targetAnchor) {
      focusRing.position.copy(targetAnchor.localPos);
      focusRing.lookAt(0, 0, 10);
      const rp = 1 + Math.sin(timeSec * 5.2) * 0.08;
      focusRing.scale.set(rp, rp, rp);
      focusRingMat.color.set(targetAnchor.color);
      focusRingMat.opacity = 0.72 + Math.sin(timeSec * 4.5) * 0.18;
    } else {
      focusRingMat.opacity = 0;
    }
  };

  const getAnchorWorldPos = (id: MotionFocusTarget, out: THREE.Vector3): boolean => {
    const a = anchors.find((x) => x.id === id);
    if (!a) return false;
    out.copy(a.localPos);
    group.localToWorld(out);
    return true;
  };

  const dispose = () => {
    for (const d of disposables) {
      try {
        d.dispose();
      } catch {
        // ignore
      }
    }
  };

  return { group, anchors, update, getAnchorWorldPos, dispose };
}
