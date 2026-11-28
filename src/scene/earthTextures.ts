import * as THREE from 'three';

export interface EarthTextureSuite {
  albedoMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  cloudMap: THREE.CanvasTexture;
  starSpriteMap: THREE.CanvasTexture;
  nebulaSpriteMap: THREE.CanvasTexture;
}

function hash3(ix: number, iy: number, iz: number): number {
  let n = (ix * 374761393 + iy * 668265263 + iz * 2147483647) | 0;
  n = (n ^ (n >> 13)) * 1274126177;
  n = n ^ (n >> 16);
  return ((n >>> 0) % 10000) / 10000;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function noise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const fz = smooth(z - iz);

  const c000 = hash3(ix, iy, iz);
  const c100 = hash3(ix + 1, iy, iz);
  const c010 = hash3(ix, iy + 1, iz);
  const c110 = hash3(ix + 1, iy + 1, iz);
  const c001 = hash3(ix, iy, iz + 1);
  const c101 = hash3(ix + 1, iy, iz + 1);
  const c011 = hash3(ix, iy + 1, iz + 1);
  const c111 = hash3(ix + 1, iy + 1, iz + 1);

  const x00 = lerp(c000, c100, fx);
  const x10 = lerp(c010, c110, fx);
  const x01 = lerp(c001, c101, fx);
  const x11 = lerp(c011, c111, fx);

  return lerp(lerp(x00, x10, fy), lerp(x01, x11, fy), fz);
}

function fbm3(x: number, y: number, z: number, octaves: number): number {
  let sum = 0;
  let amp = 0.52;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3(x * freq, y * freq, z * freq);
    norm += amp;
    amp *= 0.5;
    freq *= 2.04;
  }
  return sum / norm;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function createRadialSpriteTexture(
  size: number,
  stops: Array<[number, string]>,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context unavailable');
  }
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function generateEarthTextures(
  maxAnisotropy: number,
  isMobile: boolean,
): EarthTextureSuite {
  const width = isMobile ? 256 : 384;
  const height = isMobile ? 128 : 192;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const albedoCtx = albedoCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = width;
  roughCanvas.height = height;
  const roughCtx = roughCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bumpCtx = bumpCanvas.getContext('2d');

  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = width;
  emissiveCanvas.height = height;
  const emissiveCtx = emissiveCanvas.getContext('2d');

  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = width;
  cloudCanvas.height = height;
  const cloudCtx = cloudCanvas.getContext('2d');

  if (!albedoCtx || !roughCtx || !bumpCtx || !emissiveCtx || !cloudCtx) {
    throw new Error('2D canvas context unavailable for Earth textures');
  }

  const albedoImg = albedoCtx.createImageData(width, height);
  const roughImg = roughCtx.createImageData(width, height);
  const bumpImg = bumpCtx.createImageData(width, height);
  const emissiveImg = emissiveCtx.createImageData(width, height);
  const cloudImg = cloudCtx.createImageData(width, height);

  const aData = albedoImg.data;
  const rData = roughImg.data;
  const bData = bumpImg.data;
  const eData = emissiveImg.data;
  const cData = cloudImg.data;

  const seaLevel = 0.515;

  for (let py = 0; py < height; py++) {
    const v = py / (height - 1);
    const phi = v * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    const absLat = Math.abs(cosPhi);

    for (let px = 0; px < width; px++) {
      const u = px / width;
      const theta = u * Math.PI * 2;
      const nx = sinPhi * Math.cos(theta);
      const ny = cosPhi;
      const nz = sinPhi * Math.sin(theta);

      // Domain warp for organic coastlines
      const warpX = fbm3(nx * 1.9 + 3.1, ny * 1.9 - 1.4, nz * 1.9 + 0.7, 2);
      const warpZ = fbm3(nx * 1.9 - 2.2, ny * 1.9 + 2.7, nz * 1.9 - 1.9, 2);
      const elevation = fbm3(
        (nx + (warpX - 0.5) * 0.42) * 2.15 + 4.3,
        (ny + (warpZ - 0.5) * 0.25) * 2.15 - 2.1,
        (nz + (warpZ - 0.5) * 0.42) * 2.15 + 1.8,
        4,
      );

      const detail = fbm3(nx * 8.5 + 11.2, ny * 8.5 - 6.4, nz * 8.5 + 3.5, 2);
      const idx = (py * width + px) * 4;

      // Polar ice threshold
      const iceFactor = Math.max(0, (absLat - 0.84 + (detail - 0.5) * 0.08) * 6.5);
      const isIce = iceFactor > 0.72;

      if (isIce) {
        const iceShade = 212 + detail * 32;
        aData[idx] = clampByte(iceShade * 0.94);
        aData[idx + 1] = clampByte(iceShade * 0.97);
        aData[idx + 2] = clampByte(iceShade);
        aData[idx + 3] = 255;

        rData[idx] = rData[idx + 1] = rData[idx + 2] = 175;
        rData[idx + 3] = 255;

        const hByte = clampByte(165 + detail * 40);
        bData[idx] = bData[idx + 1] = bData[idx + 2] = hByte;
        bData[idx + 3] = 255;

        eData[idx] = eData[idx + 1] = eData[idx + 2] = 0;
        eData[idx + 3] = 255;
      } else if (elevation < seaLevel) {
        // Ocean: deep midnight cobalt to luminous coastal shelf cyan-blue
        const depth = Math.min(1, (seaLevel - elevation) / 0.22);
        const shelf = 1 - depth;
        const oceanR = lerp(18, 6, depth) + shelf * 8;
        const oceanG = lerp(64, 21, depth) + shelf * 14;
        const oceanB = lerp(128, 56, depth) + shelf * 22;

        aData[idx] = clampByte(oceanR);
        aData[idx + 1] = clampByte(oceanG);
        aData[idx + 2] = clampByte(oceanB);
        aData[idx + 3] = 255;

        // Glossy ocean specular reflection
        const roughByte = clampByte(66 + detail * 20);
        rData[idx] = rData[idx + 1] = rData[idx + 2] = roughByte;
        rData[idx + 3] = 255;

        bData[idx] = bData[idx + 1] = bData[idx + 2] = 75;
        bData[idx + 3] = 255;

        eData[idx] = eData[idx + 1] = eData[idx + 2] = 0;
        eData[idx + 3] = 255;
      } else {
        // Landmasses: dark emerald-slate plains -> arid highlands -> alpine ridges
        const landAlt = Math.min(1, (elevation - seaLevel) / 0.25);
        const humidity = fbm3(nx * 3.4 - 5.1, ny * 3.4 + 1.9, nz * 3.4 + 8.2, 3);

        let lr = lerp(24, 58, humidity);
        let lg = lerp(48, 86, humidity);
        let lb = lerp(46, 62, humidity);

        if (landAlt > 0.45) {
          const ridge = (landAlt - 0.45) / 0.55;
          lr = lerp(lr, 108, ridge);
          lg = lerp(lg, 114, ridge);
          lb = lerp(lb, 122, ridge);
        }
        if (landAlt > 0.82) {
          const peak = (landAlt - 0.82) / 0.18;
          lr = lerp(lr, 215, peak);
          lg = lerp(lg, 224, peak);
          lb = lerp(lb, 240, peak);
        }

        const micro = (detail - 0.5) * 18;
        aData[idx] = clampByte(lr + micro);
        aData[idx + 1] = clampByte(lg + micro);
        aData[idx + 2] = clampByte(lb + micro);
        aData[idx + 3] = 255;

        const landRough = clampByte(205 + detail * 35);
        rData[idx] = rData[idx + 1] = rData[idx + 2] = landRough;
        rData[idx + 3] = 255;

        const landBump = clampByte(100 + landAlt * 135 + detail * 18);
        bData[idx] = bData[idx + 1] = bData[idx + 2] = landBump;
        bData[idx + 3] = 255;

        // Subtle coastal & lowland city-light corridors (visible on night hemisphere)
        const coastalBias = Math.max(0, 1 - landAlt * 2.3);
        const cluster = fbm3(nx * 18.0 + 2.4, ny * 18.0 - 4.8, nz * 18.0 + 7.1, 2);
        const spark = hash3((nx * 240) | 0, (ny * 240) | 0, (nz * 240) | 0);
        const cityStrength =
          absLat < 0.78 && coastalBias > 0.15 && cluster > 0.58 && spark > 0.72
            ? Math.min(1, (cluster - 0.58) * 4.5 * coastalBias)
            : 0;

        eData[idx] = clampByte(cityStrength * 235);
        eData[idx + 1] = clampByte(cityStrength * 208);
        eData[idx + 2] = clampByte(cityStrength * 255);
        eData[idx + 3] = 255;
      }

      // Swirling atmospheric cloud layer
      const swirl = fbm3(nx * 2.8 + ny * 0.9, ny * 2.4, nz * 2.8 - ny * 0.7, 4);
      const cloudFine = fbm3(nx * 6.5 - 3.3, ny * 5.2 + 2.1, nz * 6.5 + 4.4, 3);
      const cloudVal = swirl * 0.68 + cloudFine * 0.32;
      const cloudAlpha = cloudVal > 0.53 ? Math.min(215, ((cloudVal - 0.53) / 0.3) * 205) : 0;

      cData[idx] = 232;
      cData[idx + 1] = 240;
      cData[idx + 2] = 255;
      cData[idx + 3] = clampByte(cloudAlpha);
    }
  }

  albedoCtx.putImageData(albedoImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);
  emissiveCtx.putImageData(emissiveImg, 0, 0);
  cloudCtx.putImageData(cloudImg, 0, 0);

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.anisotropy = maxAnisotropy;
  albedoMap.wrapS = THREE.RepeatWrapping;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;

  const emissiveMap = new THREE.CanvasTexture(emissiveCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;

  const cloudMap = new THREE.CanvasTexture(cloudCanvas);
  cloudMap.colorSpace = THREE.SRGBColorSpace;
  cloudMap.anisotropy = maxAnisotropy;
  cloudMap.wrapS = THREE.RepeatWrapping;

  const starSpriteMap = createRadialSpriteTexture(64, [
    [0, 'rgba(255,255,255,1)'],
    [0.24, 'rgba(220,232,255,0.88)'],
    [0.55, 'rgba(130,155,255,0.22)'],
    [1, 'rgba(0,0,0,0)'],
  ]);

  const nebulaSpriteMap = createRadialSpriteTexture(256, [
    [0, 'rgba(130,115,255,0.42)'],
    [0.35, 'rgba(59,108,235,0.22)'],
    [0.7, 'rgba(16,32,88,0.08)'],
    [1, 'rgba(0,0,0,0)'],
  ]);

  return {
    albedoMap,
    roughnessMap,
    bumpMap,
    emissiveMap,
    cloudMap,
    starSpriteMap,
    nebulaSpriteMap,
  };
}
