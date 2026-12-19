import * as THREE from 'three';
import { fbm2D, SeededRandom, clamp } from './noise';

export interface ProceduralTextureSet {
  barkOak: { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture };
  barkBirch: { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture };
  stoneMoss: { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture };
  stoneGranite: { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture };
  runeStone: { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture; normalMap: THREE.CanvasTexture };
  woodPlank: { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture };
  terrainDetail: { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture };
  leafCluster: THREE.CanvasTexture;
  pineBranch: THREE.CanvasTexture;
  particleGlow: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  crystalMap: { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture };
  sandstone: { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture };
  basalt: { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture };
  slateRoof: { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture };
  dispose: () => void;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function buildNormalFromHeight(height: Float32Array, size: number, strength: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return height[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

function configureTex(tex: THREE.CanvasTexture, isSRGB: boolean, repeatX = 1, repeatY = 1, maxAniso = 4): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function tileableNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const h = (a: number, b: number) => {
    const wa = ((a % freq) + freq) % freq;
    const wb = ((b % freq) + freq) % freq;
    let n = Math.imul(wa, 374761393) + Math.imul(wb, 668265263) + Math.imul(seed, 1442695041);
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const a = h(ix, iy);
  const b = h(ix + 1, iy);
  const c = h(ix, iy + 1);
  const d = h(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function tileableFbm(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let i = 0; i < octaves; i++) {
    sum += amp * tileableNoise(u, v, freq, seed + i * 29);
    norm += amp;
    freq *= 2;
    amp *= 0.5;
  }
  return sum / norm;
}

function createOakBark(size: number, maxAniso: number) {
  const [cMap, ctxMap] = makeCanvas(size);
  const [cRough, ctxRough] = makeCanvas(size);
  const imgMap = ctxMap.createImageData(size, size);
  const imgRough = ctxRough.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = tileableFbm(u, v, 4, 3, 11) * 0.14;
      const ridge = Math.sin((u + warp) * Math.PI * 16) * 0.5 + 0.5;
      const crack = Math.pow(ridge, 0.65);
      const fine = tileableFbm(u, v, 16, 3, 73);
      const moss = clamp((tileableFbm(u, v, 4, 3, 199) - 0.58) * 3.4, 0, 1);

      const h = crack * 0.68 + fine * 0.32;
      height[y * size + x] = h;

      const shade = 0.45 + h * 0.72;
      let r = 82 * shade;
      let g = 63 * shade;
      let b = 46 * shade;
      // Subtle forest moss tucked into deep bark fissures
      const mWeight = moss * (1 - crack * 0.5) * 0.75;
      r = r * (1 - mWeight) + 64 * mWeight;
      g = g * (1 - mWeight) + 92 * mWeight;
      b = b * (1 - mWeight) + 48 * mWeight;

      const i = (y * size + x) * 4;
      imgMap.data[i] = clamp(r, 0, 255);
      imgMap.data[i + 1] = clamp(g, 0, 255);
      imgMap.data[i + 2] = clamp(b, 0, 255);
      imgMap.data[i + 3] = 255;

      const rough = clamp(Math.round((0.88 - h * 0.16 + mWeight * 0.08) * 255), 140, 250);
      imgRough.data[i] = rough;
      imgRough.data[i + 1] = rough;
      imgRough.data[i + 2] = rough;
      imgRough.data[i + 3] = 255;
    }
  }
  ctxMap.putImageData(imgMap, 0, 0);
  ctxRough.putImageData(imgRough, 0, 0);

  return {
    map: configureTex(new THREE.CanvasTexture(cMap), true, 1, 2, maxAniso),
    normalMap: configureTex(buildNormalFromHeight(height, size, 5.2), false, 1, 2, maxAniso),
    roughnessMap: configureTex(new THREE.CanvasTexture(cRough), false, 1, 2, maxAniso),
  };
}

function createBirchBark(size: number, maxAniso: number) {
  const [cMap, ctxMap] = makeCanvas(size);
  const imgMap = ctxMap.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const base = tileableFbm(u, v, 8, 3, 301);
      const streak = tileableNoise(u * 0.4, v * 4, 16, 409);
      const lenticel = streak > 0.78 && base < 0.62 ? (streak - 0.78) * 4.5 : 0;
      const h = clamp(0.75 + base * 0.25 - lenticel * 0.65, 0, 1);
      height[y * size + x] = h;

      const darkBand = clamp((lenticel) * 1.1, 0, 1);
      const baseTone = 202 + base * 38;
      const r = baseTone * (1 - darkBand) + 46 * darkBand;
      const g = (baseTone - 4) * (1 - darkBand) + 41 * darkBand;
      const b = (baseTone - 14) * (1 - darkBand) + 36 * darkBand;

      const i = (y * size + x) * 4;
      imgMap.data[i] = clamp(r, 0, 255);
      imgMap.data[i + 1] = clamp(g, 0, 255);
      imgMap.data[i + 2] = clamp(b, 0, 255);
      imgMap.data[i + 3] = 255;
    }
  }
  ctxMap.putImageData(imgMap, 0, 0);
  return {
    map: configureTex(new THREE.CanvasTexture(cMap), true, 1, 2, maxAniso),
    normalMap: configureTex(buildNormalFromHeight(height, size, 3.2), false, 1, 2, maxAniso),
  };
}

function createMossyStone(size: number, maxAniso: number, withMoss: boolean) {
  const [cMap, ctxMap] = makeCanvas(size);
  const [cRough, ctxRough] = makeCanvas(size);
  const imgMap = ctxMap.createImageData(size, size);
  const imgRough = ctxRough.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = tileableFbm(u, v, 4, 4, withMoss ? 511 : 701);
      const micro = tileableFbm(u, v, 16, 3, withMoss ? 613 : 811);
      // Subtle ashlar stone block joints for ancient ruin stone
      const row = Math.floor(v * 4);
      const uShift = (u + (row % 2) * 0.25) % 1;
      const seamY = Math.min(Math.abs(v * 4 - Math.round(v * 4)), 1);
      const seamX = Math.min(Math.abs(uShift * 2 - Math.round(uShift * 2)), 1);
      const seam = withMoss ? clamp(1 - Math.min(seamX * 12, seamY * 10), 0, 1) : 0;

      const h = clamp(macro * 0.58 + micro * 0.42 - seam * 0.45, 0, 1);
      height[y * size + x] = h;

      const mossNoise = withMoss ? clamp((tileableFbm(u, v, 4, 3, 991) - 0.53) * 3.0 + seam * 0.6, 0, 1) : 0;
      const stoneBase = (withMoss ? 112 : 98) + h * (withMoss ? 56 : 70);
      let r = stoneBase * (withMoss ? 0.96 : 0.95);
      let g = stoneBase * (withMoss ? 0.95 : 0.97);
      let b = stoneBase * (withMoss ? 0.90 : 1.03);

      // Warm lichen speckling + moss
      const m = mossNoise * 0.72;
      r = r * (1 - m) + 64 * m;
      g = g * (1 - m) + 92 * m;
      b = b * (1 - m) + 52 * m;

      const i = (y * size + x) * 4;
      imgMap.data[i] = clamp(r, 0, 255);
      imgMap.data[i + 1] = clamp(g, 0, 255);
      imgMap.data[i + 2] = clamp(b, 0, 255);
      imgMap.data[i + 3] = 255;

      const roughVal = clamp((0.68 + (1 - h) * 0.24 + m * 0.12) * 255, 110, 248);
      imgRough.data[i] = roughVal;
      imgRough.data[i + 1] = roughVal;
      imgRough.data[i + 2] = roughVal;
      imgRough.data[i + 3] = 255;
    }
  }

  ctxMap.putImageData(imgMap, 0, 0);
  ctxRough.putImageData(imgRough, 0, 0);
  return {
    map: configureTex(new THREE.CanvasTexture(cMap), true, 1, 1, maxAniso),
    normalMap: configureTex(buildNormalFromHeight(height, size, withMoss ? 5.2 : 5.0), false, 1, 1, maxAniso),
    roughnessMap: configureTex(new THREE.CanvasTexture(cRough), false, 1, 1, maxAniso),
  };
}

function createRuneStone(size: number, maxAniso: number) {
  const [cMap, ctxMap] = makeCanvas(size);
  const [cEmis, ctxEmis] = makeCanvas(size);
  const stone = createMossyStone(size, maxAniso, true);
  ctxMap.drawImage(stone.map.image as HTMLCanvasElement, 0, 0);

  ctxEmis.fillStyle = '#000000';
  ctxEmis.fillRect(0, 0, size, size);

  const drawRunes = (ctx: CanvasRenderingContext2D, stroke: string, width: number) => {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const cx = size * 0.5;
    // Outer ring + crescent eclipse glyph
    ctx.beginPath();
    ctx.arc(cx, size * 0.28, size * 0.12, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx, size * 0.42);
    ctx.lineTo(cx, size * 0.84);
    ctx.stroke();

    // Symmetrical ancient chevron branches
    const branches = [0.5, 0.62, 0.74];
    for (const yFrac of branches) {
      const y = size * yFrac;
      ctx.beginPath();
      ctx.moveTo(cx - size * 0.14, y - size * 0.05);
      ctx.lineTo(cx, y + size * 0.02);
      ctx.lineTo(cx + size * 0.14, y - size * 0.05);
      ctx.stroke();
    }

    // Diamond sigil below circle
    ctx.beginPath();
    ctx.moveTo(cx, size * 0.12);
    ctx.lineTo(cx + size * 0.06, size * 0.28);
    ctx.lineTo(cx, size * 0.44);
    ctx.lineTo(cx - size * 0.06, size * 0.28);
    ctx.closePath();
    ctx.stroke();
  };

  drawRunes(ctxMap, '#1b2830', 5);
  drawRunes(ctxEmis, '#63e3ea', 4);

  // Clean soft glow pass on emissive canvas
  const [cGlow, ctxGlow] = makeCanvas(size);
  ctxGlow.fillStyle = '#000000';
  ctxGlow.fillRect(0, 0, size, size);
  ctxGlow.filter = 'blur(4px)';
  ctxGlow.drawImage(cEmis, 0, 0);
  ctxGlow.filter = 'none';
  ctxGlow.globalCompositeOperation = 'lighter';
  ctxGlow.drawImage(cEmis, 0, 0);

  return {
    map: configureTex(new THREE.CanvasTexture(cMap), true, 1, 1, maxAniso),
    emissiveMap: configureTex(new THREE.CanvasTexture(cGlow), true, 1, 1, maxAniso),
    normalMap: stone.normalMap,
  };
}

function createWoodPlank(size: number, maxAniso: number) {
  const [cMap, ctxMap] = makeCanvas(size);
  const [cRough, ctxRough] = makeCanvas(size);
  const imgMap = ctxMap.createImageData(size, size);
  const imgRough = ctxRough.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const plankId = Math.floor(v * 4);
    const localV = (v * 4) % 1;
    const seam = localV < 0.06 || localV > 0.94 ? 1 : 0;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const grain = Math.sin((v * 34 + tileableFbm(u, v, 4, 3, 211 + plankId * 7) * 5.2)) * 0.5 + 0.5;
      const fine = tileableFbm(u, v, 16, 2, 333);
      const h = seam ? 0.1 : 0.45 + grain * 0.35 + fine * 0.2;
      height[y * size + x] = h;

      const tint = 0.85 + (plankId % 3) * 0.08;
      const r = (92 + h * 58) * tint;
      const g = (66 + h * 42) * tint;
      const b = (44 + h * 26) * tint;
      const i = (y * size + x) * 4;
      imgMap.data[i] = clamp(r, 0, 255);
      imgMap.data[i + 1] = clamp(g, 0, 255);
      imgMap.data[i + 2] = clamp(b, 0, 255);
      imgMap.data[i + 3] = 255;

      const rough = clamp((0.68 + (1 - grain) * 0.22) * 255, 130, 245);
      imgRough.data[i] = rough;
      imgRough.data[i + 1] = rough;
      imgRough.data[i + 2] = rough;
      imgRough.data[i + 3] = 255;
    }
  }
  ctxMap.putImageData(imgMap, 0, 0);
  ctxRough.putImageData(imgRough, 0, 0);

  return {
    map: configureTex(new THREE.CanvasTexture(cMap), true, 1, 1, maxAniso),
    normalMap: configureTex(buildNormalFromHeight(height, size, 3.6), false, 1, 1, maxAniso),
    roughnessMap: configureTex(new THREE.CanvasTexture(cRough), false, 1, 1, maxAniso),
  };
}

function createTerrainDetail(size: number, maxAniso: number) {
  // Neutral high-frequency albedo/micro-normal/roughness detail multiplied by vertex colors
  const [cMap, ctxMap] = makeCanvas(size);
  const [cRough, ctxRough] = makeCanvas(size);
  const imgMap = ctxMap.createImageData(size, size);
  const imgRough = ctxRough.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n1 = tileableFbm(u, v, 8, 4, 123);
      const n2 = tileableFbm(u, v, 16, 3, 456);
      const h = n1 * 0.6 + n2 * 0.4;
      height[y * size + x] = h;

      // Subtle neutral modulation around 218 so vertex colors stay vibrant & natural
      const tone = 186 + h * 68;
      const i = (y * size + x) * 4;
      imgMap.data[i] = clamp(tone, 0, 255);
      imgMap.data[i + 1] = clamp(tone, 0, 255);
      imgMap.data[i + 2] = clamp(tone - 4, 0, 255);
      imgMap.data[i + 3] = 255;

      const rough = clamp((0.82 + (0.5 - h) * 0.24) * 255, 175, 252);
      imgRough.data[i] = rough;
      imgRough.data[i + 1] = rough;
      imgRough.data[i + 2] = rough;
      imgRough.data[i + 3] = 255;
    }
  }
  ctxMap.putImageData(imgMap, 0, 0);
  ctxRough.putImageData(imgRough, 0, 0);

  return {
    map: configureTex(new THREE.CanvasTexture(cMap), true, 36, 36, maxAniso),
    normalMap: configureTex(buildNormalFromHeight(height, size, 3.4), false, 36, 36, maxAniso),
    roughnessMap: configureTex(new THREE.CanvasTexture(cRough), false, 36, 36, maxAniso),
  };
}

function createLeafClusterTexture(size: number, maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size);
  ctx.clearRect(0, 0, size, size);
  const rng = new SeededRandom(9001);

  for (let i = 0; i < 65; i++) {
    const angle = rng.range(0, Math.PI * 2);
    const dist = Math.sqrt(rng.next()) * size * 0.34;
    const cx = size * 0.5 + Math.cos(angle) * dist;
    const cy = size * 0.5 + Math.sin(angle) * dist;
    const w = rng.range(size * 0.08, size * 0.14);
    const h = rng.range(size * 0.045, size * 0.085);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle + rng.range(-0.6, 0.6));
    const lum = rng.int(190, 250);
    ctx.fillStyle = `rgb(${Math.round(lum * 0.78)}, ${lum}, ${Math.round(lum * 0.72)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2);
    ctx.fill();
    // Midrib highlight
    ctx.strokeStyle = 'rgba(255,255,235,0.32)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-w * 0.7, 0);
    ctx.lineTo(w * 0.7, 0);
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createPineBranchTexture(size: number, maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size);
  ctx.clearRect(0, 0, size, size);
  const rng = new SeededRandom(7331);

  // Dark woody center twig
  ctx.strokeStyle = '#4f3a29';
  ctx.lineWidth = size * 0.025;
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.94);
  ctx.lineTo(size * 0.5, size * 0.1);
  ctx.stroke();

  for (let i = 0; i < 140; i++) {
    const t = i / 140;
    const y = size * (0.9 - t * 0.8);
    const spread = (1 - t * 0.78) * size * 0.38;
    const side = i % 2 === 0 ? 1 : -1;
    const len = spread * rng.range(0.55, 1.05);
    const tipX = size * 0.5 + side * len;
    const tipY = y - len * rng.range(0.25, 0.55);
    const shade = rng.int(170, 235);
    ctx.strokeStyle = `rgb(${Math.round(shade * 0.65)}, ${shade}, ${Math.round(shade * 0.75)})`;
    ctx.lineWidth = rng.range(2.4, 4.2);
    ctx.beginPath();
    ctx.moveTo(size * 0.5, y);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createCrystalMap(size: number, maxAniso: number) {
  const [cMap, ctxMap] = makeCanvas(size);
  const imgMap = ctxMap.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const facet = Math.abs(fbm2D(u * 5, v * 5, 3, 2, 0.5, 888));
      const h = clamp(0.4 + facet * 0.8, 0, 1);
      height[y * size + x] = h;
      const i = (y * size + x) * 4;
      imgMap.data[i] = clamp(160 + h * 75, 0, 255);
      imgMap.data[i + 1] = clamp(210 + h * 45, 0, 255);
      imgMap.data[i + 2] = 255;
      imgMap.data[i + 3] = 255;
    }
  }
  ctxMap.putImageData(imgMap, 0, 0);
  return {
    map: configureTex(new THREE.CanvasTexture(cMap), true, 1, 1, maxAniso),
    normalMap: configureTex(buildNormalFromHeight(height, size, 3.0), false, 1, 1, maxAniso),
  };
}

function createRadialTexture(stops: Array<[number, string]>, size = 128): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [offset, color] of stops) {
    g.addColorStop(offset, color);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSandstone(size: number, maxAniso: number) {
  const [cMap, ctxMap] = makeCanvas(size);
  const [cRough, ctxRough] = makeCanvas(size);
  const imgMap = ctxMap.createImageData(size, size);
  const imgRough = ctxRough.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const row = Math.floor(v * 5);
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const strata = Math.sin(v * Math.PI * 16 + tileableFbm(u, v, 4, 2, 177) * 2.2) * 0.5 + 0.5;
      const grain = tileableFbm(u, v, 16, 3, 277);
      const uShift = (u + (row % 2) * 0.25) % 1;
      const seamY = Math.min(Math.abs(v * 5 - Math.round(v * 5)), 1);
      const seamX = Math.min(Math.abs(uShift * 3 - Math.round(uShift * 3)), 1);
      const seam = clamp(1 - Math.min(seamX * 14, seamY * 12), 0, 1);

      const h = clamp(strata * 0.42 + grain * 0.58 - seam * 0.48, 0, 1);
      height[y * size + x] = h;

      const shade = 0.72 + h * 0.36;
      const i = (y * size + x) * 4;
      imgMap.data[i] = clamp(196 * shade + (strata - 0.5) * 18, 0, 255);
      imgMap.data[i + 1] = clamp(156 * shade, 0, 255);
      imgMap.data[i + 2] = clamp(106 * shade - (strata - 0.5) * 12, 0, 255);
      imgMap.data[i + 3] = 255;

      const roughVal = clamp((0.76 + (1 - h) * 0.2 + seam * 0.12) * 255, 145, 252);
      imgRough.data[i] = roughVal;
      imgRough.data[i + 1] = roughVal;
      imgRough.data[i + 2] = roughVal;
      imgRough.data[i + 3] = 255;
    }
  }
  ctxMap.putImageData(imgMap, 0, 0);
  ctxRough.putImageData(imgRough, 0, 0);
  return {
    map: configureTex(new THREE.CanvasTexture(cMap), true, 1, 1, maxAniso),
    normalMap: configureTex(buildNormalFromHeight(height, size, 4.8), false, 1, 1, maxAniso),
    roughnessMap: configureTex(new THREE.CanvasTexture(cRough), false, 1, 1, maxAniso),
  };
}

function createBasalt(size: number, maxAniso: number) {
  const [cMap, ctxMap] = makeCanvas(size);
  const [cRough, ctxRough] = makeCanvas(size);
  const imgMap = ctxMap.createImageData(size, size);
  const imgRough = ctxRough.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Vertical columnar cleavage fractures with chipped obsidian facets
      const ridge = Math.abs(Math.sin((u + tileableFbm(u, v, 4, 2, 641) * 0.08) * Math.PI * 6));
      const macro = tileableFbm(u, v, 8, 3, 751);
      const micro = tileableFbm(u, v, 16, 3, 859);
      const crack = ridge < 0.14 ? (0.14 - ridge) * 5.0 : 0;

      const h = clamp(macro * 0.55 + micro * 0.45 - crack * 0.5, 0, 1);
      height[y * size + x] = h;

      const base = 26 + h * 34;
      const i = (y * size + x) * 4;
      imgMap.data[i] = clamp(base * 1.04 + crack * 14, 0, 255);
      imgMap.data[i + 1] = clamp(base * 0.98 + crack * 3, 0, 255);
      imgMap.data[i + 2] = clamp(base * 1.08, 0, 255);
      imgMap.data[i + 3] = 255;

      // Volcanic rock contrasts matte ash seams with glossy obsidian-like faces
      const roughVal = clamp((0.36 + (1 - h) * 0.5 + crack * 0.25) * 255, 78, 245);
      imgRough.data[i] = roughVal;
      imgRough.data[i + 1] = roughVal;
      imgRough.data[i + 2] = roughVal;
      imgRough.data[i + 3] = 255;
    }
  }
  ctxMap.putImageData(imgMap, 0, 0);
  ctxRough.putImageData(imgRough, 0, 0);
  return {
    map: configureTex(new THREE.CanvasTexture(cMap), true, 1, 1, maxAniso),
    normalMap: configureTex(buildNormalFromHeight(height, size, 5.6), false, 1, 1, maxAniso),
    roughnessMap: configureTex(new THREE.CanvasTexture(cRough), false, 1, 1, maxAniso),
  };
}

function createSlateRoof(size: number, maxAniso: number) {
  const [cMap, ctxMap] = makeCanvas(size);
  const [cRough, ctxRough] = makeCanvas(size);
  const imgMap = ctxMap.createImageData(size, size);
  const imgRough = ctxRough.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const rows = 8;
    const row = Math.floor(v * rows);
    const localV = (v * rows) % 1;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const cols = 6;
      const uShift = (u + (row % 2) * (0.5 / cols)) % 1;
      const col = Math.floor(uShift * cols);
      const localU = (uShift * cols) % 1;

      const tileHash = ((Math.imul(row + 17, 73856093) ^ Math.imul(col + 31, 19349663)) >>> 0) / 4294967296;
      const edgeU = localU < 0.06 || localU > 0.94 ? 1 : 0;
      const lip = localV < 0.1 ? 1 : 0;
      const micro = tileableFbm(u, v, 16, 2, 919);

      const h = clamp(0.25 + (1 - localV) * 0.55 + micro * 0.16 - edgeU * 0.35 - lip * 0.25, 0, 1);
      height[y * size + x] = h;

      const tint = 0.78 + tileHash * 0.34;
      const base = (36 + h * 26) * tint;
      const i = (y * size + x) * 4;
      imgMap.data[i] = clamp(base * 0.92, 0, 255);
      imgMap.data[i + 1] = clamp(base * 1.0, 0, 255);
      imgMap.data[i + 2] = clamp(base * 1.18, 0, 255);
      imgMap.data[i + 3] = 255;

      const roughVal = clamp((0.52 + (1 - h) * 0.28 + edgeU * 0.15) * 255, 110, 240);
      imgRough.data[i] = roughVal;
      imgRough.data[i + 1] = roughVal;
      imgRough.data[i + 2] = roughVal;
      imgRough.data[i + 3] = 255;
    }
  }
  ctxMap.putImageData(imgMap, 0, 0);
  ctxRough.putImageData(imgRough, 0, 0);
  return {
    map: configureTex(new THREE.CanvasTexture(cMap), true, 2, 2, maxAniso),
    normalMap: configureTex(buildNormalFromHeight(height, size, 4.6), false, 2, 2, maxAniso),
    roughnessMap: configureTex(new THREE.CanvasTexture(cRough), false, 2, 2, maxAniso),
  };
}

export function createProceduralTextures(maxAniso = 4): ProceduralTextureSet {
  const size = 256;
  const barkOak = createOakBark(size, maxAniso);
  const barkBirch = createBirchBark(size, maxAniso);
  const stoneMoss = createMossyStone(size, maxAniso, true);
  const stoneGranite = createMossyStone(size, maxAniso, false);
  const runeStone = createRuneStone(size, maxAniso);
  const woodPlank = createWoodPlank(size, maxAniso);
  const terrainDetail = createTerrainDetail(size, maxAniso);
  const leafCluster = createLeafClusterTexture(256, maxAniso);
  const pineBranch = createPineBranchTexture(256, maxAniso);
  const crystalMap = createCrystalMap(128, maxAniso);
  const sandstone = createSandstone(size, maxAniso);
  const basalt = createBasalt(size, maxAniso);
  const slateRoof = createSlateRoof(size, maxAniso);
  const particleGlow = createRadialTexture([
    [0, 'rgba(255,255,255,1)'],
    [0.25, 'rgba(255,245,215,0.85)'],
    [0.55, 'rgba(180,220,255,0.28)'],
    [1, 'rgba(0,0,0,0)'],
  ]);
  const contactShadow = createRadialTexture([
    [0, 'rgba(0,0,0,0.58)'],
    [0.48, 'rgba(0,0,0,0.28)'],
    [0.82, 'rgba(0,0,0,0.06)'],
    [1, 'rgba(0,0,0,0)'],
  ]);

  const all: THREE.Texture[] = [
    barkOak.map,
    barkOak.normalMap,
    barkOak.roughnessMap,
    barkBirch.map,
    barkBirch.normalMap,
    stoneMoss.map,
    stoneMoss.normalMap,
    stoneMoss.roughnessMap,
    stoneGranite.map,
    stoneGranite.normalMap,
    stoneGranite.roughnessMap,
    runeStone.map,
    runeStone.emissiveMap,
    runeStone.normalMap,
    woodPlank.map,
    woodPlank.normalMap,
    woodPlank.roughnessMap,
    terrainDetail.map,
    terrainDetail.normalMap,
    terrainDetail.roughnessMap,
    leafCluster,
    pineBranch,
    crystalMap.map,
    crystalMap.normalMap,
    sandstone.map,
    sandstone.normalMap,
    sandstone.roughnessMap,
    basalt.map,
    basalt.normalMap,
    basalt.roughnessMap,
    slateRoof.map,
    slateRoof.normalMap,
    slateRoof.roughnessMap,
    particleGlow,
    contactShadow,
  ];

  return {
    barkOak,
    barkBirch,
    stoneMoss,
    stoneGranite,
    runeStone,
    woodPlank,
    terrainDetail,
    leafCluster,
    pineBranch,
    crystalMap,
    sandstone,
    basalt,
    slateRoof,
    particleGlow,
    contactShadow,
    dispose: () => {
      for (const tex of all) {
        tex.dispose();
      }
    },
  };
}
