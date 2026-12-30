import * as THREE from 'three';

export interface DerivedPbrMaps {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/**
 * Generates seamless Sobel tangent-space normalMap + luminance-derived roughnessMap
 * directly from an existing albedo image (100% texel-aligned, zero extra download).
 */
export function derivePbrMapsFromImage(
  img: HTMLImageElement,
  opts: {
    size?: number;
    strength?: number;
    roughMin?: number;
    roughMax?: number;
    invertRoughness?: boolean;
    repeatX?: number;
    repeatY?: number;
    anisotropy?: number;
  } = {},
): DerivedPbrMaps {
  const size = opts.size ?? 256;
  const strength = opts.strength ?? 2.4;
  const roughMin = opts.roughMin ?? 0.62;
  const roughMax = opts.roughMax ?? 0.96;
  const invertR = opts.invertRoughness ?? true;
  const repeatX = opts.repeatX ?? 1;
  const repeatY = opts.repeatY ?? 1;
  const anisotropy = opts.anisotropy ?? 4;

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = size;
  srcCanvas.height = size;
  const sctx = srcCanvas.getContext('2d');
  if (sctx) {
    sctx.drawImage(img, 0, 0, size, size);
  }
  const src = sctx ? sctx.getImageData(0, 0, size, size).data : new Uint8ClampedArray(size * size * 4);

  // Build luminance heightfield
  const height = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    const o = i * 4;
    height[i] = (src[o] * 0.299 + src[o + 1] * 0.587 + src[o + 2] * 0.114) / 255;
  }

  const normCanvas = document.createElement('canvas');
  normCanvas.width = size;
  normCanvas.height = size;
  const nctx = normCanvas.getContext('2d')!;
  const nImg = nctx.createImageData(size, size);
  const nd = nImg.data;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;
  const rImg = rctx.createImageData(size, size);
  const rd = rImg.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return height[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Seamless Sobel 3x3 gradient
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const o = (y * size + x) * 4;
      nd[o] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      nd[o + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      nd[o + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      nd[o + 3] = 255;

      const h = height[y * size + x];
      const rf = invertR ? 1 - h : h;
      const rv = Math.round(THREE.MathUtils.clamp(roughMin + (roughMax - roughMin) * rf, 0, 1) * 255);
      rd[o] = rv;
      rd[o + 1] = rv;
      rd[o + 2] = rv;
      rd[o + 3] = 255;
    }
  }

  nctx.putImageData(nImg, 0, 0);
  rctx.putImageData(rImg, 0, 0);

  const normalMap = new THREE.CanvasTexture(normCanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(repeatX, repeatY);
  normalMap.anisotropy = anisotropy;
  normalMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.anisotropy = anisotropy;
  roughnessMap.needsUpdate = true;

  return { normalMap, roughnessMap };
}

/**
 * Outdoor Dawn Rainforest sky-dome scene baked via PMREMGenerator.
 * Replaces indoor RoomEnvironment() so bronze frames, obsidian suit, hair & eyes
 * reflect realistic warm sunrise, cool sky zenith, and olive forest canopy bounce.
 */
export function buildDawnForestIblScene(sunDir: THREE.Vector3): {
  scene: THREE.Scene;
  dispose: () => void;
} {
  const iblScene = new THREE.Scene();
  const skyGeo = new THREE.SphereGeometry(20, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uSunDir: { value: sunDir.clone().normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 forestBounce = vec3(0.12, 0.17, 0.12);
        vec3 mistHorizon = vec3(0.68, 0.78, 0.86);
        vec3 skyZenith = vec3(0.22, 0.44, 0.74);

        vec3 col = mix(mistHorizon, skyZenith, smoothstep(0.0, 0.62, max(h, 0.0)));
        col = mix(forestBounce, col, smoothstep(-0.22, 0.08, h));

        float sunCos = max(dot(d, normalize(uSunDir)), 0.0);
        col += vec3(1.0, 0.80, 0.52) * pow(sunCos, 4.0) * 0.55;
        col += vec3(1.0, 0.94, 0.80) * pow(sunCos, 28.0) * 2.2;

        // Subtle dark canopy silhouette patches around mid-horizon for realistic metal break-up
        float canopyBand = exp(-pow((h - 0.04) / 0.14, 2.0));
        float leaves = 0.5 + 0.5 * sin(d.x * 11.0 + d.z * 9.0) * cos(d.z * 13.0);
        col *= mix(1.0, 0.68, canopyBand * leaves * (1.0 - pow(sunCos, 2.0)));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  iblScene.add(new THREE.Mesh(skyGeo, skyMat));

  // Overhead dappled sun disc bounce card for sharp natural eye catchlights
  const discGeo = new THREE.PlaneGeometry(6, 6);
  const discMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.9, 1.45), side: THREE.DoubleSide });
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.position.copy(sunDir).multiplyScalar(14);
  disc.lookAt(0, 0, 0);
  iblScene.add(disc);

  return {
    scene: iblScene,
    dispose: () => {
      skyGeo.dispose();
      skyMat.dispose();
      discGeo.dispose();
      discMat.dispose();
    },
  };
}

/** Soft warm bokeh dot texture for drifting forest pollen & sun motes */
export function createPollenSpriteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
    g.addColorStop(0, 'rgba(255, 244, 214, 0.95)');
    g.addColorStop(0.28, 'rgba(255, 224, 168, 0.52)');
    g.addColorStop(0.68, 'rgba(218, 226, 184, 0.12)');
    g.addColorStop(1, 'rgba(218, 226, 184, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Alpha-cutout multi-blade meadow grass / mossy tuft card for clearing seam blending */
export function createGrassTuftTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    const blades = 22;
    for (let i = 0; i < blades; i++) {
      const t = i / (blades - 1);
      const bx = 24 + t * 208 + Math.sin(i * 4.1) * 7;
      const h = 110 + ((i * 37) % 108);
      const lean = (t - 0.5) * 62 + Math.cos(i * 2.7) * 26;
      const w = 7 + (i % 4) * 2.2;
      const grad = ctx.createLinearGradient(bx, 256, bx + lean, 256 - h);
      const shade = 0.72 + ((i * 19) % 30) / 100;
      grad.addColorStop(0, `rgb(${Math.round(32 * shade)}, ${Math.round(48 * shade)}, ${Math.round(28 * shade)})`);
      grad.addColorStop(0.55, `rgb(${Math.round(68 * shade)}, ${Math.round(92 * shade)}, ${Math.round(46 * shade)})`);
      grad.addColorStop(1, `rgb(${Math.round(138 * shade)}, ${Math.round(156 * shade)}, ${Math.round(86 * shade)})`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(bx - w * 0.5, 256);
      ctx.quadraticCurveTo(bx + lean * 0.38 - w * 0.2, 256 - h * 0.55, bx + lean, 256 - h);
      ctx.quadraticCurveTo(bx + lean * 0.45 + w * 0.3, 256 - h * 0.52, bx + w * 0.5, 256);
      ctx.closePath();
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Composites the official CONAN AI logo inside a subtle luxury chest emblem badge */
export function createOfficialConanBadgeTexture(logoImg?: HTMLImageElement | null): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, c.width, c.height);

    // Official circular/rounded logo thumbnail on the left
    const lx = 12;
    const ly = 16;
    const ls = 64;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(lx, ly, ls, ls, 14);
    ctx.clip();
    if (logoImg) {
      ctx.drawImage(logoImg, lx, ly, ls, ls);
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(lx, ly, ls, ls);
      ctx.strokeStyle = 'rgba(220,235,255,0.9)';
      ctx.lineWidth = 4;
      ctx.strokeRect(lx + 12, ly + 12, ls - 24, ls - 24);
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(218, 232, 248, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(lx, ly, ls, ls, 14);
    ctx.stroke();

    // Clean luxury tracked wordmark
    ctx.fillStyle = 'rgba(236, 242, 252, 0.94)';
    ctx.font = '600 30px Inter, system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('CONAN AI', 90, 49);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
