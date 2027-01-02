/**
 * CONAN MOTION 2.0 — Procedural 3D Science & Math Models (Three.js PBR)
 * Purpose-built educational 3D rigs for:
 *  - Chemistry: Animated 3D molecular structure (bonds forming/vibrating + orbital shells)
 *  - Physics: Orbital gravity well with force vectors & moving particles
 *  - Mathematics: 3D quadratic/wave surface with animated tracing point & crisp axes
 */

import * as THREE from 'three';

export interface StemAnchorPoint {
  label: string;
  sublabel: string;
  side: 'left' | 'right';
  color: string;
  localPos: THREE.Vector3;
}

export interface StemModel3DRig {
  group: THREE.Group;
  anchors: StemAnchorPoint[];
  update: (timeSec: number, sceneProgress: number) => void;
  getAnchorWorldPos: (idx: number, out: THREE.Vector3) => boolean;
  dispose: () => void;
}

function makeTracker() {
  const items: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    items.push(item);
    return item;
  };
  const dispose = () => {
    for (const i of items) {
      try {
        i.dispose();
      } catch {
        // ignore
      }
    }
  };
  return { track, dispose };
}

/**
 * 3D Chemistry: Central nucleus/oxygen + bonded atoms + animated electron cloud orbitals.
 */
export function createMolecule3DRig(): StemModel3DRig {
  const { track, dispose } = makeTracker();
  const group = new THREE.Group();

  const nucleusMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xef4444,
      roughness: 0.24,
      metalness: 0.12,
      clearcoat: 0.85,
      emissive: new THREE.Color(0x7f1d1d),
      emissiveIntensity: 0.25,
    }),
  );
  const protonMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      roughness: 0.2,
      metalness: 0.18,
      clearcoat: 0.9,
      emissive: new THREE.Color(0x0c4a6e),
      emissiveIntensity: 0.3,
    }),
  );
  const bondMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.3,
      metalness: 0.65,
    }),
  );
  const orbitMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.45,
    }),
  );
  const electronMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
    }),
  );

  // Core atom
  const core = new THREE.Mesh(track(new THREE.SphereGeometry(0.46, 32, 24)), nucleusMat);
  core.castShadow = true;
  group.add(core);

  // Bonded outer atoms (tetrahedral/bent H2O + resonance atoms)
  const bondedDefs = [
    new THREE.Vector3(-0.98, -0.58, 0.2),
    new THREE.Vector3(0.98, -0.58, -0.15),
    new THREE.Vector3(0.0, 1.05, 0.1),
  ];
  const bondedGroups: THREE.Group[] = [];
  const bondCylGeo = track(new THREE.CylinderGeometry(0.075, 0.075, 1, 16));
  const atomGeo = track(new THREE.SphereGeometry(0.28, 28, 22));
  const up = new THREE.Vector3(0, 1, 0);

  bondedDefs.forEach((vec, idx) => {
    const holder = new THREE.Group();
    const atom = new THREE.Mesh(atomGeo, idx === 2 ? nucleusMat : protonMat);
    atom.position.copy(vec);
    atom.castShadow = true;
    holder.add(atom);

    const bondLen = vec.length();
    const bond = new THREE.Mesh(bondCylGeo, bondMat);
    bond.position.copy(vec).multiplyScalar(0.5);
    bond.scale.set(1, bondLen, 1);
    bond.quaternion.setFromUnitVectors(up, vec.clone().normalize());
    holder.add(bond);

    group.add(holder);
    bondedGroups.push(holder);
  });

  // 3 tilted orbital rings with moving electrons
  const orbitGeo = track(new THREE.TorusGeometry(1.48, 0.018, 10, 64));
  const elecGeo = track(new THREE.SphereGeometry(0.075, 14, 12));
  const electrons: Array<{ mesh: THREE.Mesh; ringIdx: number }> = [];
  const ringGroups: THREE.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const rg = new THREE.Group();
    rg.rotation.set(i * 0.9 + 0.35, i * 1.15, i * 0.45);
    const ring = new THREE.Mesh(orbitGeo, orbitMat);
    rg.add(ring);
    const eMesh = new THREE.Mesh(elecGeo, electronMat);
    rg.add(eMesh);
    group.add(rg);
    ringGroups.push(rg);
    electrons.push({ mesh: eMesh, ringIdx: i });
  }

  const anchors: StemAnchorPoint[] = [
    { label: 'Core Atom', sublabel: 'Protons + Neutrons', side: 'left', color: '#f87171', localPos: new THREE.Vector3(-0.35, 0.28, 0.3) },
    { label: 'Covalent Bond', sublabel: 'Shared Electrons', side: 'left', color: '#cbd5e1', localPos: new THREE.Vector3(-0.55, -0.35, 0.15) },
    { label: 'Valence Shell', sublabel: 'Energy Orbital', side: 'right', color: '#7dd3fc', localPos: new THREE.Vector3(1.25, 0.45, 0.0) },
  ];

  const update = (timeSec: number, sceneProgress: number) => {
    const form = Math.min(1, 0.35 + sceneProgress * 1.1);
    bondedGroups.forEach((bg, idx) => {
      const vib = 1 + Math.sin(timeSec * 3.8 + idx * 1.7) * 0.045;
      bg.scale.setScalar(form * vib);
    });
    ringGroups.forEach((rg, idx) => {
      rg.rotation.z = idx * 0.45 + timeSec * (0.25 + idx * 0.08);
    });
    electrons.forEach(({ mesh, ringIdx }) => {
      const a = timeSec * (2.1 + ringIdx * 0.5) + ringIdx * 2.1;
      mesh.position.set(Math.cos(a) * 1.48, Math.sin(a) * 1.48, 0);
    });
    group.rotation.y = timeSec * 0.32;
  };

  const getAnchorWorldPos = (idx: number, out: THREE.Vector3) => {
    const a = anchors[idx];
    if (!a) return false;
    out.copy(a.localPos);
    group.localToWorld(out);
    return true;
  };

  return { group, anchors, update, getAnchorWorldPos, dispose };
}

/**
 * 3D Physics: Curved gravity well + central star + orbiting planets + force vectors.
 */
export function createPhysics3DRig(): StemModel3DRig {
  const { track, dispose } = makeTracker();
  const group = new THREE.Group();

  // Curved spacetime mesh
  const gridGeo = track(new THREE.PlaneGeometry(4.2, 4.2, 28, 28));
  gridGeo.rotateX(-Math.PI / 2);
  const pos = gridGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const d = Math.hypot(x, z);
    const well = -1.15 / (d * d * 0.65 + 0.72);
    pos.setY(i, well + 0.25);
  }
  gridGeo.computeVertexNormals();
  const gridMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      wireframe: true,
      roughness: 0.5,
      emissive: new THREE.Color(0x1e3a8a),
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.58,
    }),
  );
  const wellMesh = new THREE.Mesh(gridGeo, gridMat);
  wellMesh.position.y = -0.35;
  group.add(wellMesh);

  // Central massive star/body
  const starMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xfbbf24,
      emissive: new THREE.Color(0xf59e0b),
      emissiveIntensity: 0.85,
      roughness: 0.28,
      metalness: 0.05,
    }),
  );
  const star = new THREE.Mesh(track(new THREE.SphereGeometry(0.42, 28, 24)), starMat);
  star.position.y = 0.05;
  group.add(star);

  // Orbiting planet & moon
  const planetMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      roughness: 0.32,
      metalness: 0.1,
      clearcoat: 0.6,
    }),
  );
  const planet = new THREE.Mesh(track(new THREE.SphereGeometry(0.18, 24, 20)), planetMat);
  group.add(planet);

  // Orbit ring
  const orbitRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(1.35, 0.015, 8, 64)),
    track(new THREE.MeshBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.45 })),
  );
  orbitRing.rotation.x = Math.PI / 2;
  orbitRing.position.y = 0.02;
  group.add(orbitRing);

  // Gravity force vector arrow pointing from planet to star
  const arrow = new THREE.ArrowHelper(
    new THREE.Vector3(-1, 0, 0),
    new THREE.Vector3(1.35, 0.02, 0),
    0.72,
    0xf87171,
    0.18,
    0.11,
  );
  group.add(arrow);

  const anchors: StemAnchorPoint[] = [
    { label: 'Gravity Well', sublabel: 'Curved Spacetime', side: 'left', color: '#60a5fa', localPos: new THREE.Vector3(-1.3, -0.35, 0.4) },
    { label: 'Force Vector', sublabel: 'F = Gm₁m₂ / r²', side: 'right', color: '#f87171', localPos: new THREE.Vector3(0.95, 0.25, 0) },
  ];

  const _dir = new THREE.Vector3();
  const update = (timeSec: number) => {
    const ang = timeSec * 1.1;
    const px = Math.cos(ang) * 1.35;
    const pz = Math.sin(ang) * 1.35;
    planet.position.set(px, 0.04, pz);
    _dir.set(-px, 0, -pz).normalize();
    arrow.position.set(px, 0.04, pz);
    arrow.setDirection(_dir);
    arrow.setLength(0.76, 0.19, 0.12);
    star.scale.setScalar(1 + Math.sin(timeSec * 3.0) * 0.035);
    group.rotation.y = timeSec * 0.15;
  };

  const getAnchorWorldPos = (idx: number, out: THREE.Vector3) => {
    const a = anchors[idx];
    if (!a) return false;
    out.copy(a.localPos);
    group.localToWorld(out);
    return true;
  };

  return { group, anchors, update, getAnchorWorldPos, dispose };
}

/**
 * 3D Mathematics: Animated 3D parabola/saddle surface with axes & moving gradient dot.
 */
export function createMathGraph3DRig(): StemModel3DRig {
  const { track, dispose } = makeTracker();
  const group = new THREE.Group();

  const surfGeo = track(new THREE.PlaneGeometry(3.2, 3.2, 26, 26));
  surfGeo.rotateX(-Math.PI / 2);
  const pos = surfGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = (x * x - z * z * 0.35) * 0.26 - 0.15;
    pos.setY(i, y);
  }
  surfGeo.computeVertexNormals();

  const surfMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: new THREE.Color(0x0c4a6e),
      emissiveIntensity: 0.35,
      roughness: 0.28,
      metalness: 0.18,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    }),
  );
  const surf = new THREE.Mesh(surfGeo, surfMat);
  group.add(surf);

  const wireMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      wireframe: true,
      transparent: true,
      opacity: 0.24,
    }),
  );
  group.add(new THREE.Mesh(surfGeo, wireMat));

  // Crisp axes
  const axisMat = track(new THREE.LineBasicMaterial({ color: 0xf8fafc }));
  const mkAxis = (a: THREE.Vector3, b: THREE.Vector3) => {
    const g = track(new THREE.BufferGeometry().setFromPoints([a, b]));
    return new THREE.Line(g, axisMat);
  };
  group.add(mkAxis(new THREE.Vector3(-1.9, -0.15, 0), new THREE.Vector3(1.9, -0.15, 0)));
  group.add(mkAxis(new THREE.Vector3(0, -1.0, 0), new THREE.Vector3(0, 1.35, 0)));
  group.add(mkAxis(new THREE.Vector3(0, -0.15, -1.9), new THREE.Vector3(0, -0.15, 1.9)));

  // Animated tracing point on the curve
  const tracer = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.11, 20, 16)),
    track(new THREE.MeshBasicMaterial({ color: 0xfde047 })),
  );
  group.add(tracer);

  const anchors: StemAnchorPoint[] = [
    { label: 'Parabolic Surface', sublabel: 'z = ax² − by²', side: 'left', color: '#38bdf8', localPos: new THREE.Vector3(-1.1, 0.35, 0.6) },
    { label: 'Vertex / Minimum', sublabel: 'Local Critical Point', side: 'right', color: '#fde047', localPos: new THREE.Vector3(0, -0.15, 0) },
  ];

  const update = (timeSec: number) => {
    const x = Math.sin(timeSec * 0.95) * 1.25;
    const z = Math.cos(timeSec * 0.65) * 0.85;
    const y = (x * x - z * z * 0.35) * 0.26 - 0.15;
    tracer.position.set(x, y + 0.08, z);
    group.rotation.y = Math.sin(timeSec * 0.35) * 0.45 + 0.55;
  };

  const getAnchorWorldPos = (idx: number, out: THREE.Vector3) => {
    const a = anchors[idx];
    if (!a) return false;
    out.copy(a.localPos);
    group.localToWorld(out);
    return true;
  };

  return { group, anchors, update, getAnchorWorldPos, dispose };
}
