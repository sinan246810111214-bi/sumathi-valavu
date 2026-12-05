import * as THREE from 'three';
import {
  getGroundHeight,
  getRoadCenter,
  getRoadElevation,
  getRoadRight,
  getRoadTangent,
  ROAD_HALF_WIDTH,
  roadToWorld,
  TOTAL_ROAD_METERS,
} from './roadCurve';
import type { ProceduralTextureSet } from './textures';
import type { InteractableKind, InventoryItemId } from './types';

export interface WorldInteractable {
  id: string;
  kind: InteractableKind;
  itemId?: InventoryItemId;
  ammoCount?: number;
  labelMl: string;
  sublabelMl?: string;
  position: THREE.Vector3;
  radius: number;
  mesh?: THREE.Object3D;
  baseY?: number;
  collected?: boolean;
  hideLookDir?: THREE.Vector3;
}

export interface StreetlightPole {
  position: THREE.Vector3;
  bulbMesh: THREE.Mesh;
  coneMesh?: THREE.Mesh;
  flickerPhase: number;
  isBroken: boolean;
}

export interface BikeRiderRig {
  root: THREE.Group;
  torsoPivot: THREE.Group;
  headPivot: THREE.Group;
  coatTailCenter: THREE.Mesh;
  coatTailLeft: THREE.Mesh;
  coatTailRight: THREE.Mesh;
  tailLightMesh: THREE.Mesh;
  tailLightGlow: THREE.PointLight;
}

export interface BuiltWorld {
  interactables: WorldInteractable[];
  streetlights: StreetlightPole[];
  pooledStreetLights: THREE.PointLight[];
  bikeGroup: THREE.Group;
  bikeLeanGroup: THREE.Group;
  bikeRider: BikeRiderRig;
  bikeHeadlightLight: THREE.PointLight;
  bikeHeadlightSpot: THREE.SpotLight;
  bikeHeadlightTarget: THREE.Object3D;
  bikeHeadlightBulb: THREE.Mesh;
  bikeHeadlightCone: THREE.Mesh;
  stoneLampFlameGroup: THREE.Group;
  stoneLampLight: THREE.PointLight;
  thattukadaLight: THREE.PointLight;
  sumathiGroup: THREE.Group;
  illusionGroup: THREE.Group;
  illusionPos: THREE.Vector3;
  batFlockGroup: THREE.Group;
  batWingPivots: { left: THREE.Group; right: THREE.Group; phaseOffset: number }[];
  moonMesh: THREE.Sprite;
  mistPoints: THREE.Points;
  mistPositions: Float32Array;
  mistSpeeds: Float32Array;
  rainPoints: THREE.Points;
  rainPositions: Float32Array;
  rainVelocities: Float32Array;
  fireflyPoints: THREE.Points;
  fireflyBasePositions: Float32Array;
  fireflyPhases: Float32Array;
  dispose: () => void;
}

function makeContactShadow(tex: THREE.Texture, radius: number): THREE.Mesh {
  const geo = new THREE.CircleGeometry(radius, 18);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;
  return mesh;
}

/**
 * Merges an array of indexed or non-indexed BufferGeometries with position, normal, and uv attributes.
 */
function mergeSimpleGeometries(
  geometries: THREE.BufferGeometry[]
): THREE.BufferGeometry {
  let totalVerts = 0;
  const nonIndexed = geometries.map((g) => {
    const ni = g.index ? g.toNonIndexed() : g;
    totalVerts += ni.attributes.position.count;
    return ni;
  });

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  let offset = 0;
  for (const g of nonIndexed) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    const count = pos.count;

    positions.set(pos.array as Float32Array, offset * 3);
    if (norm) normals.set(norm.array as Float32Array, offset * 3);
    if (uv) uvs.set(uv.array as Float32Array, offset * 2);
    offset += count;
    if (g !== geometries[nonIndexed.indexOf(g)]) {
      g.dispose();
    }
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return merged;
}

/**
 * Builds a realistic multi-plane crossed leaf crown geometry for Rubber Trees / Ferns.
 */
function createLeafClusterCrownGeo(
  scaleXZ: number,
  scaleY: number,
  yOffset: number
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const specs: Array<[number, number, number, number, number, number]> = [
    // [x, y, z, rotX, rotY, size]
    [0, yOffset, 0, 0.25, 0, 1.0],
    [0, yOffset + 0.35 * scaleY, 0, -0.22, Math.PI / 3, 0.95],
    [0, yOffset - 0.15 * scaleY, 0, 0.18, (2 * Math.PI) / 3, 1.02],
    [0.55 * scaleXZ, yOffset - 0.35 * scaleY, 0.35 * scaleXZ, 0.38, 0.7, 0.78],
    [-0.55 * scaleXZ, yOffset - 0.25 * scaleY, -0.35 * scaleXZ, -0.32, 2.2, 0.8],
    [0, yOffset + 0.65 * scaleY, 0, Math.PI / 2 - 0.15, 0.4, 0.92],
  ];

  for (const [x, y, z, rx, ry, s] of specs) {
    const p = new THREE.PlaneGeometry(scaleXZ * 2.1 * s, scaleY * 1.9 * s);
    p.rotateX(rx);
    p.rotateY(ry);
    p.translate(x, y, z);
    parts.push(p);
  }

  const merged = mergeSimpleGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

/**
 * Builds 7 arched, drooping realistic Kerala coconut palm fronds radiating from the crown tip.
 */
function createCoconutCrownGeo(
  tipX: number,
  tipY: number,
  tipZ: number
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const frondCount = 7;

  for (let i = 0; i < frondCount; i++) {
    const angle = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.18;
    const len = 3.6 + (i % 3) * 0.35;
    const width = 1.25;
    const segs = 5;

    const frondGeo = new THREE.PlaneGeometry(width, len, 1, segs);
    const pos = frondGeo.attributes.position;

    for (let v = 0; v < pos.count; v++) {
      // Plane Y goes from -len/2 (base) to +len/2 (tip)
      const localY = pos.getY(v);
      const t = (localY + len / 2) / len; // 0 at base -> 1 at tip
      const localX = pos.getX(v);

      // Arch upward then droop gracefully downward like a real Kerala coconut frond
      const outDist = t * len;
      const archHeight = Math.sin(t * Math.PI * 0.85) * 0.95 - t * t * 1.65;
      const vCup = Math.abs(localX) * 0.18;

      pos.setXYZ(v, localX, archHeight - vCup, outDist);
    }

    frondGeo.computeVertexNormals();
    frondGeo.rotateY(angle);
    frondGeo.translate(tipX, tipY, tipZ);
    parts.push(frondGeo);
  }

  const merged = mergeSimpleGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

/**
 * Builds the winding photorealistic wet tar road ribbon + surrounding Kerala hilly terrain
 * + cat-eye reflective guide posts + roadside yellow/white distance milestones.
 */
function buildRoadAndTerrain(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] }
): void {
  const minM = -28;
  const maxM = TOTAL_ROAD_METERS + 45;
  const stepM = 4;
  const numRows = Math.floor((maxM - minM) / stepM) + 1;

  // 1. Photorealistic Rain-Slicked Wet Tar Road (MeshPhysicalMaterial with clearcoat + Sobel normal map)
  const roadPos: number[] = [];
  const roadUv: number[] = [];
  const roadIdx: number[] = [];

  for (let i = 0; i < numRows; i++) {
    const m = minM + i * stepM;
    const c = getRoadCenter(m);
    const r = getRoadRight(m);
    const y = getRoadElevation(m) + 0.03;

    const lx = c.x - r.x * ROAD_HALF_WIDTH;
    const lz = c.z - r.z * ROAD_HALF_WIDTH;
    const rx = c.x + r.x * ROAD_HALF_WIDTH;
    const rz = c.z + r.z * ROAD_HALF_WIDTH;

    roadPos.push(lx, y, lz, rx, y, rz);
    const v = i / (numRows - 1);
    roadUv.push(0, v, 1, v);

    if (i < numRows - 1) {
      const a = i * 2;
      const b = a + 1;
      const cIdx = a + 2;
      const d = a + 3;
      roadIdx.push(a, b, cIdx, b, d, cIdx);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUv, 2));
  roadGeo.setIndex(roadIdx);
  roadGeo.computeVertexNormals();

  const roadMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures.roadAlbedo,
    roughnessMap: textures.roadRoughness,
    normalMap: textures.roadNormal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.88,
    metalness: 0.06,
    clearcoat: 0.52,
    clearcoatRoughness: 0.26,
  });

  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  scene.add(roadMesh);
  disposables.geometries.push(roadGeo);
  disposables.materials.push(roadMat);

  // 2. Continuous Surrounding Forest Terrain Ribbon
  const lateralSamples = [-65, -36, -18, -10, -4.4, 0, 4.4, 10, 18, 36, 65];
  const cols = lateralSamples.length;
  const terPos: number[] = [];
  const terUv: number[] = [];
  const terIdx: number[] = [];

  for (let i = 0; i < numRows; i++) {
    const m = minM + i * stepM;
    const c = getRoadCenter(m);
    const r = getRoadRight(m);
    for (let j = 0; j < cols; j++) {
      const lat = lateralSamples[j];
      const wx = c.x + r.x * lat;
      const wz = c.z + r.z * lat;
      const wy = getGroundHeight(wx, wz, m, lat);
      terPos.push(wx, wy, wz);
      terUv.push(j / (cols - 1), i / (numRows - 1));
    }
    if (i < numRows - 1) {
      for (let j = 0; j < cols - 1; j++) {
        const a = i * cols + j;
        const b = a + 1;
        const cIdx = (i + 1) * cols + j;
        const d = cIdx + 1;
        terIdx.push(a, b, cIdx, b, d, cIdx);
      }
    }
  }

  const terGeo = new THREE.BufferGeometry();
  terGeo.setAttribute('position', new THREE.Float32BufferAttribute(terPos, 3));
  terGeo.setAttribute('uv', new THREE.Float32BufferAttribute(terUv, 2));
  terGeo.setIndex(terIdx);
  terGeo.computeVertexNormals();

  const terMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.forestFloor,
    roughness: 0.94,
    metalness: 0.02,
  });

  const terMesh = new THREE.Mesh(terGeo, terMat);
  terMesh.receiveShadow = true;
  scene.add(terMesh);
  disposables.geometries.push(terGeo);
  disposables.materials.push(terMat);

  // 3. Kerala Roadside Concrete Guide Bollards with Reflective Cat-Eye Strips (reads curve realistically!)
  const bollardPlacements: Array<{ x: number; y: number; z: number; rotY: number }> = [];
  for (let m = 16; m <= TOTAL_ROAD_METERS - 12; m += 26) {
    for (const side of [-1, 1]) {
      const nearShed = Math.abs(m - 200) < 10 && side === 1;
      const nearWork = Math.abs(m - 450) < 12 && side === -1;
      const nearKavu = Math.abs(m - 650) < 14 && side === 1;
      if (nearShed || nearWork || nearKavu) continue;

      const pt = roadToWorld(m, side * (ROAD_HALF_WIDTH + 0.52));
      const tan = getRoadTangent(m);
      bollardPlacements.push({
        x: pt.x,
        y: pt.y,
        z: pt.z,
        rotY: Math.atan2(tan.x, tan.z),
      });
    }
  }

  const bolPostGeo = new THREE.BoxGeometry(0.16, 0.72, 0.16);
  bolPostGeo.translate(0, 0.36, 0);
  const bolPostMat = new THREE.MeshStandardMaterial({
    color: 0xbcbab2,
    roughness: 0.85,
  });

  const bolRefGeo = new THREE.BoxGeometry(0.175, 0.13, 0.175);
  bolRefGeo.translate(0, 0.56, 0);
  const bolRefMat = new THREE.MeshStandardMaterial({
    color: 0xd93829,
    emissive: 0x9c2419,
    emissiveIntensity: 0.85,
    roughness: 0.25,
    metalness: 0.2,
  });

  const bolPosts = new THREE.InstancedMesh(bolPostGeo, bolPostMat, bollardPlacements.length);
  const bolRefs = new THREE.InstancedMesh(bolRefGeo, bolRefMat, bollardPlacements.length);
  const dummy = new THREE.Object3D();

  bollardPlacements.forEach((p, idx) => {
    dummy.position.set(p.x, p.y - 0.02, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    bolPosts.setMatrixAt(idx, dummy.matrix);
    bolRefs.setMatrixAt(idx, dummy.matrix);
  });
  bolPosts.instanceMatrix.needsUpdate = true;
  bolRefs.instanceMatrix.needsUpdate = true;
  bolPosts.frustumCulled = false;
  bolRefs.frustumCulled = false;
  scene.add(bolPosts, bolRefs);
  disposables.geometries.push(bolPostGeo, bolRefGeo);
  disposables.materials.push(bolPostMat, bolRefMat);

  // 4. Classic Kerala Yellow-Top / White-Base Roadside Distance Milestones
  const milestoneMeters = [
    { m: 200, label: '200m', side: -1 },
    { m: 450, label: '450m', side: 1 },
    { m: 650, label: '650m', side: -1 },
    { m: 800, label: '800m', side: 1 },
  ];
  const msGeo = new THREE.BoxGeometry(0.42, 0.76, 0.24);
  disposables.geometries.push(msGeo);

  for (const ms of milestoneMeters) {
    const tex = textures.createMilestoneTexture(ms.label);
    const msMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      roughness: 0.82,
    });
    const pt = roadToWorld(ms.m, ms.side * (ROAD_HALF_WIDTH + 0.9));
    const tan = getRoadTangent(ms.m);
    const mesh = new THREE.Mesh(msGeo, msMat);
    mesh.position.set(pt.x, pt.y + 0.36, pt.z);
    mesh.rotation.y = Math.atan2(tan.x, tan.z) + (ms.side === 1 ? -0.35 : 0.35);
    scene.add(mesh);
    disposables.materials.push(msMat);
  }
}

/**
 * Instanced Rubber Trees, Arching Coconut Palms, Roadside Hiding Ferns & Forest Fireflies.
 */
function buildInstancedForest(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  interactables: WorldInteractable[],
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] }
): {
  fireflyPoints: THREE.Points;
  fireflyBasePositions: Float32Array;
  fireflyPhases: Float32Array;
} {
  let seed = 19531114;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  interface Placement {
    x: number;
    y: number;
    z: number;
    scale: number;
    rotY: number;
    leanX: number;
    leanZ: number;
    tint: number;
  }

  const rubberPlacements: Placement[] = [];
  const palmPlacements: Placement[] = [];
  const bushPlacements: Placement[] = [];
  const fireflyAnchors: THREE.Vector3[] = [];

  for (let m = -12; m <= TOTAL_ROAD_METERS + 25; m += 5.4) {
    for (const side of [-1, 1]) {
      const nearShed = Math.abs(m - 200) < 16 && side === 1;
      const nearWorkshop = Math.abs(m - 450) < 22 && side === -1;
      const nearHollow = Math.abs(m - 525) < 10 && side === -1;
      const nearKavu = Math.abs(m - 650) < 24 && side === 1;
      const nearThattukada = m > 922;

      const minLat =
        nearShed || nearWorkshop || nearHollow || nearKavu || nearThattukada
          ? 14.5
          : 5.3;

      for (let layer = 0; layer < 2; layer++) {
        const lat = side * (minLat + layer * 6.4 + rand() * 5.2);
        const pt = roadToWorld(m + (rand() - 0.5) * 3.4, lat);
        const placement: Placement = {
          x: pt.x,
          y: pt.y - 0.15,
          z: pt.z,
          scale: 0.88 + rand() * 0.42,
          rotY: rand() * Math.PI * 2,
          leanX: (rand() - 0.5) * 0.12,
          leanZ: (rand() - 0.5) * 0.12,
          tint: 0.82 + rand() * 0.34,
        };

        if (rand() < 0.3) {
          palmPlacements.push(placement);
        } else {
          rubberPlacements.push(placement);
        }
      }

      // Frequent roadside dense fern/bush hiding spots (~every 24m) with subtle firefly glints!
      if (
        !nearShed &&
        !nearWorkshop &&
        !nearHollow &&
        !nearKavu &&
        !nearThattukada &&
        m > 28 &&
        m < 915 &&
        Math.floor(m) % 24 < 6 &&
        ((side === -1 && Math.floor(m / 24) % 2 === 0) ||
          (side === 1 && Math.floor(m / 24) % 2 === 1))
      ) {
        const bLat = side * (ROAD_HALF_WIDTH + 1.85 + rand() * 0.9);
        const bPt = roadToWorld(m, bLat);
        bushPlacements.push({
          x: bPt.x,
          y: bPt.y,
          z: bPt.z,
          scale: 0.95 + rand() * 0.3,
          rotY: rand() * Math.PI * 2,
          leanX: 0,
          leanZ: 0,
          tint: 0.88 + rand() * 0.25,
        });

        fireflyAnchors.push(new THREE.Vector3(bPt.x, bPt.y + 1.15, bPt.z));

        const c = getRoadCenter(m);
        const lookToRoad = new THREE.Vector3(c.x - bPt.x, 0, c.z - bPt.z).normalize();
        interactables.push({
          id: `hide_bush_${Math.round(m)}_${side}`,
          kind: 'hide',
          labelMl: 'കുറ്റിക്കാട്ടിൽ ഒളിക്കുക',
          sublabelMl: 'ടോർച്ച് ഓഫ് ചെയ്ത് നിശ്ശബ്ദമായിരിക്കുക',
          position: new THREE.Vector3(bPt.x, bPt.y + 0.9, bPt.z),
          radius: 3.8,
          hideLookDir: lookToRoad,
        });
      }
    }
  }

  // Extra firefly cluster around the mystical 650m Kavu
  const kavuCenter = roadToWorld(650, 6.2);
  for (let i = 0; i < 6; i++) {
    fireflyAnchors.push(
      new THREE.Vector3(
        kavuCenter.x + (rand() - 0.5) * 9,
        kavuCenter.y + 1.2 + rand() * 2.5,
        kavuCenter.z + (rand() - 0.5) * 9
      )
    );
  }

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // --- Rubber Trees: Normal-Mapped Bark Trunk + Textured Alpha-Cutout Leaf Crown + Latex Cup ---
  const rTrunkGeo = new THREE.CylinderGeometry(0.17, 0.35, 9.6, 8);
  rTrunkGeo.translate(0, 4.8, 0);
  const rTrunkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.rubberBark,
    normalMap: textures.rubberBarkNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.9,
    metalness: 0.02,
  });

  const rCanopyGeo = createLeafClusterCrownGeo(2.85, 2.35, 9.6);
  const rCanopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.foliageCluster,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.84,
    metalness: 0.02,
  });

  const rCupGeo = new THREE.CylinderGeometry(0.11, 0.07, 0.14, 6);
  rCupGeo.translate(0.29, 1.35, 0);
  const rCupMat = new THREE.MeshStandardMaterial({
    color: 0x3f2918,
    roughness: 0.62,
  });

  const rTrunks = new THREE.InstancedMesh(rTrunkGeo, rTrunkMat, rubberPlacements.length);
  const rCanopies = new THREE.InstancedMesh(rCanopyGeo, rCanopyMat, rubberPlacements.length);
  const rCups = new THREE.InstancedMesh(rCupGeo, rCupMat, rubberPlacements.length);

  rubberPlacements.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(p.leanX, p.rotY, p.leanZ);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();
    rTrunks.setMatrixAt(idx, dummy.matrix);
    rCanopies.setMatrixAt(idx, dummy.matrix);
    rCups.setMatrixAt(idx, dummy.matrix);

    color.setRGB(p.tint, p.tint, p.tint);
    rTrunks.setColorAt(idx, color);
    color.setRGB(0.68 * p.tint, 0.82 * p.tint, 0.72 * p.tint);
    rCanopies.setColorAt(idx, color);
  });

  rTrunks.instanceMatrix.needsUpdate = true;
  rCanopies.instanceMatrix.needsUpdate = true;
  rCups.instanceMatrix.needsUpdate = true;
  if (rTrunks.instanceColor) rTrunks.instanceColor.needsUpdate = true;
  if (rCanopies.instanceColor) rCanopies.instanceColor.needsUpdate = true;
  rTrunks.castShadow = false;
  rTrunks.receiveShadow = false;
  rCanopies.castShadow = false;
  rCanopies.receiveShadow = false;
  rCups.castShadow = false;
  rCups.receiveShadow = false;
  rTrunks.computeBoundingSphere();
  rCanopies.computeBoundingSphere();
  rCups.computeBoundingSphere();
  rTrunks.frustumCulled = true;
  rCanopies.frustumCulled = true;
  rCups.frustumCulled = true;
  scene.add(rTrunks, rCanopies, rCups);

  // --- Kerala Coconut Palms: Curved Trunk + 7 Arching Serrated Fronds + Coconut Cluster ---
  const palmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.45, 4.2, 0.1),
    new THREE.Vector3(1.15, 8.6, 0.25),
    new THREE.Vector3(1.6, 12.2, 0.35),
  ]);
  const pTrunkGeo = new THREE.TubeGeometry(palmCurve, 12, 0.22, 7, false);
  const pTrunkMat = new THREE.MeshStandardMaterial({
    color: 0x453b31,
    normalMap: textures.rubberBarkNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.92,
  });

  const pCrownGeo = createCoconutCrownGeo(1.6, 12.1, 0.35);
  const pCrownMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.palmFrond,
    alphaTest: 0.34,
    side: THREE.DoubleSide,
    roughness: 0.8,
  });

  const pNutGeo = new THREE.SphereGeometry(0.28, 7, 7);
  pNutGeo.scale(1.15, 0.9, 1.15);
  pNutGeo.translate(1.6, 11.75, 0.35);
  const pNutMat = new THREE.MeshStandardMaterial({
    color: 0x314a22,
    roughness: 0.65,
  });

  const pTrunks = new THREE.InstancedMesh(pTrunkGeo, pTrunkMat, palmPlacements.length);
  const pCrowns = new THREE.InstancedMesh(pCrownGeo, pCrownMat, palmPlacements.length);
  const pNuts = new THREE.InstancedMesh(pNutGeo, pNutMat, palmPlacements.length);

  palmPlacements.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(p.leanX * 0.5, p.rotY, p.leanZ * 0.5);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();
    pTrunks.setMatrixAt(idx, dummy.matrix);
    pCrowns.setMatrixAt(idx, dummy.matrix);
    pNuts.setMatrixAt(idx, dummy.matrix);
    color.setRGB(0.72 * p.tint, 0.86 * p.tint, 0.68 * p.tint);
    pCrowns.setColorAt(idx, color);
  });
  pTrunks.instanceMatrix.needsUpdate = true;
  pCrowns.instanceMatrix.needsUpdate = true;
  pNuts.instanceMatrix.needsUpdate = true;
  if (pCrowns.instanceColor) pCrowns.instanceColor.needsUpdate = true;
  pTrunks.castShadow = false;
  pTrunks.receiveShadow = false;
  pCrowns.castShadow = false;
  pCrowns.receiveShadow = false;
  pNuts.castShadow = false;
  pNuts.receiveShadow = false;
  pTrunks.computeBoundingSphere();
  pCrowns.computeBoundingSphere();
  pNuts.computeBoundingSphere();
  pTrunks.frustumCulled = true;
  pCrowns.frustumCulled = true;
  pNuts.frustumCulled = true;
  scene.add(pTrunks, pCrowns, pNuts);

  // --- Hiding Bushes (Layered Realistic Foliage Ferns) ---
  const bushGeo = createLeafClusterCrownGeo(1.18, 0.92, 0.95);
  const bushMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.foliageCluster,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.86,
  });
  const bushes = new THREE.InstancedMesh(bushGeo, bushMat, bushPlacements.length);
  bushPlacements.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();
    bushes.setMatrixAt(idx, dummy.matrix);
    color.setRGB(0.66 * p.tint, 0.88 * p.tint, 0.68 * p.tint);
    bushes.setColorAt(idx, color);
  });
  bushes.instanceMatrix.needsUpdate = true;
  if (bushes.instanceColor) bushes.instanceColor.needsUpdate = true;
  bushes.castShadow = false;
  bushes.receiveShadow = false;
  bushes.computeBoundingSphere();
  bushes.frustumCulled = true;
  scene.add(bushes);

  // --- Warm Forest Fireflies hovering gently around Hiding Bushes & Kavu ---
  const fliesPerAnchor = 3;
  const flyCount = fireflyAnchors.length * fliesPerAnchor;
  const fireflyBasePositions = new Float32Array(flyCount * 3);
  const fireflyPositions = new Float32Array(flyCount * 3);
  const fireflyPhases = new Float32Array(flyCount);

  for (let i = 0; i < fireflyAnchors.length; i++) {
    const a = fireflyAnchors[i];
    for (let k = 0; k < fliesPerAnchor; k++) {
      const idx = i * fliesPerAnchor + k;
      const fx = a.x + (rand() - 0.5) * 2.2;
      const fy = a.y + (rand() - 0.5) * 0.9;
      const fz = a.z + (rand() - 0.5) * 2.2;
      fireflyBasePositions[idx * 3] = fx;
      fireflyBasePositions[idx * 3 + 1] = fy;
      fireflyBasePositions[idx * 3 + 2] = fz;
      fireflyPositions[idx * 3] = fx;
      fireflyPositions[idx * 3 + 1] = fy;
      fireflyPositions[idx * 3 + 2] = fz;
      fireflyPhases[idx] = rand() * Math.PI * 2;
    }
  }

  const ffGeo = new THREE.BufferGeometry();
  ffGeo.setAttribute('position', new THREE.BufferAttribute(fireflyPositions, 3));
  const ffMat = new THREE.PointsMaterial({
    size: 0.42,
    map: textures.fireflySprite,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const fireflyPoints = new THREE.Points(ffGeo, ffMat);
  fireflyPoints.frustumCulled = false;
  scene.add(fireflyPoints);

  disposables.geometries.push(
    rTrunkGeo,
    rCanopyGeo,
    rCupGeo,
    pTrunkGeo,
    pCrownGeo,
    pNutGeo,
    bushGeo,
    ffGeo
  );
  disposables.materials.push(
    rTrunkMat,
    rCanopyMat,
    rCupMat,
    pTrunkMat,
    pCrownMat,
    pNutMat,
    bushMat,
    ffMat
  );

  return { fireflyPoints, fireflyBasePositions, fireflyPhases };
}

/**
 * 0m Landmark & Rideable Vehicle Host: Grounded host group for the realistic 3D motorcycle GLB
 * (loaded asynchronously in SumathiValavuEngine via GLTFLoader), with a lean/tilt pivot,
 * directional headlight SpotLight beam, volumetric cone, and contact shadow.
 */
function buildBrokenMotorcycle(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  interactables: WorldInteractable[],
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] }
): {
  group: THREE.Group;
  leanGroup: THREE.Group;
  headlightLight: THREE.PointLight;
  headlightSpot: THREE.SpotLight;
  headlightTarget: THREE.Object3D;
  headlightBulb: THREE.Mesh;
  headlightCone: THREE.Mesh;
  rider: BikeRiderRig;
} {
  const group = new THREE.Group();
  group.name = 'PlayerMotorcycleGroup';
  const pt = roadToWorld(5.2, 2.05);
  const tan = getRoadTangent(5.2);
  group.position.set(pt.x, pt.y, pt.z);
  group.rotation.y = Math.atan2(tan.x, tan.z) - 0.08;

  // Inner lean/tilt pivot centered on the tire contact line (y = 0)
  const leanGroup = new THREE.Group();
  leanGroup.name = 'PlayerMotorcycleLeanGroup';
  group.add(leanGroup);

  const hlBulbGeo = new THREE.CircleGeometry(0.085, 14);
  const hlBulbMat = new THREE.MeshBasicMaterial({ color: 0xffd27a });
  const headlightBulb = new THREE.Mesh(hlBulbGeo, hlBulbMat);
  headlightBulb.position.set(0, 0.92, 0.92);
  headlightBulb.visible = false;
  leanGroup.add(headlightBulb);

  const coneGeo = new THREE.ConeGeometry(1.35, 8.2, 24, 1, true);
  coneGeo.translate(0, -4.1, 0);
  coneGeo.rotateX(-Math.PI / 2);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xffc663,
    alphaMap: textures.beamGradient,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const headlightCone = new THREE.Mesh(coneGeo, coneMat);
  headlightCone.position.set(0, 0.92, 0.95);
  headlightCone.rotation.x = 0.09;
  headlightCone.visible = false;
  leanGroup.add(headlightCone);

  // Warm headlamp bounce spill (off while bike is broken/parked at 0m; subtle while riding)
  const headlightLight = new THREE.PointLight(0xffb84d, 0, 14, 1.8);
  headlightLight.position.set(0, 1.0, 1.85);
  leanGroup.add(headlightLight);

  // Focused forward motorcycle headlight beam (turns on once repaired & riding)
  const headlightSpot = new THREE.SpotLight(
    0xffd996,
    0,
    56,
    Math.PI / 4.2,
    0.5,
    1.15
  );
  headlightSpot.position.set(0, 0.96, 0.98);
  const headlightTarget = new THREE.Object3D();
  headlightTarget.position.set(0, 0.32, 16.0);
  leanGroup.add(headlightSpot, headlightTarget);
  headlightSpot.target = headlightTarget;

  // Sculpted 3D Raincoat Motorcycle Rider (mounted inside leanGroup; visible while riding/crashing)
  const rider = buildMotorcycleRider(leanGroup, textures, disposables);

  group.add(makeContactShadow(textures.contactShadow, 1.35));
  scene.add(group);

  interactables.push({
    id: 'broken_bike',
    kind: 'bike',
    labelMl: 'കേടായ ബൈക്ക് പരിശോധിക്കുക',
    sublabelMl: 'സ്പാർക്ക് പ്ലഗ് + പെട്രോൾ ക്യാൻ ആവശ്യമുണ്ട്',
    position: new THREE.Vector3(pt.x, pt.y + 0.9, pt.z),
    radius: 3.6,
    mesh: group,
  });

  disposables.geometries.push(hlBulbGeo, coneGeo);
  disposables.materials.push(hlBulbMat, coneMat);

  return {
    group,
    leanGroup,
    rider,
    headlightLight,
    headlightSpot,
    headlightTarget,
    headlightBulb,
    headlightCone,
  };
}

/**
 * Builds a realistic, articulated 3D motorcycle rider wearing a wet monsoon hooded raincoat
 * (dark forest-olive waterproof nylon with organic cloth micro-grain, draped storm yoke,
 * flush reflective safety tape across the upper back, sculpted creased storm hood,
 * TubeGeometry sleeves gripping the handlebars, bent denim legs + leather boots on footpegs,
 * pleated wind-whipped coat tail flaps, red motorcycle taillight, and cinematic 3/4 rim light).
 */
function buildMotorcycleRider(
  leanGroup: THREE.Group,
  textures: ProceduralTextureSet,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] }
): BikeRiderRig {
  const root = new THREE.Group();
  root.name = 'MotorcycleRaincoatRider';
  root.visible = false; // Hidden while bike is parked/stalled at 0m

  // Realistic rain-soaked monsoon raincoat (dark forest-slate nylon with subtle wet sheen & cloth grain)
  const raincoatMat = new THREE.MeshPhysicalMaterial({
    color: 0x26332e,
    normalMap: textures.mossConcreteNormal,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.56,
    metalness: 0.03,
    clearcoat: 0.32,
    clearcoatRoughness: 0.44,
    sheen: 0.55,
    sheenColor: new THREE.Color(0x526b62),
    sheenRoughness: 0.62,
    fog: true,
  });

  // Slightly deeper storm-yoke & draped collar fabric for layered coat folds
  const raincoatTrimMat = new THREE.MeshPhysicalMaterial({
    color: 0x1a2420,
    normalMap: textures.mossConcreteNormal,
    normalScale: new THREE.Vector2(0.24, 0.24),
    roughness: 0.62,
    metalness: 0.04,
    clearcoat: 0.24,
    clearcoatRoughness: 0.5,
    sheen: 0.45,
    sheenColor: new THREE.Color(0x3f544c),
    side: THREE.DoubleSide,
    fog: true,
  });

  // Matte-wet pleated raincoat tail material (DoubleSide for organic fluttering cloth without flat glare)
  const coatTailMat = new THREE.MeshPhysicalMaterial({
    color: 0x202b27,
    normalMap: textures.mossConcreteNormal,
    normalScale: new THREE.Vector2(0.3, 0.3),
    roughness: 0.66,
    metalness: 0.02,
    clearcoat: 0.16,
    clearcoatRoughness: 0.55,
    sheen: 0.48,
    sheenColor: new THREE.Color(0x465b53),
    side: THREE.DoubleSide,
    fog: true,
  });

  // Subtle weathered amber-silver reflective safety tape flush across the raincoat back yoke
  const reflectiveTapeMat = new THREE.MeshStandardMaterial({
    color: 0xb99d66,
    emissive: 0x3b2f16,
    emissiveIntensity: 0.45,
    roughness: 0.38,
    metalness: 0.45,
    fog: true,
  });

  // Rain-soaked dark denim trousers
  const trousersMat = new THREE.MeshStandardMaterial({
    color: 0x13171e,
    roughness: 0.84,
    metalness: 0.02,
    fog: true,
  });

  // Wet leather riding gloves, boots & crossbody bag strap
  const leatherMat = new THREE.MeshPhysicalMaterial({
    color: 0x111214,
    roughness: 0.54,
    metalness: 0.08,
    clearcoat: 0.35,
    clearcoatRoughness: 0.38,
    fog: true,
  });

  // Inner matte helmet visible only from the front opening of the hood
  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: 0x101318,
    roughness: 0.4,
    metalness: 0.15,
    clearcoat: 0.45,
    clearcoatRoughness: 0.3,
    fog: true,
  });

  // Tinted visor
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: 0x080b0f,
    roughness: 0.12,
    metalness: 0.55,
    clearcoat: 0.9,
    fog: true,
  });

  disposables.materials.push(
    raincoatMat,
    raincoatTrimMat,
    coatTailMat,
    reflectiveTapeMat,
    trousersMat,
    leatherMat,
    helmetMat,
    visorMat
  );

  // --- 1. Pelvis / Saddle Seat Anchor (seated cleanly on motorcycle saddle at y ≈ 0.72, z ≈ -0.22) ---
  const hipGeo = new THREE.SphereGeometry(0.178, 16, 12);
  hipGeo.scale(1.14, 0.76, 1.02);
  const hipMesh = new THREE.Mesh(hipGeo, raincoatTrimMat);
  hipMesh.position.set(0, 0.75, -0.22);
  root.add(hipMesh);
  disposables.geometries.push(hipGeo);

  // --- 2. Articulated Bent Legs straddling the bike + rugged leather boots on footpegs ---
  for (const side of [-1, 1] as const) {
    const legCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.15, 0.74, -0.2), // Hip on seat
      new THREE.Vector3(side * 0.27, 0.64, 0.11), // Knee hugging fuel tank
      new THREE.Vector3(side * 0.25, 0.37, 0.05), // Ankle over footpeg
    ]);
    const legGeo = new THREE.TubeGeometry(legCurve, 14, 0.076, 10, false);
    const legMesh = new THREE.Mesh(legGeo, trousersMat);
    root.add(legMesh);

    const kneeGeo = new THREE.SphereGeometry(0.081, 10, 8);
    const kneeMesh = new THREE.Mesh(kneeGeo, trousersMat);
    kneeMesh.position.set(side * 0.27, 0.64, 0.11);
    root.add(kneeMesh);

    const bootCuffGeo = new THREE.CylinderGeometry(0.066, 0.062, 0.15, 10);
    const bootCuff = new THREE.Mesh(bootCuffGeo, leatherMat);
    bootCuff.position.set(side * 0.25, 0.34, 0.05);
    bootCuff.rotation.x = 0.12;
    root.add(bootCuff);

    const bootFootGeo = new THREE.CapsuleGeometry(0.05, 0.13, 6, 10);
    bootFootGeo.rotateX(Math.PI / 2);
    const bootFoot = new THREE.Mesh(bootFootGeo, leatherMat);
    bootFoot.position.set(side * 0.25, 0.28, 0.12);
    root.add(bootFoot);

    disposables.geometries.push(legGeo, kneeGeo, bootCuffGeo, bootFootGeo);
  }

  // --- 3. Articulated Upper Torso Pivot (leans ergonomically toward handlebars & swerves!) ---
  const torsoPivot = new THREE.Group();
  torsoPivot.name = 'RiderTorsoPivot';
  torsoPivot.position.set(0, 0.79, -0.2);
  torsoPivot.rotation.x = 0.36; // Natural forward motorcycle riding crouch
  root.add(torsoPivot);

  // Organic tapered raincoat torso (LatheGeometry with subtle cloth wrinkles baked into vertex profile)
  const torsoPoints = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.205, 0.02),
    new THREE.Vector2(0.188, 0.14),
    new THREE.Vector2(0.208, 0.3),
    new THREE.Vector2(0.232, 0.45),
    new THREE.Vector2(0.205, 0.54),
    new THREE.Vector2(0.125, 0.6),
    new THREE.Vector2(0.01, 0.61),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPoints, 20);
  torsoGeo.scale(1.16, 1.0, 0.82);
  // Add subtle vertical fabric drape ripples so light breaks organically across the raincoat back
  const torsoPos = torsoGeo.attributes.position;
  for (let i = 0; i < torsoPos.count; i++) {
    const x = torsoPos.getX(i);
    const y = torsoPos.getY(i);
    const z = torsoPos.getZ(i);
    const ang = Math.atan2(x, z);
    const ripple =
      (Math.sin(ang * 5 + y * 6) * 0.006 + Math.cos(ang * 3 - y * 4) * 0.005) *
      THREE.MathUtils.clamp(y / 0.5, 0.2, 1.0);
    torsoPos.setXYZ(i, x * (1 + ripple), y, z * (1 + ripple));
  }
  torsoGeo.computeVertexNormals();
  const torsoMesh = new THREE.Mesh(torsoGeo, raincoatMat);
  torsoPivot.add(torsoMesh);

  // Draped monsoon rain-cape / storm vent flap overhanging the upper back & shoulders
  const capeGeo = new THREE.CylinderGeometry(0.155, 0.258, 0.23, 20, 4, true);
  capeGeo.scale(1.16, 1.0, 0.84);
  const capePos = capeGeo.attributes.position;
  for (let i = 0; i < capePos.count; i++) {
    const x = capePos.getX(i);
    const y = capePos.getY(i);
    const z = capePos.getZ(i);
    const ang = Math.atan2(x, z);
    const bottomWeight = THREE.MathUtils.clamp((0.115 - y) / 0.23, 0, 1);
    const wave = Math.sin(ang * 6) * 0.009 * bottomWeight;
    capePos.setXYZ(i, x + Math.sin(ang) * wave, y, z + Math.cos(ang) * wave);
  }
  capeGeo.computeVertexNormals();
  const capeMesh = new THREE.Mesh(capeGeo, raincoatTrimMat);
  capeMesh.position.set(0, 0.44, -0.005);
  torsoPivot.add(capeMesh);

  // Flush curved reflective safety tape hugging ONLY the back (-Z) of the storm yoke (zero protrusion!)
  // CylinderGeometry theta=0 is +Z, theta=PI is -Z (back); arc centered on PI spans PI - 0.62 to PI + 0.62
  const backTapeGeo = new THREE.CylinderGeometry(
    0.244,
    0.249,
    0.022,
    16,
    1,
    true,
    Math.PI - 0.64,
    1.28
  );
  backTapeGeo.scale(1.16, 1.0, 0.85);
  const backTapeMesh = new THREE.Mesh(backTapeGeo, reflectiveTapeMat);
  backTapeMesh.position.set(0, 0.355, -0.008);
  torsoPivot.add(backTapeMesh);

  // Waist cinch belt seam
  const waistGeo = new THREE.TorusGeometry(0.19, 0.014, 8, 22);
  waistGeo.scale(1.16, 0.83, 1.0);
  const waistMesh = new THREE.Mesh(waistGeo, raincoatTrimMat);
  waistMesh.rotation.x = Math.PI / 2;
  waistMesh.position.set(0, 0.14, 0);
  torsoPivot.add(waistMesh);

  // Subtle matte dark leather crossbody satchel strap running across the raincoat back
  const strapCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.18, 0.56, 0.02),
    new THREE.Vector3(-0.12, 0.42, -0.2),
    new THREE.Vector3(0.05, 0.25, -0.185),
    new THREE.Vector3(0.19, 0.11, -0.04),
  ]);
  const strapGeo = new THREE.TubeGeometry(strapCurve, 14, 0.017, 6, false);
  const strapMesh = new THREE.Mesh(strapGeo, leatherMat);
  torsoPivot.add(strapMesh);

  disposables.geometries.push(
    torsoGeo,
    capeGeo,
    backTapeGeo,
    waistGeo,
    strapGeo
  );

  // --- 4. Articulated Arms in Raincoat Sleeves reaching smoothly to the handlebar grips ---
  for (const side of [-1, 1] as const) {
    // Softly blended shoulder seam (inset smoothly into cape so it never looks bulky/robotic)
    const shoulderGeo = new THREE.SphereGeometry(0.082, 12, 10);
    shoulderGeo.scale(1.0, 0.92, 1.05);
    const shoulderMesh = new THREE.Mesh(shoulderGeo, raincoatMat);
    shoulderMesh.position.set(side * 0.225, 0.47, 0.01);
    torsoPivot.add(shoulderMesh);

    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.225, 0.47, 0.01), // Shoulder
      new THREE.Vector3(side * 0.305, 0.27, 0.24), // Natural slightly bent elbow
      new THREE.Vector3(side * 0.33, 0.34, 0.56), // Wrist at handlebar grip
    ]);
    const sleeveGeo = new THREE.TubeGeometry(armCurve, 14, 0.06, 10, false);
    const sleeveMesh = new THREE.Mesh(sleeveGeo, raincoatMat);
    torsoPivot.add(sleeveMesh);

    // Raincoat sleeve cuff
    const cuffGeo = new THREE.CylinderGeometry(0.054, 0.058, 0.055, 10);
    const cuffMesh = new THREE.Mesh(cuffGeo, raincoatTrimMat);
    cuffMesh.position.set(side * 0.33, 0.34, 0.56);
    cuffMesh.rotation.x = Math.PI / 2 - 0.25;
    torsoPivot.add(cuffMesh);

    // Gloved hand gripping the handlebar
    const gloveGeo = new THREE.SphereGeometry(0.05, 10, 8);
    gloveGeo.scale(1.12, 0.9, 1.15);
    const gloveMesh = new THREE.Mesh(gloveGeo, leatherMat);
    gloveMesh.position.set(side * 0.335, 0.35, 0.61);
    torsoPivot.add(gloveMesh);

    disposables.geometries.push(shoulderGeo, sleeveGeo, cuffGeo, gloveGeo);
  }

  // --- 5. Head Pivot with Sculpted Wet Monsoon Raincoat Hood draped over dark Helmet ---
  const headPivot = new THREE.Group();
  headPivot.name = 'RiderHeadPivot';
  headPivot.position.set(0, 0.58, 0.015);
  headPivot.rotation.x = -0.3;
  torsoPivot.add(headPivot);

  // High storm raincoat collar hugging the neck
  const collarGeo = new THREE.CylinderGeometry(0.118, 0.155, 0.12, 16, 1, true);
  const collarMesh = new THREE.Mesh(collarGeo, raincoatTrimMat);
  collarMesh.position.set(0, 0.03, -0.01);
  headPivot.add(collarMesh);

  // Matte inner helmet shell tucked inside the raincoat hood
  const helmetGeo = new THREE.SphereGeometry(0.122, 16, 12);
  helmetGeo.scale(0.92, 1.0, 1.06);
  const helmetMesh = new THREE.Mesh(helmetGeo, helmetMat);
  helmetMesh.position.set(0, 0.14, 0.02);
  headPivot.add(helmetMesh);

  // Tinted helmet visor on front (+Z)
  const visorGeo = new THREE.SphereGeometry(
    0.124,
    14,
    10,
    -Math.PI * 0.3,
    Math.PI * 0.6,
    Math.PI * 0.28,
    Math.PI * 0.34
  );
  visorGeo.scale(0.93, 1.0, 1.08);
  const visorMesh = new THREE.Mesh(visorGeo, visorMat);
  visorMesh.position.set(0, 0.14, 0.024);
  headPivot.add(visorMesh);

  // Organic draped raincoat storm hood (pulled fully over the helmet with a natural back crown crease & folds!)
  const hoodGeo = new THREE.SphereGeometry(0.154, 22, 16);
  const hoodPos = hoodGeo.attributes.position;
  for (let i = 0; i < hoodPos.count; i++) {
    let x = hoodPos.getX(i);
    let y = hoodPos.getY(i);
    let z = hoodPos.getZ(i);

    // Taper top slightly & elongate back into a classic pointed monsoon raincoat hood crown
    if (z < 0) {
      const backFactor = THREE.MathUtils.clamp(-z / 0.154, 0, 1);
      // Slight fabric peak at upper-back crown + vertical center seam crease
      const crownPinch = Math.exp(-((x * x) / 0.0045)) * backFactor;
      z -= crownPinch * 0.032 * THREE.MathUtils.clamp((y + 0.05) / 0.18, 0, 1);
      // Natural diagonal hood drape folds along the lower back sides
      const drapeFold = Math.sin(x * 38 + y * 14) * 0.005 * backFactor;
      z += drapeFold;
      x *= 1.0 - backFactor * 0.08 * THREE.MathUtils.clamp(y / 0.15, 0, 1);
    }
    // Slight forward rain-visor brim overhanging +Z brow
    if (z > 0.04 && y > 0.03) {
      z += 0.022;
    }
    // Flatten slightly at the very bottom neck seam so it merges cleanly into collar folds
    if (y < -0.06) {
      x *= 1.06;
      z *= 1.08;
    }
    hoodPos.setXYZ(i, x * 0.98, y * 1.08, z * 1.12);
  }
  hoodGeo.computeVertexNormals();
  const hoodMesh = new THREE.Mesh(hoodGeo, raincoatMat);
  hoodMesh.position.set(0, 0.152, -0.014);
  headPivot.add(hoodMesh);

  // Soft pleated fabric hood-neck drape flowing onto the storm cape behind the head
  const hoodFoldGeo = new THREE.CylinderGeometry(0.125, 0.185, 0.16, 16, 3, true);
  hoodFoldGeo.scale(1.06, 1.0, 0.72);
  const hfPos = hoodFoldGeo.attributes.position;
  for (let i = 0; i < hfPos.count; i++) {
    const x = hfPos.getX(i);
    const y = hfPos.getY(i);
    const z = hfPos.getZ(i);
    const pleat = Math.sin(x * 32) * 0.008;
    hfPos.setXYZ(i, x, y, z + pleat);
  }
  hoodFoldGeo.computeVertexNormals();
  const hoodFold = new THREE.Mesh(hoodFoldGeo, raincoatTrimMat);
  hoodFold.position.set(0, 0.025, -0.072);
  hoodFold.rotation.x = 0.36;
  headPivot.add(hoodFold);

  disposables.geometries.push(
    collarGeo,
    helmetGeo,
    visorGeo,
    hoodGeo,
    hoodFoldGeo
  );

  // --- 6. Animated Pleated Wind-Whipped Raincoat Tail Panels (curved cloth draping behind saddle) ---
  const createPleatedTailPanel = (
    widthTop: number,
    widthBot: number,
    len: number,
    curveWrap: number
  ) => {
    const geo = new THREE.PlaneGeometry(1, len, 8, 5);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i); // -0.5 .. +0.5
      const yRaw = pos.getY(i); // -len/2 .. +len/2
      const t = 0.5 - yRaw / len; // 0 at top waist, 1 at bottom hem
      const w = THREE.MathUtils.lerp(widthTop, widthBot, t);
      const x = u * w;
      // Wrap smoothly around hips + add realistic vertical cloth pleats that grow toward hem
      const wrapZ = Math.abs(u) * Math.abs(u) * curveWrap;
      const pleatZ = Math.sin(u * Math.PI * 3.5) * 0.015 * t;
      // Shift pivot to top edge (y = 0 at waist, hanging down to -len)
      pos.setXYZ(i, x, -t * len, wrapZ + pleatZ);
    }
    geo.computeVertexNormals();
    disposables.geometries.push(geo);
    return new THREE.Mesh(geo, coatTailMat);
  };

  const coatTailCenter = createPleatedTailPanel(0.27, 0.32, 0.32, 0.08);
  coatTailCenter.position.set(0, 0.09, -0.175);
  coatTailCenter.rotation.x = 0.45;
  torsoPivot.add(coatTailCenter);

  const coatTailLeft = createPleatedTailPanel(0.14, 0.17, 0.29, 0.05);
  coatTailLeft.position.set(-0.165, 0.09, -0.105);
  coatTailLeft.rotation.set(0.35, -0.45, -0.18);
  torsoPivot.add(coatTailLeft);

  const coatTailRight = createPleatedTailPanel(0.14, 0.17, 0.29, 0.05);
  coatTailRight.position.set(0.165, 0.09, -0.105);
  coatTailRight.rotation.set(0.35, 0.45, 0.18);
  torsoPivot.add(coatTailRight);

  // --- 7. Cinematic Red Motorcycle Taillight + 3/4 Moonlight Rim Light ---
  const tailGeo = new THREE.BoxGeometry(0.13, 0.042, 0.032);
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2218 });
  const tailLightMesh = new THREE.Mesh(tailGeo, tailMat);
  tailLightMesh.position.set(0, 0.62, -0.92);
  root.add(tailLightMesh);
  disposables.geometries.push(tailGeo);
  disposables.materials.push(tailMat);

  // Crimson tail-glow illuminating the rear wet tire & lower raincoat hem
  const tailLightGlow = new THREE.PointLight(0xff2a1e, 2.8, 3.2, 1.8);
  tailLightGlow.position.set(0, 0.72, -1.12);
  root.add(tailLightGlow);

  // Soft off-center 3/4 moonlit rim light sculpting the wet hood crease & shoulder folds
  // (tightly scoped distance 2.2m so it NEVER lights up Sumathi or ruins the dark midnight fog!)
  const riderRimLight = new THREE.PointLight(0x88b0dc, 1.45, 2.2, 2.0);
  riderRimLight.position.set(0.38, 1.78, -0.95);
  root.add(riderRimLight);

  leanGroup.add(root);

  return {
    root,
    torsoPivot,
    headPivot,
    coatTailCenter,
    coatTailLeft,
    coatTailRight,
    tailLightMesh,
    tailLightGlow,
  };
}

/**
 * Helper to create glowing collectable 3D prop meshes.
 */
function buildPickupMesh(
  kind: InventoryItemId | 'battery',
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] }
): THREE.Group {
  const g = new THREE.Group();

  if (kind === 'clue_newspaper' || kind === 'clue_diary') {
    const paperGeo = new THREE.BoxGeometry(0.42, 0.025, 0.32);
    const paperMat = new THREE.MeshStandardMaterial({
      color: kind === 'clue_newspaper' ? 0xd8cca8 : 0xc6a072,
      emissive: 0x4b3818,
      emissiveIntensity: 0.6,
      roughness: 0.88,
    });
    const paper = new THREE.Mesh(paperGeo, paperMat);
    paper.position.y = 0.02;
    const stripGeo = new THREE.BoxGeometry(0.32, 0.03, 0.06);
    const inkMat = new THREE.MeshStandardMaterial({ color: 0x241d16, roughness: 0.9 });
    const headline = new THREE.Mesh(stripGeo, inkMat);
    headline.position.set(0, 0.025, -0.07);
    g.add(paper, headline);
    disposables.geometries.push(paperGeo, stripGeo);
    disposables.materials.push(paperMat, inkMat);
  } else if (kind === 'battery') {
    const bodyGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.24, 12);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x229958,
      emissive: 0x1b6e3f,
      emissiveIntensity: 0.72,
      roughness: 0.32,
      metalness: 0.5,
    });
    const capGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.04, 10);
    const capMat = new THREE.MeshStandardMaterial({ color: 0xf2c64b, metalness: 0.85, roughness: 0.22 });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.12;
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.y = 0.26;
    g.add(body, cap);
    disposables.geometries.push(bodyGeo, capGeo);
    disposables.materials.push(bodyMat, capMat);
  } else if (kind === 'spark_plug') {
    const hexGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.15, 6);
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xd8e0e8,
      emissive: 0x2f4359,
      emissiveIntensity: 0.62,
      metalness: 0.9,
      roughness: 0.2,
    });
    const ceramicGeo = new THREE.CylinderGeometry(0.048, 0.05, 0.17, 10);
    const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xf5f3ec, roughness: 0.32 });
    const hex = new THREE.Mesh(hexGeo, steelMat);
    hex.position.y = 0.08;
    const cer = new THREE.Mesh(ceramicGeo, ceramicMat);
    cer.position.y = 0.23;
    g.add(hex, cer);
    disposables.geometries.push(hexGeo, ceramicGeo);
    disposables.materials.push(steelMat, ceramicMat);
  } else if (kind === 'petrol_can') {
    const canGeo = new THREE.BoxGeometry(0.32, 0.42, 0.18);
    const canMat = new THREE.MeshStandardMaterial({
      color: 0xb82020,
      emissive: 0x520f0f,
      emissiveIntensity: 0.58,
      roughness: 0.4,
      metalness: 0.3,
    });
    const handleGeo = new THREE.BoxGeometry(0.22, 0.06, 0.06);
    const spoutGeo = new THREE.CylinderGeometry(0.032, 0.038, 0.1, 8);
    const can = new THREE.Mesh(canGeo, canMat);
    can.position.y = 0.21;
    const handle = new THREE.Mesh(handleGeo, canMat);
    handle.position.set(0, 0.45, 0);
    const spout = new THREE.Mesh(spoutGeo, canMat);
    spout.position.set(0.11, 0.46, 0);
    spout.rotation.z = -0.35;
    g.add(can, handle, spout);
    disposables.geometries.push(canGeo, handleGeo, spoutGeo);
    disposables.materials.push(canMat);
  } else if (kind === 'clue_locket') {
    const pendantGeo = new THREE.OctahedronGeometry(0.095, 1);
    pendantGeo.scale(1, 1.25, 0.45);
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf7c955,
      emissive: 0x8f6212,
      emissiveIntensity: 0.85,
      metalness: 0.92,
      roughness: 0.18,
    });
    const chainGeo = new THREE.TorusGeometry(0.11, 0.012, 6, 16);
    chainGeo.rotateX(Math.PI / 2);
    const pendant = new THREE.Mesh(pendantGeo, goldMat);
    pendant.position.y = 0.09;
    const chain = new THREE.Mesh(chainGeo, goldMat);
    chain.position.y = 0.03;
    g.add(pendant, chain);
    disposables.geometries.push(pendantGeo, chainGeo);
    disposables.materials.push(goldMat);
  } else if (kind === 'workshop_key') {
    // Gleaming vintage brass key (bow ring + shaft + teeth)
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xe6b852,
      emissive: 0x7c5310,
      emissiveIntensity: 0.78,
      metalness: 0.9,
      roughness: 0.24,
    });
    const bowGeo = new THREE.TorusGeometry(0.068, 0.016, 8, 16);
    bowGeo.rotateX(Math.PI / 2);
    const shaftGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.2, 8);
    shaftGeo.rotateZ(Math.PI / 2);
    const tooth1Geo = new THREE.BoxGeometry(0.025, 0.014, 0.055);
    const tooth2Geo = new THREE.BoxGeometry(0.022, 0.014, 0.04);

    const bow = new THREE.Mesh(bowGeo, brassMat);
    bow.position.set(-0.09, 0.06, 0);
    const shaft = new THREE.Mesh(shaftGeo, brassMat);
    shaft.position.set(0.06, 0.06, 0);
    const tooth1 = new THREE.Mesh(tooth1Geo, brassMat);
    tooth1.position.set(0.11, 0.06, 0.032);
    const tooth2 = new THREE.Mesh(tooth2Geo, brassMat);
    tooth2.position.set(0.145, 0.06, 0.024);

    g.add(bow, shaft, tooth1, tooth2);
    disposables.geometries.push(bowGeo, shaftGeo, tooth1Geo, tooth2Geo);
    disposables.materials.push(brassMat);
  } else {
    const boxGeo = new THREE.BoxGeometry(0.2, 0.07, 0.14);
    const boxMat = new THREE.MeshStandardMaterial({
      color: 0xe39432,
      emissive: 0x6e3a0a,
      emissiveIntensity: 0.65,
      roughness: 0.7,
    });
    const strikeGeo = new THREE.BoxGeometry(0.21, 0.05, 0.02);
    const strikeMat = new THREE.MeshStandardMaterial({ color: 0x3b1f16, roughness: 0.95 });
    const box = new THREE.Mesh(boxGeo, boxMat);
    box.position.y = 0.035;
    const strike = new THREE.Mesh(strikeGeo, strikeMat);
    strike.position.set(0, 0.035, 0.068);
    g.add(box, strike);
    disposables.geometries.push(boxGeo, strikeGeo);
    disposables.materials.push(boxMat, strikeMat);
  }

  // Subtle glowing pickup halo ring so items & spare batteries read cleanly in the flashlight beam
  const haloGeo = new THREE.RingGeometry(0.16, 0.22, 20);
  haloGeo.rotateX(-Math.PI / 2);
  const haloMat = new THREE.MeshBasicMaterial({
    color: kind === 'battery' ? 0x3be085 : 0xf4c362,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.position.y = 0.015;
  g.add(halo);
  disposables.geometries.push(haloGeo);
  disposables.materials.push(haloMat);

  return g;
}

/**
 * 200m Landmark: Old Bus Waiting Shed (പഴയ വെയിറ്റിംഗ് ഷെഡ്) + Newspaper (Clue 1) + Extra Battery #1 + Hide Spot.
 */
function buildWaitingShed(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  interactables: WorldInteractable[],
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] }
): void {
  const group = new THREE.Group();
  const pt = roadToWorld(200, 6.2);
  const tan = getRoadTangent(200);
  group.position.set(pt.x, pt.y, pt.z);
  group.rotation.y = Math.atan2(tan.x, tan.z);

  const concMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.mossConcrete,
    normalMap: textures.mossConcreteNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.88,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.rustedTin,
    roughness: 0.65,
    metalness: 0.38,
  });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x452d1d, roughness: 0.85 });
  const signMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.waitingShedSign,
    emissive: 0x162230,
    emissiveIntensity: 0.55,
    roughness: 0.52,
  });

  const floorGeo = new THREE.BoxGeometry(3.4, 0.22, 6.2);
  const floor = new THREE.Mesh(floorGeo, concMat);
  floor.position.y = 0.11;
  floor.receiveShadow = true;
  group.add(floor);

  const backGeo = new THREE.BoxGeometry(0.24, 2.8, 6.0);
  const back = new THREE.Mesh(backGeo, concMat);
  back.position.set(1.55, 1.5, 0);
  group.add(back);

  const sideGeo = new THREE.BoxGeometry(3.2, 2.8, 0.22);
  for (const sz of [-2.9, 2.9]) {
    const side = new THREE.Mesh(sideGeo, concMat);
    side.position.set(0, 1.5, sz);
    group.add(side);
  }

  const pillarGeo = new THREE.BoxGeometry(0.22, 2.85, 0.22);
  for (const sz of [-2.85, 2.85]) {
    const p = new THREE.Mesh(pillarGeo, concMat);
    p.position.set(-1.5, 1.52, sz);
    group.add(p);
  }

  const roofGeo = new THREE.BoxGeometry(4.2, 0.14, 6.8);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.set(0, 3.02, 0);
  roof.rotation.z = -0.14;
  group.add(roof);

  const benchGeo = new THREE.BoxGeometry(0.7, 0.1, 4.6);
  const bench = new THREE.Mesh(benchGeo, woodMat);
  bench.position.set(0.95, 0.65, 0);
  group.add(bench);

  const signGeo = new THREE.BoxGeometry(0.12, 0.72, 3.4);
  const sign = new THREE.Mesh(signGeo, signMat);
  sign.position.set(-1.62, 2.65, 0);
  group.add(sign);

  // Flickering cool fluorescent tube inside shed (makes 200m landmark unmistakably visible from afar!)
  const tubeGeo = new THREE.BoxGeometry(0.08, 0.06, 1.3);
  const tubeMat = new THREE.MeshBasicMaterial({ color: 0xcce4ff });
  const tube = new THREE.Mesh(tubeGeo, tubeMat);
  tube.position.set(0.2, 2.75, 0);
  group.add(tube);

  const shedLight = new THREE.PointLight(0xa4c8eb, 5.2, 16, 1.7);
  shedLight.position.set(0, 2.45, 0);
  group.add(shedLight);

  scene.add(group);
  group.updateMatrixWorld(true);

  const newsMesh = buildPickupMesh('clue_newspaper', disposables);
  const newsWorld = new THREE.Vector3(0.85, 0.72, -1.0).applyMatrix4(group.matrixWorld);
  newsMesh.position.copy(newsWorld);
  scene.add(newsMesh);

  interactables.push({
    id: 'pickup_clue_newspaper',
    kind: 'item',
    itemId: 'clue_newspaper',
    labelMl: 'പത്രക്കട്ടിംഗ് എടുക്കുക (ക്ലൂ 1)',
    sublabelMl: '1953-ലെ പഴയ വാർത്ത',
    position: newsWorld.clone(),
    radius: 3.4,
    mesh: newsMesh,
  });

  const batMesh = buildPickupMesh('battery', disposables);
  const batWorld = new THREE.Vector3(0.9, 0.72, 1.25).applyMatrix4(group.matrixWorld);
  batMesh.position.copy(batWorld);
  scene.add(batMesh);

  interactables.push({
    id: 'pickup_extra_battery',
    kind: 'battery',
    labelMl: 'എക്സ്ട്രാ ബാറ്ററി സെൽ എടുക്കുക',
    sublabelMl: 'ടോർച്ച് റീചാർജ് / ഇൻവെന്ററിയിൽ സൂക്ഷിക്കാം',
    position: batWorld.clone(),
    radius: 3.4,
    mesh: batMesh,
  });

  const keyMesh = buildPickupMesh('workshop_key', disposables);
  const keyWorld = new THREE.Vector3(0.86, 0.72, 0.15).applyMatrix4(group.matrixWorld);
  keyMesh.position.copy(keyWorld);
  scene.add(keyMesh);

  interactables.push({
    id: 'pickup_workshop_key',
    kind: 'item',
    itemId: 'workshop_key',
    labelMl: 'പഴയ പിച്ചള താക്കോൽ എടുക്കുക',
    sublabelMl: 'വർക്ക്ഷോപ്പ് ഷെഡ് താക്കോൽ',
    position: keyWorld.clone(),
    radius: 3.4,
    mesh: keyMesh,
  });

  const hideWorld = new THREE.Vector3(0.4, 1.1, 2.0).applyMatrix4(group.matrixWorld);
  const roadC = getRoadCenter(200);
  interactables.push({
    id: 'hide_waiting_shed',
    kind: 'hide',
    labelMl: 'വെയിറ്റിംഗ് ഷെഡിൽ ഒളിക്കുക',
    sublabelMl: 'ഇരുണ്ട മൂലയിൽ മറഞ്ഞിരിക്കുക',
    position: hideWorld,
    radius: 3.2,
    hideLookDir: new THREE.Vector3(roadC.x - hideWorld.x, 0, roadC.z - hideWorld.z).normalize(),
  });

  disposables.geometries.push(floorGeo, backGeo, sideGeo, pillarGeo, roofGeo, benchGeo, signGeo, tubeGeo);
  disposables.materials.push(concMat, roofMat, woodMat, signMat, tubeMat);
}

/**
 * 450m Landmark: Rubber Estate & Old Workshop Shed (സ്പാർക്ക് പ്ലഗ്, പെട്രോൾ ക്യാൻ, ഡയറി പേജ് Clue 2, Extra Battery #2).
 */
function buildWorkshopShed(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  interactables: WorldInteractable[],
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] }
): void {
  const group = new THREE.Group();
  const pt = roadToWorld(450, -7.2);
  const tan = getRoadTangent(450);
  group.position.set(pt.x, pt.y, pt.z);
  group.rotation.y = Math.atan2(tan.x, tan.z) + Math.PI;

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.mossConcrete,
    normalMap: textures.mossConcreteNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.9,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.rustedTin,
    roughness: 0.65,
    metalness: 0.4,
  });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x3b2718, roughness: 0.86 });

  const slabGeo = new THREE.BoxGeometry(5.2, 0.24, 6.8);
  const slab = new THREE.Mesh(slabGeo, wallMat);
  slab.position.y = 0.12;
  group.add(slab);

  const backGeo = new THREE.BoxGeometry(0.28, 3.1, 6.6);
  const back = new THREE.Mesh(backGeo, wallMat);
  back.position.set(2.45, 1.65, 0);
  group.add(back);

  const sideGeo = new THREE.BoxGeometry(5.0, 3.1, 0.28);
  for (const sz of [-3.2, 3.2]) {
    const side = new THREE.Mesh(sideGeo, wallMat);
    side.position.set(0, 1.65, sz);
    group.add(side);
  }

  const frontJambGeo = new THREE.BoxGeometry(0.28, 3.1, 2.0);
  for (const sz of [-2.25, 2.25]) {
    const jamb = new THREE.Mesh(frontJambGeo, wallMat);
    jamb.position.set(-2.4, 1.65, sz);
    group.add(jamb);
  }
  const lintelGeo = new THREE.BoxGeometry(0.32, 0.65, 2.6);
  const lintel = new THREE.Mesh(lintelGeo, woodMat);
  lintel.position.set(-2.4, 2.88, 0);
  group.add(lintel);

  const roofGeo = new THREE.BoxGeometry(6.0, 0.16, 7.6);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.set(0, 3.32, 0);
  roof.rotation.z = -0.15;
  group.add(roof);

  const tableTopGeo = new THREE.BoxGeometry(1.1, 0.12, 4.2);
  const tableTop = new THREE.Mesh(tableTopGeo, woodMat);
  tableTop.position.set(1.65, 0.98, 0);
  group.add(tableTop);

  const legGeo = new THREE.BoxGeometry(0.12, 0.92, 0.12);
  for (const lz of [-1.85, 1.85]) {
    const leg = new THREE.Mesh(legGeo, woodMat);
    leg.position.set(1.2, 0.48, lz);
    group.add(leg);
  }

  const barrelGeo = new THREE.CylinderGeometry(0.38, 0.38, 1.05, 12);
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0x3b2c25, roughness: 0.72, metalness: 0.45 });
  const barrel = new THREE.Mesh(barrelGeo, barrelMat);
  barrel.position.set(1.6, 0.72, 2.5);
  group.add(barrel);

  // Warm tungsten workshop bulb + gentle real PointLight so players spot the 450m shed clearly
  const bulbGeo = new THREE.SphereGeometry(0.09, 8, 8);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffc066 });
  const bulb = new THREE.Mesh(bulbGeo, bulbMat);
  bulb.position.set(0.2, 2.78, 0);
  group.add(bulb);

  const workLight = new THREE.PointLight(0xffa947, 6.2, 18, 1.6);
  workLight.position.set(0.1, 2.5, 0);
  group.add(workLight);

  scene.add(group);
  group.updateMatrixWorld(true);

  const sparkMesh = buildPickupMesh('spark_plug', disposables);
  const sparkPos = new THREE.Vector3(1.5, 1.05, -1.25).applyMatrix4(group.matrixWorld);
  sparkMesh.position.copy(sparkPos);
  scene.add(sparkMesh);

  interactables.push({
    id: 'pickup_spark_plug',
    kind: 'item',
    itemId: 'spark_plug',
    labelMl: 'സ്പാർക്ക് പ്ലഗ് എടുക്കുക',
    sublabelMl: 'ബൈക്ക് നന്നാക്കാൻ ആവശ്യം',
    position: sparkPos.clone(),
    radius: 3.4,
    mesh: sparkMesh,
  });

  const petrolMesh = buildPickupMesh('petrol_can', disposables);
  const petrolPos = new THREE.Vector3(0.9, 0.25, 2.15).applyMatrix4(group.matrixWorld);
  petrolMesh.position.copy(petrolPos);
  scene.add(petrolMesh);

  interactables.push({
    id: 'pickup_petrol_can',
    kind: 'item',
    itemId: 'petrol_can',
    labelMl: 'പെട്രോൾ ക്യാൻ എടുക്കുക',
    sublabelMl: 'ബൈക്ക് നന്നാക്കാൻ ആവശ്യം',
    position: petrolPos.clone(),
    radius: 3.4,
    mesh: petrolMesh,
  });

  const diaryMesh = buildPickupMesh('clue_diary', disposables);
  const diaryPos = new THREE.Vector3(1.5, 1.05, 0.85).applyMatrix4(group.matrixWorld);
  diaryMesh.position.copy(diaryPos);
  scene.add(diaryMesh);

  interactables.push({
    id: 'pickup_clue_diary',
    kind: 'item',
    itemId: 'clue_diary',
    labelMl: 'ഡയറി പേജ് എടുക്കുക (ക്ലൂ 2)',
    sublabelMl: 'റബ്ബർ ടാപ്പറുടെ കുറിപ്പ്',
    position: diaryPos.clone(),
    radius: 3.4,
    mesh: diaryMesh,
  });

  // Extra Battery #2 inside Workshop so players exploring deeply stay supplied
  const bat2Mesh = buildPickupMesh('battery', disposables);
  const bat2Pos = new THREE.Vector3(1.5, 1.05, -0.15).applyMatrix4(group.matrixWorld);
  bat2Mesh.position.copy(bat2Pos);
  scene.add(bat2Mesh);

  interactables.push({
    id: 'pickup_extra_battery_2',
    kind: 'battery',
    labelMl: 'എക്സ്ട്രാ ബാറ്ററി സെൽ എടുക്കുക',
    sublabelMl: 'ടോർച്ച് ബാറ്ററി +70% ചാർജ്',
    position: bat2Pos.clone(),
    radius: 3.4,
    mesh: bat2Mesh,
  });

  const hidePos = new THREE.Vector3(1.1, 1.1, -2.55).applyMatrix4(group.matrixWorld);
  const roadC = getRoadCenter(450);
  interactables.push({
    id: 'hide_workshop',
    kind: 'hide',
    labelMl: 'വർക്ക്ഷോപ്പിനുള്ളിൽ ഒളിക്കുക',
    sublabelMl: 'ഇരുട്ടിൽ മറഞ്ഞിരിക്കുക',
    position: hidePos,
    radius: 3.2,
    hideLookDir: new THREE.Vector3(roadC.x - hidePos.x, 0, roadC.z - hidePos.z).normalize(),
  });

  disposables.geometries.push(
    slabGeo,
    backGeo,
    sideGeo,
    frontJambGeo,
    lintelGeo,
    roofGeo,
    tableTopGeo,
    legGeo,
    barrelGeo,
    bulbGeo
  );
  disposables.materials.push(wallMat, roofMat, woodMat, barrelMat, bulbMat);
}

/**
 * 650m Landmark: Old Kavu & Sharp Hairpin Bend (ആൽമരം, കൽവിളക്ക്, ലോക്കറ്റ് Clue 3, തീപ്പെട്ടി + Battery #3 nearby).
 */
function buildKavuAndStoneLamp(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  interactables: WorldInteractable[],
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] }
): {
  flameGroup: THREE.Group;
  lampLight: THREE.PointLight;
} {
  const group = new THREE.Group();
  const pt = roadToWorld(650, 7.6);
  group.position.set(pt.x, pt.y, pt.z);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.carvedStone,
    normalMap: textures.mossConcreteNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.84,
  });
  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x352c23,
    normalMap: textures.rubberBarkNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.94,
  });
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x8ea88e,
    map: textures.foliageCluster,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.86,
  });

  const tharaGeo = new THREE.CylinderGeometry(4.2, 4.6, 0.7, 14);
  const thara = new THREE.Mesh(tharaGeo, stoneMat);
  thara.position.set(1.2, 0.35, 0);
  group.add(thara);

  const trunkGeo = new THREE.CylinderGeometry(0.95, 1.48, 7.6, 10);
  const trunk = new THREE.Mesh(trunkGeo, barkMat);
  trunk.position.set(1.8, 4.1, 0);
  group.add(trunk);

  const rootGeo = new THREE.CylinderGeometry(0.1, 0.16, 6.2, 6);
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + 0.25;
    const r = 1.55 + (i % 2) * 0.95;
    const root = new THREE.Mesh(rootGeo, barkMat);
    root.position.set(1.8 + Math.cos(angle) * r, 3.6, Math.sin(angle) * r);
    root.rotation.z = Math.cos(angle) * 0.14;
    root.rotation.x = Math.sin(angle) * 0.14;
    group.add(root);
  }

  // Realistic multi-layered alpha-cutout Banyan canopy
  const canopyGeo = createLeafClusterCrownGeo(5.6, 3.8, 8.9);
  const canopy = new THREE.Mesh(canopyGeo, leafMat);
  canopy.position.set(1.6, 0, 0);
  group.add(canopy);

  const lampPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.55, 0.0),
    new THREE.Vector2(0.48, 0.25),
    new THREE.Vector2(0.24, 0.45),
    new THREE.Vector2(0.18, 1.15),
    new THREE.Vector2(0.48, 1.32),
    new THREE.Vector2(0.52, 1.48),
    new THREE.Vector2(0.14, 1.52),
    new THREE.Vector2(0.12, 1.88),
    new THREE.Vector2(0.32, 2.02),
    new THREE.Vector2(0.06, 2.25),
    new THREE.Vector2(0.0, 2.38),
  ];
  const lampGeo = new THREE.LatheGeometry(lampPts, 14);
  const lamp = new THREE.Mesh(lampGeo, stoneMat);
  lamp.position.set(-2.3, 0.02, 0.4);
  group.add(lamp);

  const flameGroup = new THREE.Group();
  flameGroup.position.set(-2.3, 1.56, 0.4);
  flameGroup.visible = false;

  const flameGeo = new THREE.ConeGeometry(0.12, 0.36, 8);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffc64d });
  const wickOffsets = [
    [0.36, 0, 0],
    [-0.36, 0, 0],
    [0, 0, 0.36],
    [0, 0, -0.36],
    [0, 0.56, 0],
  ];
  wickOffsets.forEach(([fx, fy, fz]) => {
    const f = new THREE.Mesh(flameGeo, flameMat);
    f.position.set(fx, fy, fz);
    flameGroup.add(f);
  });
  group.add(flameGroup);

  const lampLight = new THREE.PointLight(0xffae33, 0, 28, 1.5);
  lampLight.position.set(-2.3, 2.1, 0.4);
  group.add(lampLight);

  scene.add(group);
  group.updateMatrixWorld(true);

  const lampWorld = new THREE.Vector3(-2.3, 1.3, 0.4).applyMatrix4(group.matrixWorld);
  interactables.push({
    id: 'kavu_stone_lamp',
    kind: 'stone_lamp',
    labelMl: 'കൽവിളക്ക് പരിശോധിക്കുക',
    sublabelMl: '3 ക്ലൂകളും തീപ്പെട്ടിയും ശേഖരിച്ച് കത്തിക്കുക',
    position: lampWorld,
    radius: 3.8,
    mesh: lamp,
  });

  const locketMesh = buildPickupMesh('clue_locket', disposables);
  const locketPos = new THREE.Vector3(-1.3, 0.72, -1.65).applyMatrix4(group.matrixWorld);
  locketMesh.position.copy(locketPos);
  scene.add(locketMesh);

  interactables.push({
    id: 'pickup_clue_locket',
    kind: 'item',
    itemId: 'clue_locket',
    labelMl: 'സ്വർണ്ണ ലോക്കറ്റ് എടുക്കുക (ക്ലൂ 3)',
    sublabelMl: 'ആൽത്തറയിൽ മറഞ്ഞിരുന്ന തെളിവ്',
    position: locketPos.clone(),
    radius: 3.6,
    mesh: locketMesh,
  });

  const matchMesh = buildPickupMesh('matchbox', disposables);
  const matchPos = new THREE.Vector3(-1.5, 0.72, 1.95).applyMatrix4(group.matrixWorld);
  matchMesh.position.copy(matchPos);
  scene.add(matchMesh);

  interactables.push({
    id: 'pickup_matchbox',
    kind: 'item',
    itemId: 'matchbox',
    labelMl: 'തീപ്പെട്ടി എടുക്കുക',
    sublabelMl: 'കൽവിളക്ക് കത്തിക്കാൻ ആവശ്യം',
    position: matchPos.clone(),
    radius: 3.6,
    mesh: matchMesh,
  });

  // Extra Battery #3 near the Kavu altar so final 200m sprint never suffers dead battery
  const bat3Mesh = buildPickupMesh('battery', disposables);
  const bat3Pos = new THREE.Vector3(-2.1, 0.72, -0.85).applyMatrix4(group.matrixWorld);
  bat3Mesh.position.copy(bat3Pos);
  scene.add(bat3Mesh);

  interactables.push({
    id: 'pickup_extra_battery_3',
    kind: 'battery',
    labelMl: 'എക്സ്ട്രാ ബാറ്ററി സെൽ എടുക്കുക',
    sublabelMl: 'ടോർച്ച് ബാറ്ററി +70% ചാർജ്',
    position: bat3Pos.clone(),
    radius: 3.6,
    mesh: bat3Mesh,
  });

  disposables.geometries.push(tharaGeo, trunkGeo, rootGeo, canopyGeo, lampGeo, flameGeo);
  disposables.materials.push(stoneMat, barkMat, leafMat, flameMat);

  return { flameGroup, lampLight };
}

/**
 * 950m Landmark: Warm Glowing Thattukada (തട്ടുകട - മെയിൻ റോഡ്, Safe Haven).
 */
function buildThattukada(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] }
): THREE.PointLight {
  const group = new THREE.Group();
  const pt = roadToWorld(954, 4.5);
  const tan = getRoadTangent(950);
  group.position.set(pt.x, pt.y, pt.z);
  group.rotation.y = Math.atan2(tan.x, tan.z);

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c361e, roughness: 0.78 });
  const tarpMat = new THREE.MeshStandardMaterial({ color: 0x1b4b7a, roughness: 0.7 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xd9e0e6, metalness: 0.85, roughness: 0.22 });
  const signMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.thattukadaSign,
    emissive: 0x5c2d0a,
    emissiveIntensity: 0.78,
    roughness: 0.45,
  });

  const counterGeo = new THREE.BoxGeometry(1.5, 1.15, 4.4);
  const counter = new THREE.Mesh(counterGeo, woodMat);
  counter.position.set(0.4, 0.58, 0);
  group.add(counter);

  const postGeo = new THREE.CylinderGeometry(0.06, 0.06, 3.0, 8);
  for (const [px, pz] of [
    [-0.7, -2.2],
    [-0.7, 2.2],
    [1.6, -2.2],
    [1.6, 2.2],
  ]) {
    const post = new THREE.Mesh(postGeo, woodMat);
    post.position.set(px, 1.5, pz);
    group.add(post);
  }

  const awningGeo = new THREE.BoxGeometry(3.4, 0.1, 5.2);
  const awning = new THREE.Mesh(awningGeo, tarpMat);
  awning.position.set(0.4, 3.05, 0);
  awning.rotation.z = -0.14;
  group.add(awning);

  const samovarGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.72, 12);
  const samovar = new THREE.Mesh(samovarGeo, steelMat);
  samovar.position.set(0.3, 1.52, -0.8);
  group.add(samovar);

  const signGeo = new THREE.BoxGeometry(0.14, 0.85, 4.0);
  const sign = new THREE.Mesh(signGeo, signMat);
  sign.position.set(-0.72, 2.6, 0);
  group.add(sign);

  const bulbGeo = new THREE.SphereGeometry(0.11, 10, 10);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd275 });
  for (const bz of [-1.4, 0, 1.4]) {
    const b = new THREE.Mesh(bulbGeo, bulbMat);
    b.position.set(-0.5, 2.35, bz);
    group.add(b);
  }

  const benchGeo = new THREE.BoxGeometry(0.55, 0.52, 2.8);
  const bench = new THREE.Mesh(benchGeo, woodMat);
  bench.position.set(-1.7, 0.26, 0.2);
  group.add(bench);

  const thattukadaLight = new THREE.PointLight(0xffb44c, 18, 48, 1.3);
  thattukadaLight.position.set(-1.5, 2.6, 0);
  group.add(thattukadaLight);

  scene.add(group);
  disposables.geometries.push(counterGeo, postGeo, awningGeo, samovarGeo, signGeo, bulbGeo, benchGeo);
  disposables.materials.push(woodMat, tarpMat, steelMat, signMat, bulbMat);

  return thattukadaLight;
}

/**
 * Builds Kerala roadside concrete streetlights + sagging overhead electric cables
 * + soft volumetric downward fog cones + 3 pooled dynamic PointLights.
 */
function buildStreetlights(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] }
): { poles: StreetlightPole[]; pooledLights: THREE.PointLight[] } {
  const poles: StreetlightPole[] = [];
  const poleTopAnchors: THREE.Vector3[] = [];

  const poleGeo = new THREE.CylinderGeometry(0.08, 0.14, 6.2, 7);
  poleGeo.translate(0, 3.1, 0);
  const armGeo = new THREE.CylinderGeometry(0.035, 0.035, 1.45, 6);
  armGeo.rotateZ(Math.PI / 2 - 0.22);
  const headGeo = new THREE.BoxGeometry(0.45, 0.12, 0.22);
  const bulbGeo = new THREE.SphereGeometry(0.11, 8, 8);

  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x45494e,
    normalMap: textures.mossConcreteNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.9,
  });
  const armMat = new THREE.MeshStandardMaterial({
    color: 0x382f2a,
    roughness: 0.68,
    metalness: 0.45,
  });

  // Soft downward volumetric light cone for each working streetlight
  const volConeGeo = new THREE.ConeGeometry(2.6, 5.8, 18, 1, true);
  volConeGeo.translate(0, -2.9, 0);

  const poleMeters = [26, 92, 162, 224, 298, 372, 438, 514, 588, 668, 742, 818, 892];
  poleMeters.forEach((m, idx) => {
    const side = idx % 2 === 0 ? -1 : 1;
    const pt = roadToWorld(m, side * (ROAD_HALF_WIDTH + 1.05));
    const tan = getRoadTangent(m);

    const g = new THREE.Group();
    g.position.set(pt.x, pt.y, pt.z);
    g.rotation.y = Math.atan2(tan.x, tan.z) + (side === 1 ? 0 : Math.PI);

    const pole = new THREE.Mesh(poleGeo, poleMat);
    const arm = new THREE.Mesh(armGeo, armMat);
    arm.position.set(-0.65, 5.95, 0);
    const head = new THREE.Mesh(headGeo, armMat);
    head.position.set(-1.3, 6.1, 0);

    const isBroken = idx === 6 || idx === 9;
    const bulbMat = new THREE.MeshBasicMaterial({
      color: isBroken ? 0x2a241c : 0xffd078,
    });
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(-1.3, 6.02, 0);

    g.add(pole, arm, head, bulb);

    let coneMesh: THREE.Mesh | undefined;
    if (!isBroken) {
      const volMat = new THREE.MeshBasicMaterial({
        color: 0xffc668,
        alphaMap: textures.beamGradient,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      coneMesh = new THREE.Mesh(volConeGeo, volMat);
      coneMesh.position.set(-1.3, 6.02, 0);
      g.add(coneMesh);
      disposables.materials.push(volMat);
    }

    scene.add(g);
    g.updateMatrixWorld(true);

    const bulbWorld = new THREE.Vector3(-1.3, 5.8, 0).applyMatrix4(g.matrixWorld);
    const topAnchor = new THREE.Vector3(0, 5.75, 0).applyMatrix4(g.matrixWorld);
    poleTopAnchors.push(topAnchor);

    poles.push({
      position: bulbWorld,
      bulbMesh: bulb,
      coneMesh,
      flickerPhase: idx * 2.17,
      isBroken,
    });
    disposables.materials.push(bulbMat);
  });

  // Overhead sagging Kerala electric wires connecting streetlight poles!
  const wireMat = new THREE.LineBasicMaterial({
    color: 0x1a202c,
    transparent: true,
    opacity: 0.65,
  });
  disposables.materials.push(wireMat);

  for (let i = 0; i < poleTopAnchors.length - 1; i++) {
    const a = poleTopAnchors[i];
    const b = poleTopAnchors[i + 1];
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    mid.y -= 1.55; // realistic catenary sag
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const wireGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(10));
    const wire = new THREE.Line(wireGeo, wireMat);
    scene.add(wire);
    disposables.geometries.push(wireGeo);
  }

  const pooledLights: THREE.PointLight[] = [];
  for (let i = 0; i < 3; i++) {
    const pl = new THREE.PointLight(0xffba5c, 10.5, 26, 1.55);
    pl.position.set(0, -100, 0);
    scene.add(pl);
    pooledLights.push(pl);
  }

  disposables.geometries.push(poleGeo, armGeo, headGeo, bulbGeo, volConeGeo);
  disposables.materials.push(poleMat, armMat);

  return { poles, pooledLights };
}

/**
 * Host group for the realistic Sumathi 3D FBX model (loaded asynchronously in SumathiValavuEngine).
 * No constant glow light is attached so she emerges eerily out of the thick dark fog
 * only when illuminated by the player's flashlight or vehicle headlight.
 */
function buildSumathiEntity(scene: THREE.Scene): { group: THREE.Group } {
  const group = new THREE.Group();
  group.name = 'SumathiEntityGroup';
  group.visible = false;
  scene.add(group);
  return { group };
}

/**
 * Illusion Trap ("വ്യാജ സഹായം") host group placed at ~575m off the foggy curve.
 * Populated with a cloned animated FBX instance of Sumathi (no bright glowing beacon).
 */
function buildIllusionTrap(scene: THREE.Scene): {
  group: THREE.Group;
  pos: THREE.Vector3;
} {
  const group = new THREE.Group();
  group.name = 'SumathiIllusionGroup';
  const pt = roadToWorld(575, -5.8);
  const pos = new THREE.Vector3(pt.x, pt.y, pt.z);
  group.position.copy(pos);
  group.visible = false;
  scene.add(group);
  return { group, pos };
}

/**
 * High Misty Full Moon sprite glowing eerily above the rubber forest canopy (fog: false).
 */
function buildNightMoon(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] }
): THREE.Sprite {
  const mat = new THREE.SpriteMaterial({
    map: textures.moonHalo,
    transparent: true,
    opacity: 0.85,
    fog: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(36, 36, 1);
  sprite.position.set(42, 62, -95);
  scene.add(sprite);
  disposables.materials.push(mat);
  return sprite;
}

/**
 * Pre-allocated floating mist particles drifting across the midnight road.
 */
function buildMistParticles(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] }
): { points: THREE.Points; positions: Float32Array; speeds: Float32Array } {
  const count = 240;
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 42;
    positions[i * 3 + 1] = 0.4 + Math.random() * 5.2;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 42;
    speeds[i] = 0.5 + Math.random() * 1.1;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const mat = new THREE.PointsMaterial({
    size: 2.8,
    map: textures.mistParticle,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);

  disposables.geometries.push(geo);
  disposables.materials.push(mat);

  return { points, positions, speeds };
}

/**
 * Pre-allocated falling midnight Kerala drizzle/rain using a single lightweight THREE.Points BufferGeometry.
 */
function buildRainPoints(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] }
): {
  points: THREE.Points;
  positions: Float32Array;
  velocities: Float32Array;
} {
  const dropCount = 220;
  const positions = new Float32Array(dropCount * 3);
  const velocities = new Float32Array(dropCount);

  for (let i = 0; i < dropCount; i++) {
    const i3 = i * 3;
    positions[i3] = (Math.random() - 0.5) * 32;
    positions[i3 + 1] = Math.random() * 14;
    positions[i3 + 2] = (Math.random() - 0.5) * 32;
    velocities[i] = 12.5 + Math.random() * 5.5;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const mat = new THREE.PointsMaterial({
    color: 0xb6cee6,
    map: textures.rainDrop,
    size: 0.42,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);

  disposables.geometries.push(geo);
  disposables.materials.push(mat);

  return { points, positions, velocities };
}

function buildSwoopingBatFlock(
  scene: THREE.Scene,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] }
): {
  group: THREE.Group;
  wingPivots: { left: THREE.Group; right: THREE.Group; phaseOffset: number }[];
} {
  const flockGroup = new THREE.Group();
  flockGroup.visible = false;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x1a1518,
    roughness: 0.72,
    metalness: 0.08,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: 0x261d21,
    roughness: 0.62,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });
  const eyeMat = new THREE.MeshBasicMaterial({
    color: 0xff5a2a,
  });

  // Sculpted angular bat wing silhouette (right side extending along +X)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.05);
  wingShape.lineTo(0.42, 0.24);
  wingShape.lineTo(0.95, 0.14);
  wingShape.lineTo(0.76, -0.05);
  wingShape.quadraticCurveTo(0.62, -0.02, 0.54, -0.14);
  wingShape.quadraticCurveTo(0.36, -0.06, 0.24, -0.16);
  wingShape.quadraticCurveTo(0.11, -0.08, 0, -0.1);
  wingShape.closePath();

  const wingGeo = new THREE.ShapeGeometry(wingShape);
  const bodyGeo = new THREE.SphereGeometry(0.16, 10, 8);
  bodyGeo.scale(0.85, 0.75, 1.55);
  const earGeo = new THREE.ConeGeometry(0.045, 0.13, 5);
  const eyeGeo = new THREE.SphereGeometry(0.022, 6, 6);

  disposables.geometries.push(wingGeo, bodyGeo, earGeo, eyeGeo);
  disposables.materials.push(bodyMat, wingMat, eyeMat);

  const wingPivots: { left: THREE.Group; right: THREE.Group; phaseOffset: number }[] = [];

  // Lead giant Kerala fruit bat (വവ്വാൽ) + two eerie flanking bats for unmistakable silhouette
  const specs = [
    { scale: 1.38, x: 0, y: 0, z: 0, phase: 0 },
    { scale: 0.85, x: -0.92, y: 0.42, z: -0.55, phase: 1.6 },
    { scale: 0.82, x: 0.88, y: 0.36, z: -0.65, phase: 3.1 },
  ];

  for (const s of specs) {
    const bat = new THREE.Group();
    bat.position.set(s.x, s.y, s.z);
    bat.scale.setScalar(s.scale);

    const body = new THREE.Mesh(bodyGeo, bodyMat);
    bat.add(body);

    // Pointed bat ears
    const earL = new THREE.Mesh(earGeo, bodyMat);
    earL.position.set(-0.07, 0.13, 0.14);
    earL.rotation.z = 0.22;
    bat.add(earL);

    const earR = new THREE.Mesh(earGeo, bodyMat);
    earR.position.set(0.07, 0.13, 0.14);
    earR.rotation.z = -0.22;
    bat.add(earR);

    // Subtle glinting nocturnal eyes that flash in the bike headlight
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.055, 0.03, 0.22);
    bat.add(eyeL);

    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(0.055, 0.03, 0.22);
    bat.add(eyeR);

    // Right hinged wing
    const rightPivot = new THREE.Group();
    rightPivot.position.set(0.08, 0.02, 0.02);
    const rightWing = new THREE.Mesh(wingGeo, wingMat);
    rightWing.rotation.x = -Math.PI / 2 + 0.18;
    rightPivot.add(rightWing);
    bat.add(rightPivot);

    // Left hinged wing (mirrored along X)
    const leftPivot = new THREE.Group();
    leftPivot.position.set(-0.08, 0.02, 0.02);
    const leftWing = new THREE.Mesh(wingGeo, wingMat);
    leftWing.scale.x = -1;
    leftWing.rotation.x = -Math.PI / 2 + 0.18;
    leftPivot.add(leftWing);
    bat.add(leftPivot);

    flockGroup.add(bat);
    wingPivots.push({ left: leftPivot, right: rightPivot, phaseOffset: s.phase });
  }

  scene.add(flockGroup);
  return { group: flockGroup, wingPivots };
}

export function buildSumathiWorld(
  scene: THREE.Scene,
  textures: ProceduralTextureSet
): BuiltWorld {
  const interactables: WorldInteractable[] = [];
  const disposables = {
    geometries: [] as THREE.BufferGeometry[],
    materials: [] as THREE.Material[],
  };

  buildRoadAndTerrain(scene, textures, disposables);
  const forest = buildInstancedForest(scene, textures, interactables, disposables);
  const bike = buildBrokenMotorcycle(scene, textures, interactables, disposables);
  buildWaitingShed(scene, textures, interactables, disposables);
  buildWorkshopShed(scene, textures, interactables, disposables);
  const kavu = buildKavuAndStoneLamp(scene, textures, interactables, disposables);
  const thattukadaLight = buildThattukada(scene, textures, disposables);
  const lights = buildStreetlights(scene, textures, disposables);
  const sumathi = buildSumathiEntity(scene);
  const illusion = buildIllusionTrap(scene);
  const bats = buildSwoopingBatFlock(scene, disposables);
  const moonMesh = buildNightMoon(scene, textures, disposables);
  const mist = buildMistParticles(scene, textures, disposables);
  const rain = buildRainPoints(scene, textures, disposables);

  // Early-road Spare Battery #0 resting on a wet stone ledge at 90m so players discover battery management early
  const earlyBatPt = roadToWorld(90, -4.35);
  const earlyLedgeGeo = new THREE.BoxGeometry(0.75, 0.45, 0.75);
  const earlyLedgeMat = new THREE.MeshStandardMaterial({
    color: 0x3b3d40,
    roughness: 0.92,
  });
  const earlyLedge = new THREE.Mesh(earlyLedgeGeo, earlyLedgeMat);
  earlyLedge.position.set(earlyBatPt.x, earlyBatPt.y + 0.22, earlyBatPt.z);
  scene.add(earlyLedge);
  disposables.geometries.push(earlyLedgeGeo);
  disposables.materials.push(earlyLedgeMat);

  const earlyBatMesh = buildPickupMesh('battery', disposables);
  const earlyBatWorld = new THREE.Vector3(earlyBatPt.x, earlyBatPt.y + 0.46, earlyBatPt.z);
  earlyBatMesh.position.copy(earlyBatWorld);
  scene.add(earlyBatMesh);

  interactables.push({
    id: 'pickup_extra_battery_early',
    kind: 'battery',
    labelMl: 'എക്സ്ട്രാ ബാറ്ററി സെൽ എടുക്കുക',
    sublabelMl: 'ടോർച്ച് റീചാർജ് / ഇൻവെന്ററിയിൽ സൂക്ഷിക്കാം',
    position: earlyBatWorld.clone(),
    radius: 3.5,
    mesh: earlyBatMesh,
  });

  // Record baseY on all collectible 3D pickup meshes for smooth floating hover animation
  for (const item of interactables) {
    if (item.mesh) {
      item.baseY = item.mesh.position.y;
    }
  }

  return {
    interactables,
    streetlights: lights.poles,
    pooledStreetLights: lights.pooledLights,
    bikeGroup: bike.group,
    bikeLeanGroup: bike.leanGroup,
    bikeRider: bike.rider,
    bikeHeadlightLight: bike.headlightLight,
    bikeHeadlightSpot: bike.headlightSpot,
    bikeHeadlightTarget: bike.headlightTarget,
    bikeHeadlightBulb: bike.headlightBulb,
    bikeHeadlightCone: bike.headlightCone,
    stoneLampFlameGroup: kavu.flameGroup,
    stoneLampLight: kavu.lampLight,
    thattukadaLight,
    sumathiGroup: sumathi.group,
    illusionGroup: illusion.group,
    illusionPos: illusion.pos,
    batFlockGroup: bats.group,
    batWingPivots: bats.wingPivots,
    moonMesh,
    mistPoints: mist.points,
    mistPositions: mist.positions,
    mistSpeeds: mist.speeds,
    rainPoints: rain.points,
    rainPositions: rain.positions,
    rainVelocities: rain.velocities,
    fireflyPoints: forest.fireflyPoints,
    fireflyBasePositions: forest.fireflyBasePositions,
    fireflyPhases: forest.fireflyPhases,
    dispose: () => {
      for (const g of disposables.geometries) g.dispose();
      for (const m of disposables.materials) m.dispose();
    },
  };
}
