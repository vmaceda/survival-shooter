import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createAsphaltTexture(roadHex: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  const base = new THREE.Color(roadHex);
  const r = Math.round(base.r * 255);
  const g = Math.round(base.g * 255);
  const b = Math.round(base.b * 255);

  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle tire-wear longitudinal bands
  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, 'rgba(0,0,0,0.28)');
  grad.addColorStop(0.14, 'rgba(0,0,0,0.05)');
  grad.addColorStop(0.28, 'rgba(0,0,0,0.18)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.03)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.03)');
  grad.addColorStop(0.72, 'rgba(0,0,0,0.18)');
  grad.addColorStop(0.86, 'rgba(0,0,0,0.05)');
  grad.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Fine aggregate speckle
  for (let i = 0; i < 4500; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 19341.231) % 1;
    const px = Math.abs(x) * 512;
    const py = Math.abs(y) * 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.14)';
    ctx.fillRect(px, py, 2, 2);
  }

  // Crisp shoulder lines
  ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
  ctx.fillRect(22, 0, 8, 512);
  ctx.fillRect(482, 0, 8, 512);

  // Subtle center double-yellow dashed hint
  ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
  ctx.fillRect(250, 0, 4, 512);
  ctx.fillRect(258, 0, 4, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 7);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBarrierTexture(barrierHex: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 128);
  const c = new THREE.Color(barrierHex);
  ctx.fillStyle = `rgb(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)})`;
  ctx.fillRect(0, 0, 256, 128);

  // Concrete panel seams
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  for (let x = 0; x < 256; x += 64) {
    ctx.fillRect(x, 0, 3, 128);
  }

  // Hazard stripe band near top
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 12, 256, 20);
  ctx.fillStyle = '#0f172a';
  for (let x = -32; x < 288; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 12);
    ctx.lineTo(x + 14, 12);
    ctx.lineTo(x + 2, 32);
    ctx.lineTo(x - 12, 32);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBuildingTexture(accentHex: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 256, 512);

  // Vertical architectural ribs
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 18, 512);
  ctx.fillRect(238, 0, 18, 512);

  const accent = new THREE.Color(accentHex);
  const accentCss = `rgba(${Math.round(accent.r * 255)},${Math.round(accent.g * 255)},${Math.round(accent.b * 255)},0.85)`;

  // Lit & dark windows
  const cols = 4;
  const rows = 10;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const hash = Math.abs(Math.sin(r * 19.3 + c * 47.1) * 100) % 1;
      const wx = 30 + c * 52;
      const wy = 24 + r * 46;
      if (hash < 0.28) {
        ctx.fillStyle = '#fde68a';
      } else if (hash < 0.42) {
        ctx.fillStyle = accentCss;
      } else {
        ctx.fillStyle = '#0b1120';
      }
      ctx.fillRect(wx, wy, 34, 28);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBarrelHazardTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 256, 256);

  // Metallic ribs
  ctx.fillStyle = '#7f1d1d';
  ctx.fillRect(0, 0, 256, 18);
  ctx.fillRect(0, 238, 256, 18);
  ctx.fillRect(0, 72, 256, 10);
  ctx.fillRect(0, 174, 256, 10);

  // Yellow hazard band
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 100, 256, 56);
  ctx.fillStyle = '#111827';
  for (let x = -40; x < 296; x += 42) {
    ctx.beginPath();
    ctx.moveTo(x, 100);
    ctx.lineTo(x + 20, 100);
    ctx.lineTo(x + 2, 156);
    ctx.lineTo(x - 18, 156);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSupplyCrateTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#15803d';
  ctx.fillRect(0, 0, 256, 256);

  // Reinforced border
  ctx.strokeStyle = '#86efac';
  ctx.lineWidth = 16;
  ctx.strokeRect(12, 12, 232, 232);

  // Cross brace
  ctx.fillStyle = '#166534';
  ctx.fillRect(28, 28, 200, 200);

  // White medical/supply cross
  ctx.fillStyle = '#f0fdf4';
  ctx.fillRect(108, 62, 40, 132);
  ctx.fillRect(62, 108, 132, 40);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGlowParticleTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 64);
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.75)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
