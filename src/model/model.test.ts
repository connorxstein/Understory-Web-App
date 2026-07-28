import { describe, expect, it } from 'vitest';
import { computeDerived } from '../derived';
import { DEFAULT_PANEL_CONFIG, makeLevels, makeSlabs, presetModel } from '../store';
import {
  area,
  azimuthOf,
  interiorAngle,
  isConvex,
  orientationOf,
  outwardNormal,
  perimeter,
  pointInPolygon,
  selfIntersections,
  signedArea,
} from './geometry';
import { buildMassing } from './massing';
import { buildPanelSchedule, divideRun } from './panels';
import type { BuildingModel, Vec2 } from './types';

const RECT: Vec2[] = [
  { x: 0, z: 0 },
  { x: 10, z: 0 },
  { x: 10, z: 6 },
  { x: 0, z: 6 },
];

/** Notch removed from the +x / -z quadrant, so V3 is the reentrant corner. */
const L_SHAPE: Vec2[] = [
  { x: -14, z: -8 },
  { x: 4, z: -8 },
  { x: 4, z: 0 },
  { x: 14, z: 0 },
  { x: 14, z: 10 },
  { x: -14, z: 10 },
];

const modelOf = (footprint: Vec2[], levelCount = 3): BuildingModel => ({
  footprint: footprint.map((p, i) => ({ ...p, id: `p${i}` })),
  levels: makeLevels(levelCount),
  slabs: makeSlabs(levelCount),
  panel: { ...DEFAULT_PANEL_CONFIG },
});

describe('polygon geometry', () => {
  it('measures area and perimeter', () => {
    expect(area(RECT)).toBeCloseTo(60);
    expect(perimeter(RECT)).toBeCloseTo(32);
    expect(area(L_SHAPE)).toBeCloseTo(424);
  });

  it('reports winding through the sign of the area', () => {
    expect(signedArea(RECT)).toBeGreaterThan(0);
    expect(signedArea([...RECT].reverse())).toBeLessThan(0);
  });

  it('classifies convex and reentrant corners regardless of winding', () => {
    expect(interiorAngle(L_SHAPE, 2)).toBeCloseTo(270, 3);
    expect(isConvex(L_SHAPE, 2)).toBe(false);
    expect(L_SHAPE.filter((_, i) => isConvex(L_SHAPE, i))).toHaveLength(5);

    const reversed = [...L_SHAPE].reverse();
    expect(reversed.filter((_, i) => isConvex(reversed, i))).toHaveLength(5);
    for (let i = 0; i < RECT.length; i++) expect(interiorAngle(RECT, i)).toBeCloseTo(90, 3);
  });

  it('points edge normals away from the interior, including at the notch', () => {
    for (const ring of [L_SHAPE, [...L_SHAPE].reverse()]) {
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        const n = outwardNormal(a, b, ring);
        const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
        expect(pointInPolygon({ x: mid.x + n.x * 0.01, z: mid.z + n.z * 0.01 }, ring)).toBe(false);
        expect(pointInPolygon({ x: mid.x - n.x * 0.01, z: mid.z - n.z * 0.01 }, ring)).toBe(true);
      }
    }
  });

  it('maps normals to compass bearings with north at -z', () => {
    expect(azimuthOf({ x: 0, z: -1 })).toBeCloseTo(0);
    expect(azimuthOf({ x: 1, z: 0 })).toBeCloseTo(90);
    expect(azimuthOf({ x: 0, z: 1 })).toBeCloseTo(180);
    expect(azimuthOf({ x: -1, z: 0 })).toBeCloseTo(270);
    expect(orientationOf(0)).toBe('N');
    expect(orientationOf(135)).toBe('SE');
    expect(orientationOf(359)).toBe('N');
  });

  it('detects a bow-tie footprint', () => {
    expect(selfIntersections(RECT)).toHaveLength(0);
    const bowTie: Vec2[] = [
      { x: 0, z: 0 },
      { x: 10, z: 0 },
      { x: 0, z: 6 },
      { x: 10, z: 6 },
    ];
    expect(selfIntersections(bowTie).length).toBeGreaterThan(0);
  });
});

describe('massing', () => {
  it('produces one wall per edge per level and classifies slabs', () => {
    const massing = buildMassing(modelOf(L_SHAPE, 4));
    expect(massing.walls).toHaveLength(L_SHAPE.length * 4);
    expect(massing.slabs).toHaveLength(5);
    expect(massing.slabs.filter((s) => s.type === 'roof')).toHaveLength(1);
    expect(massing.slabs.at(-1)?.type).toBe('roof');
    expect(massing.totalHeight).toBeCloseTo(4 * 3.6);
    expect(massing.wallArea).toBeCloseTo(perimeter(L_SHAPE) * 4 * 3.6);
    expect(massing.grossFloorArea).toBeCloseTo(424 * 4);
    expect(massing.issues).toHaveLength(0);
  });

  it('flags a footprint that crosses itself', () => {
    const massing = buildMassing(
      modelOf([
        { x: 0, z: 0 },
        { x: 10, z: 0 },
        { x: 0, z: 6 },
        { x: 10, z: 6 },
      ]),
    );
    expect(massing.issues.join(' ')).toMatch(/crosses itself/);
  });
});

describe('panelisation', () => {
  it('divides a run into equal panels or max-plus-remainder', () => {
    expect(divideRun(10, 3, 'equal')).toEqual([2.5, 2.5, 2.5, 2.5]);
    expect(divideRun(2, 3, 'equal')).toEqual([2]);
    const mixed = divideRun(10, 3, 'max-then-remainder');
    expect(mixed).toHaveLength(4);
    expect(mixed.slice(0, 3)).toEqual([3, 3, 3]);
    expect(mixed[3]).toBeCloseTo(1);
    expect(divideRun(9, 3, 'max-then-remainder')).toEqual([3, 3, 3]);
  });

  it('never exceeds the maximum panel size and tiles the wall exactly', () => {
    const model = modelOf(L_SHAPE, 3);
    const massing = buildMassing(model);
    const schedule = buildPanelSchedule(massing, model.panel);

    expect(schedule.totals.area).toBeCloseTo(massing.wallArea, 6);
    for (const panel of schedule.panels) {
      expect(panel.width).toBeLessThanOrEqual(model.panel.maxWidth + 1e-9);
      expect(panel.height).toBeLessThanOrEqual(model.panel.maxHeight + 1e-9);
      expect(panel.visionArea + panel.spandrelArea).toBeCloseTo(panel.area, 9);
    }
  });

  it('groups identical panels under one type mark', () => {
    const model = modelOf(RECT, 2);
    const schedule = buildPanelSchedule(buildMassing(model), model.panel);
    const marks = new Set(schedule.types.map((t) => t.mark));
    expect(marks.size).toBe(schedule.types.length);
    expect(schedule.types.reduce((sum, t) => sum + t.count, 0)).toBe(schedule.totals.count);
    for (const panel of schedule.panels) expect(panel.mark).not.toBe('');
  });

  it('places vision glazing inside the configured band', () => {
    const model = modelOf(RECT, 2);
    model.panel = { ...model.panel, sillHeight: 1, headHeight: 2.5, maxHeight: 3.6 };
    const schedule = buildPanelSchedule(buildMassing(model), model.panel);
    const ground = schedule.panels.filter((p) => p.levelIndex === 0);
    for (const panel of ground) {
      expect(panel.visionTop - panel.visionBase).toBeCloseTo(1.5, 6);
      expect(panel.visionArea).toBeCloseTo(panel.width * 1.5, 6);
      expect(panel.fn).toBe('mixed');
    }
  });
});

describe('junctions and details', () => {
  it('schedules a corner detail for every footprint vertex', () => {
    const { junctions, details, massing } = computeDerived(modelOf(L_SHAPE, 3));
    const outside = junctions.filter((j) => j.type === 'wall-wall-corner-outside');
    const inside = junctions.filter((j) => j.type === 'wall-wall-corner-inside');
    expect(outside).toHaveLength(5);
    expect(inside).toHaveLength(1);
    expect(outside[0].quantity).toBeCloseTo(massing.totalHeight);

    const codes = details.map((d) => d.code);
    expect(codes).toContain('A-101');
    expect(codes).toContain('A-102');
  });

  it('runs base, slab-edge and parapet details around the full perimeter', () => {
    const model = modelOf(L_SHAPE, 3);
    const { junctions, massing } = computeDerived(model);
    const base = junctions.filter((j) => j.type === 'wall-floor-base-at-grade');
    const intermediate = junctions.filter((j) => j.type === 'wall-floor-intermediate');
    const parapet = junctions.filter((j) => j.type === 'wall-roof-parapet');

    expect(base).toHaveLength(1);
    expect(base[0].quantity).toBeCloseTo(massing.perimeter);
    // Three storeys: slabs at index 1 and 2 are intermediate floors.
    expect(intermediate).toHaveLength(2);
    expect(parapet).toHaveLength(1);
    expect(parapet[0].elevation).toBeCloseTo(massing.totalHeight);
  });

  it('switches the roof detail when the top slab is redesignated as a floor', () => {
    const model = modelOf(RECT, 2);
    model.slabs = model.slabs.map((s) => (s.index === 2 ? { ...s, type: 'floor' } : s));
    const { details } = computeDerived(model);
    const codes = details.map((d) => d.code);
    expect(codes).not.toContain('C-301');
    expect(codes).toContain('B-210');
  });

  it('offers an eave detail instead of a parapet when selected', () => {
    const model = modelOf(RECT, 2);
    model.panel = { ...model.panel, roofEdge: 'eave' };
    const codes = computeDerived(model).details.map((d) => d.code);
    expect(codes).toContain('C-302');
    expect(codes).not.toContain('C-301');
    expect(codes).not.toContain('C-310');
  });

  it('adapts component lists to the selected envelope system', () => {
    const curtainwall = computeDerived(modelOf(RECT, 2));
    const precastModel = modelOf(RECT, 2);
    precastModel.panel = { ...precastModel.panel, system: 'precast-concrete' };
    const precast = computeDerived(precastModel);

    const slabEdge = (d: typeof curtainwall.details) => d.find((x) => x.code === 'B-210')!;
    expect(slabEdge(curtainwall.details).components.join(' ')).toMatch(/mullion/i);
    expect(slabEdge(precast.details).components.join(' ')).toMatch(/anchor channels|weld plates/i);
  });

  it('keeps every preset self-consistent', () => {
    for (const name of ['rectangle', 'l-shape', 'u-shape', 'tower'] as const) {
      const { massing, schedule, details } = computeDerived(presetModel(name));
      expect(massing.issues).toHaveLength(0);
      expect(schedule.totals.count).toBeGreaterThan(0);
      expect(schedule.totals.area).toBeCloseTo(massing.wallArea, 6);
      expect(details.length).toBeGreaterThan(3);
    }
  });
});
