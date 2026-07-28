import type { Orientation, Vec2 } from './types';

export const EPS = 1e-9;

export const v2 = (x: number, z: number): Vec2 => ({ x, z });

export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, z: a.z + b.z });
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, z: a.z - b.z });
export const scale = (a: Vec2, k: number): Vec2 => ({ x: a.x * k, z: a.z * k });
export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.z * b.z;
/** 2D cross product (z-component of the 3D cross of the lifted vectors). */
export const cross = (a: Vec2, b: Vec2): number => a.x * b.z - a.z * b.x;
export const length = (a: Vec2): number => Math.hypot(a.x, a.z);
export const distance = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);
export const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => ({
  x: a.x + (b.x - a.x) * t,
  z: a.z + (b.z - a.z) * t,
});

export function normalize(a: Vec2): Vec2 {
  const l = length(a);
  return l < EPS ? { x: 0, z: 0 } : { x: a.x / l, z: a.z / l };
}

/**
 * Shoelace area. Positive when the ring is clockwise as seen from above
 * (looking down -y) in the x/z plane.
 */
export function signedArea(ring: Vec2[]): number {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    sum += a.x * b.z - b.x * a.z;
  }
  return sum / 2;
}

export const area = (ring: Vec2[]): number => Math.abs(signedArea(ring));

export function perimeter(ring: Vec2[]): number {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) sum += distance(ring[i], ring[(i + 1) % ring.length]);
  return sum;
}

export function centroid(ring: Vec2[]): Vec2 {
  const a = signedArea(ring);
  if (Math.abs(a) < EPS) {
    // Degenerate ring — fall back to the vertex average.
    const sum = ring.reduce((acc, p) => add(acc, p), v2(0, 0));
    return scale(sum, 1 / Math.max(1, ring.length));
  }
  let cx = 0;
  let cz = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i];
    const q = ring[(i + 1) % ring.length];
    const w = p.x * q.z - q.x * p.z;
    cx += (p.x + q.x) * w;
    cz += (p.z + q.z) * w;
  }
  return v2(cx / (6 * a), cz / (6 * a));
}

/** Returns the ring wound counter-clockwise when viewed from above. */
export function ensureCCW(ring: Vec2[]): Vec2[] {
  return signedArea(ring) > 0 ? [...ring].reverse() : [...ring];
}

export function pointInPolygon(p: Vec2, ring: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    const straddles = a.z > p.z !== b.z > p.z;
    if (straddles && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

/**
 * Outward unit normal of the edge a→b, resolved by probing just outside the
 * midpoint. Works for any winding order and for concave rings.
 */
export function outwardNormal(a: Vec2, b: Vec2, ring: Vec2[]): Vec2 {
  const d = normalize(sub(b, a));
  if (length(d) < EPS) return v2(0, 0);
  let n = v2(-d.z, d.x);
  const mid = lerp(a, b, 0.5);
  const probeDistance = Math.max(1e-4, perimeter(ring) * 1e-5);
  if (pointInPolygon(add(mid, scale(n, probeDistance)), ring)) n = scale(n, -1);
  return n;
}

/** Interior angle at ring[i], in degrees (0–360). Reflex vertices exceed 180. */
export function interiorAngle(ring: Vec2[], i: number): number {
  const n = ring.length;
  const prev = ring[(i - 1 + n) % n];
  const cur = ring[i];
  const next = ring[(i + 1) % n];
  const a = normalize(sub(prev, cur));
  const b = normalize(sub(next, cur));
  if (length(a) < EPS || length(b) < EPS) return 180;
  let ang = (Math.atan2(cross(a, b), dot(a, b)) * 180) / Math.PI;
  if (ang < 0) ang += 360;
  // atan2 gives the angle swept from a to b; flip it for clockwise rings so the
  // result is always measured inside the polygon.
  return signedArea(ring) > 0 ? 360 - ang : ang;
}

/** True when the corner at ring[i] is convex (an external building corner). */
export function isConvex(ring: Vec2[], i: number): boolean {
  return interiorAngle(ring, i) < 180;
}

function segmentsProperlyIntersect(p1: Vec2, p2: Vec2, p3: Vec2, p4: Vec2): boolean {
  const d1 = cross(sub(p2, p1), sub(p3, p1));
  const d2 = cross(sub(p2, p1), sub(p4, p1));
  const d3 = cross(sub(p4, p3), sub(p1, p3));
  const d4 = cross(sub(p4, p3), sub(p2, p3));
  const straddlesA = (d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS);
  const straddlesB = (d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS);
  return straddlesA && straddlesB;
}

/** Detects edges that cross one another — the ring is then not a valid footprint. */
export function selfIntersections(ring: Vec2[]): [number, number][] {
  const hits: [number, number][] = [];
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const adjacent = j === i + 1 || (i === 0 && j === n - 1);
      if (adjacent) continue;
      if (segmentsProperlyIntersect(ring[i], ring[(i + 1) % n], ring[j], ring[(j + 1) % n])) {
        hits.push([i, j]);
      }
    }
  }
  return hits;
}

/** Degrees clockwise from north (-z) for a plan direction. */
export function azimuthOf(n: Vec2): number {
  const deg = (Math.atan2(n.x, -n.z) * 180) / Math.PI;
  return (deg + 360) % 360;
}

const COMPASS: Orientation[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export function orientationOf(azimuth: number): Orientation {
  const idx = Math.round((((azimuth % 360) + 360) % 360) / 45) % 8;
  return COMPASS[idx];
}

/** Inverse of azimuthOf: recovers the plan direction from a compass bearing. */
export function normalFromAzimuth(azimuth: number): Vec2 {
  const rad = (azimuth * Math.PI) / 180;
  return { x: Math.sin(rad), z: -Math.cos(rad) };
}

export interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export function bounds(points: Vec2[]): Bounds {
  if (points.length === 0) return { minX: -1, maxX: 1, minZ: -1, maxZ: 1 };
  return points.reduce<Bounds>(
    (acc, p) => ({
      minX: Math.min(acc.minX, p.x),
      maxX: Math.max(acc.maxX, p.x),
      minZ: Math.min(acc.minZ, p.z),
      maxZ: Math.max(acc.maxZ, p.z),
    }),
    { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity },
  );
}

export function snap(value: number, step: number): number {
  return step > 0 ? Math.round(value / step) * step : value;
}

/** Closest point on segment a→b to p, plus the parametric position along it. */
export function closestPointOnSegment(p: Vec2, a: Vec2, b: Vec2): { point: Vec2; t: number } {
  const ab = sub(b, a);
  const len2 = dot(ab, ab);
  if (len2 < EPS) return { point: a, t: 0 };
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / len2));
  return { point: add(a, scale(ab, t)), t };
}
