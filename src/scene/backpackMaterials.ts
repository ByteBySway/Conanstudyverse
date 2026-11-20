import * as THREE from 'three';
import type { SubjectId } from '../types/studyverse';

export interface BookVisualSpec {
  id: SubjectId;
  title: string;
  shortTitle: string;
  subtitle: string;
  primaryHex: string;
  spineHex: string;
  foilHex: string;
  emblemType: 'compass' | 'atom' | 'globe';
}

export const BOOK_SPECS: BookVisualSpec[] = [
  {
    id: 'maths',
    title: 'MATHEMATICS',
    shortTitle: 'MATHS',
    subtitle: 'CBSE · CLASS 10',
    primaryHex: '#1d4ed8',
    spineHex: '#14338f',
    foilHex: '#e5c158',
    emblemType: 'compass',
  },
  {
    id: 'science',
    title: 'SCIENCE',
    shortTitle: 'SCIENCE',
    subtitle: 'CBSE · CLASS 10',
    primaryHex: '#059669',
    spineHex: '#035e43',
    foilHex: '#e5c158',
    emblemType: 'atom',
  },
  {
    id: 'social-science',
    title: 'SOCIAL SCIENCE',
    shortTitle: 'SOCIAL SCI',
    subtitle: 'CBSE · CLASS 10',
    primaryHex: '#d4a634',
    spineHex: '#9c7212',
    foilHex: '#0a0d16',
    emblemType: 'globe',
  },
];

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/**
 * Procedural Cordura Ballistic Nylon weave (Albedo + Bump + Roughness)
 */
export function createBallisticNylonTextures(maxAnisotropy: number): PBRTextureSet {
  const size = 512;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  // Base dark obsidian charcoal fabric
  cCtx.fillStyle = '#141926';
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#6e6e6e';
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, size, size);

  // Basket-weave ballistic fibers
  const step = 8;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const even = ((x / step) + (y / step)) % 2 === 0;
      cCtx.fillStyle = even ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.16)';
      cCtx.fillRect(x + 1, y + 1, step - 2, step - 2);

      // Subtle thread highlights in bump & roughness
      bCtx.fillStyle = even ? '#a8a8a8' : '#4a4a4a';
      bCtx.fillRect(x + 1, y + 1, step - 2, step - 2);

      rCtx.fillStyle = even ? '#b5b5b5' : '#dedede';
      rCtx.fillRect(x + 1, y + 1, step - 2, step - 2);
    }
  }

  // Fine woven micro-grain noise
  for (let i = 0; i < 4500; i++) {
    const nx = Math.random() * size;
    const ny = Math.random() * size;
    cCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.05)';
    cCtx.fillRect(nx, ny, 2, 2);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 3);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 3);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, bumpMap, roughnessMap };
}

/**
 * Procedural Full-Grain Pebbled Leather (Albedo + Bump + Roughness)
 */
export function createPebbledLeatherTextures(maxAnisotropy: number): PBRTextureSet {
  const size = 512;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  cCtx.fillStyle = '#1b2130';
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#555555';
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#9e9e9e';
  rCtx.fillRect(0, 0, size, size);

  // Organic pebble grain cells
  for (let i = 0; i < 3600; i++) {
    const px = Math.random() * size;
    const py = Math.random() * size;
    const r = 2 + Math.random() * 4.5;

    cCtx.fillStyle = Math.random() > 0.45 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.12)';
    cCtx.beginPath();
    cCtx.arc(px, py, r, 0, Math.PI * 2);
    cCtx.fill();

    bCtx.fillStyle = `rgb(${120 + Math.floor(Math.random() * 80)}, ${120 + Math.floor(Math.random() * 80)}, ${120 + Math.floor(Math.random() * 80)})`;
    bCtx.beginPath();
    bCtx.arc(px, py, r * 0.85, 0, Math.PI * 2);
    bCtx.fill();

    rCtx.fillStyle = Math.random() > 0.5 ? '#888888' : '#b4b4b4';
    rCtx.beginPath();
    rCtx.arc(px, py, r * 0.8, 0, Math.PI * 2);
    rCtx.fill();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, bumpMap, roughnessMap };
}

/**
 * Interior Champagne Quilted Lining Texture
 */
export function createQuiltedLiningTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#241e14';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(229, 193, 88, 0.35)';
  ctx.lineWidth = 1.5;
  const step = 32;
  for (let i = -size; i < size * 2; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i + size, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Crisp Hardbound Book Cover Texture with bold subject title
 */
export function createBookCoverTexture(
  spec: BookVisualSpec,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 720;
  const ctx = canvas.getContext('2d')!;

  // Rich cloth gradient
  const grad = ctx.createLinearGradient(0, 0, 512, 720);
  grad.addColorStop(0, spec.primaryHex);
  grad.addColorStop(1, spec.spineHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 720);

  // Linen texture grain
  ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
  for (let y = 0; y < 720; y += 3) {
    ctx.fillRect(0, y, 512, 1);
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.06)';
  for (let x = 0; x < 512; x += 5) {
    ctx.fillRect(x, 0, 1, 720);
  }

  // Spine crease shadow
  const spineShadow = ctx.createLinearGradient(0, 0, 48, 0);
  spineShadow.addColorStop(0, 'rgba(0,0,0,0.45)');
  spineShadow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = spineShadow;
  ctx.fillRect(0, 0, 48, 720);

  // Architectural foil borders
  ctx.strokeStyle = spec.foilHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(32, 32, 448, 656);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(46, 46, 420, 628);

  // Header badge
  ctx.fillStyle = spec.foilHex;
  ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(spec.subtitle, 256, 114);

  // Central Emblem
  ctx.save();
  ctx.translate(256, 286);
  ctx.strokeStyle = spec.foilHex;
  ctx.fillStyle = spec.foilHex;
  ctx.lineWidth = 4;

  if (spec.emblemType === 'compass') {
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -62);
    ctx.lineTo(54, 46);
    ctx.lineTo(-54, 46);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 10, 9, 0, Math.PI * 2);
    ctx.fill();
  } else if (spec.emblemType === 'atom') {
    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      ctx.beginPath();
      ctx.ellipse(0, 0, 80, 30, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, 34, 72, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-72, 0);
    ctx.lineTo(72, 0);
    ctx.moveTo(-62, -36);
    ctx.lineTo(62, -36);
    ctx.moveTo(-62, 36);
    ctx.lineTo(62, 36);
    ctx.stroke();
  }
  ctx.restore();

  // Large Subject Name
  ctx.fillStyle = spec.foilHex;
  ctx.font = '700 48px Georgia, serif';
  ctx.textAlign = 'center';
  if (spec.title.includes(' ')) {
    const parts = spec.title.split(' ');
    ctx.fillText(parts[0], 256, 468);
    ctx.fillText(parts.slice(1).join(' '), 256, 526);
  } else {
    ctx.fillText(spec.title, 256, 495);
  }

  // Click CTA hint on cover
  ctx.font = '600 17px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.globalAlpha = 0.88;
  ctx.fillText('CLICK TO OPEN CHAPTERS', 256, 622);
  ctx.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Spine lettering texture so subject names are visible from side/angled views too
 */
export function createBookSpineTexture(
  spec: BookVisualSpec,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = spec.spineHex;
  ctx.fillRect(0, 0, 128, 512);

  // Gold ribs
  ctx.fillStyle = spec.foilHex;
  ctx.fillRect(0, 40, 128, 10);
  ctx.fillRect(0, 462, 128, 10);

  ctx.save();
  ctx.translate(64, 256);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = spec.foilHex;
  ctx.font = '700 28px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(spec.shortTitle, 0, 0);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createBackpackCrestTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 224;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0d111c';
  ctx.fillRect(0, 0, 512, 224);

  // Stitched border
  ctx.strokeStyle = '#e5c158';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 484, 196);
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, 464, 176);
  ctx.setLineDash([]);

  ctx.fillStyle = '#e5c158';
  ctx.font = '700 44px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('STUDYVERSE', 256, 108);

  ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('CBSE · CLASS 10 EDITION', 256, 158);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.35)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
