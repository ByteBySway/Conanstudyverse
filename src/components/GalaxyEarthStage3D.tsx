import { memo, useEffect, useRef, useState } from 'react';
import type { MotionValue } from 'motion/react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { generateEarthTextures } from '../scene/earthTextures';

interface GalaxyEarthStage3DProps {
  scrollMotionValue?: MotionValue<number>;
  reducedMotion: boolean;
}

const ATMOSPHERE_VERTEX_SHADER = `
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const ATMOSPHERE_FRAGMENT_SHADER = `
  uniform vec3 uSunDir;
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;

  void main() {
    float ndotv = clamp(dot(vNormalWorld, -vViewDir), 0.0, 1.0);
    float outerFade = smoothstep(0.0, 0.28, ndotv);
    float limbPeak = pow(1.0 - ndotv, 2.6);
    float rim = outerFade * limbPeak * 2.1;
    float sunFactor = smoothstep(-0.38, 0.78, dot(vNormalWorld, normalize(uSunDir)));
    vec3 blueScatter = vec3(0.32, 0.62, 1.0);
    vec3 violetScatter = vec3(0.56, 0.45, 0.98);
    vec3 color = mix(violetScatter, blueScatter, sunFactor);
    float alpha = clamp(rim * (0.28 + 0.68 * sunFactor), 0.0, 0.9);
    gl_FragColor = vec4(color, alpha);
  }
`;

export const GalaxyEarthStage3D = memo(function GalaxyEarthStage3D({
  scrollMotionValue,
  reducedMotion,
}: GalaxyEarthStage3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef(scrollMotionValue ? scrollMotionValue.get() : 0);
  const reducedMotionRef = useRef(reducedMotion);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  reducedMotionRef.current = reducedMotion;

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
    const maxDpr = isSoftwareGl ? 1 : isMobileViewport ? 1.25 : Math.min(window.devicePixelRatio || 1, 2);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x03050c);
    scene.fog = new THREE.FogExp2(0x03050c, 0.028);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 140);
    camera.position.set(0, 0.14, isMobileViewport ? 7.6 : 6.75);
    camera.lookAt(0, 0, 0);

    let renderer: THREE.WebGLRenderer;
    let envTexture: THREE.Texture | null = null;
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

    let texSuite: ReturnType<typeof generateEarthTextures>;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(maxDpr);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.18;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      container.appendChild(renderer.domElement);

      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTexture;
      scene.environmentIntensity = 0.28;
      pmremGenerator.dispose();

      const maxAnisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), isMobileViewport ? 2 : 4);
      texSuite = generateEarthTextures(maxAnisotropy, isMobileViewport);
      trackTex(texSuite.albedoMap);
      trackTex(texSuite.roughnessMap);
      trackTex(texSuite.bumpMap);
      trackTex(texSuite.emissiveMap);
      trackTex(texSuite.cloudMap);
      trackTex(texSuite.starSpriteMap);
      trackTex(texSuite.nebulaSpriteMap);
    } catch {
      for (const tex of textures) tex.dispose();
      envTexture?.dispose();
      if (container.firstChild) {
        container.replaceChildren();
      }
      setWebglUnavailable(true);
      return;
    }

    // Cinematic Space Lighting
    const sunDirection = new THREE.Vector3(5.2, 2.4, 3.8);
    const sunLight = new THREE.DirectionalLight(0xf6f8ff, 3.0);
    sunLight.position.copy(sunDirection);
    scene.add(sunLight);

    const cosmicRimLight = new THREE.DirectionalLight(0x7c6bf2, 1.35);
    cosmicRimLight.position.set(-5.4, -1.8, -4.2);
    scene.add(cosmicRimLight);

    const blueFillLight = new THREE.DirectionalLight(0x3b82f6, 0.58);
    blueFillLight.position.set(-2.5, 4.2, 2.5);
    scene.add(blueFillLight);

    const ambientLight = new THREE.AmbientLight(0x162244, 0.42);
    scene.add(ambientLight);

    // Distant Nebula Glow Sprites
    const nebulaConfigs = [
      { pos: [-5.8, 2.6, -15], scale: 14, color: 0x3b6ce8, opacity: 0.24 },
      { pos: [6.4, -2.2, -17], scale: 16, color: 0x6f5ef7, opacity: 0.22 },
      { pos: [0.4, 1.2, -20], scale: 20, color: 0x1d3573, opacity: 0.3 },
    ];
    for (const cfg of nebulaConfigs) {
      const mat = trackMat(
        new THREE.SpriteMaterial({
          map: texSuite.nebulaSpriteMap,
          color: cfg.color,
          transparent: true,
          opacity: cfg.opacity,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      sprite.scale.set(cfg.scale, cfg.scale * 0.72, 1);
      scene.add(sprite);
    }

    // Multi-layered Galaxy Starfield
    const starCount = isMobileViewport ? 850 : 1650;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const starColorPalette = [
      new THREE.Color(0xf8faff),
      new THREE.Color(0xbcd3ff),
      new THREE.Color(0xc4b5fd),
      new THREE.Color(0x93c5fd),
    ];

    for (let i = 0; i < starCount; i++) {
      const r = 16 + Math.random() * 44;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta) - 6;

      const c = starColorPalette[i % starColorPalette.length];
      const brightness = 0.58 + Math.random() * 0.42;
      starColors[i * 3] = c.r * brightness;
      starColors[i * 3 + 1] = c.g * brightness;
      starColors[i * 3 + 2] = c.b * brightness;
    }

    const starGeo = trackGeo(new THREE.BufferGeometry());
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));

    const starMat = trackMat(
      new THREE.PointsMaterial({
        size: isMobileViewport ? 0.16 : 0.14,
        map: texSuite.starSpriteMap,
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const starPoints = new THREE.Points(starGeo, starMat);
    scene.add(starPoints);

    // Subtle Near Cosmic Dust Particles around Earth
    const dustCount = isMobileViewport ? 90 : 180;
    const dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      const r = 2.4 + Math.random() * 3.8;
      const theta = Math.random() * Math.PI * 2;
      const y = (Math.random() - 0.5) * 3.2;
      dustPositions[i * 3] = Math.cos(theta) * r;
      dustPositions[i * 3 + 1] = y;
      dustPositions[i * 3 + 2] = Math.sin(theta) * r;
    }
    const dustGeo = trackGeo(new THREE.BufferGeometry());
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = trackMat(
      new THREE.PointsMaterial({
        size: 0.055,
        map: texSuite.starSpriteMap,
        color: 0xa5b4fc,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);

    // Central Earth Group
    const earthSystemGroup = new THREE.Group();
    earthSystemGroup.rotation.z = THREE.MathUtils.degToRad(16);
    scene.add(earthSystemGroup);

    const sphereSegs = isMobileViewport ? 48 : 64;
    const earthRadius = 1.48;

    const earthGeo = trackGeo(new THREE.SphereGeometry(earthRadius, sphereSegs, sphereSegs));
    const earthMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: texSuite.albedoMap,
        roughnessMap: texSuite.roughnessMap,
        bumpMap: texSuite.bumpMap,
        bumpScale: 0.032,
        emissiveMap: texSuite.emissiveMap,
        emissive: new THREE.Color(0xc7d2fe),
        emissiveIntensity: 0.85,
        roughness: 0.9,
        metalness: 0.06,
      }),
    );
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    earthMesh.rotation.y = -1.25;
    earthSystemGroup.add(earthMesh);

    // Translucent Cloud Layer
    const cloudGeo = trackGeo(new THREE.SphereGeometry(earthRadius * 1.018, sphereSegs, sphereSegs));
    const cloudMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: texSuite.cloudMap,
        transparent: true,
        opacity: 0.72,
        roughness: 0.95,
        metalness: 0,
        depthWrite: false,
      }),
    );
    const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    earthSystemGroup.add(cloudMesh);

    // Fresnel Atmospheric Rim Glow
    const atmoGeo = trackGeo(new THREE.SphereGeometry(earthRadius * 1.135, sphereSegs, sphereSegs));
    const atmoMat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: {
          uSunDir: { value: sunDirection.clone().normalize() },
        },
        vertexShader: ATMOSPHERE_VERTEX_SHADER,
        fragmentShader: ATMOSPHERE_FRAGMENT_SHADER,
        side: THREE.BackSide,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const atmosphereMesh = new THREE.Mesh(atmoGeo, atmoMat);
    earthSystemGroup.add(atmosphereMesh);

    // Subtle Orbital Rings & Satellite Nodes
    const orbitGroup = new THREE.Group();
    earthSystemGroup.add(orbitGroup);

    const ring1Geo = trackGeo(new THREE.TorusGeometry(2.14, 0.0042, 8, 128));
    const ring1Mat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x93c5fd,
        transparent: true,
        opacity: 0.24,
      }),
    );
    const ring1 = new THREE.Mesh(ring1Geo, ring1Mat);
    ring1.rotation.x = Math.PI * 0.44;
    ring1.rotation.y = 0.22;
    orbitGroup.add(ring1);

    const ring2Geo = trackGeo(new THREE.TorusGeometry(2.44, 0.0032, 8, 128));
    const ring2Mat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xa78bfa,
        transparent: true,
        opacity: 0.16,
      }),
    );
    const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
    ring2.rotation.x = Math.PI * 0.56;
    ring2.rotation.y = -0.34;
    orbitGroup.add(ring2);

    const nodeGeo = trackGeo(new THREE.SphereGeometry(0.028, 12, 12));
    const nodeMat1 = trackMat(new THREE.MeshBasicMaterial({ color: 0xe0e7ff }));
    const nodeMat2 = trackMat(new THREE.MeshBasicMaterial({ color: 0x93c5fd }));

    const satellite1 = new THREE.Mesh(nodeGeo, nodeMat1);
    const satellite2 = new THREE.Mesh(nodeGeo, nodeMat2);
    ring1.add(satellite1);
    ring2.add(satellite2);

    // State & Lifecycle Control
    let animId = 0;
    let isDisposed = false;
    let isContextLost = false;
    let isVisible = true;
    let isPageActive = document.visibilityState === 'visible';
    let lastTime = performance.now();
    let smoothedScroll = scrollRef.current;
    let ambientSpin = 0;

    const baseCameraZ = isMobileViewport ? 7.6 : 6.75;
    const minCameraZ = isMobileViewport ? 5.15 : 4.3;

    const renderFrame = (dt: number) => {
      smoothedScroll = THREE.MathUtils.damp(smoothedScroll, scrollRef.current, 6, dt);
      const isReduced = reducedMotionRef.current;

      if (!isReduced) {
        ambientSpin += dt * 0.085;
      }

      // Smooth Earth rotation driven by gentle spin + scroll storytelling
      earthMesh.rotation.y = -1.25 + ambientSpin + smoothedScroll * 1.15;
      cloudMesh.rotation.y = -1.1 + ambientSpin * 1.28 + smoothedScroll * 1.32;

      // Subtle orbital ring and satellite motion
      if (!isReduced) {
        starPoints.rotation.y += dt * 0.008;
        dustPoints.rotation.y -= dt * 0.014;
      }
      const satAngle1 = ambientSpin * 2.8 + smoothedScroll * 2.2;
      satellite1.position.set(Math.cos(satAngle1) * 2.14, Math.sin(satAngle1) * 2.14, 0);

      const satAngle2 = -ambientSpin * 2.1 + 1.8 + smoothedScroll * 1.7;
      satellite2.position.set(Math.cos(satAngle2) * 2.44, Math.sin(satAngle2) * 2.44, 0);

      // Camera gradually approaches Earth as the user scrolls
      const targetZ = THREE.MathUtils.lerp(baseCameraZ, minCameraZ, smoothedScroll);
      const targetY = THREE.MathUtils.lerp(0.14, 0.02, smoothedScroll);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, targetZ, 5, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, targetY, 5, dt);
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);
    };

    const tick = (now: number) => {
      if (isDisposed || isContextLost || !isVisible || !isPageActive) {
        animId = 0;
        return;
      }
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      renderFrame(dt);

      if (isSoftwareGl) {
        animId = requestAnimationFrame(afterDraw);
      } else {
        animId = requestAnimationFrame(tick);
      }
    };

    const afterDraw = () => {
      animId = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (animId || isDisposed || isContextLost || !isVisible || !isPageActive) return;
      lastTime = performance.now();
      animId = requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      if (animId) {
        cancelAnimationFrame(animId);
        animId = 0;
      }
    };

    renderFrame(0.016);
    startLoop();

    const resizeObserver = new ResizeObserver((entries) => {
      if (isDisposed) return;
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(entry.contentRect.width, 1);
      const h = Math.max(entry.contentRect.height, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isVisible = Boolean(entries[0]?.isIntersecting);
        if (isVisible) startLoop();
        else stopLoop();
      },
      { threshold: 0.02 },
    );
    intersectionObserver.observe(container);

    const handleVisibilityChange = () => {
      isPageActive = document.visibilityState === 'visible';
      if (isPageActive) startLoop();
      else stopLoop();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      isContextLost = true;
      stopLoop();
    };
    const handleContextRestored = () => {
      isContextLost = false;
      startLoop();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    return () => {
      isDisposed = true;
      stopLoop();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
      for (const tex of textures) tex.dispose();
      envTexture?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglUnavailable) {
    return (
      <div
        aria-hidden="true"
        className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#03050c]"
      >
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(79,140,255,0.22),rgba(111,98,245,0.12)_35%,transparent_68%)]" />
        <div className="relative h-56 w-56 rounded-full border border-indigo-300/20 bg-[radial-gradient(circle_at_35%_32%,#3b82f6_0%,#0f295c_42%,#040814_82%)] shadow-[0_0_80px_rgba(79,140,255,0.35)] sm:h-72 sm:w-72">
          <div className="absolute -inset-8 rounded-full border border-blue-300/20" />
          <div className="absolute -inset-14 rotate-12 rounded-full border border-violet-300/15" />
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="h-full w-full select-none bg-[#03050c]"
    />
  );
});
