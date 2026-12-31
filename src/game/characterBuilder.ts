import * as THREE from 'three';
import { ProceduralTextures } from './textures';
import { EmoteId, GunSkinOption, OutfitStyle, SkinOption, WeaponId } from './types';

interface WeaponMeshHandle {
  group: THREE.Group;
  applySkin: (skin: GunSkinOption) => void;
}

export interface CharacterRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  head: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  arMesh: THREE.Group;
  sniperMesh: THREE.Group;
  shotgunMesh: THREE.Group;
  muzzleFlash: THREE.Mesh;
  muzzlePoint: THREE.Object3D;
  shieldDome: THREE.Mesh;
  reviveRing: THREE.Mesh;
  parachuteGroup: THREE.Group;
  primaryMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  visorMat: THREE.MeshStandardMaterial;
  pantsMat: THREE.MeshStandardMaterial;
  hpBarBg?: THREE.Mesh;
  hpBarFill?: THREE.Mesh;
  setSkin: (skin: SkinOption) => void;
  setWeapon: (weapon: WeaponId) => void;
  setGunSkin: (weapon: WeaponId, skin: GunSkinOption) => void;
  setNeonHat: (visible: boolean) => void;
  animate: (
    time: number,
    moveSpeed: number,
    isGrounded: boolean,
    recoil: number,
    emote?: EmoteId | null,
    emoteTime?: number,
    state?: { crouching?: boolean; knocked?: boolean; parachuting?: boolean; freefall?: boolean },
  ) => void;
}

/** Creates a smooth anatomical LatheGeometry with high radial resolution. */
function makeLathe(pts: [number, number][], segments = 20): THREE.LatheGeometry {
  const vecs = pts.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y));
  const geo = new THREE.LatheGeometry(vecs, segments);
  geo.computeVertexNormals();
  return geo;
}

// Shared organic human limb/body geometries (built once for fast 70-player instancing)
let cachedGeo: {
  torso: THREE.LatheGeometry;
  pelvis: THREE.LatheGeometry;
  thigh: THREE.LatheGeometry;
  calf: THREE.LatheGeometry;
  upperArm: THREE.LatheGeometry;
  forearm: THREE.LatheGeometry;
  head: THREE.LatheGeometry;
  vest: THREE.LatheGeometry;
  neck: THREE.LatheGeometry;
} | null = null;

function getOrganicGeos() {
  if (cachedGeo) return cachedGeo;

  // Continuous muscular torso from belt line (0) to clavicle/shoulders (0.62)
  const torso = makeLathe(
    [
      [0.145, 0.0],
      [0.155, 0.08],
      [0.148, 0.16],
      [0.165, 0.25],
      [0.196, 0.36],
      [0.212, 0.45],
      [0.198, 0.54],
      [0.125, 0.60],
      [0.072, 0.63],
    ],
    24,
  );

  // Sculpted pelvis / hip cradle
  const pelvis = makeLathe(
    [
      [0.105, -0.09],
      [0.148, -0.04],
      [0.172, 0.02],
      [0.162, 0.09],
      [0.148, 0.13],
    ],
    20,
  );

  // Organic contoured vest carrier hugging chest
  const vest = makeLathe(
    [
      [0.162, 0.06],
      [0.178, 0.14],
      [0.205, 0.27],
      [0.216, 0.36],
      [0.184, 0.43],
    ],
    22,
  );

  // Smooth tapered neck into trapezius
  const neck = makeLathe(
    [
      [0.086, -0.02],
      [0.068, 0.03],
      [0.063, 0.09],
      [0.068, 0.14],
    ],
    18,
  );

  // Organic thigh (hip down to knee: 0 -> -0.42)
  const thigh = makeLathe(
    [
      [0.064, -0.42],
      [0.076, -0.34],
      [0.096, -0.22],
      [0.109, -0.10],
      [0.102, -0.02],
      [0.068, 0.02],
    ],
    18,
  );

  // Organic calf/shin (knee down to ankle: 0 -> -0.37)
  const calf = makeLathe(
    [
      [0.052, -0.37],
      [0.058, -0.28],
      [0.079, -0.17],
      [0.082, -0.10],
      [0.068, -0.03],
      [0.058, 0.01],
    ],
    18,
  );

  // Organic upper arm (deltoid down to elbow: 0 -> -0.31)
  const upperArm = makeLathe(
    [
      [0.048, -0.31],
      [0.058, -0.22],
      [0.069, -0.13],
      [0.078, -0.04],
      [0.068, 0.02],
      [0.032, 0.05],
    ],
    16,
  );

  // Organic forearm (elbow down to wrist: 0 -> -0.265)
  const forearm = makeLathe(
    [
      [0.038, -0.265],
      [0.043, -0.20],
      [0.055, -0.11],
      [0.059, -0.04],
      [0.048, 0.01],
    ],
    16,
  );

  // Sculpted human cranial silhouette with tapered jawline/chin
  const head = makeLathe(
    [
      [0.008, -0.145],
      [0.062, -0.128],
      [0.104, -0.092],
      [0.124, -0.038],
      [0.134, 0.025],
      [0.138, 0.082],
      [0.122, 0.135],
      [0.078, 0.172],
      [0.012, 0.186],
    ],
    24,
  );

  cachedGeo = { torso, pelvis, thigh, calf, upperArm, forearm, head, vest, neck };
  return cachedGeo;
}

function buildWeaponMesh(type: WeaponId): WeaponMeshHandle {
  const g = new THREE.Group();
  const gunMetal = new THREE.MeshStandardMaterial({
    color: type === 'ar' ? 0x1e293b : type === 'sniper' ? 0x262626 : 0x1f2937,
    roughness: 0.28,
    metalness: 0.88,
  });
  const polymer = new THREE.MeshStandardMaterial({
    color: type === 'ar' ? 0x4b3526 : type === 'sniper' ? 0x3f4a3c : 0x3b2d22,
    roughness: 0.48,
    metalness: 0.24,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: type === 'ar' ? 0xf59e0b : type === 'sniper' ? 0x38bdf8 : 0xe879f9,
    emissive: 0x000000,
    emissiveIntensity: 0,
    roughness: 0.22,
    metalness: 0.9,
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x0891b2,
    emissiveIntensity: 0.85,
    roughness: 0.08,
  });

  if (type === 'ar') {
    const receiver = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.42, 8, 14), gunMetal);
    receiver.rotation.x = Math.PI / 2;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.022, 0.54, 14), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.018, -0.46);
    const gasTube = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.34, 10), gunMetal);
    gasTube.rotation.x = Math.PI / 2;
    gasTube.position.set(0, 0.046, -0.34);
    const compensator = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.13, 12), trimMat);
    compensator.rotation.x = Math.PI / 2;
    compensator.position.set(0, 0.018, -0.74);
    const handguard = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.26, 6, 12), polymer);
    handguard.rotation.x = Math.PI / 2;
    handguard.position.set(0, 0.01, -0.29);
    handguard.scale.set(0.88, 1, 1.12);
    // Curved AK-47 banana magazine
    const mag = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.21, 6, 10), trimMat);
    mag.position.set(0, -0.135, -0.08);
    mag.rotation.x = 0.34;
    mag.scale.set(0.68, 1, 1.32);
    const stock = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.24, 6, 12), polymer);
    stock.rotation.x = Math.PI / 2;
    stock.position.set(0, -0.022, 0.34);
    stock.scale.set(0.68, 1, 1.3);
    const pistolGrip = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.11, 6, 8), polymer);
    pistolGrip.position.set(0, -0.085, 0.12);
    pistolGrip.rotation.x = 0.42;
    const redDot = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.085, 14), gunMetal);
    redDot.rotation.x = Math.PI / 2;
    redDot.position.set(0, 0.088, 0.02);
    const opticGlow = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), lensMat);
    opticGlow.position.set(0, 0.088, -0.02);
    g.add(receiver, barrel, gasTube, compensator, handguard, mag, stock, pistolGrip, redDot, opticGlow);
  } else if (type === 'sniper') {
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.64, 8, 14), polymer);
    body.rotation.x = Math.PI / 2;
    body.scale.set(0.82, 1, 1.15);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.88, 14), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.024, -0.74);
    const muzzleBrake = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.03, 0.14, 12), trimMat);
    muzzleBrake.rotation.x = Math.PI / 2;
    muzzleBrake.position.set(0, 0.024, -1.18);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.44, 16), gunMetal);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.132, -0.04);
    const scopeRing1 = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.009, 8, 16), trimMat);
    scopeRing1.position.set(0, 0.132, -0.22);
    const scopeRing2 = scopeRing1.clone();
    scopeRing2.position.z = 0.06;
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.04, 14), lensMat);
    lens.position.set(0, 0.132, -0.262);
    lens.rotation.y = Math.PI;
    const stock = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.28, 6, 12), polymer);
    stock.rotation.x = Math.PI / 2;
    stock.position.set(0, -0.02, 0.48);
    stock.scale.set(0.75, 1, 1.25);
    const bipodL = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.24, 6), gunMetal);
    bipodL.position.set(-0.06, -0.09, -0.52);
    bipodL.rotation.z = 0.35;
    const bipodR = bipodL.clone();
    bipodR.position.x = 0.06;
    bipodR.rotation.z = -0.35;
    g.add(body, barrel, muzzleBrake, scope, scopeRing1, scopeRing2, lens, stock, bipodL, bipodR);
  } else {
    const chassis = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.36, 8, 14), polymer);
    chassis.rotation.x = Math.PI / 2;
    chassis.scale.set(0.86, 1, 1.12);
    const barrelTop = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.027, 0.58, 14), gunMetal);
    barrelTop.rotation.x = Math.PI / 2;
    barrelTop.position.set(0, 0.034, -0.36);
    const barrelBot = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.5, 14), trimMat);
    barrelBot.rotation.x = Math.PI / 2;
    barrelBot.position.set(0, -0.024, -0.32);
    const plasmaRing1 = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.01, 8, 16), trimMat);
    plasmaRing1.position.set(0, 0.01, -0.26);
    const plasmaRing2 = plasmaRing1.clone();
    plasmaRing2.position.z = -0.44;
    const pumpGrip = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.16, 6, 10), trimMat);
    pumpGrip.rotation.x = Math.PI / 2;
    pumpGrip.position.set(0, -0.042, -0.24);
    const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.16, 6, 10), polymer);
    grip.position.set(0, -0.08, 0.28);
    grip.rotation.x = 0.65;
    g.add(chassis, barrelTop, barrelBot, plasmaRing1, plasmaRing2, pumpGrip, grip);
  }

  return {
    group: g,
    applySkin(skin: GunSkinOption) {
      polymer.color.set(skin.bodyColor);
      gunMetal.color.set(skin.metalColor);
      trimMat.color.set(skin.trimColor);
      if (skin.emissiveColor && (skin.emissiveIntensity ?? 0) > 0) {
        trimMat.emissive.set(skin.emissiveColor);
        trimMat.emissiveIntensity = skin.emissiveIntensity ?? 0.9;
        lensMat.color.set(skin.trimColor);
        lensMat.emissive.set(skin.emissiveColor);
      } else {
        trimMat.emissive.setHex(0x000000);
        trimMat.emissiveIntensity = 0;
        lensMat.color.setHex(0x06b6d4);
        lensMat.emissive.setHex(0x0891b2);
      }
      if (skin.id.includes('gold')) {
        gunMetal.metalness = 0.96;
        gunMetal.roughness = 0.16;
        polymer.metalness = 0.82;
        polymer.roughness = 0.22;
      } else {
        gunMetal.metalness = 0.88;
        gunMetal.roughness = 0.28;
        polymer.metalness = 0.24;
        polymer.roughness = 0.48;
      }
    },
  };
}

export function createCharacterRig(
  skin: SkinOption,
  textures: ProceduralTextures | THREE.CanvasTexture,
  options?: { showEnemyHpBar?: boolean; hpBarColor?: number; isPlayer?: boolean; isAlly?: boolean },
): CharacterRig {
  const geo = getOrganicGeos();
  const isTexPack = !(textures instanceof THREE.CanvasTexture);
  const contactShadowTex = isTexPack ? textures.contactShadow : textures;
  const fabricBump = isTexPack ? textures.fabricBump : undefined;
  const skinMicro = isTexPack ? textures.skinMicro : undefined;

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.42, 1.42),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.62,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  // Realistic PBR Materials with cloth folds & organic skin sheen
  const primaryMat = new THREE.MeshStandardMaterial({
    color: skin.primary,
    roughness: 0.78,
    metalness: 0.08,
    bumpMap: fabricBump,
    bumpScale: fabricBump ? 0.022 : 0,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: skin.accent,
    roughness: 0.42,
    metalness: 0.56,
    bumpMap: fabricBump,
    bumpScale: fabricBump ? 0.012 : 0,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: skin.visor,
    emissive: skin.visor,
    emissiveIntensity: 0.85,
    roughness: 0.1,
    metalness: 0.9,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: skin.pants,
    roughness: 0.84,
    metalness: 0.04,
    bumpMap: fabricBump,
    bumpScale: fabricBump ? 0.026 : 0,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: skin.skinTone || '#c9916b',
    roughness: 0.68,
    metalness: 0.0,
    bumpMap: skinMicro,
    bumpScale: skinMicro ? 0.004 : 0,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: skin.hairColor || '#221c18',
    roughness: 0.72,
    metalness: 0.12,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x151921,
    roughness: 0.46,
    metalness: 0.28,
  });

  // ===== ORGANIC LATHE ARTICULATED LEGS =====
  const makeLeg = (x: number, isRight: boolean) => {
    const hip = new THREE.Group();
    hip.position.set(x, 0.92, 0);

    const thigh = new THREE.Mesh(geo.thigh, pantsMat);
    thigh.scale.set(1.0, 1.0, 1.12);
    thigh.castShadow = true;

    // Subtle contoured cargo pocket & strap
    const cargoPocket = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.11, 6, 10), pantsMat);
    cargoPocket.position.set(isRight ? 0.095 : -0.095, -0.19, 0.0);
    cargoPocket.scale.set(0.55, 1, 1.25);
    hip.add(cargoPocket);

    const thighStrap = new THREE.Mesh(new THREE.TorusGeometry(0.096, 0.011, 8, 20), bootMat);
    thighStrap.rotation.x = Math.PI / 2;
    thighStrap.scale.set(1.04, 1.14, 1);
    thighStrap.position.set(0, -0.19, 0);
    hip.add(thighStrap);

    if (isRight) {
      const holster = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.12, 8, 10), bootMat);
      holster.position.set(0.115, -0.19, 0.01);
      holster.scale.set(0.62, 1, 0.95);
      hip.add(holster);
    }

    const kneeJoint = new THREE.Group();
    kneeJoint.position.set(0, -0.42, 0);

    const kneePad = new THREE.Mesh(new THREE.SphereGeometry(0.078, 14, 12), accentMat);
    kneePad.position.set(0, 0.0, -0.052);
    kneePad.scale.set(0.95, 1.08, 0.56);

    const shin = new THREE.Mesh(geo.calf, pantsMat);
    shin.scale.set(1, 1, 1.08);
    shin.castShadow = true;

    // Contoured combat boot with rounded toe, heel, laced tongue & rubber outsole
    const bootUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.068, 0.14, 16), bootMat);
    bootUpper.position.set(0, -0.35, 0);
    const bootCollar = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.013, 8, 18), accentMat);
    bootCollar.rotation.x = Math.PI / 2;
    bootCollar.position.set(0, -0.29, 0);
    const bootFoot = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.14, 8, 14), bootMat);
    bootFoot.rotation.x = Math.PI / 2;
    bootFoot.position.set(0, -0.415, -0.056);
    bootFoot.scale.set(0.98, 1, 0.64);
    bootFoot.castShadow = true;
    const bootSole = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.16, 6, 12), new THREE.MeshStandardMaterial({ color: 0x07090e, roughness: 0.92 }));
    bootSole.rotation.x = Math.PI / 2;
    bootSole.position.set(0, -0.448, -0.054);
    bootSole.scale.set(1.02, 1, 0.34);

    kneeJoint.add(kneePad, shin, bootUpper, bootCollar, bootFoot, bootSole);
    hip.add(thigh, kneeJoint);
    return { hip, kneeJoint };
  };

  const leftLegBuilt = makeLeg(-0.118, false);
  const rightLegBuilt = makeLeg(0.118, true);
  const leftLeg = leftLegBuilt.hip;
  const rightLeg = rightLegBuilt.hip;
  const leftShin = leftLegBuilt.kneeJoint;
  const rightShin = rightLegBuilt.kneeJoint;
  bodyPivot.add(leftLeg, rightLeg);

  // ===== CONTINUOUS ORGANIC TORSO, VEST & NECK =====
  const pelvis = new THREE.Mesh(geo.pelvis, pantsMat);
  pelvis.position.y = 0.94;
  pelvis.scale.set(1.26, 1, 0.78);
  pelvis.castShadow = true;

  const torso = new THREE.Mesh(geo.torso, primaryMat);
  torso.position.y = 1.02;
  torso.scale.set(1.22, 1, 0.74);
  torso.castShadow = true;

  const vest = new THREE.Mesh(geo.vest, accentMat);
  vest.position.set(0, 1.04, -0.008);
  vest.scale.set(1.18, 1, 0.78);
  vest.castShadow = true;

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.022, 10, 26), bootMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 1.02;
  belt.scale.set(1.08, 0.78, 1);
  const buckle = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.045, 6, 8), accentMat);
  buckle.rotation.z = Math.PI / 2;
  buckle.position.set(0, 1.02, -0.165);

  // Contoured front tactical magazine pouches + radio + strap seam
  const pouchGroup = new THREE.Group();
  for (let i = -1; i <= 1; i++) {
    const pouch = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.068, 6, 10), bootMat);
    pouch.position.set(i * 0.088, 1.24, -0.168);
    pouch.scale.set(1, 1, 0.62);
    const flap = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.045, 4, 8), visorMat);
    flap.rotation.z = Math.PI / 2;
    flap.position.set(i * 0.088, 1.29, -0.178);
    pouchGroup.add(pouch, flap);
  }
  const neck = new THREE.Mesh(geo.neck, skinMat);
  neck.position.set(0, 1.61, 0);

  // Contoured tactical backpack
  const backpack = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.25, 8, 16), bootMat);
  backpack.position.set(0, 1.36, 0.19);
  backpack.scale.set(1.16, 1, 0.56);
  backpack.castShadow = true;
  const packStrip = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.2, 6, 10), visorMat);
  packStrip.rotation.z = Math.PI / 2;
  packStrip.position.set(0, 1.46, 0.27);

  bodyPivot.add(pelvis, torso, vest, belt, buckle, pouchGroup, neck, backpack, packStrip);

  // ===== OUTFIT-SPECIFIC TORSO ATTACHMENTS =====
  const cyberGroup = new THREE.Group();
  const neonCollar = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.024, 10, 26), visorMat);
  neonCollar.rotation.x = Math.PI / 2 + 0.2;
  neonCollar.position.set(0, 1.56, 0.02);
  const jacketFlapL = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.28, 6, 10), primaryMat);
  jacketFlapL.position.set(-0.2, 0.88, 0.06);
  jacketFlapL.rotation.z = 0.18;
  jacketFlapL.scale.set(0.5, 1, 1.3);
  const jacketFlapR = jacketFlapL.clone();
  jacketFlapR.position.x = 0.2;
  jacketFlapR.rotation.z = -0.18;
  cyberGroup.add(neonCollar, jacketFlapL, jacketFlapR);

  const royalGroup = new THREE.Group();
  const royalMantle = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.048, 10, 28), accentMat);
  royalMantle.rotation.x = Math.PI / 2 + 0.12;
  royalMantle.position.set(0, 1.53, 0.01);
  royalMantle.scale.set(1.18, 0.78, 1);
  const royalCape = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.78, 6, 8), primaryMat);
  royalCape.position.set(0, 1.15, 0.24);
  royalCape.rotation.x = 0.14;
  (royalCape.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  royalGroup.add(royalMantle, royalCape);

  const ninjaGroup = new THREE.Group();
  const ninjaScarf = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.036, 10, 24), accentMat);
  ninjaScarf.rotation.x = Math.PI / 2;
  ninjaScarf.position.set(0, 1.59, 0);
  const scarfTail = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.42, 8, 10), accentMat);
  scarfTail.position.set(0.14, 1.36, 0.25);
  scarfTail.rotation.set(0.32, 0, -0.22);
  const bladeSheath = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 10), bootMat);
  bladeSheath.position.set(0.02, 1.44, 0.24);
  bladeSheath.rotation.z = -0.58;
  const bladeHilt = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.2, 10), visorMat);
  bladeHilt.position.set(-0.29, 1.83, 0.24);
  bladeHilt.rotation.z = -0.58;
  ninjaGroup.add(ninjaScarf, scarfTail, bladeSheath, bladeHilt);
  bodyPivot.add(cyberGroup, royalGroup, ninjaGroup);

  // ===== REALISTIC SCULPTED HUMAN HEAD (LATHE CRANIUM + NOSE + LIPS + EYES + LAYERED HAIR) =====
  const head = new THREE.Group();
  head.position.set(0, 1.82, -0.01);

  const cranium = new THREE.Mesh(geo.head, skinMat);
  cranium.scale.set(0.95, 1.0, 1.06);
  cranium.castShadow = true;

  // Sculpted organic nose bridge & tip
  const noseBridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.04, 6, 8), skinMat);
  noseBridge.position.set(0, -0.005, -0.142);
  noseBridge.rotation.x = 0.22;
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 8), skinMat);
  noseTip.position.set(0, -0.028, -0.148);
  noseTip.scale.set(1.12, 0.78, 0.95);

  // Realistic human eyes with curved sclera, deep iris, dark pupil & subtle upper eyelid
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const irisMat = new THREE.MeshBasicMaterial({ color: 0x2a1f16 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x05070b });
  const browMat = new THREE.MeshStandardMaterial({ color: skin.hairColor || '#1c1512', roughness: 0.9 });

  const makeEye = (ex: number) => {
    const eg = new THREE.Group();
    eg.position.set(ex, 0.022, -0.124);
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), eyeWhiteMat);
    white.scale.set(1.16, 0.76, 0.56);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), irisMat);
    iris.position.z = -0.008;
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 8, 8), pupilMat);
    pupil.position.z = -0.013;
    const lid = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0045, 6, 12, Math.PI), browMat);
    lid.position.set(0, 0.005, -0.004);
    lid.rotation.x = 0.35;
    eg.add(white, iris, pupil, lid);
    return eg;
  };
  const eyeL = makeEye(-0.046);
  const eyeR = makeEye(0.046);

  const browL = new THREE.Mesh(new THREE.CapsuleGeometry(0.0075, 0.038, 4, 8), browMat);
  browL.position.set(-0.047, 0.056, -0.128);
  browL.rotation.z = Math.PI / 2 - 0.14;
  const browR = new THREE.Mesh(new THREE.CapsuleGeometry(0.0075, 0.038, 4, 8), browMat);
  browR.position.set(0.047, 0.056, -0.128);
  browR.rotation.z = Math.PI / 2 + 0.14;

  // Sculpted lips
  const lipMat = new THREE.MeshStandardMaterial({ color: 0x9c5a4c, roughness: 0.58 });
  const upperLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.032, 4, 8), lipMat);
  upperLip.rotation.z = Math.PI / 2;
  upperLip.position.set(0, -0.068, -0.124);
  const lowerLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0075, 0.028, 4, 8), lipMat);
  lowerLip.rotation.z = Math.PI / 2;
  lowerLip.position.set(0, -0.078, -0.122);

  // Sculpted ears
  const earL = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), skinMat);
  earL.position.set(-0.128, -0.004, 0.01);
  earL.scale.set(0.45, 1.2, 0.8);
  const earR = earL.clone();
  earR.position.x = 0.128;

  head.add(cranium, noseBridge, noseTip, eyeL, eyeR, browL, browR, upperLip, lowerLip, earL, earR);

  // Headgear 1: Contoured Modern Ballistic Helmet + Layered Back Hair + Visor Goggles
  const headHelmet = new THREE.Group();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.156, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.58),
    primaryMat,
  );
  dome.position.set(0, 0.042, 0.01);
  dome.scale.set(0.98, 1.0, 1.08);
  dome.castShadow = true;
  const fadeBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.05, 8, 14), hairMat);
  fadeBack.position.set(0, -0.028, 0.058);
  const helmetRim = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.013, 8, 28), accentMat);
  helmetRim.rotation.x = Math.PI / 2 + 0.12;
  helmetRim.position.set(0, 0.072, 0.008);
  const curvedVisor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.144, 0.144, 0.028, 22, 1, true, Math.PI * 0.74, Math.PI * 0.52),
    visorMat,
  );
  curvedVisor.position.set(0, 0.098, -0.012);
  headHelmet.add(dome, fadeBack, helmetRim, curvedVisor);

  // Headgear 2: Swept Layered Cyberpunk Hair (no sharp cones!)
  const headCyber = new THREE.Group();
  const hairBase = new THREE.Mesh(new THREE.SphereGeometry(0.148, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
  hairBase.position.set(0, 0.048, 0.018);
  hairBase.scale.set(0.98, 1.0, 1.08);
  headCyber.add(hairBase);
  for (let i = -2; i <= 2; i++) {
    const strand = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.11, 6, 10), hairMat);
    strand.position.set(i * 0.036, 0.165, -0.03 + Math.abs(i) * 0.015);
    strand.rotation.set(1.1, 0, -i * 0.16);
    headCyber.add(strand);
  }
  const cyberVisor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.145, 0.145, 0.042, 20, 1, true, Math.PI * 0.7, Math.PI * 0.6),
    visorMat,
  );
  cyberVisor.position.set(0, 0.026, -0.008);
  headCyber.add(cyberVisor);

  // Headgear 3: Royal Sculpted Swept Hair + Crown + Flowing Ponytail
  const headRoyal = new THREE.Group();
  const royalHair = new THREE.Mesh(new THREE.SphereGeometry(0.148, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
  royalHair.position.set(0, 0.046, 0.018);
  royalHair.scale.set(0.98, 1.0, 1.08);
  const royalPonytail = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.2, 8, 12), hairMat);
  royalPonytail.position.set(0, -0.01, 0.185);
  royalPonytail.rotation.x = 0.56;
  const crownBand = new THREE.Mesh(new THREE.TorusGeometry(0.142, 0.015, 8, 26), accentMat);
  crownBand.rotation.x = Math.PI / 2;
  crownBand.position.set(0, 0.125, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const pt = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.04, 6, 8), accentMat);
    pt.position.set(Math.sin(a) * 0.136, 0.155, Math.cos(a) * 0.136);
    headRoyal.add(pt);
  }
  headRoyal.add(royalHair, royalPonytail, crownBand);

  // Headgear 4: Stealth Ninja Hoodie + Contoured Lower Mask
  const headNinja = new THREE.Group();
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.158, 20, 16), primaryMat);
  hood.scale.set(0.98, 1.06, 1.12);
  hood.position.set(0, 0.032, 0.025);
  const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.124, 0.108, 0.115, 18), bootMat);
  mask.position.set(0, -0.068, -0.022);
  const ninjaGlowBand = new THREE.Mesh(new THREE.TorusGeometry(0.146, 0.012, 6, 22), visorMat);
  ninjaGlowBand.rotation.x = Math.PI / 2;
  ninjaGlowBand.position.set(0, 0.085, 0);
  headNinja.add(hood, mask, ninjaGlowBand);

  // Headgear 5: Bonus Glowing Neon Hat (Top-Up ₹99 Exclusive Reward)
  const headNeonHat = new THREE.Group();
  const neonCrownMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.28,
    metalness: 0.7,
  });
  const neonRimMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.75,
    roughness: 0.15,
    metalness: 0.2,
  });
  const neonGemMat = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    emissive: 0xec4899,
    emissiveIntensity: 2.0,
    roughness: 0.1,
    metalness: 0.3,
  });
  const hatBaseHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.145, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
  );
  hatBaseHair.position.set(0, 0.036, 0.014);
  const hatDome = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.158, 0.13, 24), neonCrownMat);
  hatDome.position.set(0, 0.135, 0.005);
  hatDome.castShadow = true;
  const hatTopCap = new THREE.Mesh(new THREE.SphereGeometry(0.132, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.48), neonCrownMat);
  hatTopCap.position.set(0, 0.195, 0.005);
  hatTopCap.scale.set(1, 0.38, 1);
  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.252, 0.018, 28), neonCrownMat);
  hatBrim.position.set(0, 0.088, -0.006);
  hatBrim.castShadow = true;
  const hatBrimGlow = new THREE.Mesh(new THREE.TorusGeometry(0.248, 0.01, 8, 32), neonRimMat);
  hatBrimGlow.rotation.x = Math.PI / 2;
  hatBrimGlow.position.set(0, 0.089, -0.006);
  const hatBandGlow = new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.012, 8, 28), neonGemMat);
  hatBandGlow.rotation.x = Math.PI / 2;
  hatBandGlow.position.set(0, 0.116, 0.005);
  const hatCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), neonGemMat);
  hatCrest.position.set(0, 0.145, -0.142);
  hatCrest.scale.set(0.9, 1.15, 0.55);
  headNeonHat.add(hatBaseHair, hatDome, hatTopCap, hatBrim, hatBrimGlow, hatBandGlow, hatCrest);
  headNeonHat.visible = false;

  head.add(headHelmet, headCyber, headRoyal, headNinja, headNeonHat);
  bodyPivot.add(head);

  // ===== ORGANIC LATHE ARTICULATED ARMS & GLOVED FINGERS =====
  const makeArm = (x: number, isRight: boolean) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(x, 1.50, 0);

    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 14), primaryMat);
    deltoid.scale.set(1.06, 0.92, 1.04);
    deltoid.castShadow = true;

    const upperArm = new THREE.Mesh(geo.upperArm, primaryMat);
    upperArm.castShadow = true;

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.31, 0);

    const elbowPad = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), bootMat);
    const forearm = new THREE.Mesh(geo.forearm, primaryMat);
    forearm.castShadow = true;

    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.044, 0.048, 14), accentMat);
    wrist.position.set(0, -0.255, 0);

    // Sculpted gloved hand with curved thumb + 4 gripping fingers
    const hand = new THREE.Group();
    hand.position.set(0, -0.295, -0.01);

    const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.04, 8, 10), bootMat);
    palm.scale.set(0.84, 1, 1.12);
    hand.add(palm);

    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.036, 4, 8), skinMat);
    thumb.position.set(isRight ? -0.032 : 0.032, -0.005, -0.03);
    thumb.rotation.set(0.55, 0, isRight ? -0.52 : 0.52);
    hand.add(thumb);

    for (let f = 0; f < 4; f++) {
      const fx = -0.021 + f * 0.014;
      const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.036, 4, 8), bootMat);
      finger.position.set(fx, -0.042, -0.035);
      finger.rotation.x = 0.85;
      hand.add(finger);
    }

    elbow.add(elbowPad, forearm, wrist, hand);
    shoulder.add(deltoid, upperArm, elbow);
    return { shoulder, elbow };
  };

  const leftArmBuilt = makeArm(-0.275, false);
  const rightArmBuilt = makeArm(0.275, true);
  const leftArm = leftArmBuilt.shoulder;
  const rightArm = rightArmBuilt.shoulder;
  const leftForearm = leftArmBuilt.elbow;
  const rightForearm = rightArmBuilt.elbow;
  bodyPivot.add(leftArm, rightArm);

  // ===== WEAPON MOUNTED ON RIGHT FOREARM =====
  const arHandle = buildWeaponMesh('ar');
  const sniperHandle = buildWeaponMesh('sniper');
  const shotgunHandle = buildWeaponMesh('shotgun');
  const arMesh = arHandle.group;
  const sniperMesh = sniperHandle.group;
  const shotgunMesh = shotgunHandle.group;
  arMesh.position.set(-0.04, -0.25, -0.17);
  arMesh.rotation.set(-Math.PI / 2 + 0.18, 0, -0.08);
  sniperMesh.position.set(-0.04, -0.25, -0.22);
  sniperMesh.rotation.set(-Math.PI / 2 + 0.16, 0, -0.08);
  sniperMesh.visible = false;
  shotgunMesh.position.set(-0.02, -0.26, -0.18);
  shotgunMesh.rotation.x = -Math.PI / 2 + 0.05;
  shotgunMesh.visible = false;

  const muzzleFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.95 }),
  );
  muzzleFlash.position.set(0, 0.02, -0.84);
  muzzleFlash.visible = false;
  arMesh.add(muzzleFlash);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.02, -0.84);
  arMesh.add(muzzlePoint);

  rightForearm.add(arMesh, sniperMesh, shotgunMesh);

  // ===== CYBER SHIELD & REVIVE RING =====
  const shieldDome = new THREE.Mesh(
    new THREE.SphereGeometry(1.58, 22, 16),
    new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.2,
      wireframe: true,
      depthWrite: false,
    }),
  );
  shieldDome.position.y = 1.1;
  shieldDome.visible = false;
  root.add(shieldDome);

  const reviveRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.05, 8, 36),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.92 }),
  );
  reviveRing.rotation.x = Math.PI / 2;
  reviveRing.position.y = 0.08;
  reviveRing.visible = false;
  root.add(reviveRing);

  // ===== TACTICAL RAM-AIR PARACHUTE =====
  const parachuteGroup = new THREE.Group();
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.48,
    metalness: 0.14,
    side: THREE.DoubleSide,
  });
  const canopyTrimMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.58,
    side: THREE.DoubleSide,
  });
  const canopyStripeMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    roughness: 0.42,
    side: THREE.DoubleSide,
  });
  const canopyDome = new THREE.Mesh(
    new THREE.CylinderGeometry(1.9, 1.9, 5.2, 20, 1, true, Math.PI * 0.18, Math.PI * 0.64),
    canopyMat,
  );
  canopyDome.rotation.z = Math.PI / 2;
  canopyDome.scale.set(0.54, 1, 1);
  canopyDome.position.y = 2.95;

  const canopyBandL = new THREE.Mesh(
    new THREE.CylinderGeometry(1.92, 1.92, 0.9, 20, 1, true, Math.PI * 0.18, Math.PI * 0.64),
    canopyTrimMat,
  );
  canopyBandL.rotation.z = Math.PI / 2;
  canopyBandL.scale.set(0.54, 1, 1);
  canopyBandL.position.set(-1.35, 2.95, 0);
  const canopyBandR = canopyBandL.clone();
  canopyBandR.position.x = 1.35;

  const canopyCenter = new THREE.Mesh(
    new THREE.CylinderGeometry(1.93, 1.93, 0.45, 20, 1, true, Math.PI * 0.18, Math.PI * 0.64),
    canopyStripeMat,
  );
  canopyCenter.rotation.z = Math.PI / 2;
  canopyCenter.scale.set(0.54, 1, 1);
  canopyCenter.position.set(0, 2.95, 0);

  parachuteGroup.add(canopyDome, canopyBandL, canopyBandR, canopyCenter);

  const cordMat = new THREE.LineBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.9 });
  const cordAnchors = [
    [-2.42, 3.48, -0.82],
    [2.42, 3.48, -0.82],
    [-2.42, 3.48, 0.82],
    [2.42, 3.48, 0.82],
    [-0.95, 3.92, -0.68],
    [0.95, 3.92, -0.68],
  ];
  for (const [cx, cy, cz] of cordAnchors) {
    const geom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(cx < 0 ? -0.24 : 0.24, 1.48, 0.06),
      new THREE.Vector3(cx, cy, cz),
    ]);
    parachuteGroup.add(new THREE.Line(geom, cordMat));
  }
  parachuteGroup.visible = false;
  root.add(parachuteGroup);

  let hpBarBg: THREE.Mesh | undefined;
  let hpBarFill: THREE.Mesh | undefined;
  if (options?.showEnemyHpBar) {
    hpBarBg = new THREE.Mesh(
      new THREE.PlaneGeometry(0.78, 0.085),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide }),
    );
    hpBarBg.position.y = 2.24;
    hpBarFill = new THREE.Mesh(
      new THREE.PlaneGeometry(0.72, 0.052),
      new THREE.MeshBasicMaterial({
        color: options.hpBarColor ?? (options.isAlly ? 0x22d3ee : 0xef4444),
        side: THREE.DoubleSide,
      }),
    );
    hpBarFill.position.z = 0.005;
    hpBarBg.add(hpBarFill);
    root.add(hpBarBg);
  }

  let currentStyle: OutfitStyle = skin.outfitStyle;
  let neonHatEnabled = false;

  const applyOutfitStyle = (style: OutfitStyle) => {
    currentStyle = style;
    cyberGroup.visible = style === 'cyberpunk';
    royalGroup.visible = style === 'royal';
    ninjaGroup.visible = style === 'ninja';

    headNeonHat.visible = neonHatEnabled;
    headHelmet.visible = !neonHatEnabled && (style === 'tactical' || style === 'standard');
    headCyber.visible = !neonHatEnabled && style === 'cyberpunk';
    headRoyal.visible = !neonHatEnabled && style === 'royal';
    headNinja.visible = !neonHatEnabled && style === 'ninja';

    eyeL.visible = neonHatEnabled || style === 'royal' || style === 'standard' || style === 'tactical';
    eyeR.visible = eyeL.visible;
    browL.visible = eyeL.visible;
    browR.visible = eyeL.visible;
    upperLip.visible = eyeL.visible || style === 'cyberpunk';
    lowerLip.visible = upperLip.visible;
  };
  applyOutfitStyle(skin.outfitStyle);

  return {
    root,
    bodyPivot,
    head,
    leftLeg,
    rightLeg,
    leftShin,
    rightShin,
    leftArm,
    rightArm,
    leftForearm,
    rightForearm,
    arMesh,
    sniperMesh,
    shotgunMesh,
    muzzleFlash,
    muzzlePoint,
    shieldDome,
    reviveRing,
    parachuteGroup,
    primaryMat,
    accentMat,
    visorMat,
    pantsMat,
    hpBarBg,
    hpBarFill,
    setSkin(nextSkin: SkinOption) {
      primaryMat.color.set(nextSkin.primary);
      accentMat.color.set(nextSkin.accent);
      visorMat.color.set(nextSkin.visor);
      visorMat.emissive.set(nextSkin.visor);
      pantsMat.color.set(nextSkin.pants);
      skinMat.color.set(nextSkin.skinTone || '#d6a481');
      hairMat.color.set(nextSkin.hairColor || '#221c18');
      applyOutfitStyle(nextSkin.outfitStyle);
    },
    setWeapon(weapon: WeaponId) {
      arMesh.visible = weapon === 'ar';
      sniperMesh.visible = weapon === 'sniper';
      shotgunMesh.visible = weapon === 'shotgun';
      if (weapon === 'ar') {
        arMesh.add(muzzleFlash);
        muzzleFlash.position.set(0, 0.02, -0.84);
      } else if (weapon === 'sniper') {
        sniperMesh.add(muzzleFlash);
        muzzleFlash.position.set(0, 0.03, -1.26);
      } else {
        shotgunMesh.add(muzzleFlash);
        muzzleFlash.position.set(0, 0.03, -0.74);
      }
    },
    setGunSkin(weapon: WeaponId, nextGunSkin: GunSkinOption) {
      if (weapon === 'ar') arHandle.applySkin(nextGunSkin);
      else if (weapon === 'sniper') sniperHandle.applySkin(nextGunSkin);
      else shotgunHandle.applySkin(nextGunSkin);
    },
    setNeonHat(visible: boolean) {
      neonHatEnabled = visible;
      applyOutfitStyle(currentStyle);
    },
    animate(time, moveSpeed, isGrounded, recoil, emote, emoteTime = 0, state) {
      const crouching = Boolean(state?.crouching);
      const knocked = Boolean(state?.knocked);
      const freefall = Boolean(state?.freefall);
      const parachuting = Boolean(state?.parachuting) && !freefall;

      parachuteGroup.visible = parachuting;
      reviveRing.visible = knocked;
      if (knocked) {
        const pulse = 1 + Math.sin(time * 8) * 0.14;
        reviveRing.scale.setScalar(pulse);
      }

      if (freefall) {
        // Dramatic Free Fire head-first skydiving dive before parachute deploys!
        const flutter = Math.sin(time * 11) * 0.08;
        bodyPivot.position.y = 0.05;
        bodyPivot.rotation.x = 1.32;
        bodyPivot.rotation.z = flutter * 0.9;
        head.rotation.x = -0.82;
        leftArm.rotation.x = -0.45 + flutter;
        leftArm.rotation.z = -1.05;
        leftForearm.rotation.x = 0.25;
        rightArm.rotation.x = -0.45 - flutter;
        rightArm.rotation.z = 1.05;
        rightForearm.rotation.x = 0.25;
        leftLeg.rotation.x = -0.25 + flutter * 1.4;
        rightLeg.rotation.x = -0.35 - flutter * 1.4;
        leftShin.rotation.x = -0.45;
        rightShin.rotation.x = -0.52;
        return;
      }

      if (parachuting) {
        const sway = Math.sin(time * 2.4) * 0.08;
        parachuteGroup.rotation.z = sway;
        bodyPivot.position.y = 0.12 + Math.sin(time * 3.1) * 0.04;
        bodyPivot.rotation.x = 0.22;
        bodyPivot.rotation.z = sway * 0.6;
        leftArm.rotation.x = 2.55;
        leftArm.rotation.z = -0.32;
        leftForearm.rotation.x = 0.25;
        rightArm.rotation.x = 2.55;
        rightArm.rotation.z = 0.32;
        rightForearm.rotation.x = 0.25;
        leftLeg.rotation.x = 0.32 + Math.sin(time * 4) * 0.08;
        rightLeg.rotation.x = -0.18 - Math.sin(time * 4) * 0.08;
        leftShin.rotation.x = -0.58;
        rightShin.rotation.x = -0.38;
        return;
      }

      if (knocked) {
        bodyPivot.position.y = -0.58;
        bodyPivot.rotation.x = 0.72;
        bodyPivot.rotation.z = Math.sin(time * 4) * 0.06;
        head.rotation.x = -0.55;
        const crawl = moveSpeed > 0.2 ? Math.sin(time * 6) * 0.4 : 0;
        leftArm.rotation.x = 1.15 + crawl;
        rightArm.rotation.x = 1.15 - crawl;
        leftForearm.rotation.x = 0.4;
        rightForearm.rotation.x = 0.4;
        leftLeg.rotation.x = -0.35 - crawl * 0.5;
        rightLeg.rotation.x = -0.35 + crawl * 0.5;
        leftShin.rotation.x = -0.65;
        rightShin.rotation.x = -0.65;
        return;
      }

      bodyPivot.rotation.x *= 0.82;
      bodyPivot.rotation.z *= 0.82;
      bodyPivot.rotation.y *= 0.82;
      head.rotation.x *= 0.82;
      head.rotation.z *= 0.82;
      leftArm.rotation.z = 0.34;
      leftForearm.rotation.z = 0.16;
      rightArm.rotation.z = -0.08;

      if (emote && moveSpeed < 0.5 && isGrounded && !crouching) {
        if (emote === 'wave') {
          bodyPivot.position.y = Math.sin(emoteTime * 4) * 0.025;
          leftArm.rotation.x = 2.45;
          leftArm.rotation.z = -0.35 + Math.sin(emoteTime * 11) * 0.36;
          leftForearm.rotation.x = 0.25 + Math.sin(emoteTime * 11) * 0.2;
          rightArm.rotation.x = 0.55;
          rightForearm.rotation.x = 0.35;
          head.rotation.z = Math.sin(emoteTime * 5) * 0.14;
          leftLeg.rotation.x *= 0.8;
          rightLeg.rotation.x *= 0.8;
          leftShin.rotation.x *= 0.8;
          rightShin.rotation.x *= 0.8;
        } else if (emote === 'dance') {
          const beat = emoteTime * 8.5;
          bodyPivot.position.y = Math.abs(Math.sin(beat)) * 0.18;
          bodyPivot.rotation.z = Math.sin(beat * 0.5) * 0.15;
          bodyPivot.rotation.y = Math.sin(beat * 0.5) * 0.34;
          leftArm.rotation.x = 2.25 + Math.sin(beat) * 0.55;
          leftArm.rotation.z = -0.4 + Math.cos(beat) * 0.22;
          leftForearm.rotation.x = 0.45;
          rightArm.rotation.x = 2.25 - Math.sin(beat) * 0.55;
          rightArm.rotation.z = 0.4 - Math.cos(beat) * 0.22;
          rightForearm.rotation.x = 0.45;
          leftLeg.rotation.x = Math.sin(beat) * 0.38;
          rightLeg.rotation.x = -Math.sin(beat) * 0.38;
          leftShin.rotation.x = -Math.max(0, Math.sin(beat)) * 0.45;
          rightShin.rotation.x = -Math.max(0, -Math.sin(beat)) * 0.45;
          head.rotation.x = Math.sin(beat) * 0.12;
        } else if (emote === 'salute') {
          bodyPivot.position.y = 0.015;
          leftArm.rotation.x = 1.95;
          leftArm.rotation.z = 0.36;
          leftForearm.rotation.x = 0.95;
          rightArm.rotation.x = 0.5;
          rightForearm.rotation.x = 0.3;
          head.rotation.x = -0.06;
          leftLeg.rotation.x *= 0.8;
          rightLeg.rotation.x *= 0.8;
          leftShin.rotation.x *= 0.8;
          rightShin.rotation.x *= 0.8;
        }
      } else if (!isGrounded) {
        leftLeg.rotation.x = 0.38;
        rightLeg.rotation.x = -0.32;
        leftShin.rotation.x = -0.52;
        rightShin.rotation.x = -0.22;
        bodyPivot.position.y = 0.04;
        leftArm.rotation.x = 0.65;
        rightArm.rotation.x = 0.9 + recoil;
      } else if (crouching) {
        bodyPivot.position.y = -0.34;
        if (moveSpeed > 0.4) {
          const w = Math.sin(time * 7.2);
          leftLeg.rotation.x = 0.65 + w * 0.28;
          rightLeg.rotation.x = 0.65 - w * 0.28;
        } else {
          leftLeg.rotation.x = 0.68;
          rightLeg.rotation.x = 0.62;
        }
        leftShin.rotation.x = -1.15;
        rightShin.rotation.x = -1.08;
        leftArm.rotation.x = 0.72;
        leftForearm.rotation.x = 0.58;
        rightArm.rotation.x = 0.95 + recoil * 1.1;
        rightForearm.rotation.x = 0.4;
      } else if (moveSpeed > 0.4) {
        const freq = 6.8 + Math.min(moveSpeed, 16) * 0.45;
        const amp = Math.min(0.88, moveSpeed * 0.075);
        const s = Math.sin(time * freq);
        leftLeg.rotation.x = s * amp;
        rightLeg.rotation.x = -s * amp;
        leftShin.rotation.x = -Math.max(0, s) * amp * 0.85;
        rightShin.rotation.x = -Math.max(0, -s) * amp * 0.85;
        bodyPivot.position.y = Math.abs(Math.sin(time * freq)) * 0.075;
        leftArm.rotation.x = 0.88 - s * 0.1;
        leftForearm.rotation.x = 0.56;
        rightArm.rotation.x = 0.96 + recoil * 1.1;
        rightForearm.rotation.x = 0.42;
      } else {
        const breath = Math.sin(time * 2.1);
        leftLeg.rotation.x *= 0.8;
        rightLeg.rotation.x *= 0.8;
        leftShin.rotation.x *= 0.8;
        rightShin.rotation.x *= 0.8;
        bodyPivot.position.y = breath * 0.022;
        head.rotation.y = Math.sin(time * 0.9) * 0.08;
        leftArm.rotation.x = 0.58 + breath * 0.022;
        leftForearm.rotation.x = 0.62;
        rightArm.rotation.x = 0.64 + breath * 0.022 + recoil * 1.1;
        rightForearm.rotation.x = 0.56;
      }

      if (shieldDome.visible) {
        shieldDome.rotation.y += 0.025;
      }
      if (headNeonHat.visible) {
        neonRimMat.emissiveIntensity = 1.55 + Math.sin(time * 4.5) * 0.45;
        neonGemMat.emissiveIntensity = 1.7 + Math.cos(time * 5.2) * 0.5;
      }
    },
  };
}

/** Detailed tactical C-130 Indian Air Force style transport aeroplane for match drop-in */
export function createTransportPlaneMesh(): { group: THREE.Group; props: THREE.Object3D[] } {
  const group = new THREE.Group();
  // Inner airframe rotated PI around Y so group.lookAt(destination) flies nose-first (+Z forward)
  const airframe = new THREE.Group();
  airframe.rotation.y = Math.PI;
  group.add(airframe);

  const hullMat = new THREE.MeshStandardMaterial({ color: 0x3f4e59, roughness: 0.44, metalness: 0.58 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0x28333c, roughness: 0.55, metalness: 0.52 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x18222e, roughness: 0.48, metalness: 0.72 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0b1726, roughness: 0.14, metalness: 0.92 });
  const props: THREE.Object3D[] = [];

  // Fuselage pointing along local -Z (world +Z after airframe.rotation.y = PI)
  const fuselage = new THREE.Mesh(new THREE.CapsuleGeometry(2.35, 16.5, 12, 22), hullMat);
  fuselage.rotation.x = Math.PI / 2;
  airframe.add(fuselage);

  // Subtle nose cone & lower radar belly fairing
  const noseCone = new THREE.Mesh(new THREE.SphereGeometry(1.85, 16, 12), bellyMat);
  noseCone.scale.set(0.95, 0.85, 1.3);
  noseCone.position.set(0, -0.35, -9.2);
  airframe.add(noseCone);

  // Crisp angled cockpit windshield on upper front brow
  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.92, 1.65), glassMat);
  cockpit.rotation.x = 0.48;
  cockpit.position.set(0, 1.55, -7.25);
  airframe.add(cockpit);

  // Open rear drop ramp glowing amber
  const rampGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 2.2),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
  );
  rampGlow.position.set(0, -0.45, 9.8);
  airframe.add(rampGlow);

  // Swept high wings with darker leading edge trim
  const wings = new THREE.Mesh(new THREE.BoxGeometry(30, 0.52, 4.5), hullMat);
  wings.position.set(0, 1.82, -0.6);
  const wingEdge = new THREE.Mesh(new THREE.BoxGeometry(30.2, 0.34, 0.65), darkMat);
  wingEdge.position.set(0, 1.82, -2.75);
  airframe.add(wings, wingEdge);

  // Wingtip strobe lights (red port, green starboard)
  const portLight = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 8), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  portLight.position.set(-15.1, 1.82, -0.6);
  const stbdLight = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 8), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  stbdLight.position.set(15.1, 1.82, -0.6);
  airframe.add(portLight, stbdLight);

  // 4 turboprop engines with spinning blades
  [-10.0, -5.4, 5.4, 10.0].forEach((ex) => {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.52, 3.4, 12), darkMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(ex, 1.12, -2.15);
    airframe.add(pod);

    const spinner = new THREE.Group();
    spinner.position.set(ex, 1.12, -3.9);
    const bladeMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1 });
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.16, 0.06), bladeMat);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.75, 0.06), bladeMat);
    spinner.add(b1, b2);
    airframe.add(spinner);
    props.push(spinner);
  });

  // Tail fin with crisp Indian tricolor stripe accent
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.48, 6.2, 3.8), hullMat);
  tailFin.position.set(0, 3.9, 7.8);
  const tailH = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.34, 2.5), hullMat);
  tailH.position.set(0, 1.3, 8.3);
  const triSaffron = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.52, 2.5), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
  triSaffron.position.set(0, 5.35, 7.9);
  const triWhite = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.52, 2.5), new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
  triWhite.position.set(0, 4.83, 7.9);
  const triGreen = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.52, 2.5), new THREE.MeshBasicMaterial({ color: 0x16a34a }));
  triGreen.position.set(0, 4.31, 7.9);
  airframe.add(tailFin, tailH, triSaffron, triWhite, triGreen);

  return { group, props };
}

export function createDroneMesh(): THREE.Group {
  const drone = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.85 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });

  const core = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 12), bodyMat);
  core.scale.set(1.15, 0.36, 1.3);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), accentMat);
  eye.position.set(0, -0.1, -0.62);
  drone.add(core, eye);

  const armOffsets: [number, number][] = [
    [-0.95, -0.95],
    [0.95, -0.95],
    [-0.95, 0.95],
    [0.95, 0.95],
  ];
  armOffsets.forEach(([ax, az]) => {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.3, 8), bodyMat);
    arm.position.set(ax * 0.5, 0.05, az * 0.5);
    arm.rotation.x = Math.PI / 2;
    arm.rotation.z = Math.atan2(ax, az);
    const rotorHub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.18, 10), accentMat);
    rotorHub.position.set(ax, 0.1, az);
    const blade = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.028, 0.98, 4, 6),
      new THREE.MeshBasicMaterial({ color: 0x94a3b8 }),
    );
    blade.rotation.z = Math.PI / 2;
    blade.position.set(ax, 0.22, az);
    blade.name = 'rotor';
    drone.add(arm, rotorHub, blade);
  });

  return drone;
}

/** Wide 3-Player Trio Squad Glowing Lobby Podium */
export function createLobbyPodium(): {
  group: THREE.Group;
  ringOuter: THREE.Mesh;
  ringInner: THREE.Mesh;
  holoArc: THREE.Mesh;
} {
  const group = new THREE.Group();

  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.26,
    metalness: 0.86,
  });
  const topMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.34,
    metalness: 0.65,
  });
  const amberGlowMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.2,
    roughness: 0.2,
    metalness: 0.6,
  });
  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.15,
    roughness: 0.2,
    metalness: 0.6,
  });

  const lower = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.2, 0.22, 32), baseMat);
  lower.scale.set(1.15, 1, 0.72);
  lower.position.y = 0.11;
  lower.receiveShadow = true;
  lower.castShadow = true;

  const centerPad = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.32, 0.26, 28), topMat);
  centerPad.position.set(0, 0.35, 0);
  centerPad.receiveShadow = true;

  const leftPad = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.08, 0.2, 24), topMat);
  leftPad.position.set(-2.05, 0.3, -0.45);
  leftPad.receiveShadow = true;

  const rightPad = leftPad.clone();
  rightPad.position.set(2.05, 0.3, -0.45);

  const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(3.85, 0.045, 8, 56), amberGlowMat);
  ringOuter.rotation.x = Math.PI / 2;
  ringOuter.scale.set(1.12, 0.71, 1);
  ringOuter.position.y = 0.23;

  const ringInner = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.036, 8, 48), cyanGlowMat);
  ringInner.rotation.x = Math.PI / 2;
  ringInner.position.set(0, 0.49, 0);

  const leftRing = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.025, 8, 40), cyanGlowMat);
  leftRing.rotation.x = Math.PI / 2;
  leftRing.position.set(-2.05, 0.41, -0.45);

  const rightRing = leftRing.clone();
  rightRing.position.set(2.05, 0.41, -0.45);

  const holoArc = new THREE.Mesh(
    new THREE.TorusGeometry(3.4, 0.024, 6, 56, Math.PI * 1.1),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.55,
    }),
  );
  holoArc.rotation.x = Math.PI / 2;
  holoArc.position.y = 1.15;

  const glowDisc = new THREE.Mesh(
    new THREE.RingGeometry(2.8, 5.2, 40),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  glowDisc.rotation.x = -Math.PI / 2;
  glowDisc.scale.set(1.12, 0.72, 1);
  glowDisc.position.y = 0.075;

  group.add(lower, centerPad, leftPad, rightPad, ringOuter, ringInner, leftRing, rightRing, holoArc, glowDisc);
  return { group, ringOuter, ringInner, holoArc };
}

export function createFpsWeaponViewmodel(): {
  group: THREE.Group;
  ar: THREE.Group;
  sniper: THREE.Group;
  shotgun: THREE.Group;
  flash: THREE.Mesh;
  setGunSkin: (weapon: WeaponId, skin: GunSkinOption) => void;
} {
  const group = new THREE.Group();
  const arHandle = buildWeaponMesh('ar');
  const ar = arHandle.group;
  ar.scale.setScalar(1.18);
  ar.position.set(0.32, -0.28, -0.58);

  const sniperHandle = buildWeaponMesh('sniper');
  const sniper = sniperHandle.group;
  sniper.scale.setScalar(1.1);
  sniper.position.set(0.32, -0.28, -0.62);
  sniper.visible = false;

  const shotgunHandle = buildWeaponMesh('shotgun');
  const shotgun = shotgunHandle.group;
  shotgun.scale.setScalar(1.25);
  shotgun.position.set(0.32, -0.28, -0.56);
  shotgun.visible = false;

  const flash = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.95 }),
  );
  flash.position.set(0.32, -0.24, -1.32);
  flash.visible = false;

  group.add(ar, sniper, shotgun, flash);
  return {
    group,
    ar,
    sniper,
    shotgun,
    flash,
    setGunSkin(weapon: WeaponId, skin: GunSkinOption) {
      if (weapon === 'ar') arHandle.applySkin(skin);
      else if (weapon === 'sniper') sniperHandle.applySkin(skin);
      else shotgunHandle.applySkin(skin);
    },
  };
}
