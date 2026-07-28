import { interiorAngle, isConvex } from './geometry';
import { edgeLabel, vertexLabel } from './labels';
import { feetInches } from './units';
import type {
  BuildingModel,
  EnvelopePanel,
  Junction,
  Massing,
  PanelSchedule,
  Vec2,
} from './types';

/**
 * Walks the massing and enumerates every place two envelope surfaces meet.
 * These junctions are what the detail catalogue is keyed on. Panel-to-panel
 * joints only exist once the walls have been panelised.
 */
export function buildJunctions(
  model: BuildingModel,
  massing: Massing,
  schedule: PanelSchedule,
): Junction[] {
  const junctions: Junction[] = [];
  const ring: Vec2[] = model.footprint.map((p) => ({ x: p.x, z: p.z }));
  const levelCount = model.levels.length;
  const { totalHeight, perimeter, elevations } = massing;

  /* Vertical corners — one per footprint vertex, running the full height. */
  if (ring.length >= 3 && totalHeight > 0) {
    ring.forEach((_, i) => {
      const angle = interiorAngle(ring, i);
      // A straight-through vertex is not a corner condition.
      if (Math.abs(angle - 180) < 1) return;
      const convex = isConvex(ring, i);
      junctions.push({
        id: `J-corner-${i}`,
        type: convex ? 'wall-wall-corner-outside' : 'wall-wall-corner-inside',
        location: `${vertexLabel(i)} · ${edgeLabel((i - 1 + ring.length) % ring.length)}/${edgeLabel(i)} · ${angle.toFixed(0)}°`,
        quantity: totalHeight,
        unit: 'ft',
        angle,
      });
    });
  }

  /* Openings: head, jambs, and a sill or threshold depending on the type. */
  for (const wall of massing.walls) {
    for (const opening of wall.openings) {
      const size = `${feetInches(opening.width)} × ${feetInches(opening.height)}`;
      const where = `${wall.id} · ${opening.type} ${size}`;
      junctions.push({
        id: `J-head-${opening.id}`,
        type: 'opening-head',
        location: where,
        quantity: opening.width,
        unit: 'ft',
        elevation: opening.headElevation,
      });
      junctions.push({
        id: `J-jamb-${opening.id}`,
        type: 'opening-jamb',
        location: `${where} · 2 jambs`,
        quantity: opening.height * 2,
        unit: 'ft',
        elevation: opening.sillElevation,
      });
      junctions.push({
        id: `J-sill-${opening.id}`,
        type: opening.type === 'door' ? 'door-threshold' : 'window-sill',
        location: where,
        quantity: opening.width,
        unit: 'ft',
        elevation: opening.sillElevation,
      });
    }
  }

  /* Panel-to-panel joints, read straight off the panel layout. */
  if (schedule.panelized) {
    const rows = new Map<string, EnvelopePanel[]>();
    for (const panel of schedule.panels) {
      const key = `${panel.wallId}|${panel.row}`;
      const bucket = rows.get(key);
      if (bucket) bucket.push(panel);
      else rows.set(key, [panel]);
    }

    for (const [key, panels] of rows) {
      const [wallId] = key.split('|');
      const joints = panels.length - 1;
      if (joints <= 0) continue;
      const height = panels[0].height;
      junctions.push({
        id: `J-vjoint-${key}`,
        type: 'wall-wall-vertical-joint',
        location: `${wallId} · row ${panels[0].row} · ${joints} joint${joints === 1 ? '' : 's'}`,
        quantity: joints * height,
        unit: 'ft',
        elevation: panels[0].base,
      });
    }

    for (const wall of massing.walls) {
      const wallPanels = schedule.panels.filter((p) => p.wallId === wall.id);
      const rowCount = new Set(wallPanels.map((p) => p.row)).size;
      if (rowCount <= 1) continue;
      junctions.push({
        id: `J-hjoint-${wall.id}`,
        type: 'wall-wall-horizontal-joint',
        location: `${wall.id} · ${rowCount - 1} stack joint${rowCount - 1 === 1 ? '' : 's'}`,
        quantity: (rowCount - 1) * wall.length,
        unit: 'ft',
        elevation: wall.base,
      });
    }
  }

  /* Horizontal slab junctions. */
  for (const slab of massing.slabs) {
    if (perimeter <= 0) continue;
    const isTop = slab.slabIndex === levelCount;
    const elevation = elevations[Math.min(slab.slabIndex, elevations.length - 1)] ?? 0;

    if (slab.slabIndex === 0) {
      junctions.push({
        id: `J-base-${slab.slabIndex}`,
        type: 'wall-floor-base-at-grade',
        location: `${slab.name} · perimeter at ±0'-0"`,
        quantity: perimeter,
        unit: 'ft',
        elevation: 0,
      });
      continue;
    }

    if (slab.type === 'roof') {
      const parapet = model.panel.roofEdge === 'parapet';
      junctions.push({
        id: `J-roof-${slab.slabIndex}`,
        type: parapet ? 'wall-roof-parapet' : 'wall-roof-eave',
        location: `${slab.name}${isTop ? '' : ' (terrace)'} · perimeter at ${feetInches(elevation)}`,
        quantity: perimeter,
        unit: 'ft',
        elevation,
      });
      if (parapet && ring.length >= 3) {
        const corners = ring.filter((_, i) => Math.abs(interiorAngle(ring, i) - 180) >= 1).length;
        if (corners > 0) {
          junctions.push({
            id: `J-roofcorner-${slab.slabIndex}`,
            type: 'roof-parapet-corner',
            location: `${slab.name} · ${corners} parapet corner${corners === 1 ? '' : 's'}`,
            quantity: corners,
            unit: 'ea',
            elevation,
          });
        }
      }
      continue;
    }

    junctions.push({
      id: `J-floor-${slab.slabIndex}`,
      type: 'wall-floor-intermediate',
      location: `${slab.name} · perimeter at ${feetInches(elevation)}`,
      quantity: perimeter,
      unit: 'ft',
      elevation,
    });
  }

  return junctions;
}
