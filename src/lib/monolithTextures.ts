import * as THREE from 'three';
import type { ConanUniverseWall } from '../data/conanUniverseWalls';

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function drawArchitecturalGlyph(
  ctx: CanvasRenderingContext2D,
  glyph: ConanUniverseWall['glyph'],
  cx: number,
  cy: number,
  r: number,
  strokeColor: string,
) {
  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (glyph) {
    case 'spark': {
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.quadraticCurveTo(cx + r * 0.14, cy - r * 0.14, cx + r, cy);
      ctx.quadraticCurveTo(cx + r * 0.14, cy + r * 0.14, cx, cy + r);
      ctx.quadraticCurveTo(cx - r * 0.14, cy + r * 0.14, cx - r, cy);
      ctx.quadraticCurveTo(cx - r * 0.14, cy - r * 0.14, cx, cy - r);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.2, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'swords': {
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.72, cy + r * 0.72);
      ctx.lineTo(cx + r * 0.78, cy - r * 0.78);
      ctx.moveTo(cx + r * 0.72, cy + r * 0.72);
      ctx.lineTo(cx - r * 0.78, cy - r * 0.78);
      ctx.moveTo(cx - r * 0.56, cy + r * 0.18);
      ctx.lineTo(cx - r * 0.18, cy + r * 0.56);
      ctx.moveTo(cx + r * 0.56, cy + r * 0.18);
      ctx.lineTo(cx + r * 0.18, cy + r * 0.56);
      ctx.stroke();
      break;
    }
    case 'book': {
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.52);
      ctx.lineTo(cx, cy + r * 0.72);
      ctx.moveTo(cx, cy - r * 0.52);
      ctx.quadraticCurveTo(cx - r * 0.45, cy - r * 0.75, cx - r * 0.88, cy - r * 0.46);
      ctx.lineTo(cx - r * 0.88, cy + r * 0.56);
      ctx.quadraticCurveTo(cx - r * 0.45, cy + r * 0.36, cx, cy + r * 0.72);
      ctx.moveTo(cx, cy - r * 0.52);
      ctx.quadraticCurveTo(cx + r * 0.45, cy - r * 0.75, cx + r * 0.88, cy - r * 0.46);
      ctx.lineTo(cx + r * 0.88, cy + r * 0.56);
      ctx.quadraticCurveTo(cx + r * 0.45, cy + r * 0.36, cx, cy + r * 0.72);
      ctx.stroke();
      break;
    }
    case 'compass': {
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.84, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + r * 0.38, cy - r * 0.38);
      ctx.lineTo(cx + r * 0.14, cy + r * 0.14);
      ctx.lineTo(cx - r * 0.38, cy + r * 0.38);
      ctx.lineTo(cx - r * 0.14, cy - r * 0.14);
      ctx.closePath();
      ctx.stroke();
      break;
    }
    case 'shield': {
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.86);
      ctx.lineTo(cx + r * 0.74, cy - r * 0.52);
      ctx.lineTo(cx + r * 0.64, cy + r * 0.14);
      ctx.quadraticCurveTo(cx + r * 0.42, cy + r * 0.64, cx, cy + r * 0.88);
      ctx.quadraticCurveTo(cx - r * 0.42, cy + r * 0.64, cx - r * 0.64, cy + r * 0.14);
      ctx.lineTo(cx - r * 0.74, cy - r * 0.52);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.34);
      ctx.lineTo(cx, cy + r * 0.36);
      ctx.moveTo(cx - r * 0.32, cy);
      ctx.lineTo(cx + r * 0.32, cy);
      ctx.stroke();
      break;
    }
    case 'layers': {
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.72);
      ctx.lineTo(cx + r * 0.86, cy - r * 0.24);
      ctx.lineTo(cx, cy + r * 0.24);
      ctx.lineTo(cx - r * 0.86, cy - r * 0.24);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.86, cy + r * 0.18);
      ctx.lineTo(cx, cy + r * 0.66);
      ctx.lineTo(cx + r * 0.86, cy + r * 0.18);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.66, cy + r * 0.48);
      ctx.lineTo(cx, cy + r * 0.86);
      ctx.lineTo(cx + r * 0.66, cy + r * 0.48);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

/**
 * Paints a unique, visually rich atmospheric architectural backdrop for each feature display panel
 * so the walls read as monumental illustrated displays inside the twilight landscape rather than flat cards.
 */
function paintPanelArtwork(
  ctx: CanvasRenderingContext2D,
  wall: ConanUniverseWall,
  width: number,
  height: number,
) {
  const rand = seededRand(wall.id.charCodeAt(0) * 131 + wall.id.charCodeAt(wall.id.length - 1) * 977);
  ctx.save();

  switch (wall.id) {
    case 'ai': {
      // Luminous twilight indigo-cerulean neural horizon + light rays + conversation waveforms
      const sky = ctx.createLinearGradient(0, 0, width, height);
      sky.addColorStop(0, '#0a1d4a');
      sky.addColorStop(0.42, '#14387d');
      sky.addColorStop(0.75, '#0b1e48');
      sky.addColorStop(1, '#050b1c');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      // Soft sun-burst atmospheric bloom
      const glow = ctx.createRadialGradient(width * 0.5, height * 0.27, 20, width * 0.5, height * 0.27, 460);
      glow.addColorStop(0, 'rgba(147,197,253,0.45)');
      glow.addColorStop(0.38, 'rgba(59,130,246,0.22)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      // Flowing harmonic neural waves across the canvas
      for (let w = 0; w < 5; w++) {
        ctx.beginPath();
        const baseY = height * 0.34 + w * 46;
        for (let x = 0; x <= width; x += 12) {
          const y =
            baseY +
            Math.sin((x / width) * Math.PI * (2.2 + w * 0.35) + w * 0.9) * (36 - w * 4);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(147,197,253,${0.24 - w * 0.035})`;
        ctx.lineWidth = w === 0 ? 3 : 1.8;
        ctx.stroke();
      }

      // Constellation nodes & delicate edges
      const nodes: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < 20; i++) {
        nodes.push({ x: 70 + rand() * (width - 140), y: 120 + rand() * 440 });
      }
      ctx.strokeStyle = 'rgba(186,230,253,0.16)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y);
          if (d < 170) {
            ctx.beginPath();
            ctx.moveTo(nodes[i].x, nodes[i].y);
            ctx.lineTo(nodes[j].x, nodes[j].y);
            ctx.stroke();
          }
        }
      }
      nodes.forEach((n) => {
        ctx.fillStyle = 'rgba(224,242,254,0.82)';
        ctx.beginPath();
        ctx.arc(n.x, n.y, 3 + rand() * 3, 0, Math.PI * 2);
        ctx.fill();
      });

      // Distant rolling ridge silhouette inside panel
      ctx.fillStyle = 'rgba(5,12,32,0.72)';
      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(0, height * 0.72);
      ctx.quadraticCurveTo(width * 0.25, height * 0.62, width * 0.52, height * 0.71);
      ctx.quadraticCurveTo(width * 0.78, height * 0.79, width, height * 0.65);
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'duel': {
      // Dramatic split dusk battleground: royal sapphire vs warm amber-gold diagonal energy
      const base = ctx.createLinearGradient(0, 0, width, height);
      base.addColorStop(0, '#0c2352');
      base.addColorStop(0.48, '#171f42');
      base.addColorStop(0.52, '#3d2219');
      base.addColorStop(1, '#120d16');
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, width, height);

      // Opposing atmospheric edge blooms
      const leftGlow = ctx.createRadialGradient(width * 0.14, height * 0.34, 15, width * 0.14, height * 0.34, 420);
      leftGlow.addColorStop(0, 'rgba(96,165,250,0.48)');
      leftGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = leftGlow;
      ctx.fillRect(0, 0, width, height);

      const rightGlow = ctx.createRadialGradient(width * 0.86, height * 0.34, 15, width * 0.86, height * 0.34, 420);
      rightGlow.addColorStop(0, 'rgba(251,146,60,0.44)');
      rightGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rightGlow;
      ctx.fillRect(0, 0, width, height);

      // Dynamic diagonal clash beam
      ctx.save();
      ctx.strokeStyle = 'rgba(255,245,220,0.52)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(width * 0.14, height * 0.64);
      ctx.lineTo(width * 0.86, height * 0.12);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(96,165,250,0.28)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(width * 0.5, height * 0.34, 190, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(width * 0.5, height * 0.34, 245, -0.6, 2.2);
      ctx.stroke();
      ctx.restore();

      // Speed rays radiating from center clash
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        const r1 = 120 + rand() * 30;
        const r2 = 240 + rand() * 140;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(147,197,253,0.2)' : 'rgba(253,186,116,0.18)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(width * 0.5 + Math.cos(ang) * r1, height * 0.34 + Math.sin(ang) * r1);
        ctx.lineTo(width * 0.5 + Math.cos(ang) * r2, height * 0.34 + Math.sin(ang) * r2);
        ctx.stroke();
      }
      break;
    }

    case 'study': {
      // Calm golden-hour alpine library sky with geometric math grid & subtle academic curves
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, '#0c2944');
      sky.addColorStop(0.5, '#194d6f');
      sky.addColorStop(0.84, '#243c54');
      sky.addColorStop(1, '#09111c');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      const sunGlow = ctx.createRadialGradient(width * 0.5, height * 0.42, 18, width * 0.5, height * 0.42, 420);
      sunGlow.addColorStop(0, 'rgba(125,211,252,0.34)');
      sunGlow.addColorStop(0.45, 'rgba(251,191,36,0.16)');
      sunGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sunGlow;
      ctx.fillRect(0, 0, width, height);

      // Perspective drafting grid lines
      ctx.strokeStyle = 'rgba(186,230,253,0.12)';
      ctx.lineWidth = 1.2;
      for (let x = 48; x < width; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 60);
        ctx.lineTo(x, height - 60);
        ctx.stroke();
      }
      for (let y = 80; y < height - 60; y += 64) {
        ctx.beginPath();
        ctx.moveTo(40, y);
        ctx.lineTo(width - 40, y);
        ctx.stroke();
      }

      // Clean mathematical sine & parabola drafting curves
      ctx.strokeStyle = 'rgba(253,230,138,0.34)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let x = 40; x <= width - 40; x += 8) {
        const nx = (x - width * 0.5) / 220;
        const y = height * 0.46 - nx * nx * 130 + 60;
        if (x === 40) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Subtle architectural formula watermarks
      ctx.fillStyle = 'rgba(224,242,254,0.16)';
      ctx.font = '600 28px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText('a² + b² = c²', 72, 165);
      ctx.fillText('f(x)', width - 165, 225);
      ctx.fillText('∑', 90, 480);
      ctx.fillText('Δθ', width - 140, 440);
      break;
    }

    case 'play': {
      // Warm sunrise amber-gold & deep horizon blue landscape with orbital compass rings
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, '#132650');
      sky.addColorStop(0.45, '#3b3f6b');
      sky.addColorStop(0.76, '#b8683c');
      sky.addColorStop(1, '#1d131a');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      const orb = ctx.createRadialGradient(width * 0.5, height * 0.34, 18, width * 0.5, height * 0.34, 240);
      orb.addColorStop(0, 'rgba(254,243,199,0.78)');
      orb.addColorStop(0.4, 'rgba(251,191,36,0.34)');
      orb.addColorStop(1, 'rgba(245,158,11,0)');
      ctx.fillStyle = orb;
      ctx.fillRect(0, 0, width, height);

      // Stepped stylized mountain sunset silhouettes
      ctx.fillStyle = 'rgba(32,20,34,0.52)';
      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(0, height * 0.68);
      ctx.lineTo(width * 0.28, height * 0.54);
      ctx.lineTo(width * 0.54, height * 0.66);
      ctx.lineTo(width * 0.82, height * 0.52);
      ctx.lineTo(width, height * 0.64);
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();

      // Golden orbital compass arcs
      ctx.strokeStyle = 'rgba(254,243,199,0.3)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(width * 0.5, height * 0.34, 220, 74, -0.25, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(width * 0.5, height * 0.34, 165, 58, 0.32, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'arena': {
      // Grand indigo twilight amphitheater with ascending light shafts & architectural arches
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, '#0f163b');
      sky.addColorStop(0.5, '#252a6b');
      sky.addColorStop(1, '#090b1d');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      // Converging amphitheater spotlight shafts
      for (let i = -2; i <= 2; i++) {
        const beamGrad = ctx.createLinearGradient(width * 0.5 + i * 95, 0, width * 0.5 + i * 190, height * 0.78);
        beamGrad.addColorStop(0, 'rgba(199,210,254,0.22)');
        beamGrad.addColorStop(1, 'rgba(99,102,241,0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(width * 0.5 + i * 95 - 16, 0);
        ctx.lineTo(width * 0.5 + i * 95 + 16, 0);
        ctx.lineTo(width * 0.5 + i * 190 + 75, height * 0.78);
        ctx.lineTo(width * 0.5 + i * 190 - 75, height * 0.78);
        ctx.closePath();
        ctx.fill();
      }

      // Stepped amphitheater colosseum arcs
      for (let r = 0; r < 6; r++) {
        ctx.strokeStyle = `rgba(165,180,252,${0.26 - r * 0.032})`;
        ctx.lineWidth = r === 0 ? 3 : 1.6;
        ctx.beginPath();
        ctx.arc(width * 0.5, height * 0.88, 180 + r * 72, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
      }

      // Golden champion crest horizon accent
      const crest = ctx.createRadialGradient(width * 0.5, height * 0.34, 15, width * 0.5, height * 0.34, 240);
      crest.addColorStop(0, 'rgba(253,224,71,0.24)');
      crest.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = crest;
      ctx.fillRect(0, 0, width, height);
      break;
    }

    case 'tools': {
      // Architectural motion studio slate-teal backdrop with timeline tracks & keyframe bezier curves
      const sky = ctx.createLinearGradient(0, 0, width, height);
      sky.addColorStop(0, '#0a1c2e');
      sky.addColorStop(0.52, '#14304c');
      sky.addColorStop(1, '#08101c');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      const glow = ctx.createRadialGradient(width * 0.5, height * 0.32, 20, width * 0.5, height * 0.32, 420);
      glow.addColorStop(0, 'rgba(129,140,248,0.36)');
      glow.addColorStop(0.55, 'rgba(56,189,248,0.16)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      // Motion timeline horizontal tracks
      for (let t = 0; t < 6; t++) {
        const ty = 135 + t * 52;
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fillRect(56, ty, width - 112, 16);
        const start = 80 + rand() * 240;
        const len = 140 + rand() * 240;
        ctx.fillStyle = t % 2 === 0 ? 'rgba(129,140,248,0.34)' : 'rgba(56,189,248,0.3)';
        ctx.fillRect(start, ty + 2, Math.min(len, width - 56 - start), 12);
      }

      // Smooth cubic Bezier easing curve overlay
      ctx.strokeStyle = 'rgba(224,231,255,0.58)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(80, 560);
      ctx.bezierCurveTo(260, 560, 290, 140, width - 80, 160);
      ctx.stroke();

      // Playhead line
      ctx.strokeStyle = 'rgba(251,191,36,0.68)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(width * 0.56, 86);
      ctx.lineTo(width * 0.56, 560);
      ctx.stroke();
      break;
    }
  }

  // Soft lower architectural vignette so foreground typography always stays razor crisp
  const scrim = ctx.createLinearGradient(0, height * 0.42, 0, height);
  scrim.addColorStop(0, 'rgba(3,6,14,0)');
  scrim.addColorStop(0.55, 'rgba(3,6,14,0.58)');
  scrim.addColorStop(1, 'rgba(2,4,10,0.92)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, height * 0.42, width, height * 0.58);

  // Subtle architectural brushed micro-texture
  ctx.fillStyle = 'rgba(255,255,255,0.015)';
  for (let y = 0; y < height; y += 5) {
    ctx.fillRect(0, y, width, 1);
  }

  ctx.restore();
}

export function createMonolithFaceTexture(
  wall: ConanUniverseWall,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const width = 768;
  const height = 1024;
  const targetW = 512;
  const targetH = 682;
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = new THREE.CanvasTexture(canvas);
    fallback.colorSpace = THREE.SRGBColorSpace;
    return fallback;
  }
  ctx.scale(targetW / width, targetH / height);

  const [r, g, b] = wall.accentRgb;

  // 1. Rich illustrated atmospheric backdrop unique to each feature wall
  paintPanelArtwork(ctx, wall, width, height);

  // 2. Refined architectural inset hairline frame + corner brackets
  ctx.strokeStyle = `rgba(${r},${g},${b},0.48)`;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(34, 34, width - 68, height - 68);

  const tick = 32;
  ctx.strokeStyle = 'rgba(248,250,252,0.88)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(34, 34 + tick); ctx.lineTo(34, 34); ctx.lineTo(34 + tick, 34);
  ctx.moveTo(width - 34 - tick, 34); ctx.lineTo(width - 34, 34); ctx.lineTo(width - 34, 34 + tick);
  ctx.moveTo(34, height - 34 - tick); ctx.lineTo(34, height - 34); ctx.lineTo(34 + tick, height - 34);
  ctx.moveTo(width - 34 - tick, height - 34); ctx.lineTo(width - 34, height - 34); ctx.lineTo(width - 34, height - 34 - tick);
  ctx.stroke();

  // 3. Top editorial index label
  ctx.fillStyle = 'rgba(248,250,252,0.94)';
  ctx.font = '700 30px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(wall.indexLabel, 72, 74);

  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(126, 90);
  ctx.lineTo(width - 72, 90);
  ctx.stroke();

  // 4. Crisp architectural emblem medallion floating cleanly over the illustrated sky
  const cx = width * 0.5;
  const cy = 342;
  ctx.fillStyle = 'rgba(4,9,22,0.34)';
  ctx.beginPath();
  ctx.arc(cx, cy, 108, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 108, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = `rgba(${r},${g},${b},0.85)`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 82, 0, Math.PI * 2);
  ctx.stroke();

  drawArchitecturalGlyph(ctx, wall.glyph, cx, cy, 42, 'rgba(255,255,255,0.96)');

  // 5. Monumental display typography
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 22;
  ctx.font = '700 74px "Space Grotesk", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(wall.name, cx, 616);

  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(226,232,240,0.94)';
  ctx.font = '500 30px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(wall.subtitle, cx, 694);

  // Subtle architectural rule
  ctx.strokeStyle = `rgba(${r},${g},${b},0.7)`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx - 120, 826);
  ctx.lineTo(cx + 120, 826);
  ctx.stroke();

  // Clean bottom invitation
  ctx.fillStyle = 'rgba(248,250,252,0.92)';
  ctx.font = '600 24px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('CLICK TO INSPECT', cx, 892);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(maxAnisotropy, 8);
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createSanctuaryFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const cx = size * 0.5;
  const cy = size * 0.5;
  const rand = seededRand(42);

  // Warm slate-basalt carved stone courtyard plaza
  const grad = ctx.createRadialGradient(cx, cy, 40, cx, cy, size * 0.5);
  grad.addColorStop(0, '#2a3345');
  grad.addColorStop(0.55, '#1d2535');
  grad.addColorStop(0.88, '#141c28');
  grad.addColorStop(1, '#101824');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle carved stone tile grain & variation
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 8 + rand() * 34;
    const h = 4 + rand() * 14;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.026)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(x, y, w, h);
  }

  // Concentric inlaid brass & sapphire compass rings
  const rings = [118, 224, 342, 438, 492];
  rings.forEach((rad, i) => {
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(251,191,36,0.28)' : 'rgba(148,163,184,0.24)';
    ctx.lineWidth = i === 2 ? 3 : 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Radial architectural stone joints
  ctx.strokeStyle = 'rgba(15,23,42,0.45)';
  ctx.lineWidth = 2;
  for (let a = 0; a < 24; a++) {
    const ang = (a / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * 118, cy + Math.sin(ang) * 118);
    ctx.lineTo(cx + Math.cos(ang) * 492, cy + Math.sin(ang) * 492);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.68)');
    g.addColorStop(0.58, 'rgba(0,0,0,0.24)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft feathered sunlit cloud puff texture used in the 3D atmospheric
 * descent between Earth orbit and the jungle canopy.
 */
export function createSoftCloudTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const puffs = [
      [128, 134, 86, 0.42],
      [88, 146, 62, 0.34],
      [172, 144, 68, 0.34],
      [112, 112, 58, 0.28],
      [154, 116, 54, 0.26],
    ];
    for (const [cx, cy, r, a] of puffs) {
      const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
      g.addColorStop(0, `rgba(255,252,246,${a})`);
      g.addColorStop(0.55, `rgba(220,236,252,${a * 0.52})`);
      g.addColorStop(1, 'rgba(200,224,250,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface GalleryPosterSpec {
  id: string;
  kicker: string;
  title: string;
  subtitle: string;
  theme: 'orange' | 'light' | 'cobalt' | 'obsidian' | 'emerald' | 'amber' | 'violet';
  accent: string;
  pattern: 'rings' | 'bars' | 'grid' | 'arc' | 'wave' | 'diamond';
}

/**
 * Composites a generated photographic image into a razor-sharp widescreen 16:9 gallery tile
 * with measured legibility scrim and bold editorial typography (matching the reference video's ribbon wall).
 */
export function createGalleryPhotoCardTexture(
  img: HTMLImageElement | ImageBitmap,
  opts: {
    indexLabel: string;
    title: string;
    subtitle: string;
    accentHex: string;
    ctaLabel?: string;
    lightTheme?: boolean;
  },
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const w = 640;
  const h = 360;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Cover-crop photograph cleanly
    const srcW = 'naturalWidth' in img ? img.naturalWidth : img.width;
    const srcH = 'naturalHeight' in img ? img.naturalHeight : img.height;
    const srcAspect = srcW / Math.max(1, srcH);
    const dstAspect = w / h;
    let sx = 0;
    let sy = 0;
    let sw = srcW;
    let sh = srcH;
    if (srcAspect > dstAspect) {
      sw = srcH * dstAspect;
      sx = (srcW - sw) * 0.5;
    } else {
      sh = srcW / dstAspect;
      sy = (srcH - sh) * 0.5;
    }
    ctx.drawImage(img as CanvasImageSource, sx, sy, sw, sh, 0, 0, w, h);

    if (opts.lightTheme) {
      const scrim = ctx.createLinearGradient(0, h * 0.36, 0, h);
      scrim.addColorStop(0, 'rgba(248,249,251,0)');
      scrim.addColorStop(0.55, 'rgba(244,245,248,0.68)');
      scrim.addColorStop(1, 'rgba(240,242,246,0.95)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, h * 0.36, w, h * 0.64);
    } else {
      const scrim = ctx.createLinearGradient(0, h * 0.32, 0, h);
      scrim.addColorStop(0, 'rgba(8,5,4,0)');
      scrim.addColorStop(0.56, 'rgba(6,8,10,0.66)');
      scrim.addColorStop(1, 'rgba(5,7,9,0.94)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, h * 0.32, w, h * 0.68);
    }

    // Crisp hairline border
    ctx.strokeStyle = opts.lightTheme ? 'rgba(15,23,42,0.18)' : 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);

    // Top-left minimal editorial index
    ctx.fillStyle = opts.lightTheme ? 'rgba(15,23,42,0.75)' : 'rgba(255,255,255,0.88)';
    ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(opts.indexLabel, 26, 22);

    // Subtle accent bar top-right
    ctx.fillStyle = opts.accentHex;
    ctx.fillRect(w - 58, 28, 32, 4);

    // Bold title & quiet subtitle
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = opts.lightTheme ? '#0f172a' : '#ffffff';
    ctx.font = '700 42px "Plus Jakarta Sans", "Outfit", system-ui, sans-serif';
    ctx.fillText(opts.title, 26, h - 82);

    ctx.fillStyle = opts.lightTheme ? 'rgba(15,23,42,0.76)' : 'rgba(241,245,249,0.88)';
    ctx.font = '500 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(opts.subtitle, 26, h - 54);

    // Integrated architectural bottom button strip placeholder (exact match with floating HTML button anchor!)
    if (opts.ctaLabel) {
      const btnH = 34;
      const btnY = h - 42;
      ctx.fillStyle = opts.lightTheme ? 'rgba(15,23,42,0.10)' : 'rgba(255,255,255,0.08)';
      ctx.fillRect(26, btnY, w - 52, btnH);
      ctx.fillStyle = opts.accentHex;
      ctx.fillRect(26, btnY, 4, btnH);
      ctx.font = '600 14px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = opts.lightTheme ? '#0f172a' : '#f8fafc';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(opts.ctaLabel.toUpperCase(), 42, btnY + btnH * 0.5 + 1);
      ctx.textAlign = 'right';
      ctx.fillText('→', w - 38, btnY + btnH * 0.5 + 1);
      ctx.textAlign = 'left';
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(Math.max(1, maxAnisotropy), 8);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates vibrant high-contrast Swiss editorial poster cards (orange, alabaster, cobalt, obsidian, emerald)
 * so the concentric double ring and sweeping amphitheater ribbon match the vivid variety in the reference video.
 */
export function createEditorialPosterTexture(
  spec: GalleryPosterSpec,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const w = 640;
  const h = 360;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const palettes: Record<GalleryPosterSpec['theme'], [string, string, string, string]> = {
      orange: ['#f97316', '#c2410c', '#fff7ed', '#ffedd5'],
      light: ['#f8fafc', '#e2e8f0', '#0f172a', '#475569'],
      cobalt: ['#1d4ed8', '#0c1e4a', '#ffffff', '#dbeafe'],
      obsidian: ['#18181b', '#09090b', '#fafafa', '#a1a1aa'],
      emerald: ['#0f766e', '#042f2e', '#f0fdfa', '#99f6e4'],
      amber: ['#d97706', '#451a03', '#fffbeb', '#fde68a'],
      violet: ['#4338ca', '#1e1b4b', '#eef2ff', '#c7d2fe'],
    };
    const [c1, c2, fg, muted] = palettes[spec.theme];

    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle crisp architectural background graphic
    ctx.save();
    ctx.strokeStyle = spec.theme === 'light' ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.16)';
    ctx.fillStyle = spec.accent;
    ctx.lineWidth = 2.5;
    if (spec.pattern === 'rings') {
      for (let r = 60; r <= 240; r += 44) {
        ctx.beginPath();
        ctx.arc(w * 0.78, h * 0.42, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.arc(w * 0.78, h * 0.42, 42, 0, Math.PI * 2);
      ctx.fill();
    } else if (spec.pattern === 'bars') {
      ctx.globalAlpha = 0.22;
      for (let i = 0; i < 6; i++) {
        const bh = 60 + ((i * 53) % 160);
        ctx.fillRect(w * 0.56 + i * 42, h - bh - 36, 26, bh);
      }
    } else if (spec.pattern === 'grid') {
      for (let x = 0; x < w; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    } else if (spec.pattern === 'arc') {
      ctx.lineWidth = 14;
      ctx.strokeStyle = spec.accent;
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.arc(w * 0.8, h * 0.9, 210, Math.PI * 1.0, Math.PI * 1.75);
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(w * 0.8, h * 0.9, 150, Math.PI * 0.95, Math.PI * 1.9);
      ctx.stroke();
    } else if (spec.pattern === 'wave') {
      ctx.lineWidth = 3;
      for (let k = 0; k < 4; k++) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 12) {
          const y = h * 0.36 + k * 24 + Math.sin(x * 0.015 + k * 0.9) * 28;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    } else {
      ctx.translate(w * 0.78, h * 0.44);
      ctx.rotate(Math.PI / 4);
      ctx.globalAlpha = 0.28;
      ctx.fillRect(-68, -68, 136, 136);
      ctx.globalAlpha = 0.55;
      ctx.strokeRect(-98, -98, 196, 196);
    }
    ctx.restore();

    // Subtle crisp border
    ctx.strokeStyle = spec.theme === 'light' ? 'rgba(15,23,42,0.16)' : 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);

    // Kicker line
    ctx.fillStyle = muted;
    ctx.font = '600 18px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(spec.kicker, 30, 28);

    // Accent notch
    ctx.fillStyle = spec.theme === 'orange' ? '#fff7ed' : spec.accent;
    ctx.fillRect(w - 64, 34, 34, 4);

    // Editorial bold title
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = fg;
    ctx.font = '800 54px "Plus Jakarta Sans", "Outfit", system-ui, sans-serif';
    ctx.fillText(spec.title, 30, h - 70);

    // Quiet subtitle
    ctx.fillStyle = muted;
    ctx.font = '500 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(spec.subtitle, 30, h - 32);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

