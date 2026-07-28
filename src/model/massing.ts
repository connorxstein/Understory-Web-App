import {
  EPS,
  area as ringArea,
  azimuthOf,
  distance,
  outwardNormal,
  orientationOf,
  perimeter as ringPerimeter,
  selfIntersections,
} from './geometry';
import { edgeLabel, slabName } from './labels';
import { openingAreaOf, resolveOpenings } from './openings';
import { inToFt } from './units';
import type { BuildingModel, Massing, SlabFace, Vec2, WallFace } from './types';

export { edgeLabel, slabName, vertexLabel } from './labels';

/** Cumulative elevation of each horizontal plane, bottom-up. */
export function levelElevations(model: BuildingModel): number[] {
  const out = [0];
  for (const level of model.levels) out.push(out[out.length - 1] + level.height);
  return out;
}

/**
 * Explodes the massing volume into classified faces: every vertical face is a
 * solid wall carrying its openings, every horizontal face is a slab carrying the
 * user's floor/roof designation.
 */
export function buildMassing(model: BuildingModel): Massing {
  const ring: Vec2[] = model.footprint.map((p) => ({ x: p.x, z: p.z }));
  const elevations = levelElevations(model);
  const totalHeight = elevations[elevations.length - 1];
  const thickness = inToFt(model.thickness);
  const issues: string[] = [];

  if (ring.length < 3) issues.push('A footprint needs at least three control points.');
  for (let i = 0; i < ring.length; i++) {
    const len = distance(ring[i], ring[(i + 1) % ring.length]);
    if (len < 0.5) {
      issues.push(`Wall ${edgeLabel(i)} is shorter than 6" — merge or move the control points.`);
    } else if (len < thickness * 2) {
      issues.push(`Wall ${edgeLabel(i)} is too short to turn a ${model.thickness}" corner.`);
    }
  }
  if (selfIntersections(ring).length > 0) {
    issues.push('The footprint crosses itself. Panel and detail quantities will be unreliable.');
  }

  const walls: WallFace[] = [];
  if (ring.length >= 3) {
    model.levels.forEach((level, levelIndex) => {
      const base = elevations[levelIndex];
      const top = elevations[levelIndex + 1];
      ring.forEach((start, edgeIndex) => {
        const end = ring[(edgeIndex + 1) % ring.length];
        const len = distance(start, end);
        if (len < EPS) return;
        const normal = outwardNormal(start, end, ring);
        const azimuth = azimuthOf(normal);
        const openings = resolveOpenings(model, edgeIndex, levelIndex, len, level.height, base);
        const area = len * (top - base);
        const openingArea = openingAreaOf(openings);
        for (const opening of openings) issues.push(...opening.issues);
        walls.push({
          id: `W-L${levelIndex + 1}-${edgeLabel(edgeIndex)}`,
          kind: 'wall',
          levelIndex,
          levelName: level.name,
          edgeIndex,
          start,
          end,
          base,
          top,
          length: len,
          height: top - base,
          area,
          openingArea,
          netArea: area - openingArea,
          thickness,
          openings,
          normal,
          azimuth,
          orientation: orientationOf(azimuth),
        });
      });
    });
  }

  const footprintArea = ring.length >= 3 ? ringArea(ring) : 0;
  const perimeter = ring.length >= 3 ? ringPerimeter(ring) : 0;

  const slabs: SlabFace[] = model.slabs.map((slab) => ({
    id: `S-${slab.index}`,
    kind: 'slab' as const,
    slabIndex: slab.index,
    type: slab.type,
    name: slabName(slab.index, model.levels.length),
    elevation: elevations[Math.min(slab.index, elevations.length - 1)] ?? 0,
    outline: ring,
    area: footprintArea,
    perimeter,
    atGrade: slab.index === 0,
  }));

  const wallArea = walls.reduce((sum, w) => sum + w.area, 0);
  const openingArea = walls.reduce((sum, w) => sum + w.openingArea, 0);

  return {
    walls,
    slabs,
    elevations,
    totalHeight,
    footprintArea,
    perimeter,
    grossFloorArea: footprintArea * model.levels.length,
    wallArea,
    openingArea,
    netWallArea: wallArea - openingArea,
    issues: [...new Set(issues)],
  };
}
