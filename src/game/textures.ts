import * as THREE from 'three';

function createCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAniso: number,
  isColor = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

export interface ProceduralTextures {
  ground: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  stucco: THREE.CanvasTexture;
  sandstone: THREE.CanvasTexture;
  riverWater: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  fabricBump: THREE.CanvasTexture;
  skinMicro: THREE.CanvasTexture;
  corrugated: THREE.CanvasTexture;
  cargoGreen: THREE.CanvasTexture;
  cargoOrange: THREE.CanvasTexture;
  helipad: THREE.CanvasTexture;
  woodRamp: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAniso: number, lowEnd = false): ProceduralTextures {
  const big = lowEnd ? 256 : 512;
  const med = lowEnd ? 128 : 256;
  const sm = lowEnd ? 64 : 128;
  const aniso = lowEnd ? Math.min(2, maxAniso) : maxAniso;

  // 1. Lush Indian Himalayan Valley Grass + golden soil patches
  const [gCanvas, gCtx] = createCanvas(big);
  gCtx.fillStyle = '#4e6c3a';
  gCtx.fillRect(0, 0, big, big);
  const gBlades = lowEnd ? 2200 : 8500;
  for (let i = 0; i < gBlades; i++) {
    const x = Math.random() * big;
    const y = Math.random() * big;
    const w = 1 + Math.random() * 5;
    const h = 1 + Math.random() * 8;
    const pick = Math.random();
    if (pick < 0.28) gCtx.fillStyle = 'rgba(128, 118, 76, 0.24)'; // warm Indian soil
    else if (pick < 0.65) gCtx.fillStyle = 'rgba(60, 90, 42, 0.30)'; // lush deep grass
    else if (pick < 0.90) gCtx.fillStyle = 'rgba(108, 138, 62, 0.26)'; // sunlit blades
    else gCtx.fillStyle = 'rgba(154, 146, 86, 0.2)'; // dry grass tips
    gCtx.fillRect(x, y, w, h);
  }
  for (let i = 0; i < 28; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const rad = 20 + Math.random() * 48;
    const grad = gCtx.createRadialGradient(x, y, 2, x, y, rad);
    grad.addColorStop(0, i % 2 === 0 ? 'rgba(136, 116, 74, 0.26)' : 'rgba(62, 92, 44, 0.24)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    gCtx.fillStyle = grad;
    gCtx.beginPath();
    gCtx.arc(x, y, rad, 0, Math.PI * 2);
    gCtx.fill();
  }
  const ground = finalizeTexture(gCanvas, 42, 42, aniso);

  // 2. Concrete barrier / bridge deck panels
  const [cCanvas, cCtx] = createCanvas(med);
  cCtx.fillStyle = '#9aa0a6';
  cCtx.fillRect(0, 0, med, med);
  for (let i = 0; i < 3200; i++) {
    const v = 128 + Math.floor(Math.random() * 52);
    cCtx.fillStyle = `rgba(${v},${v},${v},0.22)`;
    cCtx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  cCtx.strokeStyle = 'rgba(55, 65, 81, 0.36)';
  cCtx.lineWidth = 3;
  cCtx.strokeRect(2, 2, 124, 124);
  cCtx.strokeRect(130, 2, 124, 124);
  cCtx.strokeRect(2, 130, 124, 124);
  cCtx.strokeRect(130, 130, 124, 124);
  const concrete = finalizeTexture(cCanvas, 2, 1, aniso);

  // 3. Weathered Indian Concrete House Stucco Plaster
  const [sCanvas, sCtx] = createCanvas(med);
  sCtx.fillStyle = '#ded3be';
  sCtx.fillRect(0, 0, med, med);
  for (let i = 0; i < 2800; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    sCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,248,236,0.18)' : 'rgba(130,108,82,0.18)';
    sCtx.fillRect(x, y, 4, 4);
  }
  // Monsoon weathering streaks near roofline & base
  const topStreak = sCtx.createLinearGradient(0, 0, 0, 56);
  topStreak.addColorStop(0, 'rgba(84, 72, 58, 0.32)');
  topStreak.addColorStop(1, 'rgba(84, 72, 58, 0)');
  sCtx.fillStyle = topStreak;
  sCtx.fillRect(0, 0, 256, 56);
  const botStreak = sCtx.createLinearGradient(0, 256, 0, 198);
  botStreak.addColorStop(0, 'rgba(72, 62, 48, 0.35)');
  botStreak.addColorStop(1, 'rgba(72, 62, 48, 0)');
  sCtx.fillStyle = botStreak;
  sCtx.fillRect(0, 198, 256, 58);
  const stucco = finalizeTexture(sCanvas, 2, 1, aniso);

  // 4. Ancient Carved Indian Temple Sandstone (Mandir)
  const [ssCanvas, ssCtx] = createCanvas(med);
  ssCtx.fillStyle = '#c27a48';
  ssCtx.fillRect(0, 0, med, med);
  for (let row = 0; row < 8; row++) {
    const y = row * 32;
    ssCtx.fillStyle = row % 2 === 0 ? 'rgba(218, 152, 92, 0.25)' : 'rgba(148, 76, 38, 0.25)';
    ssCtx.fillRect(0, y, 256, 30);
    ssCtx.fillStyle = 'rgba(78, 36, 18, 0.45)';
    ssCtx.fillRect(0, y + 30, 256, 2);
    const offset = row % 2 === 0 ? 0 : 32;
    for (let x = offset; x < 256; x += 64) {
      ssCtx.fillRect(x, y, 2, 30);
      // Subtle carved diamond relief
      ssCtx.strokeStyle = 'rgba(254, 215, 170, 0.25)';
      ssCtx.lineWidth = 1.5;
      ssCtx.beginPath();
      ssCtx.moveTo(x + 32, y + 7);
      ssCtx.lineTo(x + 42, y + 15);
      ssCtx.lineTo(x + 32, y + 23);
      ssCtx.lineTo(x + 22, y + 15);
      ssCtx.closePath();
      ssCtx.stroke();
    }
  }
  const sandstone = finalizeTexture(ssCanvas, 2, 2, aniso);

  // 5. Flowing Himalayan Blue River (Nadi)
  const [rwCanvas, rwCtx] = createCanvas(big);
  const rwGrad = rwCtx.createLinearGradient(0, 0, big, 0);
  rwGrad.addColorStop(0.0, '#1e6f8c');
  rwGrad.addColorStop(0.25, '#0e7490');
  rwGrad.addColorStop(0.5, '#0891b2');
  rwGrad.addColorStop(0.75, '#0e7490');
  rwGrad.addColorStop(1.0, '#1e6f8c');
  rwCtx.fillStyle = rwGrad;
  rwCtx.fillRect(0, 0, big, big);
  const rwCount = lowEnd ? 140 : 420;
  for (let i = 0; i < rwCount; i++) {
    const x = Math.random() * big;
    const y = Math.random() * big;
    const w = (lowEnd ? 10 : 18) + Math.random() * (lowEnd ? 32 : 64);
    rwCtx.fillStyle = Math.random() > 0.4 ? 'rgba(186, 230, 253, 0.16)' : 'rgba(12, 74, 110, 0.22)';
    rwCtx.beginPath();
    rwCtx.ellipse(x, y, w, 2 + Math.random() * 4, 0, 0, Math.PI * 2);
    rwCtx.fill();
  }
  const riverWater = finalizeTexture(rwCanvas, 1, 8, aniso);

  // 6. Weathered Indian Asphalt Road
  const [aCanvas, aCtx] = createCanvas(256);
  aCtx.fillStyle = '#383d44';
  aCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3800; i++) {
    const v = 42 + Math.floor(Math.random() * 34);
    aCtx.fillStyle = `rgba(${v},${v},${v},0.4)`;
    aCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  // Dashed faded center divider line
  aCtx.fillStyle = 'rgba(248, 250, 252, 0.7)';
  for (let y = 16; y < 256; y += 64) {
    aCtx.fillRect(123, y, 10, 32);
  }
  const asphalt = finalizeTexture(aCanvas, 1, 24, aniso);

  // 7. Tactical Fabric Weave & Clothing Fold Bump Map (non-color!)
  const [fbCanvas, fbCtx] = createCanvas(med);
  fbCtx.fillStyle = '#808080';
  fbCtx.fillRect(0, 0, med, med);
  // Subtle micro ripstop weave
  for (let i = 0; i < med; i += 4) {
    fbCtx.fillStyle = i % 8 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    fbCtx.fillRect(i, 0, 2, med);
    fbCtx.fillRect(0, i, med, 2);
  }
  // Soft diagonal clothing drape/fold creases
  for (let i = 0; i < 16; i++) {
    const y = i * (med / 14) + Math.random() * 6;
    const g = fbCtx.createLinearGradient(0, y - 6, 0, y + 6);
    g.addColorStop(0, 'rgba(128,128,128,0)');
    g.addColorStop(0.45, 'rgba(40,40,40,0.38)');
    g.addColorStop(0.65, 'rgba(220,220,220,0.32)');
    g.addColorStop(1, 'rgba(128,128,128,0)');
    fbCtx.fillStyle = g;
    fbCtx.beginPath();
    fbCtx.moveTo(0, y);
    fbCtx.quadraticCurveTo(med / 2, y + (i % 2 === 0 ? 10 : -10), med, y);
    fbCtx.lineTo(med, y + 10);
    fbCtx.lineTo(0, y + 10);
    fbCtx.closePath();
    fbCtx.fill();
  }
  const fabricBump = finalizeTexture(fbCanvas, 2, 2, aniso, false);

  // 8. Subtle Organic Skin Micro-Grain Bump Map
  const [skCanvas, skCtx] = createCanvas(sm);
  skCtx.fillStyle = '#808080';
  skCtx.fillRect(0, 0, sm, sm);
  const skDots = lowEnd ? 500 : 2000;
  for (let i = 0; i < skDots; i++) {
    const v = 114 + Math.floor(Math.random() * 28);
    skCtx.fillStyle = `rgb(${v},${v},${v})`;
    skCtx.fillRect(Math.random() * sm, Math.random() * sm, 2, 2);
  }
  const skinMicro = finalizeTexture(skCanvas, 2, 2, maxAniso, false);

  // 9. Corrugated steel roof / hangar wall
  const [rCanvas, rCtx] = createCanvas(256);
  for (let x = 0; x < 256; x += 16) {
    const grad = rCtx.createLinearGradient(x, 0, x + 16, 0);
    grad.addColorStop(0, '#475569');
    grad.addColorStop(0.5, '#64748b');
    grad.addColorStop(1, '#334155');
    rCtx.fillStyle = grad;
    rCtx.fillRect(x, 0, 16, 256);
  }
  const corrugated = finalizeTexture(rCanvas, 3, 2, maxAniso);

  // 10. Cargo containers
  const makeCargo = (base: string, dark: string, light: string) => {
    const [canvas, ctx] = createCanvas(256);
    for (let x = 0; x < 256; x += 16) {
      const grad = ctx.createLinearGradient(x, 0, x + 16, 0);
      grad.addColorStop(0, dark);
      grad.addColorStop(0.45, base);
      grad.addColorStop(0.65, light);
      grad.addColorStop(1, dark);
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, 16, 256);
    }
    ctx.strokeStyle = 'rgba(15,23,42,0.5)';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 246, 246);
    return finalizeTexture(canvas, 1, 1, maxAniso);
  };
  const cargoGreen = makeCargo('#3f6212', '#2b420c', '#4d7c0f');
  const cargoOrange = makeCargo('#c2410c', '#7c2d12', '#ea580c');

  // 11. Helipad asphalt decal (used for Lobby center showcase plaza)
  const [hCanvas, hCtx] = createCanvas(512);
  hCtx.fillStyle = '#374151';
  hCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4000; i++) {
    hCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    hCtx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  hCtx.strokeStyle = '#f59e0b';
  hCtx.lineWidth = 18;
  hCtx.beginPath();
  hCtx.arc(256, 256, 200, 0, Math.PI * 2);
  hCtx.stroke();
  hCtx.strokeStyle = 'rgba(248, 250, 252, 0.9)';
  hCtx.lineWidth = 10;
  hCtx.beginPath();
  hCtx.arc(256, 256, 170, 0, Math.PI * 2);
  hCtx.stroke();
  hCtx.fillStyle = '#f8fafc';
  hCtx.fillRect(176, 146, 36, 220);
  hCtx.fillRect(300, 146, 36, 220);
  hCtx.fillRect(176, 238, 160, 36);
  const helipad = finalizeTexture(hCanvas, 1, 1, maxAniso);
  helipad.wrapS = THREE.ClampToEdgeWrapping;
  helipad.wrapT = THREE.ClampToEdgeWrapping;

  // 12. Wood / steel ramp decking
  const [wCanvas, wCtx] = createCanvas(256);
  wCtx.fillStyle = '#6b5b47';
  wCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    wCtx.fillStyle = y % 64 === 0 ? '#78654e' : '#5e4f3d';
    wCtx.fillRect(0, y, 256, 29);
    wCtx.fillStyle = 'rgba(20, 16, 12, 0.5)';
    wCtx.fillRect(0, y + 29, 256, 3);
  }
  wCtx.fillStyle = '#f59e0b';
  wCtx.fillRect(0, 0, 18, 256);
  wCtx.fillRect(238, 0, 18, 256);
  const woodRamp = finalizeTexture(wCanvas, 1, 2, maxAniso);

  // 13. Soft radial contact shadow
  const [csCanvas, csCtx] = createCanvas(128);
  const csGrad = csCtx.createRadialGradient(64, 64, 6, 64, 64, 58);
  csGrad.addColorStop(0, 'rgba(0,0,0,0.52)');
  csGrad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  csGrad.addColorStop(1, 'rgba(0,0,0,0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(csCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  return {
    ground,
    concrete,
    stucco,
    sandstone,
    riverWater,
    asphalt,
    fabricBump,
    skinMicro,
    corrugated,
    cargoGreen,
    cargoOrange,
    helipad,
    woodRamp,
    contactShadow,
    dispose: () => {
      ground.dispose();
      concrete.dispose();
      stucco.dispose();
      sandstone.dispose();
      riverWater.dispose();
      asphalt.dispose();
      fabricBump.dispose();
      skinMicro.dispose();
      corrugated.dispose();
      cargoGreen.dispose();
      cargoOrange.dispose();
      helipad.dispose();
      woodRamp.dispose();
      contactShadow.dispose();
    },
  };
}
