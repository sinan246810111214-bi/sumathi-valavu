import type { LandmarkInfo } from './types';

export const TOTAL_ROAD_METERS = 950;
export const WORLD_UNITS_PER_METER = 0.52;
export const ROAD_HALF_WIDTH = 3.6;
export const CORRIDOR_MAX_OFFSET = 13.5;

export const LANDMARKS: LandmarkInfo[] = [
  {
    meter: 0,
    nameMl: 'സ്റ്റാർട്ട് പോയിന്റ് — കേടായ ബൈക്ക്',
    subtitleMl: 'അർദ്ധരാത്രി · സുമതി വളവ് പ്രവേശനം',
  },
  {
    meter: 200,
    nameMl: 'പഴയ വെയിറ്റിംഗ് ഷെഡ്',
    subtitleMl: 'വിജനമായ ബസ് സ്റ്റോപ്പ്',
  },
  {
    meter: 450,
    nameMl: 'റബ്ബർ തോട്ടവും വർക്ക്ഷോപ്പും',
    subtitleMl: 'ഇരുണ്ട പഴയ ഷെഡ്',
  },
  {
    meter: 650,
    nameMl: 'പഴയ കാവ് — കൊടുംവളവ്',
    subtitleMl: 'ആൽമരവും കൽവിളക്കും · കനത്ത അപകടം',
  },
  {
    meter: 950,
    nameMl: 'തട്ടുകട — മെയിൻ റോഡ്',
    subtitleMl: 'സുരക്ഷിത താവളം',
  },
];

export interface Vec2 {
  x: number;
  z: number;
}

/**
 * Pure parametric centerline of the winding Sumathi Valavu forest road.
 * Z goes negative as meter increases (forward direction at spawn is -Z).
 * X curves organically with a dramatic sharp hairpin bend around 650m ("കൊടുംവളവ്").
 */
export function getRoadCenter(meter: number): Vec2 {
  const m = Math.max(-40, Math.min(TOTAL_ROAD_METERS + 60, meter));
  const z = -m * WORLD_UNITS_PER_METER;

  // Gentle winding curves early + sharp dramatic S-bend at 650m (Sumathi Valavu)
  const gentleWave =
    Math.sin(m * 0.0085) * 14 +
    Math.sin(m * 0.021 + 0.6) * 5.5;

  // Sharp iconic bend peaking near 650m
  const kavuDelta = (m - 650) / 88;
  const sharpBend = 28 * Math.exp(-(kavuDelta * kavuDelta));

  // Secondary dip before Thattukada
  const exitDelta = (m - 820) / 75;
  const exitCurve = -12 * Math.exp(-(exitDelta * exitDelta));

  const x = gentleWave + sharpBend + exitCurve;
  return { x, z };
}

/**
 * Subtle natural elevation undulations along the Kerala hilly forest road.
 */
export function getRoadElevation(meter: number): number {
  const m = Math.max(-40, Math.min(TOTAL_ROAD_METERS + 60, meter));
  return (
    Math.sin(m * 0.011) * 1.1 +
    Math.cos(m * 0.027) * 0.45 +
    Math.max(0, (m - 520) * 0.004)
  );
}

export function getRoadTangent(meter: number): Vec2 {
  const eps = 0.5;
  const a = getRoadCenter(meter - eps);
  const b = getRoadCenter(meter + eps);
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  return { x: dx / len, z: dz / len };
}

/**
 * Right-hand normal vector perpendicular to forward road direction.
 */
export function getRoadRight(meter: number): Vec2 {
  const t = getRoadTangent(meter);
  // In Three.js XZ plane, forward is (tx, tz), up is (0, 1, 0).
  // right = forward x up = (-tz, tx)
  return { x: -t.z, z: t.x };
}

/**
 * Convert (meter along road, lateral offset from centerline) into world (x, y, z).
 * Positive lateral = right side of the road when facing forward toward 950m.
 */
export function roadToWorld(
  meter: number,
  lateralOffset = 0
): { x: number; y: number; z: number } {
  const c = getRoadCenter(meter);
  const r = getRoadRight(meter);
  const x = c.x + r.x * lateralOffset;
  const z = c.z + r.z * lateralOffset;
  const y = getGroundHeight(x, z, meter, lateralOffset);
  return { x, y, z };
}

/**
 * Ground elevation at any world position near the road.
 * Flat across the tar road width, rising gently on the outer forested embankments.
 */
export function getGroundHeight(
  x: number,
  z: number,
  hintMeter?: number,
  hintLateral?: number
): number {
  let meter: number;
  let lateral: number;

  if (hintMeter !== undefined && hintLateral !== undefined) {
    meter = hintMeter;
    lateral = hintLateral;
  } else {
    const proj = projectWorldToRoad(x, z);
    meter = proj.meter;
    lateral = proj.lateral;
  }

  const base = getRoadElevation(meter);
  const absLat = Math.abs(lateral);
  if (absLat <= ROAD_HALF_WIDTH + 0.8) {
    return base;
  }

  const bank = absLat - (ROAD_HALF_WIDTH + 0.8);
  const hillNoise =
    Math.sin(x * 0.13 + z * 0.09) * 0.4 + Math.cos(x * 0.07 - z * 0.11) * 0.35;
  return base + Math.min(4.2, bank * 0.16) + hillNoise * Math.min(1, bank * 0.2);
}

/**
 * Projects a world (x, z) point onto the closest road meter & signed lateral offset.
 */
export function projectWorldToRoad(
  x: number,
  z: number
): { meter: number; lateral: number; center: Vec2 } {
  // Initial estimate from z coordinate
  const approxMeter = Math.max(
    -25,
    Math.min(TOTAL_ROAD_METERS + 35, -z / WORLD_UNITS_PER_METER)
  );

  // Local refinement across +-24m window
  let bestMeter = approxMeter;
  let bestDistSq = Infinity;
  const minM = Math.max(-25, approxMeter - 24);
  const maxM = Math.min(TOTAL_ROAD_METERS + 35, approxMeter + 24);

  for (let m = minM; m <= maxM; m += 1.5) {
    const c = getRoadCenter(m);
    const dx = x - c.x;
    const dz = z - c.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestMeter = m;
    }
  }

  // Fine pass (+-1.5m at 0.2m steps)
  const fineMin = bestMeter - 1.5;
  const fineMax = bestMeter + 1.5;
  for (let m = fineMin; m <= fineMax; m += 0.2) {
    const c = getRoadCenter(m);
    const dx = x - c.x;
    const dz = z - c.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestMeter = m;
    }
  }

  const center = getRoadCenter(bestMeter);
  const right = getRoadRight(bestMeter);
  const lateral = (x - center.x) * right.x + (z - center.z) * right.z;

  return { meter: bestMeter, lateral, center };
}

/**
 * Clamps a player position within the natural forested road corridor so they
 * cannot walk infinitely into empty void outside the dense rubber plantation.
 */
export function clampToPlayableCorridor(
  x: number,
  z: number
): { x: number; z: number; meter: number; lateral: number; clamped: boolean } {
  const proj = projectWorldToRoad(x, z);
  const clampedMeter = Math.max(-10, Math.min(TOTAL_ROAD_METERS + 12, proj.meter));
  const maxLat = getCorridorHalfWidth(clampedMeter);
  const clampedLat = Math.max(-maxLat, Math.min(maxLat, proj.lateral));

  const clamped =
    Math.abs(clampedMeter - proj.meter) > 0.001 ||
    Math.abs(clampedLat - proj.lateral) > 0.001;

  if (!clamped) {
    return { x, z, meter: proj.meter, lateral: proj.lateral, clamped: false };
  }

  const c = getRoadCenter(clampedMeter);
  const r = getRoadRight(clampedMeter);
  return {
    x: c.x + r.x * clampedLat,
    z: c.z + r.z * clampedLat,
    meter: clampedMeter,
    lateral: clampedLat,
    clamped: true,
  };
}

/**
 * Wider navigable pockets at landmark clearings (Waiting Shed, Workshop, Kavu, Thattukada).
 */
export function getCorridorHalfWidth(meter: number): number {
  if (Math.abs(meter - 200) < 18) return 11.5;
  if (Math.abs(meter - 450) < 22) return 13.5;
  if (Math.abs(meter - 650) < 24) return 14.0;
  if (meter > 925) return 12.5;
  return 8.5;
}

export function getLandmarkForMeter(meter: number): LandmarkInfo {
  if (meter < 65) return LANDMARKS[0];
  if (meter >= 155 && meter <= 255) return LANDMARKS[1];
  if (meter >= 395 && meter <= 505) return LANDMARKS[2];
  if (meter >= 590 && meter <= 725) return LANDMARKS[3];
  if (meter >= 895) return LANDMARKS[4];

  if (meter < 200) {
    return {
      meter,
      nameMl: 'ഇരുണ്ട കാട്ടുറോഡ്',
      subtitleMl: 'വെയിറ്റിംഗ് ഷെഡിലേക്കുള്ള വഴി',
    };
  }
  if (meter < 450) {
    return {
      meter,
      nameMl: 'റബ്ബർ തോട്ടം റോഡ്',
      subtitleMl: 'വിജനമായ വളവുകൾ',
    };
  }
  if (meter < 650) {
    return {
      meter,
      nameMl: 'സുമതി വളവ് സമീപം',
      subtitleMl: 'കോടമഞ്ഞ് കനക്കുന്നു',
    };
  }
  return {
    meter,
    nameMl: 'മെയിൻ റോഡിലേക്കുള്ള ഇറക്കം',
    subtitleMl: 'തട്ടുകടയുടെ വെളിച്ചം ദൂരെ',
  };
}
