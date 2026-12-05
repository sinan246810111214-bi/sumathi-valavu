import * as THREE from 'three';

export interface ProceduralTextureSet {
  roadAlbedo: THREE.CanvasTexture;
  roadRoughness: THREE.CanvasTexture;
  roadNormal: THREE.CanvasTexture;
  forestFloor: THREE.CanvasTexture;
  forestFloorNormal: THREE.CanvasTexture;
  forestFloorRoughness: THREE.CanvasTexture;
  rubberBark: THREE.CanvasTexture;
  rubberBarkNormal: THREE.CanvasTexture;
  mossConcrete: THREE.CanvasTexture;
  mossConcreteNormal: THREE.CanvasTexture;
  rustedTin: THREE.CanvasTexture;
  rustedTinNormal: THREE.CanvasTexture;
  carvedStone: THREE.CanvasTexture;
  carvedStoneNormal: THREE.CanvasTexture;
  foliageCluster: THREE.CanvasTexture;
  palmFrond: THREE.CanvasTexture;
  waitingShedSign: THREE.CanvasTexture;
  thattukadaSign: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  mistParticle: THREE.CanvasTexture;
  fireflySprite: THREE.CanvasTexture;
  moonHalo: THREE.CanvasTexture;
  beamGradient: THREE.CanvasTexture;
  rainDrop: THREE.CanvasTexture;
  createMilestoneTexture: (meterLabel: string) => THREE.CanvasTexture;
  dispose: () => void;
}

function createCanvas(
  w: number,
  h: number
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(2, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a tileable tangent-space Normal Map (RGB) from a grayscale height canvas
 * using a Sobel kernel so headlights, moonlight, and streetlights catch realistic micro-relief.
 */
function heightCanvasToNormalCanvas(
  heightCanvas: HTMLCanvasElement,
  strength: number
): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const [outC, outCtx] = createCanvas(w, h);
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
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

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return outC;
}

export function createProceduralTextures(
  maxAnisotropy: number
): ProceduralTextureSet {
  const all: THREE.Texture[] = [];

  // 1. Photorealistic Rain-Slicked Midnight Kerala Tar Road (Albedo + Puddle Roughness + Sobel Normal)
  const [roadC, rCtx] = createCanvas(512, 512);
  rCtx.fillStyle = '#12151a';
  rCtx.fillRect(0, 0, 512, 512);

  // Damp muddy laterite shoulder bleeding into glossy wet tire tracks
  const trackGrad = rCtx.createLinearGradient(0, 0, 512, 0);
  trackGrad.addColorStop(0.0, '#231912');
  trackGrad.addColorStop(0.07, '#1a1816');
  trackGrad.addColorStop(0.14, '#13171d');
  trackGrad.addColorStop(0.29, '#0b0e13');
  trackGrad.addColorStop(0.5, '#171b22');
  trackGrad.addColorStop(0.71, '#0b0e13');
  trackGrad.addColorStop(0.86, '#13171d');
  trackGrad.addColorStop(0.93, '#1a1816');
  trackGrad.addColorStop(1.0, '#231912');
  rCtx.fillStyle = trackGrad;
  rCtx.fillRect(0, 0, 512, 512);

  // Crushed dark granite asphalt aggregate & specular grit
  for (let i = 0; i < 18000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 12 + Math.floor(Math.random() * 26);
    const tint = Math.random() > 0.85 ? 8 : 0;
    rCtx.fillStyle = `rgb(${v + tint},${v + 2 + tint},${v + 5 + tint})`;
    rCtx.fillRect(x, y, 2, 2);
  }

  // Scattered wet fallen leaves near road edges
  for (let i = 0; i < 120; i++) {
    const onLeft = Math.random() < 0.5;
    const lx = onLeft ? 8 + Math.random() * 72 : 432 + Math.random() * 72;
    const ly = Math.random() * 512;
    rCtx.fillStyle = Math.random() > 0.5 ? 'rgba(34, 24, 15, 0.72)' : 'rgba(22, 32, 18, 0.65)';
    rCtx.save();
    rCtx.translate(lx, ly);
    rCtx.rotate(Math.random() * Math.PI);
    rCtx.beginPath();
    rCtx.ellipse(0, 0, 4.5, 2.2, 0, 0, Math.PI * 2);
    rCtx.fill();
    rCtx.restore();
  }

  // Hairline tar cracks & dark bitumen patch seams
  rCtx.strokeStyle = 'rgba(4, 6, 9, 0.68)';
  rCtx.lineWidth = 1.4;
  for (let i = 0; i < 16; i++) {
    let cx = 56 + Math.random() * 400;
    let cy = Math.random() * 512;
    rCtx.beginPath();
    rCtx.moveTo(cx, cy);
    for (let s = 0; s < 7; s++) {
      cx += (Math.random() - 0.5) * 26;
      cy += 10 + Math.random() * 24;
      rCtx.lineTo(cx, cy);
    }
    rCtx.stroke();
  }

  // Worn reflective white edge lines & weathered dashed amber center line
  rCtx.fillStyle = 'rgba(186, 194, 204, 0.42)';
  rCtx.fillRect(44, 0, 7, 512);
  rCtx.fillRect(461, 0, 7, 512);
  // Subtle wear breaks on paint
  rCtx.fillStyle = 'rgba(14, 17, 22, 0.45)';
  for (let i = 0; i < 38; i++) {
    rCtx.fillRect(43, Math.random() * 512, 9, 3 + Math.random() * 8);
    rCtx.fillRect(460, Math.random() * 512, 9, 3 + Math.random() * 8);
  }
  rCtx.fillStyle = 'rgba(222, 188, 96, 0.46)';
  for (let y = 16; y < 512; y += 128) {
    rCtx.fillRect(252, y, 8, 66);
  }

  // Organic rain-slicked roughness map (lower values = mirror-glossy wet tire ruts & puddles)
  const [roughC, rgCtx] = createCanvas(512, 512);
  rgCtx.fillStyle = '#808080';
  rgCtx.fillRect(0, 0, 512, 512);

  const rTrack = rgCtx.createLinearGradient(0, 0, 512, 0);
  rTrack.addColorStop(0.0, '#dcdcdc');
  rTrack.addColorStop(0.11, '#787878');
  rTrack.addColorStop(0.28, '#242424');
  rTrack.addColorStop(0.5, '#626262');
  rTrack.addColorStop(0.72, '#242424');
  rTrack.addColorStop(0.89, '#787878');
  rTrack.addColorStop(1.0, '#dcdcdc');
  rgCtx.fillStyle = rTrack;
  rgCtx.fillRect(0, 0, 512, 512);

  // Soft feathered rain puddle streaks (no harsh circular borders)
  for (let i = 0; i < 55; i++) {
    const px = 60 + Math.random() * 392;
    const py = Math.random() * 512;
    const rad = 22 + Math.random() * 68;
    const grad = rgCtx.createRadialGradient(px, py, 2, px, py, rad);
    grad.addColorStop(0, 'rgba(14, 14, 14, 0.62)');
    grad.addColorStop(0.5, 'rgba(38, 38, 38, 0.28)');
    grad.addColorStop(1, 'rgba(110, 110, 110, 0)');
    rgCtx.fillStyle = grad;
    rgCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }

  // Road heightmap -> Sobel Normal Map (gives realistic wet asphalt micro-sparkle)
  const [roadHeightC, rhCtx] = createCanvas(256, 256);
  rhCtx.fillStyle = '#808080';
  rhCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 11000; i++) {
    const v = 72 + Math.floor(Math.random() * 112);
    rhCtx.fillStyle = `rgb(${v},${v},${v})`;
    rhCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  // Smooth out puddle valleys in heightmap
  for (let i = 0; i < 18; i++) {
    const px = 32 + Math.random() * 192;
    const py = Math.random() * 256;
    const rad = 14 + Math.random() * 28;
    const g = rhCtx.createRadialGradient(px, py, 2, px, py, rad);
    g.addColorStop(0, 'rgba(128,128,128,0.85)');
    g.addColorStop(1, 'rgba(128,128,128,0)');
    rhCtx.fillStyle = g;
    rhCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }
  const roadNormC = heightCanvasToNormalCanvas(roadHeightC, 0.75);

  const roadAlbedo = finalizeTexture(roadC, true, maxAnisotropy, 1, 78);
  const roadRoughness = finalizeTexture(roughC, false, maxAnisotropy, 1, 78);
  const roadNormal = finalizeTexture(roadNormC, false, maxAnisotropy, 1, 78);
  all.push(roadAlbedo, roadRoughness, roadNormal);

  // 2. Forest Floor (wet Kerala laterite soil + fallen rubber leaves + damp mud roughness + Sobel normal)
  const [floorC, fCtx] = createCanvas(256, 256);
  const [floorHC, fhCtx] = createCanvas(256, 256);
  const [floorRC, frgCtx] = createCanvas(256, 256);
  fCtx.fillStyle = '#181c14';
  fCtx.fillRect(0, 0, 256, 256);
  fhCtx.fillStyle = '#808080';
  fhCtx.fillRect(0, 0, 256, 256);
  frgCtx.fillStyle = '#e0e0e0';
  frgCtx.fillRect(0, 0, 256, 256);

  // Damp muddy laterite & dark moss pockets (matte-damp earth without harsh low-poly glare)
  for (let i = 0; i < 36; i++) {
    const px = Math.random() * 256;
    const py = Math.random() * 256;
    const rad = 14 + Math.random() * 34;
    const isMud = Math.random() < 0.48;
    const grad = fCtx.createRadialGradient(px, py, 2, px, py, rad);
    grad.addColorStop(0, isMud ? 'rgba(42, 26, 17, 0.72)' : 'rgba(20, 34, 18, 0.68)');
    grad.addColorStop(1, 'rgba(20, 24, 16, 0)');
    fCtx.fillStyle = grad;
    fCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);

    if (isMud) {
      const rGrad = frgCtx.createRadialGradient(px, py, 2, px, py, rad * 0.85);
      rGrad.addColorStop(0, 'rgba(156, 156, 156, 0.55)');
      rGrad.addColorStop(1, 'rgba(224, 224, 224, 0)');
      frgCtx.fillStyle = rGrad;
      frgCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }
  }

  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const pick = Math.random();
    if (pick < 0.38) fCtx.fillStyle = '#1d2a16';
    else if (pick < 0.72) fCtx.fillStyle = '#2d1e14';
    else fCtx.fillStyle = '#10170e';
    fCtx.fillRect(x, y, 3, 2);

    const hv = 62 + Math.floor(Math.random() * 130);
    fhCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    fhCtx.fillRect(x, y, 3, 2);
  }

  // Scattered fallen wet leaves on the forest edge
  for (let i = 0; i < 85; i++) {
    const lx = Math.random() * 256;
    const ly = Math.random() * 256;
    fCtx.save();
    fCtx.translate(lx, ly);
    fCtx.rotate(Math.random() * Math.PI);
    fCtx.fillStyle = Math.random() > 0.45 ? 'rgba(48, 32, 18, 0.78)' : 'rgba(26, 40, 20, 0.72)';
    fCtx.beginPath();
    fCtx.ellipse(0, 0, 4.5, 2.0, 0, 0, Math.PI * 2);
    fCtx.fill();
    fCtx.restore();
  }

  const floorNormC = heightCanvasToNormalCanvas(floorHC, 1.85);
  const forestFloor = finalizeTexture(floorC, true, maxAnisotropy, 38, 102);
  const forestFloorNormal = finalizeTexture(floorNormC, false, maxAnisotropy, 38, 102);
  const forestFloorRoughness = finalizeTexture(floorRC, false, maxAnisotropy, 38, 102);
  all.push(forestFloor, forestFloorNormal, forestFloorRoughness);

  // 3. Rubber Tree Bark Albedo + Normal Map (mottled Kerala bark + moss + diagonal latex scar)
  const [barkC, bkCtx] = createCanvas(256, 256);
  const [barkHC, bkhCtx] = createCanvas(256, 256);
  bkCtx.fillStyle = '#2d2a24';
  bkCtx.fillRect(0, 0, 256, 256);
  bkhCtx.fillStyle = '#808080';
  bkhCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 28 + Math.floor(Math.random() * 38);
    bkCtx.fillStyle = `rgb(${v + 5},${v + 2},${v - 2})`;
    bkCtx.fillRect(x, y, 3, 18);
    const hv = 85 + Math.floor(Math.random() * 90);
    bkhCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    bkhCtx.fillRect(x, y, 3, 18);
  }
  // Damp lichen & moss patches
  for (let i = 0; i < 46; i++) {
    bkCtx.fillStyle =
      Math.random() > 0.4
        ? 'rgba(36, 62, 34, 0.42)'
        : 'rgba(130, 138, 120, 0.2)';
    bkCtx.beginPath();
    bkCtx.arc(
      Math.random() * 256,
      Math.random() * 256,
      8 + Math.random() * 14,
      0,
      Math.PI * 2
    );
    bkCtx.fill();
  }
  // Signature diagonal rubber-tapping cut + white latex trickle
  bkCtx.strokeStyle = 'rgba(218, 212, 196, 0.68)';
  bkCtx.lineWidth = 4;
  bkCtx.beginPath();
  bkCtx.moveTo(16, 148);
  bkCtx.lineTo(240, 206);
  bkCtx.stroke();
  bkhCtx.strokeStyle = '#303030';
  bkhCtx.lineWidth = 5;
  bkhCtx.beginPath();
  bkhCtx.moveTo(16, 148);
  bkhCtx.lineTo(240, 206);
  bkhCtx.stroke();

  const barkNormC = heightCanvasToNormalCanvas(barkHC, 2.6);
  const rubberBark = finalizeTexture(barkC, true, maxAnisotropy, 1, 2);
  const rubberBarkNormal = finalizeTexture(barkNormC, false, maxAnisotropy, 1, 2);
  all.push(rubberBark, rubberBarkNormal);

  // 4. Weathered Moss-Stained Concrete + Normal Map
  const [concC, cCtx] = createCanvas(256, 256);
  const [concHC, chCtx] = createCanvas(256, 256);
  cCtx.fillStyle = '#565852';
  cCtx.fillRect(0, 0, 256, 256);
  chCtx.fillStyle = '#808080';
  chCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 58 + Math.floor(Math.random() * 40);
    cCtx.fillStyle = `rgb(${v},${v},${v - 3})`;
    cCtx.fillRect(x, y, 3, 3);
    const hv = 90 + Math.floor(Math.random() * 76);
    chCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    chCtx.fillRect(x, y, 3, 3);
  }
  for (let i = 0; i < 28; i++) {
    const x = Math.random() * 256;
    const h = 45 + Math.random() * 165;
    const g = cCtx.createLinearGradient(x, 0, x, h);
    g.addColorStop(0, 'rgba(24, 48, 22, 0.78)');
    g.addColorStop(1, 'rgba(24, 48, 22, 0)');
    cCtx.fillStyle = g;
    cCtx.fillRect(x, 0, 8 + Math.random() * 14, h);
  }
  const concNormC = heightCanvasToNormalCanvas(concHC, 2.0);
  const mossConcrete = finalizeTexture(concC, true, maxAnisotropy, 2, 1);
  const mossConcreteNormal = finalizeTexture(concNormC, false, maxAnisotropy, 2, 1);
  all.push(mossConcrete, mossConcreteNormal);

  // 5. Corrugated Rusted Tin Roof + Normal Map
  const [tinC, tCtx] = createCanvas(256, 256);
  const [tinHC, thCtx] = createCanvas(256, 256);
  tCtx.fillStyle = '#3a3430';
  tCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    const g = tCtx.createLinearGradient(x, 0, x + 16, 0);
    g.addColorStop(0, '#201c1a');
    g.addColorStop(0.5, '#62574e');
    g.addColorStop(1, '#201c1a');
    tCtx.fillStyle = g;
    tCtx.fillRect(x, 0, 16, 256);

    const hg = thCtx.createLinearGradient(x, 0, x + 16, 0);
    hg.addColorStop(0, '#282828');
    hg.addColorStop(0.5, '#e8e8e8');
    hg.addColorStop(1, '#282828');
    thCtx.fillStyle = hg;
    thCtx.fillRect(x, 0, 16, 256);
  }
  for (let i = 0; i < 160; i++) {
    const rx = Math.random() * 256;
    const ry = Math.random() * 256;
    tCtx.fillStyle = 'rgba(116, 48, 20, 0.44)';
    tCtx.fillRect(rx, ry, 12, 20);
    thCtx.fillStyle = 'rgba(110, 110, 110, 0.25)';
    thCtx.fillRect(rx, ry, 8, 14);
  }
  const tinNormC = heightCanvasToNormalCanvas(tinHC, 2.2);
  const rustedTin = finalizeTexture(tinC, true, maxAnisotropy, 2, 2);
  const rustedTinNormal = finalizeTexture(tinNormC, false, maxAnisotropy, 2, 2);
  all.push(rustedTin, rustedTinNormal);

  // 6. Ancient Carved Granite Stone (Kalvilakku / Kavu / Roadside Boulders) + Normal Map
  const [stoneC, sCtx] = createCanvas(256, 256);
  const [stoneHC, sh2Ctx] = createCanvas(256, 256);
  sCtx.fillStyle = '#3c3e3b';
  sCtx.fillRect(0, 0, 256, 256);
  sh2Ctx.fillStyle = '#808080';
  sh2Ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 38 + Math.floor(Math.random() * 48);
    sCtx.fillStyle = `rgb(${v},${v + 2},${v})`;
    sCtx.fillRect(x, y, 2, 2);
    const hv = 65 + Math.floor(Math.random() * 125);
    sh2Ctx.fillStyle = `rgb(${hv},${hv},${hv})`;
    sh2Ctx.fillRect(x, y, 2, 2);
  }
  // Damp Kerala monsoon moss streaks on stone
  for (let i = 0; i < 24; i++) {
    sCtx.fillStyle = 'rgba(28, 48, 24, 0.42)';
    sCtx.beginPath();
    sCtx.arc(Math.random() * 256, Math.random() * 256, 10 + Math.random() * 18, 0, Math.PI * 2);
    sCtx.fill();
  }
  const stoneNormC = heightCanvasToNormalCanvas(stoneHC, 2.1);
  const carvedStone = finalizeTexture(stoneC, true, maxAnisotropy, 1, 1);
  const carvedStoneNormal = finalizeTexture(stoneNormC, false, maxAnisotropy, 1, 1);
  all.push(carvedStone, carvedStoneNormal);

  // 7. Alpha-Cutout Tropical Leaf Cluster Texture (for realistic rubber crowns & ferns)
  const [folC, flCtx] = createCanvas(256, 256);
  flCtx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 85; i++) {
    const ang = (i / 85) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
    const dist = Math.random() * 88;
    const cx = 128 + Math.cos(ang) * dist;
    const cy = 128 + Math.sin(ang) * dist;
    const len = 26 + Math.random() * 26;
    const wid = 8 + Math.random() * 8;

    flCtx.save();
    flCtx.translate(cx, cy);
    flCtx.rotate(ang + (Math.random() - 0.5) * 0.9);
    const shade = 26 + Math.floor(Math.random() * 34);
    flCtx.fillStyle = `rgb(${Math.round(shade * 0.55)}, ${Math.round(
      shade * 1.15
    )}, ${Math.round(shade * 0.58)})`;
    flCtx.beginPath();
    flCtx.ellipse(0, 0, len, wid, 0, 0, Math.PI * 2);
    flCtx.fill();
    // Subtle leaf midrib vein
    flCtx.strokeStyle = 'rgba(72, 118, 66, 0.35)';
    flCtx.lineWidth = 1;
    flCtx.beginPath();
    flCtx.moveTo(-len * 0.8, 0);
    flCtx.lineTo(len * 0.8, 0);
    flCtx.stroke();
    flCtx.restore();
  }
  const foliageCluster = finalizeTexture(folC, true, maxAnisotropy, 1, 1);
  foliageCluster.wrapS = THREE.ClampToEdgeWrapping;
  foliageCluster.wrapT = THREE.ClampToEdgeWrapping;
  all.push(foliageCluster);

  // 8. Alpha-Cutout Kerala Coconut Palm Frond Texture (feathered leaflets along spine)
  const [frondC, frCtx] = createCanvas(128, 256);
  frCtx.clearRect(0, 0, 128, 256);
  // Central frond rachis stem
  frCtx.strokeStyle = '#334828';
  frCtx.lineWidth = 4;
  frCtx.beginPath();
  frCtx.moveTo(64, 254);
  frCtx.lineTo(64, 8);
  frCtx.stroke();
  // Pinnate drooping leaflets on both sides
  for (let y = 16; y < 246; y += 7) {
    const t = y / 256; // 0 = tip, 1 = base
    const span = Math.sin(t * Math.PI) * 56 + 6;
    const shade = 26 + Math.floor((1 - t) * 24);
    frCtx.fillStyle = `rgb(${Math.round(shade * 0.58)}, ${Math.round(
      shade * 1.15
    )}, ${Math.round(shade * 0.52)})`;
    for (const dir of [-1, 1]) {
      frCtx.beginPath();
      frCtx.moveTo(64, y);
      frCtx.quadraticCurveTo(
        64 + dir * span * 0.55,
        y - 5,
        64 + dir * span,
        y + 5
      );
      frCtx.quadraticCurveTo(64 + dir * span * 0.5, y + 3, 64, y + 4);
      frCtx.closePath();
      frCtx.fill();
    }
  }
  const palmFrond = finalizeTexture(frondC, true, maxAnisotropy, 1, 1);
  palmFrond.wrapS = THREE.ClampToEdgeWrapping;
  palmFrond.wrapT = THREE.ClampToEdgeWrapping;
  all.push(palmFrond);

  // 9. Waiting Shed Malayalam Signboard
  const [signC, sgCtx] = createCanvas(512, 128);
  sgCtx.fillStyle = '#1c2a3a';
  sgCtx.fillRect(0, 0, 512, 128);
  sgCtx.strokeStyle = '#9aa8b8';
  sgCtx.lineWidth = 6;
  sgCtx.strokeRect(8, 8, 496, 112);
  sgCtx.fillStyle = '#d7d5cc';
  sgCtx.font = 'bold 34px "Noto Sans Malayalam", sans-serif';
  sgCtx.textAlign = 'center';
  sgCtx.textBaseline = 'middle';
  sgCtx.fillText('സുമതി വളവ് · ബസ് സ്റ്റോപ്പ്', 256, 54);
  sgCtx.fillStyle = '#8b99a8';
  sgCtx.font = '600 18px monospace';
  sgCtx.fillText('SUMATHI VALAVU · 200M', 256, 94);
  const waitingShedSign = finalizeTexture(signC, true, maxAnisotropy, 1, 1);
  waitingShedSign.wrapS = THREE.ClampToEdgeWrapping;
  waitingShedSign.wrapT = THREE.ClampToEdgeWrapping;
  all.push(waitingShedSign);

  // 10. Thattukada Warm Signboard
  const [tkC, tkCtx] = createCanvas(512, 128);
  tkCtx.fillStyle = '#3b150e';
  tkCtx.fillRect(0, 0, 512, 128);
  tkCtx.strokeStyle = '#f2b84b';
  tkCtx.lineWidth = 6;
  tkCtx.strokeRect(8, 8, 496, 112);
  tkCtx.fillStyle = '#ffe5a3';
  tkCtx.font = 'bold 38px "Noto Sans Malayalam", sans-serif';
  tkCtx.textAlign = 'center';
  tkCtx.textBaseline = 'middle';
  tkCtx.fillText('ചായ & തട്ടുകട · 24 മണിക്കൂർ', 256, 54);
  tkCtx.fillStyle = '#f2b84b';
  tkCtx.font = '600 18px monospace';
  tkCtx.fillText('MAIN ROAD · SAFE ZONE', 256, 94);
  const thattukadaSign = finalizeTexture(tkC, true, maxAnisotropy, 1, 1);
  thattukadaSign.wrapS = THREE.ClampToEdgeWrapping;
  thattukadaSign.wrapT = THREE.ClampToEdgeWrapping;
  all.push(thattukadaSign);

  // 11. Soft Radial Contact Shadow Disc
  const [shC, shCtx] = createCanvas(128, 128);
  const shGrad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(0,0,0,0.75)');
  shGrad.addColorStop(0.55, 'rgba(0,0,0,0.36)');
  shGrad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = finalizeTexture(shC, false, 1, 1, 1);
  contactShadow.wrapS = THREE.ClampToEdgeWrapping;
  contactShadow.wrapT = THREE.ClampToEdgeWrapping;
  all.push(contactShadow);

  // 12. Soft Mist Particle Sprite
  const [mistC, mCtx] = createCanvas(128, 128);
  const mGrad = mCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
  mGrad.addColorStop(0, 'rgba(188, 208, 232, 0.34)');
  mGrad.addColorStop(0.5, 'rgba(155, 178, 204, 0.14)');
  mGrad.addColorStop(1, 'rgba(155, 178, 204, 0)');
  mCtx.fillStyle = mGrad;
  mCtx.fillRect(0, 0, 128, 128);
  const mistParticle = finalizeTexture(mistC, true, 1, 1, 1);
  mistParticle.wrapS = THREE.ClampToEdgeWrapping;
  mistParticle.wrapT = THREE.ClampToEdgeWrapping;
  all.push(mistParticle);

  // 13. Warm Forest Firefly Glow Sprite
  const [ffC, ffCtx] = createCanvas(64, 64);
  const ffGrad = ffCtx.createRadialGradient(32, 32, 2, 32, 32, 28);
  ffGrad.addColorStop(0, 'rgba(255, 246, 170, 1.0)');
  ffGrad.addColorStop(0.32, 'rgba(218, 232, 102, 0.65)');
  ffGrad.addColorStop(1, 'rgba(140, 190, 50, 0)');
  ffCtx.fillStyle = ffGrad;
  ffCtx.fillRect(0, 0, 64, 64);
  const fireflySprite = finalizeTexture(ffC, true, 1, 1, 1);
  fireflySprite.wrapS = THREE.ClampToEdgeWrapping;
  fireflySprite.wrapT = THREE.ClampToEdgeWrapping;
  all.push(fireflySprite);

  // 14. Misty Midnight Moon + Lunar Cloud Halo
  const [moonC, mnCtx] = createCanvas(256, 256);
  const halo = mnCtx.createRadialGradient(128, 128, 18, 128, 128, 124);
  halo.addColorStop(0, 'rgba(220, 235, 255, 0.96)');
  halo.addColorStop(0.16, 'rgba(176, 205, 242, 0.58)');
  halo.addColorStop(0.45, 'rgba(92, 128, 176, 0.22)');
  halo.addColorStop(1, 'rgba(20, 32, 54, 0)');
  mnCtx.fillStyle = halo;
  mnCtx.fillRect(0, 0, 256, 256);

  // Crisp full moon disc with subtle craters
  mnCtx.fillStyle = 'rgba(235, 244, 255, 0.92)';
  mnCtx.beginPath();
  mnCtx.arc(128, 128, 22, 0, Math.PI * 2);
  mnCtx.fill();
  mnCtx.fillStyle = 'rgba(165, 185, 212, 0.35)';
  mnCtx.beginPath();
  mnCtx.arc(122, 123, 6, 0, Math.PI * 2);
  mnCtx.arc(135, 132, 4.5, 0, Math.PI * 2);
  mnCtx.arc(127, 136, 3.5, 0, Math.PI * 2);
  mnCtx.fill();

  const moonHalo = finalizeTexture(moonC, true, 1, 1, 1);
  moonHalo.wrapS = THREE.ClampToEdgeWrapping;
  moonHalo.wrapT = THREE.ClampToEdgeWrapping;
  all.push(moonHalo);

  // 15. Soft Volumetric Beam Gradient (grayscale RGB for Three.js alphaMap)
  const [beamC, bmCtx] = createCanvas(64, 256);
  bmCtx.fillStyle = '#000000';
  bmCtx.fillRect(0, 0, 64, 256);
  const bmGrad = bmCtx.createLinearGradient(0, 0, 0, 256);
  bmGrad.addColorStop(0.0, '#000000');
  bmGrad.addColorStop(0.14, '#707070');
  bmGrad.addColorStop(0.45, '#2a2a2a');
  bmGrad.addColorStop(1.0, '#000000');
  bmCtx.fillStyle = bmGrad;
  bmCtx.fillRect(0, 0, 64, 256);
  const beamGradient = finalizeTexture(beamC, false, 1, 1, 1);
  beamGradient.wrapS = THREE.ClampToEdgeWrapping;
  beamGradient.wrapT = THREE.ClampToEdgeWrapping;
  all.push(beamGradient);

  // Lightweight vertical rain streak point-sprite texture (single THREE.Points buffer)
  const [rainC, rnCtx] = createCanvas(32, 64);
  rnCtx.clearRect(0, 0, 32, 64);
  const rnGrad = rnCtx.createLinearGradient(16, 0, 16, 64);
  rnGrad.addColorStop(0, 'rgba(180, 210, 238, 0)');
  rnGrad.addColorStop(0.25, 'rgba(185, 214, 240, 0.72)');
  rnGrad.addColorStop(0.85, 'rgba(215, 234, 250, 0.95)');
  rnGrad.addColorStop(1, 'rgba(215, 234, 250, 0)');
  rnCtx.fillStyle = rnGrad;
  rnCtx.fillRect(14, 2, 4, 60);
  const rainDrop = new THREE.CanvasTexture(rainC);
  rainDrop.colorSpace = THREE.SRGBColorSpace;
  rainDrop.generateMipmaps = false;
  rainDrop.minFilter = THREE.LinearFilter;
  rainDrop.anisotropy = 1;
  rainDrop.needsUpdate = true;
  all.push(rainDrop);

  const createMilestoneTexture = (meterLabel: string): THREE.CanvasTexture => {
    const [msC, msCtx] = createCanvas(128, 192);
    // Classic Indian highway yellow crown + weathered white base
    msCtx.fillStyle = '#c89b28';
    msCtx.fillRect(0, 0, 128, 66);
    msCtx.fillStyle = '#d4d0c5';
    msCtx.fillRect(0, 66, 128, 126);
    // Dirt & moss splash near bottom
    const dirt = msCtx.createLinearGradient(0, 140, 0, 192);
    dirt.addColorStop(0, 'rgba(42, 34, 22, 0)');
    dirt.addColorStop(1, 'rgba(38, 30, 20, 0.72)');
    msCtx.fillStyle = dirt;
    msCtx.fillRect(0, 140, 128, 52);

    msCtx.fillStyle = '#171614';
    msCtx.font = 'bold 28px monospace';
    msCtx.textAlign = 'center';
    msCtx.textBaseline = 'middle';
    msCtx.fillText(meterLabel, 64, 118);
    msCtx.font = 'bold 16px sans-serif';
    msCtx.fillText('KM', 64, 38);

    const tex = finalizeTexture(msC, true, maxAnisotropy, 1, 1);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    all.push(tex);
    return tex;
  };

  return {
    roadAlbedo,
    roadRoughness,
    roadNormal,
    forestFloor,
    forestFloorNormal,
    forestFloorRoughness,
    rubberBark,
    rubberBarkNormal,
    mossConcrete,
    mossConcreteNormal,
    rustedTin,
    rustedTinNormal,
    carvedStone,
    carvedStoneNormal,
    foliageCluster,
    palmFrond,
    waitingShedSign,
    thattukadaSign,
    contactShadow,
    mistParticle,
    fireflySprite,
    moonHalo,
    beamGradient,
    rainDrop,
    createMilestoneTexture,
    dispose: () => {
      for (const t of all) t.dispose();
    },
  };
}
