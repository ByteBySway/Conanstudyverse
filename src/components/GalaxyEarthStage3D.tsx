import { memo, useEffect, useRef, useState } from 'react';
import type { MotionValue } from 'motion/react';
import * as THREE from 'three';
import { detectLowEndDevice } from '../lib/devicePerf';
import earthDayUrl from '../assets/textures/earth-day.webp';
import earthNightUrl from '../assets/textures/earth-night.webp';
import earthCloudsUrl from '../assets/textures/earth-clouds.webp';
import galaxySkyUrl from '../assets/textures/galaxy-sky.webp';

interface GalaxyEarthStage3DProps {
  scrollMotionValue?: MotionValue<number>;
  reducedMotion: boolean;
}

// Ultra-fast single-pass galaxy lighting sky dome (1 texture lookup per pixel — 60 FPS on mobile)
const GALAXY_SKY_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vDir;
  void main() {
    vUv = uv;
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GALAXY_SKY_FRAGMENT_SHADER = `
  uniform sampler2D uGalaxyMap;
  uniform vec2 uPointer;
  varying vec2 vUv;
  varying vec3 vDir;

  void main() {
    vec3 texCol = texture2D(uGalaxyMap, vUv).rgb;
    // Preserve full sapphire, indigo, and violet Milky Way depth (deep cosmic void)
    vec3 col = pow(texCol, vec3(1.18)) * vec3(0.76, 0.84, 1.18) * 0.72;

    // Subtle directional blue-violet nebula sheen tracking pointer parallax
    vec3 lightDir = normalize(vec3(-0.35 + uPointer.x * 0.16, 0.22 + uPointer.y * 0.12, -0.9));
    float glow = pow(max(dot(normalize(vDir), lightDir), 0.0), 3.0);
    col += vec3(0.11, 0.19, 0.52) * glow * 0.42;

    vec3 violetDir = normalize(vec3(0.45 - uPointer.x * 0.1, -0.18 + uPointer.y * 0.08, -0.85));
    float vGlow = pow(max(dot(normalize(vDir), violetDir), 0.0), 3.4);
    col += vec3(0.22, 0.11, 0.48) * vGlow * 0.34;

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Single-pass photorealistic Earth shader:
// Day satellite albedo + ocean specular glint + drifting clouds with soft shadow +
// twilight terminator scatter + Black Marble night city lights + inner Rayleigh rim.
const EARTH_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const EARTH_FRAGMENT_SHADER = `
  uniform sampler2D uDayMap;
  uniform sampler2D uNightMap;
  uniform sampler2D uCloudMap;
  uniform vec3 uSunDir;
  uniform vec3 uGalaxyRimDir;
  uniform vec3 uCursorLightDir;
  uniform float uCloudOffset;
  uniform float uTexturesReady;
  uniform float uDetailLevel;

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);
    vec3 G = normalize(uGalaxyRimDir);
    vec3 C = normalize(uCursorLightDir);

    vec3 dayTex = texture2D(uDayMap, vUv).rgb;
    vec3 nightTex = texture2D(uNightMap, vUv).rgb;

    // Drifting global satellite cloud layer (softly masks polar seam)
    vec2 cloudUv = vec2(fract(vUv.x + uCloudOffset), vUv.y);
    float poleFade = smoothstep(0.92, 0.72, vUv.y) * smoothstep(0.06, 0.20, vUv.y);
    float cloudSample = texture2D(uCloudMap, cloudUv).r;
    float cloudAlpha = smoothstep(0.14, 0.78, cloudSample) * poleFade * 0.82;

    // Soft cloud shadow & terrain micro-relief only on mid/high GPUs (cuts 3 texture taps/pixel on low-end)
    float cloudShadow = 0.0;
    float relief = 0.0;
    if (uDetailLevel > 0.5) {
      vec2 shadowUv = vec2(fract(cloudUv.x - 0.0045), clamp(cloudUv.y - 0.0025, 0.002, 0.998));
      float shadowSample = texture2D(uCloudMap, shadowUv).r;
      cloudShadow = smoothstep(0.22, 0.80, shadowSample) * poleFade * 0.34;

      float lumC = dot(dayTex, vec3(0.299, 0.587, 0.114));
      float lumE = dot(texture2D(uDayMap, vec2(fract(vUv.x + 0.0012), vUv.y)).rgb, vec3(0.299, 0.587, 0.114));
      float lumN = dot(texture2D(uDayMap, vec2(vUv.x, clamp(vUv.y + 0.0024, 0.001, 0.999))).rgb, vec3(0.299, 0.587, 0.114));
      relief = clamp((lumC - lumE) * 1.4 + (lumC - lumN) * 0.9, -0.14, 0.14);
    }

    // Accurate ocean mask from satellite color signature (deep sapphire/turquoise water vs land/ice)
    float isBlueWater = smoothstep(0.015, 0.095, dayTex.b - max(dayTex.r * 1.08, dayTex.g * 0.86));
    float notPolarSnow = 1.0 - smoothstep(0.55, 0.78, min(dayTex.r, min(dayTex.g, dayTex.b)));
    float oceanMask = clamp(isBlueWater * notPolarSnow, 0.0, 1.0);

    // Natural vivid Blue Marble albedo with rich sapphire oceans (zero gray desaturation)
    vec3 vividOcean = dayTex * vec3(0.84, 1.02, 1.28) + vec3(0.0, 0.025, 0.085);
    vec3 crispEarth = mix(dayTex, vividOcean, oceanMask * 0.85);

    // Solar diffuse + soft wrap illumination
    float ndotl = dot(N, L);
    float diffuse = smoothstep(-0.14, 0.85, ndotl);
    float landRelief = mix(1.0 + relief * 1.35, 1.0, oceanMask);
    vec3 litSurface = crispEarth * landRelief * (0.06 + 1.24 * diffuse);

    // Cast subtle cloud shadow onto sunlit land & sea
    litSurface *= 1.0 - cloudShadow * smoothstep(0.0, 0.35, ndotl);

    // Crisp Blinn-Phong solar & cosmic specular glint strictly on oceans
    vec3 H = normalize(L + V);
    float specSun = pow(max(dot(N, H), 0.0), 42.0) * oceanMask * smoothstep(0.0, 0.35, ndotl);
    vec3 Hc = normalize(C + V);
    float specGalaxy = pow(max(dot(N, Hc), 0.0), 28.0) * oceanMask * 0.26;
    litSurface += vec3(0.92, 0.97, 1.0) * specSun * 0.65;
    litSurface += vec3(0.42, 0.68, 1.0) * specGalaxy;

    // Subtle cosmic blue-violet scatter right along the day-night terminator
    float terminator = exp(-pow(ndotl + 0.02, 2.0) / 0.03);
    litSurface += vec3(0.24, 0.36, 0.78) * terminator * 0.22;

    // Composite sunlit white & deep-blue shadow clouds on top of surface
    vec3 cloudLitColor = mix(vec3(0.07, 0.11, 0.26), vec3(0.96, 0.98, 1.0), smoothstep(-0.18, 0.55, ndotl));
    cloudLitColor += vec3(0.28, 0.42, 0.82) * terminator * 0.18;
    vec3 surfaceWithClouds = mix(litSurface, cloudLitColor, cloudAlpha);

    // Black Marble warm gold city lights glowing on the dark hemisphere
    float nightMask = smoothstep(0.08, -0.24, ndotl);
    vec3 cityGlow = nightTex * vec3(1.18, 0.94, 0.64) * nightMask * (1.0 - cloudAlpha * 0.68) * 1.65;

    // Physical Fresnel atmospheric limb scattering (electric sky-blue daylight rim + indigo-violet back rim)
    float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
    float sunRim = smoothstep(-0.28, 0.72, ndotl);
    float galRim = smoothstep(-0.18, 0.85, dot(N, G));
    vec3 atmoRim =
      vec3(0.32, 0.68, 1.0) * fresnel * sunRim * 0.95 +
      vec3(0.44, 0.30, 0.96) * fresnel * galRim * 0.56;

    vec3 finalColor = surfaceWithClouds + cityGlow + atmoRim;

    // Deep sapphire globe fallback during the ~25ms texture decode frame
    vec3 fallbackEarth = mix(vec3(0.015, 0.03, 0.09), vec3(0.08, 0.26, 0.64), diffuse) + atmoRim;
    finalColor = mix(fallbackEarth, finalColor, uTexturesReady);

    gl_FragColor = vec4(finalColor, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Crisp outer Rayleigh atmospheric halo (BackSide additive glow)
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
  uniform vec3 uGalaxyRimDir;
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(vViewDir);
    float ndotv = clamp(dot(N, -V), 0.0, 1.0);
    float outerFade = smoothstep(0.0, 0.34, ndotv);
    float limbPeak = pow(1.0 - ndotv, 3.1);
    float rim = outerFade * limbPeak * 2.45;

    float sunFactor = smoothstep(-0.34, 0.78, dot(N, normalize(uSunDir)));
    float galFactor = smoothstep(-0.20, 0.85, dot(N, normalize(uGalaxyRimDir)));

    vec3 daySkyBlue = vec3(0.28, 0.66, 1.0);
    vec3 cosmicVioletRim = vec3(0.46, 0.28, 0.96);
    vec3 col = mix(cosmicVioletRim, daySkyBlue, sunFactor);

    float alpha = clamp(rim * (0.20 + 0.62 * sunFactor + 0.28 * galFactor), 0.0, 0.88);
    gl_FragColor = vec4(col, alpha);
  }
`;

// Lightweight twinkling foreground stars for 3D depth parallax
const STARFIELD_VERTEX_SHADER = `
  attribute float aSize;
  attribute float aPhase;
  uniform float uPixelRatio;
  uniform float uTime;
  uniform float uTwinkle;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = color;
    float tw = 0.76 + 0.24 * sin(uTime * (1.2 + fract(aPhase * 5.7) * 1.4) + aPhase * 6.28318);
    vAlpha = mix(1.0, tw, uTwinkle);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp((aSize * uPixelRatio * 200.0) / max(-mvPos.z, 1.0), 1.2, 12.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STARFIELD_FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r2 = dot(uv, uv) * 4.0;
    if (r2 > 1.0) discard;
    float core = exp(-r2 * 10.0);
    float halo = exp(-r2 * 2.8) * 0.42;
    gl_FragColor = vec4(mix(vColor, vec3(1.0), core * 0.6), clamp((core + halo) * vAlpha, 0.0, 1.0));
  }
`;

function computeResponsiveCameraZ(aspect: number, isMobile: boolean): { base: number; min: number } {
  // Keep Earth generously framed & never horizontally clipped on narrow portrait mobile screens
  if (aspect < 0.72) {
    return { base: 8.4, min: 6.2 };
  }
  if (aspect < 1.0 || isMobile) {
    return { base: 7.4, min: 5.3 };
  }
  return { base: 6.2, min: 4.1 };
}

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

    const isLowEnd = detectLowEndDevice();
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);
    const isMobileViewport =
      window.innerWidth < 768 || Boolean(window.matchMedia?.('(pointer: coarse)').matches);
    const maxDpr = isLowEnd
      ? 1.0
      : isMobileViewport
        ? Math.min(window.devicePixelRatio || 1, 1.25)
        : Math.min(window.devicePixelRatio || 1, 1.5);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x03050c);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 160);
    let camZRange = computeResponsiveCameraZ(width / height, isMobileViewport);
    camera.position.set(0, 0.08, camZRange.base);
    camera.lookAt(0, 0, 0);

    let renderer: THREE.WebGLRenderer;
    let isSoftwareGl = false;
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

    // Create the renderer directly (eliminates slow double-context probe stall on low-end GPUs)
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isLowEnd && !isMobileViewport,
        powerPreference: 'default',
        alpha: false,
        stencil: false,
        depth: true,
        preserveDrawingBuffer: false,
      });
      const gl = renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      const effectiveDpr = isSoftwareGl || isLowEnd ? 1 : maxDpr;
      renderer.setSize(width, height);
      renderer.setPixelRatio(effectiveDpr);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.touchAction = 'pan-y';
      renderer.domElement.style.opacity = '0';
      renderer.domElement.style.transition = 'opacity 320ms ease-out';
      container.appendChild(renderer.domElement);
    } catch {
      if (container.firstChild) {
        container.replaceChildren();
      }
      setWebglUnavailable(true);
      return;
    }

    // Load optimized static WebP satellite & galaxy textures asynchronously (zero main-thread freeze!)
    const maxAnisotropy = Math.min(
      renderer.capabilities.getMaxAnisotropy(),
      isLowEnd ? 2 : isMobileViewport ? 4 : 8,
    );
    const loader = new THREE.TextureLoader();

    const configurePlanetTexture = (
      tex: THREE.Texture,
      colorSpace: THREE.ColorSpace = THREE.SRGBColorSpace,
    ) => {
      tex.colorSpace = colorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.anisotropy = maxAnisotropy;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      return trackTex(tex);
    };

    let readyFadeTarget = 0;
    let readyFadeCurrent = 0;
    let isDisposed = false;

    const handleTextureError = () => {
      // Keep clean deep-blue globe fallback without throwing console errors
      if (!isDisposed) renderer.domElement.style.opacity = '1';
    };

    const dayTex = configurePlanetTexture(
      loader.load(
        earthDayUrl,
        () => {
          if (!isDisposed) {
            readyFadeTarget = 1;
            renderer.domElement.style.opacity = '1';
          }
        },
        undefined,
        handleTextureError,
      ),
      THREE.SRGBColorSpace,
    );
    const nightTex = configurePlanetTexture(
      loader.load(earthNightUrl, undefined, undefined, handleTextureError),
      THREE.SRGBColorSpace,
    );
    // Cloud opacity mask is linear data (not sRGB albedo)
    const cloudTex = configurePlanetTexture(
      loader.load(earthCloudsUrl, undefined, undefined, handleTextureError),
      THREE.NoColorSpace,
    );
    const galaxyTex = configurePlanetTexture(
      loader.load(galaxySkyUrl, undefined, undefined, handleTextureError),
      THREE.SRGBColorSpace,
    );

    // 1. High-Speed Photorealistic Milky Way Galaxy Sky Dome (1 texture sample/pixel)
    const skyUniforms = {
      uGalaxyMap: { value: galaxyTex },
      uPointer: { value: new THREE.Vector2(0, 0) },
    };
    const skyGeo = trackGeo(new THREE.SphereGeometry(64, 32, 24));
    const skyMat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: skyUniforms,
        vertexShader: GALAXY_SKY_VERTEX_SHADER,
        fragmentShader: GALAXY_SKY_FRAGMENT_SHADER,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    );
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    // Align the luminous Milky Way band diagonally behind Earth
    skyDome.rotation.set(0.14, 1.45, -0.18);
    scene.add(skyDome);

    // 2. Lightweight Twinkling Parallax Starfield (scaled cleanly for locked 60fps on every GPU)
    const starCount = isLowEnd ? 180 : isMobileViewport ? 320 : 560;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const starSizes = new Float32Array(starCount);
    const starPhases = new Float32Array(starCount);

    const palette = [
      new THREE.Color(0xffffff),
      new THREE.Color(0xc7d2fe),
      new THREE.Color(0x93c5fd),
      new THREE.Color(0xc4b5fd),
    ];

    for (let i = 0; i < starCount; i++) {
      const r = 14 + Math.random() * 34;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta) - 4;

      const c = palette[i % palette.length];
      const b = 0.55 + Math.random() * 0.45;
      starColors[i * 3] = c.r * b;
      starColors[i * 3 + 1] = c.g * b;
      starColors[i * 3 + 2] = c.b * b;
      starSizes[i] = Math.random() > 0.93 ? 1.4 + Math.random() * 0.9 : 0.45 + Math.random() * 0.7;
      starPhases[i] = Math.random();
    }

    const starGeo = trackGeo(new THREE.BufferGeometry());
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));

    const starUniforms = {
      uPixelRatio: { value: maxDpr },
      uTime: { value: 0 },
      uTwinkle: { value: reducedMotionRef.current ? 0 : 1 },
    };
    const starMat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: starUniforms,
        vertexShader: STARFIELD_VERTEX_SHADER,
        fragmentShader: STARFIELD_FRAGMENT_SHADER,
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const starPoints = new THREE.Points(starGeo, starMat);
    scene.add(starPoints);

    // 3. Central Photorealistic Earth System (Single-Pass Earth + Outer Atmosphere Corona)
    const earthSystemGroup = new THREE.Group();
    const baseTiltZ = THREE.MathUtils.degToRad(14.5);
    earthSystemGroup.rotation.z = baseTiltZ;
    scene.add(earthSystemGroup);

    const segsW = isLowEnd ? 32 : isMobileViewport ? 44 : 64;
    const segsH = isLowEnd ? 24 : isMobileViewport ? 32 : 48;
    const earthRadius = 1.56;

    const sunDir = new THREE.Vector3(5.6, 2.2, 4.0).normalize();
    const galaxyRimDir = new THREE.Vector3(-5.8, -1.5, -3.2).normalize();
    const cursorLightDir = new THREE.Vector3(0.0, 0.3, 1.0).normalize();

    const earthUniforms = {
      uDayMap: { value: dayTex },
      uNightMap: { value: nightTex },
      uCloudMap: { value: cloudTex },
      uSunDir: { value: sunDir.clone() },
      uGalaxyRimDir: { value: galaxyRimDir.clone() },
      uCursorLightDir: { value: cursorLightDir.clone() },
      uCloudOffset: { value: 0 },
      uTexturesReady: { value: 0 },
      uDetailLevel: { value: isLowEnd ? 0 : 1 },
    };

    const earthGeo = trackGeo(new THREE.SphereGeometry(earthRadius, segsW, segsH));
    const earthMat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: earthUniforms,
        vertexShader: EARTH_VERTEX_SHADER,
        fragmentShader: EARTH_FRAGMENT_SHADER,
      }),
    );
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    // Center India, Indian Ocean, Europe & Africa right into the sunlit spotlight + twilight terminator
    const initialEarthYaw = -2.48;
    earthMesh.rotation.y = initialEarthYaw;
    earthSystemGroup.add(earthMesh);

    const atmoGeo = trackGeo(new THREE.SphereGeometry(earthRadius * 1.145, segsW, segsH));
    const atmoMat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: {
          uSunDir: { value: sunDir.clone() },
          uGalaxyRimDir: { value: galaxyRimDir.clone() },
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

    // 4. Animation Lifecycle State & Cursor/Touch Tracking
    let animId = 0;
    let isContextLost = false;
    let isVisible = true;
    let isPageActive = document.visibilityState === 'visible';
    let lastTime = performance.now();
    let smoothedScroll = scrollRef.current;
    let ambientSpin = 0;
    let elapsedTime = 0;

    const pointerTarget = { x: 0, y: 0 };
    const pointerCurrent = { x: 0, y: 0 };
    const pointerLag = { x: 0, y: 0 };
    const lookAtTarget = new THREE.Vector3();

    const updatePointerFromClient = (clientX: number, clientY: number) => {
      if (isDisposed || !isVisible) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      if (clientY < rect.top - 80 || clientY > rect.bottom + 80) {
        pointerTarget.x = 0;
        pointerTarget.y = 0;
        return;
      }

      const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
      pointerTarget.x = Math.max(-1, Math.min(1, nx));
      pointerTarget.y = Math.max(-1, Math.min(1, ny));
    };

    const handlePointerMove = (e: PointerEvent) => {
      updatePointerFromClient(e.clientX, e.clientY);
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        const t = e.touches[0];
        updatePointerFromClient(t.clientX, t.clientY);
      }
    };

    const resetPointer = () => {
      pointerTarget.x = 0;
      pointerTarget.y = 0;
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', resetPointer, { passive: true });
    window.addEventListener('blur', resetPointer);

    const renderFrame = (dt: number) => {
      smoothedScroll = THREE.MathUtils.damp(smoothedScroll, scrollRef.current, 6, dt);
      readyFadeCurrent = THREE.MathUtils.damp(readyFadeCurrent, readyFadeTarget, 8, dt);
      earthUniforms.uTexturesReady.value = readyFadeCurrent;

      const isReduced = reducedMotionRef.current;
      if (!isReduced) {
        ambientSpin += dt * 0.068;
        elapsedTime += dt;
      }

      const targetPx = isReduced ? 0 : pointerTarget.x;
      const targetPy = isReduced ? 0 : pointerTarget.y;
      pointerCurrent.x = THREE.MathUtils.damp(pointerCurrent.x, targetPx, 4.6, dt);
      pointerCurrent.y = THREE.MathUtils.damp(pointerCurrent.y, targetPy, 4.6, dt);
      pointerLag.x = THREE.MathUtils.damp(pointerLag.x, targetPx, 2.6, dt);
      pointerLag.y = THREE.MathUtils.damp(pointerLag.y, targetPy, 2.6, dt);

      // Update lightweight shader uniforms
      skyUniforms.uPointer.value.set(pointerLag.x, pointerLag.y);
      starUniforms.uTime.value = elapsedTime;
      starUniforms.uTwinkle.value = isReduced ? 0 : 1;

      earthUniforms.uCloudOffset.value = (elapsedTime * 0.0045 + smoothedScroll * 0.04) % 1;
      earthUniforms.uCursorLightDir.value
        .set(pointerCurrent.x * 2.2, pointerCurrent.y * 1.6 + 0.4, 2.4)
        .normalize();

      // Earth glides & tilts naturally with cursor/touch
      const ampX = isMobileViewport ? 0.22 : 0.44;
      const ampY = isMobileViewport ? 0.14 : 0.28;
      earthSystemGroup.position.x = pointerCurrent.x * ampX;
      earthSystemGroup.position.y = pointerCurrent.y * ampY;
      earthSystemGroup.rotation.y = pointerCurrent.x * 0.34;
      earthSystemGroup.rotation.x = -pointerCurrent.y * 0.22;
      earthSystemGroup.rotation.z = baseTiltZ - pointerCurrent.x * 0.065;

      // Smooth axial rotation + scroll storytelling
      earthMesh.rotation.y = initialEarthYaw + ambientSpin + smoothedScroll * 1.05;

      // Gentle galaxy dome & starfield parallax
      skyDome.rotation.y = 1.45 - pointerLag.x * 0.07 + elapsedTime * 0.0025;
      skyDome.rotation.x = 0.14 + pointerLag.y * 0.05;
      if (!isReduced) {
        starPoints.rotation.y = elapsedTime * 0.005 - pointerLag.x * 0.05;
        starPoints.rotation.x = pointerLag.y * 0.035;
      }

      // Responsive camera zoom on scroll + subtle counter-parallax
      const targetZ = THREE.MathUtils.lerp(camZRange.base, camZRange.min, smoothedScroll);
      const targetY = THREE.MathUtils.lerp(0.08, 0.0, smoothedScroll) - pointerCurrent.y * 0.18;
      const targetX = -pointerCurrent.x * 0.28;

      camera.position.x = THREE.MathUtils.damp(camera.position.x, targetX, 4.8, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, targetY, 4.8, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, targetZ, 5.2, dt);

      lookAtTarget.set(pointerCurrent.x * 0.14, pointerCurrent.y * 0.09, 0);
      camera.lookAt(lookAtTarget);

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
      if (isDisposed || isContextLost || !isVisible || !isPageActive) {
        animId = 0;
        return;
      }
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
      const aspect = w / h;
      const nowMobile = w < 768;
      const nextDpr = isSoftwareGl || isLowEnd
        ? 1
        : nowMobile
          ? Math.min(window.devicePixelRatio || 1, 1.25)
          : Math.min(window.devicePixelRatio || 1, 1.5);
      camZRange = computeResponsiveCameraZ(aspect, nowMobile);
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(nextDpr);
      starUniforms.uPixelRatio.value = nextDpr;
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
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('touchmove', handleTouchMove);
      document.documentElement.removeEventListener('pointerleave', resetPointer);
      window.removeEventListener('blur', resetPointer);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
      for (const tex of textures) tex.dispose();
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
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_24%_28%,rgba(99,102,241,0.18),transparent_52%),radial-gradient(ellipse_at_78%_70%,rgba(56,189,248,0.12),transparent_54%),radial-gradient(circle_at_50%_48%,rgba(139,92,246,0.12),transparent_62%)]" />
        <div className="relative h-56 w-56 rounded-full border border-indigo-300/25 bg-[radial-gradient(circle_at_34%_30%,#60a5fa_0%,#2563eb_30%,#0f1b4c_66%,#03050c_100%)] shadow-[0_0_80px_rgba(99,102,241,0.32)] sm:h-72 sm:w-72" />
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
