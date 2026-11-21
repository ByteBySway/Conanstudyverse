import { memo, useEffect, useRef, useState } from 'react';
import type { MotionValue } from 'motion/react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { SubjectId } from '../types/studyverse';
import {
  BOOK_SPECS,
  createBackpackCrestTexture,
  createBallisticNylonTextures,
  createBookCoverTexture,
  createBookSpineTexture,
  createContactShadowTexture,
  createPebbledLeatherTextures,
  createQuiltedLiningTexture,
  type BookVisualSpec,
} from '../scene/backpackMaterials';

interface BackpackStage3DProps {
  scrollProgress?: number; // 0 = backpack closed, 1 = books fully emerged
  scrollMotionValue?: MotionValue<number>;
  activeSubject: SubjectId | null;
  onSelectSubject: (subjectId: SubjectId) => void;
  autoRotateEnabled: boolean;
}

const _pointer = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();

function createTaperedBagShape(
  bottomWidth: number,
  topWidth: number,
  height: number,
  radius: number,
): THREE.Shape {
  const shape = new THREE.Shape();
  const bw = bottomWidth / 2;
  const tw = topWidth / 2;
  const h = height / 2;

  shape.moveTo(-bw + radius, -h);
  shape.lineTo(bw - radius, -h);
  shape.quadraticCurveTo(bw, -h, bw, -h + radius);
  shape.lineTo(tw, h - radius * 1.4);
  shape.quadraticCurveTo(tw, h, tw - radius * 1.3, h);
  shape.lineTo(-tw + radius * 1.3, h);
  shape.quadraticCurveTo(-tw, h, -tw, h - radius * 1.4);
  shape.lineTo(-bw, -h + radius);
  shape.quadraticCurveTo(-bw, -h, -bw + radius, -h);
  return shape;
}

function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const x = -width / 2;
  const y = -height / 2;
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

interface BookAssembly {
  spec: BookVisualSpec;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  glowRing: THREE.Mesh;
  baseX: number;
  baseZ: number;
  tiltZ: number;
}

export const BackpackStage3D = memo(function BackpackStage3D({
  scrollProgress = 0,
  scrollMotionValue,
  activeSubject,
  onSelectSubject,
  autoRotateEnabled,
}: BackpackStage3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef(scrollMotionValue ? scrollMotionValue.get() : scrollProgress);
  const activeSubjectRef = useRef<SubjectId | null>(activeSubject);
  const autoRotateRef = useRef(autoRotateEnabled);
  const onSelectRef = useRef(onSelectSubject);

  const [hoveredBook, setHoveredBook] = useState<SubjectId | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const hoveredBookRef = useRef<SubjectId | null>(null);

  if (!scrollMotionValue) {
    scrollRef.current = scrollProgress;
  }
  activeSubjectRef.current = activeSubject;
  autoRotateRef.current = autoRotateEnabled;
  onSelectRef.current = onSelectSubject;

  useEffect(() => {
    if (!scrollMotionValue) return;
    scrollRef.current = Math.min(Math.max(scrollMotionValue.get(), 0), 1);
    return scrollMotionValue.on('change', (latest) => {
      scrollRef.current = Math.min(Math.max(latest, 0), 1);
    });
  }, [scrollMotionValue]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let isSoftwareGl = false;
    let hasWebgl = true;
    try {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
      if (!gl) {
        hasWebgl = false;
      } else {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      }
    } catch {
      hasWebgl = false;
    }

    if (!hasWebgl) {
      setWebglUnavailable(true);
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);
    const isMobileViewport =
      window.innerWidth < 768 || Boolean(window.matchMedia?.('(pointer: coarse)').matches);
    const maxDpr = isSoftwareGl ? 1 : isMobileViewport ? 1.25 : Math.min(window.devicePixelRatio, 2);

    // 1. Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05070d);
    scene.fog = new THREE.FogExp2(0x05070d, 0.034);

    // 2. Perspective Camera (framed large for left-side showcase while keeping books unclipped)
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 1.36, 6.55);
    camera.lookAt(0, 0.92, 0);

    // 3. WebGL Renderer
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(maxDpr);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.backgroundColor = '#05070d';
    renderer.domElement.style.marginRight = '0px';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const maxAnisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), isMobileViewport ? 2 : 4);

    // Studio Environment Map
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmremGenerator.dispose();

    // 4. Studio Three-Point + Ambient Lighting
    const ambientLight = new THREE.AmbientLight(0xdce6f2, 0.52);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xf6e6b8, 0x0a0d16, 0.72);
    hemiLight.position.set(0, 8, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff2d9, 2.35);
    keyLight.position.set(4.5, 6.8, 5.4);
    keyLight.castShadow = !isSoftwareGl;
    if (keyLight.castShadow) {
      const shadowSize = isMobileViewport ? 512 : 1024;
      keyLight.shadow.mapSize.width = shadowSize;
      keyLight.shadow.mapSize.height = shadowSize;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 20;
      const d = 4.2;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x90b9ff, 1.15);
    rimLight.position.set(-4.8, 4.2, -4.5);
    scene.add(rimLight);

    const frontFillLight = new THREE.DirectionalLight(0xffe9be, 0.55);
    frontFillLight.position.set(0, 1.8, 5.5);
    scene.add(frontFillLight);

    // Disposable tracking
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

    // PBR Procedural Texture Sets
    const nylonTex = createBallisticNylonTextures(maxAnisotropy);
    trackTex(nylonTex.map);
    trackTex(nylonTex.bumpMap);
    trackTex(nylonTex.roughnessMap);

    const leatherTex = createPebbledLeatherTextures(maxAnisotropy);
    trackTex(leatherTex.map);
    trackTex(leatherTex.bumpMap);
    trackTex(leatherTex.roughnessMap);

    const liningTex = trackTex(createQuiltedLiningTexture(maxAnisotropy));

    const nylonMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: nylonTex.map,
        bumpMap: nylonTex.bumpMap,
        bumpScale: 0.018,
        roughnessMap: nylonTex.roughnessMap,
        roughness: 0.86,
        metalness: 0.08,
      }),
    );

    const leatherMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: leatherTex.map,
        bumpMap: leatherTex.bumpMap,
        bumpScale: 0.022,
        roughnessMap: leatherTex.roughnessMap,
        roughness: 0.58,
        metalness: 0.16,
      }),
    );

    const liningMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: liningTex,
        roughness: 0.72,
        metalness: 0.12,
        side: THREE.DoubleSide,
      }),
    );

    const goldMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe5c158,
        roughness: 0.22,
        metalness: 0.94,
      }),
    );

    const darkMetalMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x262d3d,
        roughness: 0.32,
        metalness: 0.85,
      }),
    );

    // Grounded Obsidian Pedestal & Contact Shadow (centered cleanly in left-side 3D stage)
    const stageGroup = new THREE.Group();
    stageGroup.position.x = -0.04;
    scene.add(stageGroup);

    const contactTex = trackTex(createContactShadowTexture());
    const contactPlane = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(5.2, 5.2)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: contactTex,
          transparent: true,
          opacity: 0.65,
          depthWrite: false,
        }),
      ),
    );
    contactPlane.rotation.x = -Math.PI / 2;
    contactPlane.position.y = -0.98;
    stageGroup.add(contactPlane);

    const plinth = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.9, 2.08, 0.12, 56)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x090c14,
          roughness: 0.36,
          metalness: 0.45,
        }),
      ),
    );
    plinth.position.y = -0.92;
    plinth.receiveShadow = true;
    stageGroup.add(plinth);

    const plinthTrim = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.92, 0.022, 12, 72)),
      goldMat,
    );
    plinthTrim.rotation.x = Math.PI / 2;
    plinthTrim.position.y = -0.86;
    stageGroup.add(plinthTrim);

    // Master Turntable Group
    const centerpieceGroup = new THREE.Group();
    centerpieceGroup.position.y = -0.86;
    stageGroup.add(centerpieceGroup);

    // --- REALISTIC MULTI-PART 3D STUDY BACKPACK (18+ Components) ---
    const backpackGroup = new THREE.Group();
    centerpieceGroup.add(backpackGroup);

    // 1. Sculpted Tapered Rear Shell (cordura nylon)
    const rearShellShape = createTaperedBagShape(1.68, 1.44, 1.98, 0.26);
    const rearShellGeo = trackGeo(
      new THREE.ExtrudeGeometry(rearShellShape, {
        depth: 0.44,
        bevelEnabled: true,
        bevelThickness: 0.1,
        bevelSize: 0.08,
        bevelSegments: 4,
      }),
    );
    rearShellGeo.center();
    const rearShell = new THREE.Mesh(rearShellGeo, nylonMat);
    rearShell.position.set(0, 1.08, -0.2);
    rearShell.castShadow = true;
    rearShell.receiveShadow = true;
    backpackGroup.add(rearShell);

    // 2. Sculpted Front Main Gusset (lower 72% solid + open top cavity for books)
    const frontShellShape = createTaperedBagShape(1.64, 1.5, 1.48, 0.24);
    const frontShellGeo = trackGeo(
      new THREE.ExtrudeGeometry(frontShellShape, {
        depth: 0.36,
        bevelEnabled: true,
        bevelThickness: 0.09,
        bevelSize: 0.07,
        bevelSegments: 4,
      }),
    );
    frontShellGeo.center();
    const frontShell = new THREE.Mesh(frontShellGeo, nylonMat);
    frontShell.position.set(0, 0.84, 0.22);
    frontShell.castShadow = true;
    frontShell.receiveShadow = true;
    backpackGroup.add(frontShell);

    // 3. Champagne Quilted Interior Lining Cavity (visible when unzipped!)
    const cavityBoxGeo = trackGeo(new THREE.BoxGeometry(1.32, 0.85, 0.44));
    const cavityLining = new THREE.Mesh(cavityBoxGeo, liningMat);
    cavityLining.position.set(0, 1.56, 0.06);
    backpackGroup.add(cavityLining);

    // 4. Heavy Pebbled-Leather Bottom Boot
    const bootShape = createTaperedBagShape(1.72, 1.68, 0.42, 0.2);
    const bootGeo = trackGeo(
      new THREE.ExtrudeGeometry(bootShape, {
        depth: 0.86,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.06,
        bevelSegments: 4,
      }),
    );
    bootGeo.center();
    const bootMesh = new THREE.Mesh(bootGeo, leatherMat);
    bootMesh.position.set(0, 0.26, 0.02);
    bootMesh.castShadow = true;
    backpackGroup.add(bootMesh);

    // 5. Leather Piping Trim Seam along the front arch
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.76, 0.52, 0.42),
      new THREE.Vector3(-0.72, 1.65, 0.36),
      new THREE.Vector3(0, 1.98, 0.26),
      new THREE.Vector3(0.72, 1.65, 0.36),
      new THREE.Vector3(0.76, 0.52, 0.42),
    ]);
    const pipingGeo = trackGeo(new THREE.TubeGeometry(archCurve, 32, 0.032, 8, false));
    const pipingMesh = new THREE.Mesh(pipingGeo, leatherMat);
    backpackGroup.add(pipingMesh);

    // 6. Curved Gold Main Zipper Track Arch
    const zipperCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.68, 1.48, 0.38),
      new THREE.Vector3(-0.56, 1.88, 0.24),
      new THREE.Vector3(0, 2.04, 0.14),
      new THREE.Vector3(0.56, 1.88, 0.24),
      new THREE.Vector3(0.68, 1.48, 0.38),
    ]);
    const mainZipGeo = trackGeo(new THREE.TubeGeometry(zipperCurve, 36, 0.024, 8, false));
    const mainZipMesh = new THREE.Mesh(mainZipGeo, goldMat);
    backpackGroup.add(mainZipMesh);

    // Twin Animated Gold Zipper Sliders along the main arch
    const sliderGeo = trackGeo(new THREE.BoxGeometry(0.065, 0.12, 0.05));
    const sliderLeft = new THREE.Mesh(sliderGeo, goldMat);
    const sliderRight = new THREE.Mesh(sliderGeo, goldMat);
    backpackGroup.add(sliderLeft);
    backpackGroup.add(sliderRight);

    // 7. Hinged Upper Dome Flap (unzips and tilts back as books emerge!)
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 1.98, -0.18);
    backpackGroup.add(lidPivot);

    const lidShape = createRoundedRectShape(1.42, 0.56, 0.22);
    const lidGeo = trackGeo(
      new THREE.ExtrudeGeometry(lidShape, {
        depth: 0.22,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.06,
        bevelSegments: 4,
      }),
    );
    lidGeo.center();
    const lidMesh = new THREE.Mesh(lidGeo, leatherMat);
    lidMesh.rotation.x = Math.PI / 2;
    lidMesh.position.set(0, 0.02, 0.34);
    lidMesh.castShadow = true;
    lidPivot.add(lidMesh);

    // Interior lining under the lid
    const lidInnerMesh = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(1.2, 0.46)),
      liningMat,
    );
    lidInnerMesh.rotation.x = Math.PI / 2;
    lidInnerMesh.position.set(0, -0.1, 0.34);
    lidPivot.add(lidInnerMesh);

    // 8. Front Leather Organizer Pocket + Gold Zipper & STUDYVERSE Crest
    const pocketShape = createRoundedRectShape(1.22, 0.92, 0.18);
    const pocketGeo = trackGeo(
      new THREE.ExtrudeGeometry(pocketShape, {
        depth: 0.26,
        bevelEnabled: true,
        bevelThickness: 0.07,
        bevelSize: 0.06,
        bevelSegments: 4,
      }),
    );
    pocketGeo.center();
    const pocketMesh = new THREE.Mesh(pocketGeo, leatherMat);
    pocketMesh.position.set(0, 0.68, 0.52);
    pocketMesh.castShadow = true;
    backpackGroup.add(pocketMesh);

    // Front Pocket Horizontal Gold Zipper + Pulls
    const frontZipBar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.06, 0.032, 0.04)),
      goldMat,
    );
    frontZipBar.position.set(0, 1.08, 0.66);
    backpackGroup.add(frontZipBar);

    const pullGeo = trackGeo(new THREE.BoxGeometry(0.04, 0.11, 0.02));
    const frontPullL = new THREE.Mesh(pullGeo, goldMat);
    frontPullL.position.set(-0.22, 1.01, 0.69);
    frontPullL.rotation.z = 0.2;
    backpackGroup.add(frontPullL);

    const frontPullR = new THREE.Mesh(pullGeo, goldMat);
    frontPullR.position.set(0.22, 1.01, 0.69);
    frontPullR.rotation.z = -0.2;
    backpackGroup.add(frontPullR);

    // Dual Vertical Leather Strap Accents with Gold Buckles on Front Pocket
    [-0.38, 0.38].forEach((xPos) => {
      const strap = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.11, 0.68, 0.04)),
        nylonMat,
      );
      strap.position.set(xPos, 0.56, 0.68);
      backpackGroup.add(strap);

      const buckle = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.14, 0.1, 0.055)),
        goldMat,
      );
      buckle.position.set(xPos, 0.82, 0.69);
      backpackGroup.add(buckle);
    });

    // Embossed Studyverse Crest Plaque
    const crestTex = trackTex(createBackpackCrestTexture(maxAnisotropy));
    const crestMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.62, 0.28, 0.035)),
      trackMat(
        new THREE.MeshStandardMaterial({
          map: crestTex,
          roughness: 0.32,
          metalness: 0.68,
        }),
      ),
    );
    crestMesh.position.set(0, 0.62, 0.71);
    backpackGroup.add(crestMesh);

    // 9. Twin Side Bottle Pockets with Elastic Rim Collars
    [-0.86, 0.86].forEach((xSide, idx) => {
      const sideSign = idx === 0 ? -1 : 1;
      const sidePocket = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.24, 0.22, 0.72, 18, 1, false, 0, Math.PI)),
        nylonMat,
      );
      sidePocket.position.set(xSide, 0.62, -0.02);
      sidePocket.rotation.y = sideSign * (Math.PI / 2);
      sidePocket.castShadow = true;
      backpackGroup.add(sidePocket);

      const collar = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.24, 0.022, 10, 24, Math.PI)),
        leatherMat,
      );
      collar.position.set(xSide, 0.98, -0.02);
      collar.rotation.x = Math.PI / 2;
      collar.rotation.z = sideSign === -1 ? Math.PI / 2 : -Math.PI / 2;
      backpackGroup.add(collar);

      // Gold D-ring on upper side gusset
      const dRing = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.055, 0.012, 8, 18)),
        goldMat,
      );
      dRing.position.set(xSide * 0.96, 1.48, 0.02);
      dRing.rotation.y = Math.PI / 2;
      backpackGroup.add(dRing);
    });

    // Gold Luggage Tag Charm on right D-ring
    const tagMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.025, 0.22, 0.13)),
      leatherMat,
    );
    tagMesh.position.set(0.9, 1.32, 0.02);
    tagMesh.rotation.z = -0.14;
    backpackGroup.add(tagMesh);

    // 10. Contoured Top Leather Carry Handle
    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.34, 2.0, -0.22),
      new THREE.Vector3(-0.24, 2.34, -0.22),
      new THREE.Vector3(0.24, 2.34, -0.22),
      new THREE.Vector3(0.34, 2.0, -0.22),
    ]);
    const handleMesh = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(handleCurve, 24, 0.06, 12, false)),
      leatherMat,
    );
    handleMesh.castShadow = true;
    backpackGroup.add(handleMesh);

    // 11. Ergonomic Back Lumbar Pads & Padded Shoulder Straps + Adjuster Buckles
    [-0.38, 0.38].forEach((xOff) => {
      // Back comfort pad
      const backPad = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.46, 1.32, 0.1)),
        nylonMat,
      );
      backPad.position.set(xOff * 0.9, 1.02, -0.46);
      backpackGroup.add(backPad);

      // Padded upper shoulder strap
      const upperCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(xOff * 0.78, 1.92, -0.42),
        new THREE.Vector3(xOff * 1.18, 1.48, -0.74),
        new THREE.Vector3(xOff * 1.24, 0.95, -0.78),
      ]);
      const upperStrap = new THREE.Mesh(
        trackGeo(new THREE.TubeGeometry(upperCurve, 20, 0.095, 10, false)),
        leatherMat,
      );
      upperStrap.castShadow = true;
      backpackGroup.add(upperStrap);

      // Lower webbing strap
      const lowerCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(xOff * 1.24, 0.95, -0.78),
        new THREE.Vector3(xOff * 1.12, 0.56, -0.66),
        new THREE.Vector3(xOff * 0.94, 0.28, -0.44),
      ]);
      const lowerStrap = new THREE.Mesh(
        trackGeo(new THREE.TubeGeometry(lowerCurve, 16, 0.052, 8, false)),
        nylonMat,
      );
      backpackGroup.add(lowerStrap);

      // Gold Strap Adjuster Buckle
      const adjBuckle = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.14, 0.08, 0.06)),
        darkMetalMat,
      );
      adjBuckle.position.set(xOff * 1.24, 0.95, -0.78);
      backpackGroup.add(adjBuckle);
    });

    // --- 3 COLORED SUBJECT BOOKS (Maths Blue, Science Emerald, Social Science Amber/Gold) ---
    const booksContainer = new THREE.Group();
    centerpieceGroup.add(booksContainer);

    const pageMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf2ebdc,
        roughness: 0.86,
        metalness: 0.02,
      }),
    );

    const bookPlacements: Array<{ baseX: number; baseZ: number; tiltZ: number }> = [
      { baseX: -1.42, baseZ: 0.42, tiltZ: 0.09 }, // Mathematics (Blue)
      { baseX: 0.0, baseZ: 0.72, tiltZ: 0.0 }, // Science (Emerald)
      { baseX: 1.42, baseZ: 0.42, tiltZ: -0.09 }, // Social Science (Amber/Gold)
    ];

    const bookAssemblies: BookAssembly[] = BOOK_SPECS.map((spec, idx) => {
      const bookGroup = new THREE.Group();
      bookGroup.position.set(0, 1.12, 0.04);
      bookGroup.scale.setScalar(0.5);
      booksContainer.add(bookGroup);

      const coverTex = trackTex(createBookCoverTexture(spec, maxAnisotropy));
      const spineTex = trackTex(createBookSpineTexture(spec, maxAnisotropy));

      const coverFrontMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: coverTex,
          roughness: 0.38,
          metalness: 0.2,
        }),
      );
      const spineMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: spineTex,
          roughness: 0.42,
          metalness: 0.24,
        }),
      );

      // Front & Back Covers
      const coverGeo = trackGeo(new THREE.BoxGeometry(0.96, 1.36, 0.042));
      const frontCover = new THREE.Mesh(coverGeo, coverFrontMat);
      frontCover.position.z = 0.098;
      frontCover.castShadow = true;
      bookGroup.add(frontCover);

      const backCover = new THREE.Mesh(coverGeo, coverFrontMat);
      backCover.position.z = -0.098;
      backCover.rotation.y = Math.PI;
      backCover.castShadow = true;
      bookGroup.add(backCover);

      // Rounded Spine with subject title
      const spineGeo = trackGeo(
        new THREE.CylinderGeometry(0.118, 0.118, 1.36, 20, 1, false, Math.PI, Math.PI),
      );
      const spineMesh = new THREE.Mesh(spineGeo, spineMat);
      spineMesh.position.x = -0.475;
      spineMesh.castShadow = true;
      bookGroup.add(spineMesh);

      // Cream Page Block
      const pagesGeo = trackGeo(new THREE.BoxGeometry(0.9, 1.3, 0.16));
      const pagesMesh = new THREE.Mesh(pagesGeo, pageMat);
      pagesMesh.position.x = 0.01;
      bookGroup.add(pagesMesh);

      // Gold Spine Foil Bands
      [-0.46, 0.46].forEach((yPos) => {
        const band = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.08, 0.036, 0.24)),
          goldMat,
        );
        band.position.set(-0.475, yPos, 0);
        bookGroup.add(band);
      });

      // Hit Proxy for crisp raycasting
      const hitMesh = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.18, 1.54, 0.45)),
        trackMat(new THREE.MeshBasicMaterial({ visible: false })),
      );
      hitMesh.userData.subjectId = spec.id;
      bookGroup.add(hitMesh);

      // Glowing Floor Ring when hovered/selected
      const glowRing = new THREE.Mesh(
        trackGeo(new THREE.RingGeometry(0.58, 0.67, 42)),
        trackMat(
          new THREE.MeshBasicMaterial({
            color: spec.primaryHex,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0,
            depthWrite: false,
          }),
        ),
      );
      glowRing.rotation.x = -Math.PI / 2;
      glowRing.position.y = -0.82;
      bookGroup.add(glowRing);

      return {
        spec,
        group: bookGroup,
        hitMesh,
        glowRing,
        ...bookPlacements[idx],
      };
    });

    const hitMeshes = bookAssemblies.map((b) => b.hitMesh);

    const updatePointer = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    let targetMouseX = 0;
    let targetMouseY = 0;
    let smoothMouseX = 0;
    let smoothMouseY = 0;

    const handleGlobalPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const vw = Math.max(window.innerWidth, 1);
      const vh = Math.max(window.innerHeight, 1);
      targetMouseX = (e.clientX / vw) * 2 - 1;
      targetMouseY = -((e.clientY / vh) * 2 - 1);
    };
    window.addEventListener('pointermove', handleGlobalPointerMove, { passive: true });

    let lastMoveCheck = 0;
    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const now = performance.now();
      if (now - lastMoveCheck < 36) return;
      lastMoveCheck = now;

      updatePointer(e.clientX, e.clientY);
      _raycaster.setFromCamera(_pointer, camera);
      const intersects = _raycaster.intersectObjects(hitMeshes, false);

      if (intersects.length > 0) {
        const sid = intersects[0].object.userData.subjectId as SubjectId;
        if (hoveredBookRef.current !== sid) {
          hoveredBookRef.current = sid;
          setHoveredBook(sid);
        }
      } else if (hoveredBookRef.current !== null) {
        hoveredBookRef.current = null;
        setHoveredBook(null);
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      updatePointer(e.clientX, e.clientY);
      _raycaster.setFromCamera(_pointer, camera);
      const intersects = _raycaster.intersectObjects(hitMeshes, false);
      if (intersects.length > 0) {
        const sid = intersects[0].object.userData.subjectId as SubjectId;
        onSelectRef.current(sid);
      }
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove, { passive: true });
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    let resizeRafId = 0;
    const handleResize = () => {
      if (resizeRafId) return;
      resizeRafId = window.requestAnimationFrame(() => {
        resizeRafId = 0;
        if (!container) return;
        const w = Math.max(container.clientWidth, 320);
        const h = Math.max(container.clientHeight, 320);
        const mobileNow =
          window.innerWidth < 768 || Boolean(window.matchMedia?.('(pointer: coarse)').matches);
        const nextDpr = isSoftwareGl
          ? 1
          : mobileNow
            ? 1.25
            : Math.min(window.devicePixelRatio, 2);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        renderer.setPixelRatio(nextDpr);
      });
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Animation Loop with THREE.Clock & Scroll-Scrubbed Choreography
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let isInViewport = true;
    let isTabVisible = typeof document === 'undefined' || document.visibilityState === 'visible';
    let smoothScroll = scrollRef.current;
    const _zipPoint = new THREE.Vector3();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed || !isInViewport || !isTabVisible) {
        frameId = 0;
        return;
      }

      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();

      smoothScroll = THREE.MathUtils.damp(smoothScroll, scrollRef.current, 6.5, delta);
      smoothMouseX = THREE.MathUtils.damp(smoothMouseX, targetMouseX, 5.5, delta);
      smoothMouseY = THREE.MathUtils.damp(smoothMouseY, targetMouseY, 5.5, delta);

      // Animate backpack opening + books peeking right on homepage load, expanding further on scroll
      const introProgress = THREE.MathUtils.smoothstep(elapsed, 0.08, 1.35);
      const effectiveProgress = Math.max(smoothScroll, introProgress * 0.56);

      // Camera frames the large 3D bag & emerged books cleanly on the left side
      camera.position.x = THREE.MathUtils.damp(camera.position.x, smoothMouseX * 0.22, 5, delta);
      camera.position.y = THREE.MathUtils.damp(
        camera.position.y,
        1.34 + effectiveProgress * 0.36 + smoothMouseY * 0.14,
        6,
        delta,
      );
      camera.position.z = THREE.MathUtils.damp(
        camera.position.z,
        6.55 + effectiveProgress * 0.65,
        6,
        delta,
      );
      camera.lookAt(0, 0.88 + effectiveProgress * 0.3, 0);

      // Cursor-reactive showcase sway + gentle Y-axis motion on the centerpiece
      const targetStageRotY =
        (autoRotateRef.current ? Math.sin(elapsed * 0.52) * 0.18 : 0) + smoothMouseX * 0.28;
      const targetStageRotX = -smoothMouseY * 0.08;
      centerpieceGroup.rotation.y = THREE.MathUtils.damp(
        centerpieceGroup.rotation.y,
        targetStageRotY,
        5,
        delta,
      );
      centerpieceGroup.rotation.x = THREE.MathUtils.damp(
        centerpieceGroup.rotation.x,
        targetStageRotX,
        5,
        delta,
      );

      // Unzip dual sliders along the top curved zipper track
      const zipOpen = THREE.MathUtils.smoothstep(effectiveProgress, 0.02, 0.45);
      zipperCurve.getPointAt(0.5 - zipOpen * 0.44, _zipPoint);
      sliderLeft.position.copy(_zipPoint);
      zipperCurve.getPointAt(0.5 + zipOpen * 0.44, _zipPoint);
      sliderRight.position.copy(_zipPoint);

      // Open upper hinged lid backward
      const lidOpen = THREE.MathUtils.smoothstep(effectiveProgress, 0.08, 0.54);
      lidPivot.rotation.x = THREE.MathUtils.damp(lidPivot.rotation.x, -lidOpen * 1.95, 8, delta);

      // Slightly lower/recede backpack so emerged books own the foreground
      backpackGroup.position.y = THREE.MathUtils.damp(
        backpackGroup.position.y,
        -effectiveProgress * 0.22,
        6,
        delta,
      );
      backpackGroup.position.z = THREE.MathUtils.damp(
        backpackGroup.position.z,
        -effectiveProgress * 0.45,
        6,
        delta,
      );

      // Animate the 3 Colored Subject Books emerging & responding dynamically to cursor movement
      bookAssemblies.forEach((book, i) => {
        const staggerStart = i * 0.07;
        const emerge = THREE.MathUtils.smoothstep(effectiveProgress, 0.12 + staggerStart, 0.9);
        const isHovered = hoveredBookRef.current === book.spec.id;
        const isSelected = activeSubjectRef.current === book.spec.id;

        const cursorWaveX = smoothMouseX * (0.14 + i * 0.03);
        const cursorWaveY = smoothMouseY * (0.12 - Math.abs(i - 1) * 0.03);

        const targetX = book.baseX * emerge + cursorWaveX * emerge;
        const targetY =
          1.12 +
          emerge * 1.24 +
          cursorWaveY * emerge +
          (isHovered ? 0.24 : 0) +
          (isSelected ? 0.14 : 0) +
          Math.sin(elapsed * 1.85 + i * 1.25 - smoothMouseX * 1.4) * 0.05 * emerge;
        const targetZ = 0.04 + book.baseZ * emerge + (isSelected ? 0.28 : 0);
        const targetScale = 0.54 + emerge * 0.48 + (isHovered || isSelected ? 0.08 : 0);

        book.group.position.x = THREE.MathUtils.damp(book.group.position.x, targetX, 7.5, delta);
        book.group.position.y = THREE.MathUtils.damp(book.group.position.y, targetY, 7.5, delta);
        book.group.position.z = THREE.MathUtils.damp(book.group.position.z, targetZ, 7.5, delta);

        const nextScale = THREE.MathUtils.damp(book.group.scale.x, targetScale, 7.5, delta);
        book.group.scale.setScalar(nextScale);

        book.group.rotation.x = THREE.MathUtils.damp(
          book.group.rotation.x,
          -smoothMouseY * 0.12 * emerge,
          7,
          delta,
        );
        book.group.rotation.z = THREE.MathUtils.damp(
          book.group.rotation.z,
          (book.tiltZ * emerge + smoothMouseX * -0.05 * emerge) * (isHovered || isSelected ? 0.2 : 1),
          7,
          delta,
        );

        // Continuous Y-axis rotation on emerged books (pauses face-forward on hover)
        if (emerge > 0.2) {
          if (isHovered || isSelected || !autoRotateRef.current) {
            const normY = ((book.group.rotation.y % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
            const targetYRot = normY > Math.PI ? Math.PI * 2 : 0;
            book.group.rotation.y = THREE.MathUtils.damp(
              normY,
              targetYRot + smoothMouseX * 0.22,
              7.5,
              delta,
            );
          } else {
            book.group.rotation.y += delta * (0.45 + Math.abs(smoothMouseX) * 0.35);
          }
        } else {
          book.group.rotation.y = THREE.MathUtils.damp(book.group.rotation.y, 0, 7, delta);
        }

        const ringMat = book.glowRing.material as THREE.MeshBasicMaterial;
        const targetOpacity = (isHovered || isSelected) && emerge > 0.25 ? 0.78 : 0;
        ringMat.opacity = THREE.MathUtils.damp(ringMat.opacity, targetOpacity, 8, delta);
      });

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    const resumeRenderLoopIfActive = () => {
      if (disposed || !isInViewport || !isTabVisible || frameId !== 0) return;
      clock.getDelta(); // Discard elapsed pause delta so damp springs stay smooth
      tick();
    };

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isInViewport = entries.some((entry) => entry.isIntersecting);
        if (isInViewport) {
          resumeRenderLoopIfActive();
        }
      },
      { rootMargin: '120px' },
    );
    intersectionObserver.observe(container);

    const handleVisibilityChange = () => {
      isTabVisible = document.visibilityState === 'visible';
      if (isTabVisible) {
        resumeRenderLoopIfActive();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      cancelAnimationFrame(resizeRafId);
      clearTimeout(frameId);
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      resizeObserver.disconnect();
      window.removeEventListener('pointermove', handleGlobalPointerMove);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envTexture.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglUnavailable || contextLost) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center rounded-2xl border border-[#e5c158]/20 bg-[#0a0d16] p-8 text-center">
        <p className="font-display text-2xl text-[#e5c158]">CBSE Class 10 Study Pack</p>
        <p className="mt-2 max-w-md text-sm text-slate-400">
          Choose Mathematics, Science, or Social Science to open your chapter webpage.
        </p>
      </div>
    );
  }

  return (
    <div
      data-cursor={hoveredBook ? 'open-book' : undefined}
      className="absolute inset-0 select-none"
    >
      <div ref={mountRef} className="absolute inset-0" />
      {hoveredBook && (
        <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-lg border border-[#e5c158]/50 bg-[#0a0d16]/95 px-4 py-1.5 text-xs font-medium text-[#e5c158]">
          Click to open {BOOK_SPECS.find((b) => b.id === hoveredBook)?.title} chapters page
        </div>
      )}
    </div>
  );
});
