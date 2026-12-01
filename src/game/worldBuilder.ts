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
  labelMl: string;
  sublabelMl?: string;
  position: THREE.Vector3;
  radius: number;
  mesh?: THREE.Object3D;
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

export interface BuiltWorld {
  interactables: WorldInteractable[];
  streetlights: StreetlightPole[];
  pooledStreetLights: THREE.PointLight[];
  bikeGroup: THREE.Group;
  bikeHeadlightLight: THREE.PointLight;
  bikeHeadlightBulb: THREE.Mesh;
  bikeHeadlightCone: THREE.Mesh;
  stoneLampFlameGroup: THREE.Group;
  stoneLampLight: THREE.PointLight;
  thattukadaLight: THREE.PointLight;
  sumathiGroup: THREE.Group;
  sumathiRimLight: THREE.PointLight;
  illusionGroup: THREE.Group;
  illusionLight: THREE.PointLight;
  illusionPos: THREE.Vector3;
  moonMesh: THREE.Sprite;
  mistPoints: THREE.Points;
  mistPositions: Float32Array;
  mistSpeeds: Float32Array;
  rainLines: THREE.LineSegments;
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
      const nearKavu = Math.abs(m - 650) < 24 && side === 1;
      const nearThattukada = m > 922;

      const minLat =
        nearShed || nearWorkshop || nearKavu || nearThattukada ? 14.5 : 5.3;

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
  rTrunks.frustumCulled = false;
  rCanopies.frustumCulled = false;
  rCups.frustumCulled = false;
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
  pTrunks.frustumCulled = false;
  pCrowns.frustumCulled = false;
  pNuts.frustumCulled = false;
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
  bushes.frustumCulled = false;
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
 * 0m Landmark: Stalled 3D Motorcycle with flickering amber headlight & wet road reflection.
 */
function buildBrokenMotorcycle(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  interactables: WorldInteractable[],
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] }
): {
  group: THREE.Group;
  headlightLight: THREE.PointLight;
  headlightBulb: THREE.Mesh;
  headlightCone: THREE.Mesh;
} {
  const group = new THREE.Group();
  const pt = roadToWorld(5.2, 2.05);
  const tan = getRoadTangent(5.2);
  group.position.set(pt.x, pt.y + 0.02, pt.z);
  group.rotation.y = Math.atan2(tan.x, tan.z) - 0.08;

  const tireMat = new THREE.MeshStandardMaterial({ color: 0x141517, roughness: 0.9, metalness: 0.05 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xc8ced6, roughness: 0.18, metalness: 0.9 });
  const tankMat = new THREE.MeshPhysicalMaterial({
    color: 0x7a161d,
    roughness: 0.22,
    metalness: 0.4,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1d1b19, roughness: 0.85, metalness: 0.05 });
  const engineMat = new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.45, metalness: 0.74 });
  const tailLightMat = new THREE.MeshBasicMaterial({ color: 0xff3b2f });

  const wheelGeo = new THREE.TorusGeometry(0.34, 0.09, 10, 18);
  const hubGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.14, 10);
  hubGeo.rotateX(Math.PI / 2);

  for (const zOff of [-0.72, 0.72]) {
    const wheel = new THREE.Mesh(wheelGeo, tireMat);
    wheel.position.set(0, 0.42, zOff);
    wheel.rotation.y = Math.PI / 2;
    const hub = new THREE.Mesh(hubGeo, chromeMat);
    hub.position.set(0, 0.42, zOff);
    hub.rotation.y = Math.PI / 2;
    group.add(wheel, hub);
  }

  const engineGeo = new THREE.BoxGeometry(0.34, 0.38, 0.56);
  const engine = new THREE.Mesh(engineGeo, engineMat);
  engine.position.set(0, 0.56, 0);
  group.add(engine);

  const tankGeo = new THREE.CapsuleGeometry(0.2, 0.42, 6, 12);
  tankGeo.rotateX(Math.PI / 2);
  const tank = new THREE.Mesh(tankGeo, tankMat);
  tank.position.set(0, 0.94, 0.22);
  group.add(tank);

  const seatGeo = new THREE.BoxGeometry(0.32, 0.14, 0.72);
  const seat = new THREE.Mesh(seatGeo, seatMat);
  seat.position.set(0, 0.85, -0.34);
  group.add(seat);

  const tailGeo = new THREE.BoxGeometry(0.14, 0.07, 0.06);
  const tailLight = new THREE.Mesh(tailGeo, tailLightMat);
  tailLight.position.set(0, 0.79, -0.82);
  group.add(tailLight);

  const forkGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.86, 8);
  for (const sx of [-0.11, 0.11]) {
    const fork = new THREE.Mesh(forkGeo, chromeMat);
    fork.position.set(sx, 0.78, 0.62);
    fork.rotation.x = -0.32;
    group.add(fork);
  }

  const handleGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.82, 8);
  handleGeo.rotateZ(Math.PI / 2);
  const handlebar = new THREE.Mesh(handleGeo, chromeMat);
  handlebar.position.set(0, 1.15, 0.48);
  group.add(handlebar);

  const exhaustGeo = new THREE.CylinderGeometry(0.045, 0.055, 1.05, 8);
  exhaustGeo.rotateX(Math.PI / 2);
  const exhaust = new THREE.Mesh(exhaustGeo, chromeMat);
  exhaust.position.set(0.22, 0.4, -0.32);
  group.add(exhaust);

  const hlHousingGeo = new THREE.CylinderGeometry(0.12, 0.09, 0.18, 12);
  hlHousingGeo.rotateX(Math.PI / 2);
  const hlHousing = new THREE.Mesh(hlHousingGeo, chromeMat);
  hlHousing.position.set(0, 1.02, 0.68);
  group.add(hlHousing);

  const hlBulbGeo = new THREE.CircleGeometry(0.11, 14);
  const hlBulbMat = new THREE.MeshBasicMaterial({ color: 0xffd27a });
  const headlightBulb = new THREE.Mesh(hlBulbGeo, hlBulbMat);
  headlightBulb.position.set(0, 1.02, 0.78);
  group.add(headlightBulb);

  const coneGeo = new THREE.ConeGeometry(1.25, 6.8, 24, 1, true);
  coneGeo.translate(0, -3.4, 0);
  coneGeo.rotateX(-Math.PI / 2);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xffc663,
    alphaMap: textures.beamGradient,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const headlightCone = new THREE.Mesh(coneGeo, coneMat);
  headlightCone.position.set(0, 1.0, 0.82);
  headlightCone.rotation.x = 0.08;
  group.add(headlightCone);

  const headlightLight = new THREE.PointLight(0xffb84d, 10.5, 24, 1.45);
  headlightLight.position.set(0, 1.15, 2.4);
  group.add(headlightLight);

  group.add(makeContactShadow(textures.contactShadow, 1.2));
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

  disposables.geometries.push(
    wheelGeo,
    hubGeo,
    engineGeo,
    tankGeo,
    seatGeo,
    tailGeo,
    forkGeo,
    handleGeo,
    exhaustGeo,
    hlHousingGeo,
    hlBulbGeo,
    coneGeo
  );
  disposables.materials.push(
    tireMat,
    chromeMat,
    tankMat,
    seatMat,
    engineMat,
    tailLightMat,
    hlBulbMat,
    coneMat
  );

  return { group, headlightLight, headlightBulb, headlightCone };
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
    sublabelMl: 'ടോർച്ച് ബാറ്ററി +70% ചാർജ്',
    position: batWorld.clone(),
    radius: 3.4,
    mesh: batMesh,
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
 * Enhanced Sumathi 3D Spectral Figure (layered flowing white saree, kasavu hem, draped veil, eerie pale glow).
 */
function buildSumathiEntity(
  scene: THREE.Scene,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] }
): { group: THREE.Group; rimLight: THREE.PointLight } {
  const group = new THREE.Group();

  const sareeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e0d8,
    emissive: 0x202d3a,
    emissiveIntensity: 0.5,
    roughness: 0.82,
  });
  const veilMat = new THREE.MeshStandardMaterial({
    color: 0xd8e2ec,
    emissive: 0x263848,
    emissiveIntensity: 0.42,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
    roughness: 0.78,
  });
  const kasavuMat = new THREE.MeshStandardMaterial({
    color: 0xa68948,
    roughness: 0.48,
    metalness: 0.45,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xb2bebe,
    emissive: 0x1a2830,
    emissiveIntensity: 0.38,
    roughness: 0.7,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x07080a,
    roughness: 0.96,
  });
  const eyeSocketMat = new THREE.MeshBasicMaterial({ color: 0x050507 });
  const eyeGlintMat = new THREE.MeshBasicMaterial({ color: 0xc2e8ff });

  // Flowing pleated white saree skirt
  const skirtGeo = new THREE.CylinderGeometry(0.18, 0.5, 1.3, 14, 1, false);
  const skirt = new THREE.Mesh(skirtGeo, sareeMat);
  skirt.position.y = 0.72;
  group.add(skirt);

  // Outer translucent floating spectral saree veil
  const veilGeo = new THREE.CylinderGeometry(0.24, 0.62, 1.48, 12, 1, true);
  const veil = new THREE.Mesh(veilGeo, veilMat);
  veil.position.y = 0.86;
  group.add(veil);

  // Faded Kasavu gold border near hem
  const hemGeo = new THREE.CylinderGeometry(0.47, 0.51, 0.11, 14);
  const hem = new THREE.Mesh(hemGeo, kasavuMat);
  hem.position.y = 0.14;
  group.add(hem);

  // Draped torso + diagonal saree pallu
  const torsoGeo = new THREE.CylinderGeometry(0.2, 0.16, 0.54, 10);
  const torso = new THREE.Mesh(torsoGeo, sareeMat);
  torso.position.y = 1.48;
  group.add(torso);

  const palluGeo = new THREE.BoxGeometry(0.18, 0.66, 0.28);
  const pallu = new THREE.Mesh(palluGeo, sareeMat);
  pallu.position.set(-0.14, 1.46, 0.04);
  pallu.rotation.z = 0.24;
  group.add(pallu);

  // Pale ghostly head & eerie hollow eyes with pinpoint pale reflection
  const headGeo = new THREE.SphereGeometry(0.155, 12, 12);
  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.set(0, 1.9, 0.02);
  group.add(head);

  const eyeGeo = new THREE.SphereGeometry(0.028, 6, 6);
  const pupilGeo = new THREE.SphereGeometry(0.009, 6, 6);
  for (const ex of [-0.052, 0.052]) {
    const eye = new THREE.Mesh(eyeGeo, eyeSocketMat);
    eye.position.set(ex, 1.92, 0.138);
    const glint = new THREE.Mesh(pupilGeo, eyeGlintMat);
    glint.position.set(ex, 1.922, 0.162);
    group.add(eye, glint);
  }

  // Long dark tangled hair curtain
  const hairBackGeo = new THREE.ConeGeometry(0.26, 0.92, 10);
  const hairBack = new THREE.Mesh(hairBackGeo, hairMat);
  hairBack.position.set(0, 1.7, -0.06);
  group.add(hairBack);

  const hairLockGeo = new THREE.BoxGeometry(0.065, 0.54, 0.08);
  for (const hx of [-0.125, 0.125]) {
    const lock = new THREE.Mesh(hairLockGeo, hairMat);
    lock.position.set(hx, 1.72, 0.09);
    group.add(lock);
  }

  // Outstretched pale ghostly arms reaching forward
  const armGeo = new THREE.CylinderGeometry(0.04, 0.03, 0.68, 8);
  armGeo.rotateX(Math.PI / 2 - 0.35);
  for (const ax of [-0.24, 0.24]) {
    const arm = new THREE.Mesh(armGeo, skinMat);
    arm.position.set(ax, 1.52, 0.28);
    group.add(arm);
  }

  const rimLight = new THREE.PointLight(0x90c2e0, 2.8, 12, 1.7);
  rimLight.position.set(0, 1.55, 0.45);
  group.add(rimLight);

  group.visible = false;
  scene.add(group);

  disposables.geometries.push(
    skirtGeo,
    veilGeo,
    hemGeo,
    torsoGeo,
    palluGeo,
    headGeo,
    eyeGeo,
    pupilGeo,
    hairBackGeo,
    hairLockGeo,
    armGeo
  );
  disposables.materials.push(
    sareeMat,
    veilMat,
    kasavuMat,
    skinMat,
    hairMat,
    eyeSocketMat,
    eyeGlintMat
  );

  return { group, rimLight };
}

/**
 * Illusion Trap ("വ്യാജ സഹായം") placed at ~575m off the foggy curve.
 */
function buildIllusionTrap(
  scene: THREE.Scene,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] }
): { group: THREE.Group; light: THREE.PointLight; pos: THREE.Vector3 } {
  const group = new THREE.Group();
  const pt = roadToWorld(575, -5.8);
  const pos = new THREE.Vector3(pt.x, pt.y, pt.z);
  group.position.copy(pos);

  const shadowMat = new THREE.MeshStandardMaterial({ color: 0x16191e, roughness: 0.9 });
  const bodyGeo = new THREE.CylinderGeometry(0.16, 0.28, 1.55, 8);
  const body = new THREE.Mesh(bodyGeo, shadowMat);
  body.position.y = 0.78;
  const headGeo = new THREE.SphereGeometry(0.15, 8, 8);
  const head = new THREE.Mesh(headGeo, shadowMat);
  head.position.y = 1.72;

  const lanternGeo = new THREE.OctahedronGeometry(0.14, 0);
  const lanternMat = new THREE.MeshBasicMaterial({ color: 0xffc15c });
  const lantern = new THREE.Mesh(lanternGeo, lanternMat);
  lantern.position.set(0.32, 1.25, 0.25);

  const light = new THREE.PointLight(0xffb14a, 6.5, 16, 1.5);
  light.position.set(0.32, 1.3, 0.3);

  group.add(body, head, lantern, light);
  group.visible = false;
  scene.add(group);

  disposables.geometries.push(bodyGeo, headGeo, lanternGeo);
  disposables.materials.push(shadowMat, lanternMat);

  return { group, light, pos };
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
 * Pre-allocated falling midnight Kerala drizzle/rain streaks wrapping smoothly around the camera.
 */
function buildRainStreaks(
  scene: THREE.Scene,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] }
): {
  lines: THREE.LineSegments;
  positions: Float32Array;
  velocities: Float32Array;
} {
  const dropCount = 240;
  const positions = new Float32Array(dropCount * 6); // 2 vertices per rain streak
  const velocities = new Float32Array(dropCount);

  for (let i = 0; i < dropCount; i++) {
    const x = (Math.random() - 0.5) * 32;
    const y = Math.random() * 14;
    const z = (Math.random() - 0.5) * 32;
    const len = 0.36 + Math.random() * 0.28;
    const i6 = i * 6;
    positions[i6] = x;
    positions[i6 + 1] = y;
    positions[i6 + 2] = z;
    positions[i6 + 3] = x + 0.04;
    positions[i6 + 4] = y + len;
    positions[i6 + 5] = z + 0.03;
    velocities[i] = 12.5 + Math.random() * 5.5;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const mat = new THREE.LineBasicMaterial({
    color: 0xaac4de,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });

  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  scene.add(lines);

  disposables.geometries.push(geo);
  disposables.materials.push(mat);

  return { lines, positions, velocities };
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
  const sumathi = buildSumathiEntity(scene, disposables);
  const illusion = buildIllusionTrap(scene, disposables);
  const moonMesh = buildNightMoon(scene, textures, disposables);
  const mist = buildMistParticles(scene, textures, disposables);
  const rain = buildRainStreaks(scene, disposables);

  return {
    interactables,
    streetlights: lights.poles,
    pooledStreetLights: lights.pooledLights,
    bikeGroup: bike.group,
    bikeHeadlightLight: bike.headlightLight,
    bikeHeadlightBulb: bike.headlightBulb,
    bikeHeadlightCone: bike.headlightCone,
    stoneLampFlameGroup: kavu.flameGroup,
    stoneLampLight: kavu.lampLight,
    thattukadaLight,
    sumathiGroup: sumathi.group,
    sumathiRimLight: sumathi.rimLight,
    illusionGroup: illusion.group,
    illusionLight: illusion.light,
    illusionPos: illusion.pos,
    moonMesh,
    mistPoints: mist.points,
    mistPositions: mist.positions,
    mistSpeeds: mist.speeds,
    rainLines: rain.lines,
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
