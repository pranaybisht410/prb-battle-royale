import * as THREE from 'three';
import { ProceduralTextures } from './textures';
import { IndoorLootKind, MapZoneLabel, RadarBox } from './types';

export interface SolidBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  isCover?: boolean;
}

export interface RampDef {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  startY: number;
  endY: number;
  axis: 'x' | 'z';
  dir: 1 | -1; // +1 slopes upward along +axis, -1 along -axis
}

export interface LootCrateSpawn {
  x: number;
  y: number;
  z: number;
  kind: IndoorLootKind;
}

export interface BuiltWorld {
  group: THREE.Group;
  arenaRadius: number;
  waterTex?: THREE.CanvasTexture;
  solidBoxes: SolidBox[];
  ramps: RampDef[];
  radarBoxes: RadarBox[];
  zones: MapZoneLabel[];
  coverPoints: THREE.Vector3[];
  enemySpawns: THREE.Vector3[];
  initialLootSpawns: LootCrateSpawn[];
  zoneMesh: THREE.Mesh;
  zoneMat: THREE.MeshBasicMaterial;
  zoneTopRing: THREE.Mesh;
  zoneTopRingMat: THREE.MeshBasicMaterial;
  nextZoneRing: THREE.Mesh;
  getGroundHeight: (x: number, z: number, currentY?: number) => number;
  resolveActorCollision: (pos: THREE.Vector3, radius: number, feetY: number) => void;
  raycastSolids: (origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number) => number | null;
}

export const ARENA_HALF = 280; // Expanded 560 x 560m Indian Valley & Himalayan Battleground

export const MAP_ZONES: MapZoneLabel[] = [
  { id: 'himalaya-peak', name: 'Himalaya Peak', x: 0, z: -206, radius: 112 },
  { id: 'ganga-ghat', name: 'Ganga Ghat', x: 0, z: -62, radius: 86 },
  { id: 'mandir-chowk', name: 'Mandir Chowk', x: 0, z: 12, radius: 72 },
  { id: 'bazaar', name: 'Bazaar', x: -152, z: 24, radius: 78 },
  { id: 'factory', name: 'Factory', x: 158, z: -12, radius: 82 },
];

/** Generates a vertex-colored jagged Himalayan mountain peak (pine foothills -> slate rock -> snow cap). */
function createHimalayanPeakGeo(radius: number, height: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(radius, height, 18, 9, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const normH = (y + height * 0.5) / height;
    const ang = Math.atan2(z, x);

    if (normH > 0.02) {
      const ridgeA = Math.abs(Math.sin(ang * 2.5 + seed));
      const ridgeB = Math.sin(ang * 5 - seed * 1.4) * 0.14;
      const strata = Math.sin(normH * 14 + seed * 2.1) * 0.055;
      const factor = 1 + (ridgeA * 0.24 - 0.09 + ridgeB + strata) * (1 - normH * 0.42);
      x *= factor;
      z *= factor * (0.86 + Math.cos(seed) * 0.14);
      x += Math.sin(seed * 1.9) * normH * normH * radius * 0.16;
      z += Math.cos(seed * 1.3) * normH * normH * radius * 0.1;
      y += (Math.sin(ang * 3 + seed) * 0.04 + ridgeB * 0.25) * height * (1 - normH * 0.55);
      pos.setXYZ(i, x, y, z);
    }

    const snowNoise = Math.sin(ang * 4 + seed) * 0.065 + Math.cos(ang * 7 - seed) * 0.035;
    const hVal = normH + snowNoise;

    if (hVal < 0.24) {
      tmpColor.setHex(0x283e26).lerp(new THREE.Color(0x3b4e32), Math.max(0, hVal / 0.24));
    } else if (hVal < 0.50) {
      const t = (hVal - 0.24) / 0.26;
      tmpColor.setHex(0x3c4450).lerp(new THREE.Color(0x616c7c), t);
    } else if (hVal < 0.62) {
      const t = (hVal - 0.50) / 0.12;
      tmpColor.setHex(0x616c7c).lerp(new THREE.Color(0xeef5fc), t);
    } else {
      const t = Math.min(1, (hVal - 0.62) / 0.34);
      tmpColor.setHex(0xeef5fc).lerp(new THREE.Color(0xffffff), t);
    }

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Deterministic PRNG so valley foliage, boulders & houses are balanced every match. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildBattlegroundWorld(textures: ProceduralTextures): BuiltWorld {
  const rand = mulberry32(20261230);
  const group = new THREE.Group();
  const solidBoxes: SolidBox[] = [];
  const ramps: RampDef[] = [];
  const radarBoxes: RadarBox[] = [];
  const coverPoints: THREE.Vector3[] = [];
  const initialLootSpawns: LootCrateSpawn[] = [];
  const houseZones: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [];

  const registerBox = (
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    material: THREE.Material,
    options?: {
      castShadow?: boolean;
      receiveShadow?: boolean;
      isCover?: boolean;
      radar?: boolean;
      radarKind?: RadarBox['kind'];
      noCollision?: boolean;
    },
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(cx, cy, cz);
    mesh.castShadow = options?.castShadow ?? true;
    mesh.receiveShadow = options?.receiveShadow ?? true;
    group.add(mesh);

    if (!options?.noCollision) {
      solidBoxes.push({
        minX: cx - w / 2,
        maxX: cx + w / 2,
        minY: cy - h / 2,
        maxY: cy + h / 2,
        minZ: cz - d / 2,
        maxZ: cz + d / 2,
        isCover: options?.isCover,
      });
    }

    if (options?.radar) {
      radarBoxes.push({ x: cx, z: cz, w, d, kind: options?.radarKind ?? 'cover' });
    }
    if (options?.isCover) {
      coverPoints.push(
        new THREE.Vector3(cx, 0, cz + d / 2 + 1.8),
        new THREE.Vector3(cx, 0, cz - d / 2 - 1.8),
        new THREE.Vector3(cx + w / 2 + 1.8, 0, cz),
        new THREE.Vector3(cx - w / 2 - 1.8, 0, cz),
      );
    }
    return mesh;
  };

  const registerRamp = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    startY: number,
    endY: number,
    axis: 'x' | 'z',
    dir: 1 | -1,
    material: THREE.Material,
  ) => {
    const rise = endY - startY;
    const run = axis === 'z' ? d : w;
    const length = Math.hypot(run, rise);
    const angle = Math.atan2(rise, run);
    const thickness = 0.28;

    const geo =
      axis === 'z'
        ? new THREE.BoxGeometry(w, thickness, length)
        : new THREE.BoxGeometry(length, thickness, d);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(cx, startY + rise / 2 - thickness * 0.3, cz);
    if (axis === 'z') mesh.rotation.x = dir === 1 ? -angle : angle;
    else mesh.rotation.z = dir === 1 ? angle : -angle;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    ramps.push({
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      startY,
      endY,
      axis,
      dir,
    });
  };

  // Shared PBR Materials
  const groundMat = new THREE.MeshStandardMaterial({
    map: textures.ground,
    roughness: 0.94,
    metalness: 0.02,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    roughness: 0.86,
    metalness: 0.08,
  });
  const plinthMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    color: 0x6b6f72,
    roughness: 0.92,
    metalness: 0.05,
  });
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    roughness: 0.9,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.36,
    metalness: 0.82,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.42,
    metalness: 0.78,
  });
  const rampMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    color: 0xb8b2a6,
    roughness: 0.85,
    metalness: 0.08,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x6b3e22,
    roughness: 0.84,
    metalness: 0.04,
  });
  const woodFrameMat = new THREE.MeshStandardMaterial({
    color: 0xe8e2d8,
    roughness: 0.68,
    metalness: 0.05,
  });
  const terracottaMat = new THREE.MeshStandardMaterial({
    color: 0xb4532a,
    roughness: 0.88,
    metalness: 0.02,
  });
  const sintexBlueMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.35,
    metalness: 0.12,
  });
  const sintexBlackMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.4,
    metalness: 0.15,
  });
  const solarMat = new THREE.MeshStandardMaterial({
    color: 0x0f2a52,
    roughness: 0.18,
    metalness: 0.85,
  });
  const dishMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.45,
    metalness: 0.35,
  });
  const windowDarkMat = new THREE.MeshStandardMaterial({
    color: 0x132234,
    roughness: 0.16,
    metalness: 0.8,
  });
  const sandBankMat = new THREE.MeshStandardMaterial({
    color: 0xbda77e,
    roughness: 0.96,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const floorTileMat = new THREE.MeshStandardMaterial({
    color: 0xc8c0b4,
    roughness: 0.78,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.9,
  });
  const potLeafMat = new THREE.MeshStandardMaterial({
    color: 0x2e6f32,
    roughness: 0.82,
  });

  // 1. Expanded Lush Valley Terrain (560x560m playable + vast foothills)
  const terrain = new THREE.Mesh(new THREE.PlaneGeometry(1160, 1160), groundMat);
  terrain.rotation.x = -Math.PI / 2;
  terrain.receiveShadow = true;
  group.add(terrain);

  // 2. Flowing Blue Himalayan River (Nadi) sweeping East-West at z = -62
  const riverZ = -62;
  const riverWidth = 26;
  const riverBank = new THREE.Mesh(new THREE.PlaneGeometry(760, riverWidth + 12), sandBankMat);
  riverBank.rotation.x = -Math.PI / 2;
  riverBank.position.set(0, 0.02, riverZ);
  riverBank.receiveShadow = true;
  group.add(riverBank);

  const riverMat = new THREE.MeshStandardMaterial({
    map: textures.riverWater,
    roughness: 0.16,
    metalness: 0.35,
    transparent: true,
    opacity: 0.92,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const riverMesh = new THREE.Mesh(new THREE.PlaneGeometry(760, riverWidth), riverMat);
  riverMesh.rotation.x = -Math.PI / 2;
  riverMesh.position.set(0, 0.055, riverZ);
  riverMesh.receiveShadow = true;
  group.add(riverMesh);
  radarBoxes.push({ x: 0, z: riverZ, w: 560, d: riverWidth, kind: 'river' });

  const foamMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  [-riverWidth / 2 + 0.8, riverWidth / 2 - 0.8].forEach((dz) => {
    const foam = new THREE.Mesh(new THREE.PlaneGeometry(760, 1.5), foamMat);
    foam.rotation.x = -Math.PI / 2;
    foam.position.set(0, 0.075, riverZ + dz);
    group.add(foam);
  });

  // 3. Asphalt Highway & Village Cross Roads
  const roadNS = new THREE.Mesh(new THREE.PlaneGeometry(11, 520), asphaltMat);
  roadNS.rotation.x = -Math.PI / 2;
  roadNS.position.set(0, 0.032, 0);
  roadNS.receiveShadow = true;
  group.add(roadNS);

  const roadEW = new THREE.Mesh(new THREE.PlaneGeometry(520, 11), asphaltMat);
  roadEW.rotation.x = -Math.PI / 2;
  roadEW.position.set(0, 0.036, 22);
  roadEW.receiveShadow = true;
  group.add(roadEW);

  const roadNorthVillage = new THREE.Mesh(new THREE.PlaneGeometry(360, 8.5), asphaltMat);
  roadNorthVillage.rotation.x = -Math.PI / 2;
  roadNorthVillage.position.set(0, 0.034, -124);
  roadNorthVillage.receiveShadow = true;
  group.add(roadNorthVillage);

  const roadSouthVillage = new THREE.Mesh(new THREE.PlaneGeometry(340, 8.5), asphaltMat);
  roadSouthVillage.rotation.x = -Math.PI / 2;
  roadSouthVillage.position.set(0, 0.034, 118);
  roadSouthVillage.receiveShadow = true;
  group.add(roadSouthVillage);

  // 4. Central Lobby Showcase Helipad Plaza (clear view North across River -> Valley Village -> Himalayas!)
  const helipad = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 22),
    new THREE.MeshStandardMaterial({
      map: textures.helipad,
      roughness: 0.78,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );
  helipad.rotation.x = -Math.PI / 2;
  helipad.position.set(0, 0.065, 0);
  helipad.receiveShadow = true;
  group.add(helipad);

  [
    [11.4, 11.4],
    [-11.4, 11.4],
    [11.4, -11.4],
    [-11.4, -11.4],
  ].forEach(([bx, bz]) => {
    registerBox(bx, 0.52, bz, 2.6, 1.04, 1.05, concreteMat, { isCover: true });
  });

  // 5. Three Walkable Highway & Steel Truss Bridges across the River (no temple!)
  const buildRiverBridge = (bx: number, width: number, isMainHighway = false) => {
    const deckY = 1.75;
    const deckLen = riverWidth + 5;
    registerBox(bx, deckY - 0.25, riverZ, width, 0.5, deckLen, isMainHighway ? asphaltMat : concreteMat, {
      radar: true,
      radarKind: 'bridge',
    });
    registerRamp(bx, riverZ + deckLen / 2 + 5.0, width, 10, 0, deckY, 'z', -1, isMainHighway ? asphaltMat : rampMat);
    registerRamp(bx, riverZ - deckLen / 2 - 5.0, width, 10, 0, deckY, 'z', 1, isMainHighway ? asphaltMat : rampMat);

    // Bridge piers
    [-width * 0.38, width * 0.38].forEach((ox) => {
      [-7, 7].forEach((oz) => {
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.92, 2.6, 10), plinthMat);
        pier.position.set(bx + ox, 0.65, riverZ + oz);
        group.add(pier);
      });
    });

    // Side guardrails + trusses or highway lamp posts
    [-width / 2 + 0.3, width / 2 - 0.3].forEach((ox) => {
      registerBox(bx + ox, deckY + 0.56, riverZ, 0.42, 1.12, deckLen, concreteMat);
      if (!isMainHighway) {
        for (let zOff = -12; zOff <= 12; zOff += 6) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.6, 0.3), steelMat);
          post.position.set(bx + ox, deckY + 2.3, riverZ + zOff);
          post.castShadow = true;
          group.add(post);
        }
        const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, deckLen), steelMat);
        topRail.position.set(bx + ox, deckY + 4.6, riverZ);
        group.add(topRail);
      } else {
        [-11, 0, 11].forEach((zOff) => {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.6, 8), steelMat);
          pole.position.set(bx + ox, deckY + 2.8, riverZ + zOff);
          group.add(pole);
          const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.1), steelMat);
          arm.position.set(bx + ox + (ox < 0 ? 0.4 : -0.4), deckY + 4.55, riverZ + zOff);
          group.add(arm);
          const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 0.22), lampGlowMat);
          lamp.position.set(bx + ox + (ox < 0 ? 0.72 : -0.72), deckY + 4.46, riverZ + zOff);
          group.add(lamp);
        });
      }
    });
  };

  buildRiverBridge(0, 10.2, true); // Central modern highway bridge
  buildRiverBridge(-134, 9.0, false); // West steel truss bridge
  buildRiverBridge(134, 9.0, false); // East steel truss bridge

  // 6. Helper: Build Realistic Enterable Indian Concrete House (Ghar)
  // Plinth skirt, porch pillars, framed glass windows with grills & chhajja, compound wall,
  // Sintex tank + downpipe, solar panel/dish antenna, courtyard potted plants, rooftop ramp & strictly indoor loot!
  const buildIndianHouse = (
    hx: number,
    hz: number,
    w: number,
    d: number,
    rotY: number, // 0 = door faces +Z (South), Math.PI = faces -Z (North)
    plasterHex: number,
    trimHex: number,
    options: { tankBlue: boolean; hasSolar?: boolean; lootSet: IndoorLootKind[] },
  ) => {
    const h = 4.25;
    const wt = 0.48;
    const doorW = 3.2;
    const frontSign = rotY === 0 ? 1 : -1;
    const houseMat = new THREE.MeshStandardMaterial({
      map: textures.stucco,
      color: plasterHex,
      roughness: 0.88,
      metalness: 0.03,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: trimHex,
      roughness: 0.72,
      metalness: 0.08,
    });

    houseZones.push({
      minX: hx - w / 2 - 5.5,
      maxX: hx + w / 2 + 5.5,
      minZ: hz - d / 2 - 5.5,
      maxZ: hz + d / 2 + 5.5,
    });

    // Dark stone plinth foundation band + interior tiled floor
    registerBox(hx, 0.21, hz, w + 0.55, 0.42, d + 0.55, plinthMat, { noCollision: true });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.5, d - 0.5), floorTileMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(hx, 0.055, hz);
    floor.receiveShadow = true;
    group.add(floor);

    const doorFaceZ = hz + frontSign * (d / 2 - wt / 2);
    const backFaceZ = hz - frontSign * (d / 2 - wt / 2);

    // Back, Left & Right solid walls
    registerBox(hx, h * 0.5, backFaceZ, w, h, wt, houseMat, { isCover: true });
    registerBox(hx - w / 2 + wt / 2, h * 0.5, hz, wt, h, d, houseMat, { isCover: true });
    registerBox(hx + w / 2 - wt / 2, h * 0.5, hz, wt, h, d, houseMat, { isCover: true });

    // Decorative waist-band plaster trim wrapping the exterior
    const waistTrimFront = new THREE.Mesh(new THREE.BoxGeometry(w + 0.22, 0.16, 0.16), trimMat);
    waistTrimFront.position.set(hx, 1.38, backFaceZ - frontSign * 0.24);
    const waistTrimL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, d + 0.22), trimMat);
    waistTrimL.position.set(hx - w / 2 - 0.02, 1.38, hz);
    const waistTrimR = waistTrimL.clone();
    waistTrimR.position.x = hx + w / 2 + 0.02;
    group.add(waistTrimFront, waistTrimL, waistTrimR);

    // Front wall split for real open 3.2m doorway!
    const segW = (w - doorW) / 2;
    registerBox(hx - doorW / 2 - segW / 2, h * 0.5, doorFaceZ, segW, h, wt, houseMat, {
      radar: true,
      radarKind: 'house',
    });
    registerBox(hx + doorW / 2 + segW / 2, h * 0.5, doorFaceZ, segW, h, wt, houseMat);
    registerBox(hx, h - 0.72, doorFaceZ, doorW + 0.1, 1.44, wt, trimMat, { noCollision: true });

    // Realistic Wooden Door Frame flanking the open doorway
    [-doorW / 2 + 0.09, doorW / 2 - 0.09].forEach((ox) => {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.86, 0.58), woodMat);
      jamb.position.set(hx + ox, 1.43, doorFaceZ);
      group.add(jamb);
    });
    const lintelWood = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.24, 0.2, 0.62), woodMat);
    lintelWood.position.set(hx, 2.86, doorFaceZ);
    group.add(lintelWood);

    // Front verandah porch slab + slim support columns + balcony rail above
    const porchZ = hz + frontSign * (d / 2 + 1.3);
    const porchFloor = new THREE.Mesh(new THREE.BoxGeometry(w * 0.76, 0.26, 2.6), plinthMat);
    porchFloor.position.set(hx, 0.13, porchZ);
    porchFloor.receiveShadow = true;
    group.add(porchFloor);

    const balconySlab = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.28, 2.6), concreteMat);
    balconySlab.position.set(hx, h - 0.14, porchZ);
    balconySlab.castShadow = true;
    balconySlab.receiveShadow = true;
    group.add(balconySlab);

    [-w * 0.35, w * 0.35].forEach((ox) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.34, h - 0.28, 0.34), woodFrameMat);
      col.position.set(hx + ox, (h - 0.28) * 0.5, porchZ + frontSign * 1.08);
      col.castShadow = true;
      group.add(col);
    });
    const balRail = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.92, 0.24), trimMat);
    balRail.position.set(hx, h + 0.44, porchZ + frontSign * 1.15);
    group.add(balRail);
    const balCap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.8, 0.14, 0.34), woodFrameMat);
    balCap.position.set(hx, h + 0.92, porchZ + frontSign * 1.15);
    group.add(balCap);

    // Courtyard terracotta planters with leafy plants flanking the porch
    [-doorW * 0.72, doorW * 0.72].forEach((ox) => {
      const px = hx + ox;
      const pz = porchZ + frontSign * 1.0;
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.24, 0.46, 10), terracottaMat);
      pot.position.set(px, 0.36, pz);
      pot.castShadow = true;
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 0), potLeafMat);
      bush.position.set(px, 0.78, pz);
      bush.scale.set(1.05, 0.85, 1.05);
      bush.castShadow = true;
      group.add(pot, bush);
    });

    // Concrete roof slab (walkable rooftop!)
    registerBox(hx, h - 0.18, hz, w + 0.7, 0.36, d + 0.7, concreteMat, {
      radar: true,
      radarKind: 'house',
    });

    // Rooftop low parapet walls with white coping cap
    registerBox(hx, h + 0.56, backFaceZ, w + 0.3, 1.12, 0.36, trimMat);
    registerBox(hx - w / 2 + 0.18, h + 0.56, hz, 0.36, 1.12, d, trimMat);
    registerBox(hx + w / 2 - 0.18, h + 0.56, hz, 0.36, 1.12, d, trimMat);

    // Low front yard compound wall segments (authentic Indian street cover!)
    const yardZ = hz + frontSign * (d / 2 + 4.4);
    const gateW = 4.2;
    const yardWallW = (w - gateW) * 0.5;
    registerBox(hx - gateW / 2 - yardWallW / 2, 0.62, yardZ, yardWallW, 1.24, 0.34, houseMat, { isCover: true });
    registerBox(hx + gateW / 2 + yardWallW / 2, 0.62, yardZ, yardWallW, 1.24, 0.34, houseMat, { isCover: true });
    [-gateW / 2, gateW / 2].forEach((ox) => {
      const gatePillar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.68, 0.62), trimMat);
      gatePillar.position.set(hx + ox, 0.84, yardZ);
      gatePillar.castShadow = true;
      group.add(gatePillar);
    });

    // Rooftop Sintex Water Tank + PVC downpipe
    const tankX = hx - w * 0.28;
    const tankZ = backFaceZ + frontSign * 1.9;
    const tankStand = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.6, 1.7), plinthMat);
    tankStand.position.set(tankX, h + 0.3, tankZ);
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.8, 0.82, 1.75, 16),
      options.tankBlue ? sintexBlueMat : sintexBlackMat,
    );
    tank.position.set(tankX, h + 1.45, tankZ);
    tank.castShadow = true;
    const tankLid = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.2, 12), sintexBlackMat);
    tankLid.position.set(tankX, h + 2.4, tankZ);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, h + 0.8, 6), woodFrameMat);
    pipe.position.set(hx - w / 2 - 0.14, h * 0.5, tankZ);
    group.add(tankStand, tank, tankLid, pipe);

    // Tilted Solar Panel OR DTH Dish Antenna on rooftop
    if (options.hasSolar) {
      const panelStand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.95, 1.6), steelMat);
      panelStand.position.set(hx + w * 0.24, h + 0.45, backFaceZ + frontSign * 2.1);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 1.85), solarMat);
      panel.position.set(hx + w * 0.24, h + 1.0, backFaceZ + frontSign * 2.1);
      panel.rotation.x = frontSign * 0.38;
      panel.castShadow = true;
      group.add(panelStand, panel);
    } else {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.45, 6), steelMat);
      mast.position.set(hx + w * 0.28, h + 0.7, backFaceZ + frontSign * 1.9);
      const dish = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 8, 0, Math.PI * 2, 0, 1.15), dishMat);
      dish.position.set(hx + w * 0.28, h + 1.48, backFaceZ + frontSign * 1.9);
      dish.rotation.x = Math.PI * 0.65;
      group.add(mast, dish);
    }

    // Framed Glass Windows with Grills & Angled Chhajja Sunshades (front + side walls!)
    const addWindow = (wx: number, wy: number, wz: number, axis: 'z' | 'x', outDir: number) => {
      const frameGeo = axis === 'z' ? new THREE.BoxGeometry(2.05, 1.42, 0.16) : new THREE.BoxGeometry(0.16, 1.42, 2.05);
      const glassGeo = axis === 'z' ? new THREE.BoxGeometry(1.78, 1.16, 0.18) : new THREE.BoxGeometry(0.18, 1.16, 1.78);
      const shadeGeo = axis === 'z' ? new THREE.BoxGeometry(2.45, 0.16, 0.75) : new THREE.BoxGeometry(0.75, 0.16, 2.45);
      const frame = new THREE.Mesh(frameGeo, woodFrameMat);
      frame.position.set(wx, wy, wz);
      const glass = new THREE.Mesh(glassGeo, windowDarkMat);
      glass.position.set(wx, wy, wz);
      const shade = new THREE.Mesh(shadeGeo, trimMat);
      if (axis === 'z') shade.position.set(wx, wy + 0.82, wz + outDir * 0.34);
      else shade.position.set(wx + outDir * 0.34, wy + 0.82, wz);
      // Central window mullion bar
      const barGeo = axis === 'z' ? new THREE.BoxGeometry(0.08, 1.2, 0.22) : new THREE.BoxGeometry(0.22, 1.2, 0.08);
      const bar = new THREE.Mesh(barGeo, railMat);
      bar.position.set(wx, wy, wz);
      group.add(frame, glass, shade, bar);
    };

    [-w * 0.31, w * 0.31].forEach((ox) => {
      addWindow(hx + ox, 2.3, doorFaceZ + frontSign * 0.24, 'z', frontSign);
      addWindow(hx + ox, 2.3, backFaceZ - frontSign * 0.24, 'z', -frontSign);
    });
    addWindow(hx - w / 2 - 0.04, 2.3, hz, 'x', -1);
    addWindow(hx + w / 2 + 0.04, 2.3, hz, 'x', 1);

    // Exterior climbable concrete stairs/ramp up to rooftop + handrail posts
    const rampSide = hx < 0 ? 1 : -1;
    const rampX = hx + rampSide * (w / 2 + 1.5);
    registerRamp(rampX, hz, 2.5, d + 1.2, 0, h, 'z', rotY === 0 ? -1 : 1, rampMat);
    const outerRailX = rampX + rampSide * 1.15;
    [-d * 0.42, 0, d * 0.42].forEach((dz) => {
      const t = rotY === 0 ? 0.5 - dz / (d + 1.2) : 0.5 + dz / (d + 1.2);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.0, 0.1), steelMat);
      post.position.set(outerRailX, Math.max(0.5, t * h + 0.5), hz + dz);
      group.add(post);
    });

    // Interior wooden table cover
    registerBox(hx + (hx < 0 ? 2.8 : -2.8), 0.54, hz - frontSign * 2.1, 1.9, 1.08, 1.25, woodMat, {
      isCover: true,
    });

    // Loot STRICTLY INSIDE this house (ground floor + rooftop!)
    const innerPts = [
      { x: hx - w * 0.26, y: 0.06, z: hz - frontSign * 1.5 },
      { x: hx + w * 0.22, y: 0.06, z: hz + frontSign * 0.9 },
      { x: hx - 0.4, y: 0.06, z: hz - frontSign * 2.3 },
      { x: hx + w * 0.22, y: h, z: hz },
    ];
    options.lootSet.forEach((kind, idx) => {
      const pt = innerPts[idx % innerPts.length];
      initialLootSpawns.push({ x: pt.x, y: pt.y, z: pt.z, kind });
    });
  };

  // 14 Realistic Enterable Indian Houses across 4 Valley Neighborhoods!
  // (North across the river frames a gorgeous residential village in the Lobby backdrop!)
  const houses: Array<[number, number, number, number, number, number, number, boolean, boolean, IndoorLootKind[]]> = [
    // Scenic North Valley Village (right across the river bridge — visible from Lobby!)
    [-26, -108, 14, 11, 0, 0xf2e4cf, 0xb45309, true, true, ['weapon-sniper', 'helmet-3', 'vest-2', 'medkit']],
    [28, -108, 14, 11, 0, 0xe7d6c7, 0x0f766e, false, false, ['weapon-ar', 'vest-3', 'helmet-2', 'ammo']],
    [-78, -104, 13.5, 10.5, 0, 0xd8e5df, 0x1d4ed8, true, false, ['weapon-shotgun', 'helmet-2', 'vest-2', 'medkit']],
    [82, -106, 13.5, 10.5, 0, 0xf0dcd0, 0x9a3412, true, true, ['weapon-ar', 'helmet-3', 'ammo', 'medkit']],
    [-142, -110, 13, 10.5, 0, 0xede0c9, 0x4d7c0f, false, true, ['weapon-sniper', 'vest-3', 'ammo', 'medkit']],
    [146, -112, 13.5, 10.5, 0, 0xdbe6ea, 0x0369a1, true, false, ['weapon-ar', 'helmet-2', 'vest-3', 'ammo']],
    // Central Valley East & West Towns
    [-52, 24, 14, 11, 0, 0xf0e4ce, 0xc2410c, true, true, ['weapon-ar', 'helmet-2', 'vest-1', 'medkit']],
    [-108, 36, 13, 10.5, 0, 0xe8d0bf, 0x0f766e, false, false, ['weapon-shotgun', 'vest-2', 'ammo', 'helmet-1']],
    [54, 24, 14, 11, 0, 0xeed9c4, 0xb45309, true, false, ['weapon-ar', 'helmet-1', 'vest-2', 'ammo']],
    [112, 38, 13.5, 10.5, 0, 0xd1e3e6, 0x7c2d12, false, true, ['weapon-shotgun', 'helmet-2', 'medkit', 'vest-2']],
    // South Valley Suburbs
    [-46, 98, 14, 11.2, Math.PI, 0xd4e2dc, 0x92400e, true, true, ['weapon-sniper', 'helmet-3', 'ammo', 'medkit']],
    [48, 98, 14, 11.2, Math.PI, 0xede0c4, 0x0369a1, true, false, ['weapon-sniper', 'vest-3', 'medkit', 'helmet-2']],
    [-148, 102, 13.5, 10.5, Math.PI, 0xeedac8, 0x15803d, false, true, ['weapon-ar', 'vest-2', 'helmet-2', 'medkit']],
    [152, 104, 13.5, 10.5, Math.PI, 0xe8d5cc, 0x6d28d9, true, false, ['weapon-shotgun', 'helmet-3', 'vest-3', 'ammo']],
  ];
  houses.forEach(([hx, hz, w, d, rotY, plaster, trim, blue, solar, loot]) => {
    buildIndianHouse(hx, hz, w, d, rotY, plaster, trim, { tankBlue: blue, hasSolar: solar, lootSet: loot });
  });

  // 6b. Factory Industrial Compound at (158, -12) — Enterable Steel Warehouse & Shipping Containers!
  {
    const fx = 158;
    const fz = -12;
    const fw = 28;
    const fd = 20;
    const fh = 6.2;
    const wallT = 0.45;
    houseZones.push({ minX: fx - 24, maxX: fx + 26, minZ: fz - 22, maxZ: fz + 20 });

    const factoryWallMat = new THREE.MeshStandardMaterial({
      map: textures.corrugated,
      color: 0xc2ccd4,
      roughness: 0.62,
      metalness: 0.48,
    });
    const cargoGreenMat = new THREE.MeshStandardMaterial({
      map: textures.cargoGreen,
      roughness: 0.6,
      metalness: 0.35,
    });
    const cargoOrangeMat = new THREE.MeshStandardMaterial({
      map: textures.cargoOrange,
      roughness: 0.58,
      metalness: 0.35,
    });
    const roofDeckMat = new THREE.MeshStandardMaterial({
      map: textures.concrete,
      color: 0x6f7882,
      roughness: 0.86,
      metalness: 0.22,
    });

    // Concrete factory yard slab
    const yard = new THREE.Mesh(new THREE.PlaneGeometry(46, 36), concreteMat);
    yard.rotation.x = -Math.PI / 2;
    yard.position.set(fx, 0.03, fz);
    yard.receiveShadow = true;
    group.add(yard);

    // Warehouse floor
    const fFloor = new THREE.Mesh(new THREE.PlaneGeometry(fw, fd), floorTileMat);
    fFloor.rotation.x = -Math.PI / 2;
    fFloor.position.set(fx, 0.05, fz);
    fFloor.receiveShadow = true;
    group.add(fFloor);

    // Radar footprint
    radarBoxes.push({ x: fx, z: fz, w: fw, d: fd, kind: 'factory' });

    // South wall with wide central cargo doorway (gap 7m)
    registerBox(fx - 8.75, fh / 2, fz + fd / 2, 10.5, fh, wallT, factoryWallMat);
    registerBox(fx + 8.75, fh / 2, fz + fd / 2, 10.5, fh, wallT, factoryWallMat);
    registerBox(fx, fh - 0.9, fz + fd / 2, 7.2, 1.8, wallT, steelMat, { noCollision: true });

    // North wall with wide central cargo doorway (gap 7m)
    registerBox(fx - 8.75, fh / 2, fz - fd / 2, 10.5, fh, wallT, factoryWallMat);
    registerBox(fx + 8.75, fh / 2, fz - fd / 2, 10.5, fh, wallT, factoryWallMat);
    registerBox(fx, fh - 0.9, fz - fd / 2, 7.2, 1.8, wallT, steelMat, { noCollision: true });

    // West wall with side door (gap 5m)
    registerBox(fx - fw / 2, fh / 2, fz - 6.25, wallT, fh, 7.5, factoryWallMat);
    registerBox(fx - fw / 2, fh / 2, fz + 6.25, wallT, fh, 7.5, factoryWallMat);

    // East solid back wall
    registerBox(fx + fw / 2, fh / 2, fz, wallT, fh, fd, factoryWallMat);

    // Walkable corrugated metal roof slab + perimeter safety lip
    registerBox(fx, fh + 0.18, fz, fw + 0.8, 0.36, fd + 0.8, roofDeckMat);
    registerBox(fx, fh + 0.78, fz - fd / 2, fw + 0.6, 0.85, 0.28, steelMat);
    registerBox(fx, fh + 0.78, fz + fd / 2, fw + 0.6, 0.85, 0.28, steelMat);

    // Walkable steel ramp up to Factory rooftop on East exterior
    registerRamp(fx + fw / 2 + 2.4, fz - 2, 4.4, 15.5, 0, fh + 0.36, 'z', -1, steelMat);

    // Steel smokestack chimneys (iconic Free Fire Factory silhouette!)
    [-8, 6].forEach((ox) => {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, 14, 12), steelMat);
      stack.position.set(fx + ox, fh + 6.8, fz - fd / 2 + 2.6);
      stack.castShadow = true;
      group.add(stack);
      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(1.02, 1.06, 1.6, 12),
        new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 }),
      );
      stripe.position.set(fx + ox, fh + 11.4, fz - fd / 2 + 2.6);
      group.add(stripe);
    });

    // Shipping Containers inside & around yard (tactical cover!)
    registerBox(fx - 7.5, 1.4, fz - 2.5, 6.2, 2.8, 2.6, cargoGreenMat, { isCover: true, radar: true, radarKind: 'factory' });
    registerBox(fx + 5.8, 1.4, fz + 3.2, 6.2, 2.8, 2.6, cargoOrangeMat, { isCover: true, radar: true, radarKind: 'factory' });
    registerBox(fx - 17.5, 1.4, fz + 8.5, 2.7, 2.8, 6.4, cargoOrangeMat, { isCover: true, radar: true, radarKind: 'factory' });
    registerBox(fx - 16.5, 1.4, fz - 9.0, 6.4, 2.8, 2.7, cargoGreenMat, { isCover: true, radar: true, radarKind: 'factory' });

    // High-tier loot STRICTLY INSIDE Factory warehouse & rooftop!
    initialLootSpawns.push(
      { x: fx - 2.5, y: 0.08, z: fz + 1.5, kind: 'weapon-ar' },
      { x: fx + 2.2, y: 0.08, z: fz - 4.0, kind: 'weapon-shotgun' },
      { x: fx + 9.2, y: 0.08, z: fz - 2.5, kind: 'vest-3' },
      { x: fx - 8.2, y: 0.08, z: fz + 4.8, kind: 'helmet-3' },
      { x: fx + 0.5, y: 0.08, z: fz + 4.5, kind: 'medkit' },
      { x: fx - 1.0, y: fh + 0.36, z: fz + 1.0, kind: 'weapon-sniper' },
      { x: fx + 4.5, y: fh + 0.36, z: fz - 1.2, kind: 'ammo' },
    );
  }

  // 6c. Bazaar Market Street Stalls at (-176..-128, flanking z = 22 road)
  {
    const awningColors = [0xea580c, 0x0d9488, 0xdc2626, 0xca8a04, 0x2563eb, 0xc026d3];
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.88 });
    const crateMat = new THREE.MeshStandardMaterial({
      map: textures.woodRamp,
      color: 0xa67c52,
      roughness: 0.86,
    });
    houseZones.push({ minX: -182, maxX: -124, minZ: 4, maxZ: 42 });

    const stallSpecs: Array<{ x: number; z: number; faceSouth: boolean; colorIdx: number }> = [
      { x: -170, z: 11.5, faceSouth: true, colorIdx: 0 },
      { x: -158, z: 11.5, faceSouth: true, colorIdx: 1 },
      { x: -146, z: 11.5, faceSouth: true, colorIdx: 2 },
      { x: -134, z: 11.5, faceSouth: true, colorIdx: 3 },
      { x: -168, z: 33.5, faceSouth: false, colorIdx: 4 },
      { x: -156, z: 33.5, faceSouth: false, colorIdx: 5 },
      { x: -144, z: 33.5, faceSouth: false, colorIdx: 0 },
      { x: -132, z: 33.5, faceSouth: false, colorIdx: 1 },
    ];

    stallSpecs.forEach((st, idx) => {
      const sw = 8.4;
      const sd = 4.6;
      const awningMat = new THREE.MeshStandardMaterial({
        color: awningColors[st.colorIdx],
        roughness: 0.8,
        side: THREE.DoubleSide,
      });
      // Back display wall & counter cover
      const backZ = st.faceSouth ? st.z - sd / 2 : st.z + sd / 2;
      registerBox(st.x, 1.35, backZ, sw, 2.7, 0.35, concreteMat, {
        radar: true,
        radarKind: 'bazaar',
      });
      const counterZ = st.faceSouth ? st.z + 1.0 : st.z - 1.0;
      registerBox(st.x - 1.2, 0.56, counterZ, 4.4, 1.12, 1.1, crateMat, { isCover: true });

      // 4 bamboo/timber posts + colorful sloped cloth awning
      [
        [st.x - sw / 2 + 0.2, st.z - sd / 2 + 0.2],
        [st.x + sw / 2 - 0.2, st.z - sd / 2 + 0.2],
        [st.x - sw / 2 + 0.2, st.z + sd / 2 - 0.2],
        [st.x + sw / 2 - 0.2, st.z + sd / 2 - 0.2],
      ].forEach(([px, pz]) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.1, 6), poleMat);
        post.position.set(px, 1.55, pz);
        group.add(post);
      });
      const awning = new THREE.Mesh(new THREE.PlaneGeometry(sw + 0.8, sd + 1.2), awningMat);
      awning.position.set(st.x, 3.1, st.z);
      awning.rotation.x = -Math.PI / 2 + (st.faceSouth ? 0.16 : -0.16);
      group.add(awning);

      // Market crates loot inside alternating stalls
      if (idx % 2 === 0) {
        const kinds: IndoorLootKind[] = ['weapon-ar', 'medkit', 'vest-2', 'ammo'];
        initialLootSpawns.push({ x: st.x + 1.8, y: 0.08, z: st.z, kind: kinds[(idx / 2) % kinds.length] });
      }
    });
  }

  // 7. Roadside Tactical Cover Walls & Concrete Barriers
  const coverWalls: [number, number, number, number][] = [
    [-22, 6, 1.3, 6.4],
    [22, 6, 1.3, 6.4],
    [-18, -28, 6.6, 1.3],
    [18, -28, 6.6, 1.3],
    [-34, 48, 6.8, 1.3],
    [34, 48, 6.8, 1.3],
    [-76, -18, 6.8, 1.3],
    [76, -18, 6.8, 1.3],
    [-46, -86, 7.2, 1.4],
    [46, -86, 7.2, 1.4],
    [-18, 68, 6.0, 1.3],
    [18, 68, 6.0, 1.3],
    [-180, -14, 7.0, 1.4],
    [180, -14, 7.0, 1.4],
    [-92, 138, 6.8, 1.3],
    [92, 138, 6.8, 1.3],
  ];
  coverWalls.forEach(([cx, cz, w, d]) => {
    registerBox(cx, 0.85, cz, w, 1.7, d, concreteMat, { isCover: true, radar: true });
  });

  // 8. Towering Snow-Capped Himalayan Mountains (Pahad) Wrapping the Expanded Valley!
  const mtnMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.04,
    flatShading: true,
  });

  const peaks: { x: number; z: number; r: number; h: number; seed: number }[] = [
    // Sweeping Northern Himalayan range behind the village & river
    { x: -255, z: -338, r: 112, h: 148, seed: 1.1 },
    { x: -168, z: -354, r: 106, h: 178, seed: 2.3 },
    { x: -86, z: -340, r: 88, h: 126, seed: 3.1 },
    { x: -4, z: -366, r: 122, h: 196, seed: 3.9 },
    { x: 84, z: -346, r: 92, h: 138, seed: 4.7 },
    { x: 168, z: -356, r: 110, h: 176, seed: 5.4 },
    { x: 256, z: -332, r: 105, h: 144, seed: 6.2 },
    // East, West & South Mountain Rings
    { x: 344, z: -210, r: 102, h: 138, seed: 7.1 },
    { x: 356, z: -90, r: 108, h: 152, seed: 7.9 },
    { x: 352, z: 32, r: 112, h: 164, seed: 8.6 },
    { x: 346, z: 165, r: 104, h: 142, seed: 9.2 },
    { x: -344, z: -210, r: 104, h: 146, seed: 10.1 },
    { x: -358, z: -82, r: 112, h: 158, seed: 11.0 },
    { x: -350, z: 48, r: 114, h: 162, seed: 11.8 },
    { x: -342, z: 178, r: 100, h: 136, seed: 12.6 },
    { x: -242, z: 342, r: 108, h: 148, seed: 13.7 },
    { x: -125, z: 354, r: 114, h: 166, seed: 14.5 },
    { x: -8, z: 360, r: 118, h: 174, seed: 15.2 },
    { x: 112, z: 352, r: 110, h: 154, seed: 16.3 },
    { x: 238, z: 336, r: 104, h: 140, seed: 17.4 },
  ];
  peaks.forEach((p) => {
    const geo = createHimalayanPeakGeo(p.r, p.h, p.seed);
    const mesh = new THREE.Mesh(geo, mtnMat);
    mesh.position.set(p.x, p.h * 0.42, p.z);
    mesh.receiveShadow = true;
    group.add(mesh);
  });

  // 9. Realistic Lush Indian Vegetation & Natural Rock Boulders!
  const neemCoords: { x: number; z: number; s: number }[] = [];
  const pineCoords: { x: number; z: number; s: number }[] = [];
  const palmCoords: { x: number; z: number; s: number }[] = [];
  const shrubCoords: { x: number; z: number; s: number; hasFlowers: boolean }[] = [];
  const rockCoords: { x: number; z: number; s: number }[] = [];

  const isBlockedSpot = (tx: number, tz: number, extraPad = 0): boolean => {
    if (Math.abs(tz - riverZ) < riverWidth * 0.5 + 5 + extraPad) return true;
    // Keep Lobby North sightline boulevard & central helipad open!
    if (Math.abs(tx) < 16 && tz < 16 && tz > -120) return true;
    if (Math.abs(tz - 22) < 9.5 || Math.abs(tx) < 9.5) return true;
    if (Math.abs(tz + 124) < 7.5 && Math.abs(tx) < 185) return true;
    if (Math.abs(tz - 118) < 7.5 && Math.abs(tx) < 175) return true;
    return houseZones.some(
      (hz) => tx > hz.minX - extraPad && tx < hz.maxX + extraPad && tz > hz.minZ - extraPad && tz < hz.maxZ + extraPad,
    );
  };

  // Broadleaf Neem / Mango / Peepal trees + Deodar pines inside valley
  for (let i = 0; i < 195; i++) {
    const ang = rand() * Math.PI * 2;
    const rad = 28 + rand() * 238;
    const tx = Math.cos(ang) * rad;
    const tz = Math.sin(ang) * rad;
    if (isBlockedSpot(tx, tz, 1.5)) continue;
    if (tz < -150 || rad > 195) {
      pineCoords.push({ x: tx, z: tz, s: 1.05 + rand() * 0.75 });
    } else {
      neemCoords.push({ x: tx, z: tz, s: 0.92 + rand() * 0.62 });
    }
  }
  // Dense Himalayan foothill pine forest wrapping the huge arena
  for (let i = 0; i < 150; i++) {
    const ang = (i / 150) * Math.PI * 2 + (rand() - 0.5) * 0.06;
    const rad = 278 + rand() * 58;
    pineCoords.push({
      x: Math.cos(ang) * rad,
      z: Math.sin(ang) * rad,
      s: 1.25 + rand() * 0.95,
    });
  }

  // Tropical Coconut / Date Palm trees along riverbanks & scenic village edges!
  for (let i = 0; i < 42; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const tx = -245 + (i / 41) * 490 + (rand() - 0.5) * 14;
    const tz = riverZ + side * (riverWidth * 0.5 + 5.8 + rand() * 8.5);
    if (Math.abs(tx) < 16 || Math.abs(tx + 134) < 12 || Math.abs(tx - 134) < 12) continue;
    palmCoords.push({ x: tx, z: tz, s: 0.9 + rand() * 0.45 });
  }

  // Flowering Bougainvillea / Marigold Village Shrubs & Roadside Hedges
  for (let i = 0; i < 135; i++) {
    const ang = rand() * Math.PI * 2;
    const rad = 18 + rand() * 235;
    const sx = Math.cos(ang) * rad;
    const sz = Math.sin(ang) * rad;
    if (isBlockedSpot(sx, sz, -0.5)) continue;
    shrubCoords.push({ x: sx, z: sz, s: 0.8 + rand() * 0.75, hasFlowers: rand() < 0.55 });
  }
  // Extra lush hedges framing the central village avenue visible in Lobby!
  [-13.5, 13.5].forEach((ax) => {
    for (let z = -22; z >= -42; z -= 6.5) {
      shrubCoords.push({ x: ax, z, s: 1.05, hasFlowers: true });
    }
    for (let z = -82; z >= -114; z -= 7.5) {
      shrubCoords.push({ x: ax, z, s: 1.1, hasFlowers: true });
    }
  });

  // Natural mossy valley & riverbank boulders (low tactical cover)
  for (let i = 0; i < 55; i++) {
    const ang = rand() * Math.PI * 2;
    const rad = 26 + rand() * 230;
    const rx = Math.cos(ang) * rad;
    const rz = Math.sin(ang) * rad;
    if (isBlockedSpot(rx, rz, 0.5)) continue;
    rockCoords.push({ x: rx, z: rz, s: 0.85 + rand() * 1.15 });
  }

  const barkMat = new THREE.MeshStandardMaterial({ color: 0x4f3524, roughness: 0.94, metalness: 0.02 });
  const palmBarkMat = new THREE.MeshStandardMaterial({ color: 0x6f533b, roughness: 0.92, metalness: 0.02 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, metalness: 0.02 });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6b7075, roughness: 0.94, metalness: 0.04, flatShading: true });
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  // Neem / Mango / Peepal Broadleaf Trees (flared roots + 4 irregular foliage clusters!)
  if (neemCoords.length > 0) {
    const nTrunkGeo = new THREE.CylinderGeometry(0.24, 0.56, 4.4, 8);
    const nCrownGeo = new THREE.DodecahedronGeometry(2.35, 1);
    const nTrunkInst = new THREE.InstancedMesh(nTrunkGeo, barkMat, neemCoords.length);
    const nCrownA = new THREE.InstancedMesh(nCrownGeo, leafMat, neemCoords.length);
    const nCrownB = new THREE.InstancedMesh(nCrownGeo, leafMat, neemCoords.length);
    const nCrownC = new THREE.InstancedMesh(nCrownGeo, leafMat, neemCoords.length);
    const nCrownD = new THREE.InstancedMesh(nCrownGeo, leafMat, neemCoords.length);
    nTrunkInst.castShadow = true;
    nCrownA.castShadow = true;
    nCrownA.receiveShadow = true;
    nCrownB.castShadow = true;
    nCrownC.castShadow = true;
    nCrownD.castShadow = true;

    neemCoords.forEach((t, i) => {
      dummy.position.set(t.x, 2.2 * t.s, t.z);
      dummy.rotation.set(0, i * 1.3, (rand() - 0.5) * 0.06);
      dummy.scale.set(t.s, t.s, t.s);
      dummy.updateMatrix();
      nTrunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.x, 5.45 * t.s, t.z);
      dummy.rotation.set(i * 0.3, i * 1.1, 0.14);
      dummy.scale.set(1.22 * t.s, 0.72 * t.s, 1.08 * t.s);
      dummy.updateMatrix();
      nCrownA.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.x + 1.35 * t.s, 4.7 * t.s, t.z - 0.9 * t.s);
      dummy.rotation.set(0.2, i * 2.3, -0.2);
      dummy.scale.set(0.88 * t.s, 0.62 * t.s, 0.9 * t.s);
      dummy.updateMatrix();
      nCrownB.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.x - 1.2 * t.s, 4.8 * t.s, t.z + 0.95 * t.s);
      dummy.rotation.set(-0.2, i * 1.7, 0.2);
      dummy.scale.set(0.84 * t.s, 0.58 * t.s, 0.84 * t.s);
      dummy.updateMatrix();
      nCrownC.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.x + 0.2 * t.s, 6.25 * t.s, t.z + 0.35 * t.s);
      dummy.rotation.set(0.15, i * 0.8, -0.15);
      dummy.scale.set(0.76 * t.s, 0.52 * t.s, 0.78 * t.s);
      dummy.updateMatrix();
      nCrownD.setMatrixAt(i, dummy.matrix);

      tint.setHSL(0.29 + (rand() - 0.5) * 0.04, 0.5, 0.16 + rand() * 0.05);
      nCrownA.setColorAt(i, tint);
      tint.setHSL(0.27 + (rand() - 0.5) * 0.04, 0.46, 0.2 + rand() * 0.06);
      nCrownB.setColorAt(i, tint);
      tint.setHSL(0.3 + (rand() - 0.5) * 0.04, 0.44, 0.18 + rand() * 0.06);
      nCrownC.setColorAt(i, tint);
      tint.setHSL(0.25 + (rand() - 0.5) * 0.04, 0.48, 0.24 + rand() * 0.06);
      nCrownD.setColorAt(i, tint);

      solidBoxes.push({
        minX: t.x - 0.48 * t.s,
        maxX: t.x + 0.48 * t.s,
        minY: 0,
        maxY: 4.0 * t.s,
        minZ: t.z - 0.48 * t.s,
        maxZ: t.z + 0.48 * t.s,
        isCover: true,
      });
    });
    [nTrunkInst, nCrownA, nCrownB, nCrownC, nCrownD].forEach((inst) => {
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      group.add(inst);
    });
  }

  // Deodar Pine Trees (4-tier layered alpine spruce silhouettes!)
  if (pineCoords.length > 0) {
    const pTrunkGeo = new THREE.CylinderGeometry(0.22, 0.48, 5.2, 7);
    const pLowGeo = new THREE.ConeGeometry(3.05, 4.4, 8);
    const pMid1Geo = new THREE.ConeGeometry(2.4, 4.0, 8);
    const pMid2Geo = new THREE.ConeGeometry(1.75, 3.6, 8);
    const pHighGeo = new THREE.ConeGeometry(1.12, 3.1, 8);
    const pTrunkInst = new THREE.InstancedMesh(pTrunkGeo, barkMat, pineCoords.length);
    const pLowInst = new THREE.InstancedMesh(pLowGeo, leafMat, pineCoords.length);
    const pMid1Inst = new THREE.InstancedMesh(pMid1Geo, leafMat, pineCoords.length);
    const pMid2Inst = new THREE.InstancedMesh(pMid2Geo, leafMat, pineCoords.length);
    const pHighInst = new THREE.InstancedMesh(pHighGeo, leafMat, pineCoords.length);
    pineCoords.forEach((t, i) => {
      dummy.position.set(t.x, 2.6 * t.s, t.z);
      dummy.rotation.set(0, i * 1.9, 0);
      dummy.scale.setScalar(t.s);
      dummy.updateMatrix();
      pTrunkInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(t.x, 4.5 * t.s, t.z);
      dummy.updateMatrix();
      pLowInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(t.x, 6.4 * t.s, t.z);
      dummy.rotation.set(0, i * 1.9 + 0.35, 0);
      dummy.updateMatrix();
      pMid1Inst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(t.x, 8.2 * t.s, t.z);
      dummy.rotation.set(0, i * 1.9 + 0.7, 0);
      dummy.updateMatrix();
      pMid2Inst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(t.x, 9.8 * t.s, t.z);
      dummy.rotation.set(0, i * 1.9 + 1.05, 0);
      dummy.updateMatrix();
      pHighInst.setMatrixAt(i, dummy.matrix);

      tint.setHSL(0.35 + (rand() - 0.5) * 0.04, 0.38, 0.11 + rand() * 0.04);
      pLowInst.setColorAt(i, tint);
      tint.setHSL(0.35 + (rand() - 0.5) * 0.04, 0.36, 0.14 + rand() * 0.04);
      pMid1Inst.setColorAt(i, tint);
      tint.setHSL(0.36 + (rand() - 0.5) * 0.04, 0.35, 0.18 + rand() * 0.04);
      pMid2Inst.setColorAt(i, tint);
      tint.setHSL(0.36, 0.34, 0.22 + rand() * 0.05);
      pHighInst.setColorAt(i, tint);
    });
    [pTrunkInst, pLowInst, pMid1Inst, pMid2Inst, pHighInst].forEach((inst) => {
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      group.add(inst);
    });
  }

  // Tropical Palm / Coconut Trees along riverbanks & village yards!
  if (palmCoords.length > 0) {
    const frondMat = new THREE.MeshStandardMaterial({
      color: 0x3b6e28,
      roughness: 0.78,
      side: THREE.DoubleSide,
    });
    const frondGeo = new THREE.BoxGeometry(0.62, 0.08, 3.6);
    frondGeo.translate(0, 0, 1.8);
    palmCoords.forEach((p, idx) => {
      const palm = new THREE.Group();
      palm.position.set(p.x, 0, p.z);
      const lean = (idx % 2 === 0 ? 1 : -1) * 0.08;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 7.6 * p.s, 7), palmBarkMat);
      trunk.position.y = 3.8 * p.s;
      trunk.rotation.z = lean;
      trunk.castShadow = true;
      palm.add(trunk);

      const topX = -Math.sin(lean) * 3.8 * p.s;
      const topY = 7.45 * p.s;
      for (let f = 0; f < 7; f++) {
        const frond = new THREE.Mesh(frondGeo, frondMat);
        frond.position.set(topX, topY, 0);
        frond.rotation.y = (f / 7) * Math.PI * 2 + idx * 0.4;
        frond.rotation.x = 0.25 + (f % 2) * 0.22;
        frond.scale.setScalar(p.s);
        frond.castShadow = true;
        palm.add(frond);
      }
      group.add(palm);

      solidBoxes.push({
        minX: p.x - 0.36,
        maxX: p.x + 0.36,
        minY: 0,
        maxY: 4.0,
        minZ: p.z - 0.36,
        maxZ: p.z + 0.36,
        isCover: true,
      });
    });
  }

  // Flowering Village Shrubs (Bougainvillea magenta & marigold orange blossoms!)
  if (shrubCoords.length > 0) {
    const sGeo = new THREE.DodecahedronGeometry(0.95, 1);
    const sLeaf = new THREE.InstancedMesh(sGeo, leafMat, shrubCoords.length);
    const flowerCount = shrubCoords.filter((s) => s.hasFlowers).length;
    const fGeo = new THREE.DodecahedronGeometry(0.28, 0);
    const fMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 });
    const fInstA = flowerCount > 0 ? new THREE.InstancedMesh(fGeo, fMat, flowerCount) : null;
    const fInstB = flowerCount > 0 ? new THREE.InstancedMesh(fGeo, fMat, flowerCount) : null;

    let fIdx = 0;
    shrubCoords.forEach((s, i) => {
      dummy.position.set(s.x, 0.56 * s.s, s.z);
      dummy.rotation.set(rand() * 0.4, i * 1.4, rand() * 0.4);
      dummy.scale.set(1.25 * s.s, 0.72 * s.s, 1.15 * s.s);
      dummy.updateMatrix();
      sLeaf.setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.3 + (rand() - 0.5) * 0.04, 0.48, 0.16 + rand() * 0.08);
      sLeaf.setColorAt(i, tint);

      if (s.hasFlowers && fInstA && fInstB) {
        const isMagenta = i % 2 === 0;
        tint.setHex(isMagenta ? 0xe11d74 : 0xf97316);
        dummy.position.set(s.x + 0.42 * s.s, 0.96 * s.s, s.z + 0.25 * s.s);
        dummy.scale.setScalar(s.s);
        dummy.updateMatrix();
        fInstA.setMatrixAt(fIdx, dummy.matrix);
        fInstA.setColorAt(fIdx, tint);

        dummy.position.set(s.x - 0.36 * s.s, 0.88 * s.s, s.z - 0.28 * s.s);
        dummy.scale.setScalar(s.s * 0.85);
        dummy.updateMatrix();
        fInstB.setMatrixAt(fIdx, dummy.matrix);
        fInstB.setColorAt(fIdx, tint);
        fIdx++;
      }
    });
    sLeaf.instanceMatrix.needsUpdate = true;
    if (sLeaf.instanceColor) sLeaf.instanceColor.needsUpdate = true;
    sLeaf.computeBoundingSphere();
    group.add(sLeaf);
    if (fInstA && fInstB) {
      fInstA.instanceMatrix.needsUpdate = true;
      fInstB.instanceMatrix.needsUpdate = true;
      if (fInstA.instanceColor) fInstA.instanceColor.needsUpdate = true;
      if (fInstB.instanceColor) fInstB.instanceColor.needsUpdate = true;
      fInstA.computeBoundingSphere();
      fInstB.computeBoundingSphere();
      group.add(fInstA, fInstB);
    }
  }

  // Natural Sculpted Valley & Riverbank Boulders (organic outdoor cover!)
  if (rockCoords.length > 0) {
    const rGeo = new THREE.DodecahedronGeometry(1.15, 0);
    const rInst = new THREE.InstancedMesh(rGeo, rockMat, rockCoords.length);
    rInst.castShadow = true;
    rInst.receiveShadow = true;
    rockCoords.forEach((r, i) => {
      dummy.position.set(r.x, 0.55 * r.s, r.z);
      dummy.rotation.set(rand(), rand() * Math.PI, rand());
      dummy.scale.set(1.25 * r.s, 0.78 * r.s, 1.05 * r.s);
      dummy.updateMatrix();
      rInst.setMatrixAt(i, dummy.matrix);
      solidBoxes.push({
        minX: r.x - 0.95 * r.s,
        maxX: r.x + 0.95 * r.s,
        minY: 0,
        maxY: 1.25 * r.s,
        minZ: r.z - 0.95 * r.s,
        maxZ: r.z + 0.95 * r.s,
        isCover: true,
      });
    });
    rInst.instanceMatrix.needsUpdate = true;
    rInst.computeBoundingSphere();
    group.add(rInst);
  }

  // Lush Instanced Valley Grass Tufts & Riverside Reeds
  const grassCount = 520;
  const grassGeo = new THREE.ConeGeometry(0.22, 0.72, 4);
  const grassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.0 });
  const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  for (let i = 0; i < grassCount; i++) {
    let gx: number;
    let gz: number;
    let tall = 1;
    if (i < 120) {
      // Thick reeds along both Nadi riverbanks
      const side = i % 2 === 0 ? 1 : -1;
      gx = (rand() - 0.5) * 480;
      gz = riverZ + side * (riverWidth * 0.5 + 1.2 + rand() * 3.8);
      tall = 1.65;
    } else {
      gx = (rand() - 0.5) * 500;
      gz = (rand() - 0.5) * 500;
    }
    if (Math.abs(gz - riverZ) < riverWidth * 0.5 || (Math.abs(gx) < 14 && Math.abs(gz) < 14)) {
      dummy.position.set(0, -10, 0);
      dummy.scale.setScalar(0.01);
    } else {
      dummy.position.set(gx, 0.32 * tall, gz);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.set(1.3, (0.75 + rand() * 0.9) * tall, 1.3);
    }
    dummy.updateMatrix();
    grassInst.setMatrixAt(i, dummy.matrix);
    tint.setHSL(0.25 + (rand() - 0.5) * 0.05, 0.44, 0.24 + rand() * 0.12);
    grassInst.setColorAt(i, tint);
  }
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  group.add(grassInst);

  // 10. Shrinking Dynamic Energy Safe Zone Wall (electric blue -> crimson when shrinking)
  const zoneGeo = new THREE.CylinderGeometry(1, 1, 115, 72, 1, true);
  const zoneMat = new THREE.MeshBasicMaterial({
    color: 0x06b6d4,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const zoneMesh = new THREE.Mesh(zoneGeo, zoneMat);
  zoneMesh.position.y = 54;
  zoneMesh.renderOrder = 4;
  group.add(zoneMesh);

  const zoneTopRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
  });
  const zoneTopRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.01, 8, 72), zoneTopRingMat);
  zoneTopRing.rotation.x = Math.PI / 2;
  zoneTopRing.position.y = 2.0;
  group.add(zoneTopRing);

  const nextZoneRing = new THREE.Mesh(
    new THREE.RingGeometry(0.985, 1.0, 72),
    new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  nextZoneRing.rotation.x = -Math.PI / 2;
  nextZoneRing.position.y = 0.28;
  group.add(nextZoneRing);

  // 11. 69 Distributed Enemy Bot Spawn Points (supports solo 1+69=70 AND trio 3+67=70!)
  const enemySpawns: THREE.Vector3[] = [];
  for (let i = 0; i < 69; i++) {
    const goldenAngle = i * 2.39996323;
    const rad = 36 + ((i * 29.7) % 212);
    let sx = Math.cos(goldenAngle) * rad;
    let sz = Math.sin(goldenAngle) * rad;
    if (Math.abs(sz - riverZ) < riverWidth * 0.58) {
      sz += sz < riverZ ? -20 : 20;
    }
    sx = Math.max(-ARENA_HALF + 16, Math.min(ARENA_HALF - 16, sx));
    sz = Math.max(-ARENA_HALF + 16, Math.min(ARENA_HALF - 16, sz));
    for (let attempt = 0; attempt < 8; attempt++) {
      const hit = solidBoxes.some(
        (b) =>
          sx > b.minX - 2.0 &&
          sx < b.maxX + 2.0 &&
          sz > b.minZ - 2.0 &&
          sz < b.maxZ + 2.0 &&
          b.maxY > 0.5,
      );
      if (!hit) break;
      sx += 6.0 * Math.cos(goldenAngle + attempt * 0.9);
      sz += 6.0 * Math.sin(goldenAngle + attempt * 0.9);
    }
    enemySpawns.push(new THREE.Vector3(sx, 0, sz));
  }

  // Ground / Ramp / Roof / Bridge Height Query
  const getGroundHeight = (x: number, z: number, currentY = 0): number => {
    let bestY = 0;
    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
        const t =
          r.axis === 'z'
            ? r.dir === 1
              ? (z - r.minZ) / (r.maxZ - r.minZ)
              : (r.maxZ - z) / (r.maxZ - r.minZ)
            : r.dir === 1
            ? (x - r.minX) / (r.maxX - r.minX)
            : (r.maxX - x) / (r.maxX - r.minX);
        const clampedT = Math.max(0, Math.min(1, t));
        const ry = r.startY + (r.endY - r.startY) * clampedT;
        if (ry <= currentY + 1.6 && ry > bestY) {
          bestY = ry;
        }
      }
    }

    for (let i = 0; i < solidBoxes.length; i++) {
      const b = solidBoxes[i];
      if (x >= b.minX - 0.15 && x <= b.maxX + 0.15 && z >= b.minZ - 0.15 && z <= b.maxZ + 0.15) {
        if (b.maxY <= currentY + 0.95 && b.maxY > bestY) {
          bestY = b.maxY;
        }
      }
    }
    return bestY;
  };

  // Horizontal Actor-vs-Wall Collision
  const resolveActorCollision = (pos: THREE.Vector3, radius: number, feetY: number): void => {
    const maxPos = ARENA_HALF - radius;
    if (pos.x < -maxPos) pos.x = -maxPos;
    if (pos.x > maxPos) pos.x = maxPos;
    if (pos.z < -maxPos) pos.z = -maxPos;
    if (pos.z > maxPos) pos.z = maxPos;

    for (let i = 0; i < solidBoxes.length; i++) {
      const b = solidBoxes[i];
      if (feetY >= b.maxY - 0.5 || feetY + 1.9 <= b.minY) continue;
      const closestX = Math.max(b.minX, Math.min(pos.x, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        if (distSq > 0.00001) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          pos.x += (dx / dist) * overlap;
          pos.z += (dz / dist) * overlap;
        } else {
          const dLeft = Math.abs(pos.x - b.minX);
          const dRight = Math.abs(b.maxX - pos.x);
          const dFront = Math.abs(pos.z - b.minZ);
          const dBack = Math.abs(b.maxZ - pos.z);
          const m = Math.min(dLeft, dRight, dFront, dBack);
          if (m === dLeft) pos.x = b.minX - radius;
          else if (m === dRight) pos.x = b.maxX + radius;
          else if (m === dFront) pos.z = b.minZ - radius;
          else pos.z = b.maxZ + radius;
        }
      }
    }
  };

  // Slab Raycast for bullets & camera wall pull-in
  const raycastSolids = (origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): number | null => {
    let closest: number | null = null;
    const invX = Math.abs(dir.x) > 1e-6 ? 1 / dir.x : 1e9;
    const invY = Math.abs(dir.y) > 1e-6 ? 1 / dir.y : 1e9;
    const invZ = Math.abs(dir.z) > 1e-6 ? 1 / dir.z : 1e9;

    for (let i = 0; i < solidBoxes.length; i++) {
      const b = solidBoxes[i];
      const t1 = (b.minX - origin.x) * invX;
      const t2 = (b.maxX - origin.x) * invX;
      const t3 = (b.minY - origin.y) * invY;
      const t4 = (b.maxY - origin.y) * invY;
      const t5 = (b.minZ - origin.z) * invZ;
      const t6 = (b.maxZ - origin.z) * invZ;

      const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4), Math.min(t5, t6));
      const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4), Math.max(t5, t6));

      if (tmax >= 0 && tmin <= tmax && tmin >= 0 && tmin <= maxDist) {
        if (closest === null || tmin < closest) closest = tmin;
      }
    }
    return closest;
  };

  return {
    group,
    arenaRadius: ARENA_HALF,
    waterTex: textures.riverWater,
    solidBoxes,
    ramps,
    radarBoxes,
    zones: MAP_ZONES,
    coverPoints,
    enemySpawns,
    initialLootSpawns,
    zoneMesh,
    zoneMat,
    zoneTopRing,
    zoneTopRingMat,
    nextZoneRing,
    getGroundHeight,
    resolveActorCollision,
    raycastSolids,
  };
}
