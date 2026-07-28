import { beforeEach, describe, expect, it } from 'vitest';
import { computeDerived } from '../derived';
import {
  DEFAULT_PANEL_CONFIG,
  makeLevels,
  makeSlabs,
  presetModel,
  useStore,
} from '../store';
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
import type { BuildingModel, Opening, Vec2 } from './types';
import { feetInches, inches } from './units';

const RECT: Vec2[] = [
  { x: 0, z: 0 },
  { x: 40, z: 0 },
  { x: 40, z: 24 },
  { x: 0, z: 24 },
];

/** Notch removed from the +x / -z quadrant, so V3 is the reentrant corner. */
const L_SHAPE: Vec2[] = [
  { x: -24, z: -16 },
  { x: 8, z: -16 },
  { x: 8, z: 0 },
  { x: 24, z: 0 },
  { x: 24, z: 20 },
  { x: -24, z: 20 },
];

const modelOf = (
  footprint: Vec2[],
  overrides: Partial<BuildingModel> = {},
): BuildingModel => {
  const levelCount = overrides.levels?.length ?? 1;
  return {
    footprint: footprint.map((p, i) => ({ ...p, id: `p${i}` })),
    levels: makeLevels(levelCount),
    slabs: makeSlabs(levelCount),
    openings: [],
    thickness: 12,
    panelized: false,
    panel: { ...DEFAULT_PANEL_CONFIG },
    ...overrides,
  };
};

const opening = (patch: Partial<Opening> & { id: string }): Opening => ({
  edgeIndex: 0,
  levelIndex: 0,
  type: 'window',
  width: 4,
  height: 4,
  sill: 3,
  offset: 8,
  ...patch,
});

describe('imperial formatting', () => {
  it('renders feet and inches to the nearest 1/8"', () => {
    expect(feetInches(9)).toBe(`9'-0"`);
    expect(feetInches(6.75)).toBe(`6'-9"`);
    expect(feetInches(1 / 12)).toBe(`0'-1"`);
    expect(feetInches(4.03125)).toBe(`4'-0 3/8"`);
    expect(inches(12)).toBe('12"');
    expect(inches(8)).toBe('8"');
  });
});

describe('polygon geometry', () => {
  it('measures area and perimeter in feet', () => {
    expect(area(RECT)).toBeCloseTo(960);
    expect(perimeter(RECT)).toBeCloseTo(128);
    // 48 × 36 overall, less the 16 × 16 notch.
    expect(area(L_SHAPE)).toBeCloseTo(1472);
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

  it('points wall normals away from the interior, including at the notch', () => {
    for (const ring of [L_SHAPE, [...L_SHAPE].reverse()]) {
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        const n = outwardNormal(a, b, ring);
        const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
        expect(pointInPolygon({ x: mid.x + n.x * 0.05, z: mid.z + n.z * 0.05 }, ring)).toBe(false);
        expect(pointInPolygon({ x: mid.x - n.x * 0.05, z: mid.z - n.z * 0.05 }, ring)).toBe(true);
      }
    }
  });

  it('maps normals to compass bearings with north at -z', () => {
    expect(azimuthOf({ x: 0, z: -1 })).toBeCloseTo(0);
    expect(azimuthOf({ x: 1, z: 0 })).toBeCloseTo(90);
    expect(orientationOf(135)).toBe('SE');
    expect(orientationOf(359)).toBe('N');
  });

  it('detects a bow-tie footprint', () => {
    expect(selfIntersections(RECT)).toHaveLength(0);
    const bowTie: Vec2[] = [
      { x: 0, z: 0 },
      { x: 40, z: 0 },
      { x: 0, z: 24 },
      { x: 40, z: 24 },
    ];
    expect(selfIntersections(bowTie).length).toBeGreaterThan(0);
  });
});

describe('solid walls', () => {
  it('builds one wall per run at the chosen height and thickness', () => {
    const massing = buildMassing(modelOf(RECT));
    expect(massing.walls).toHaveLength(4);
    expect(massing.totalHeight).toBeCloseTo(9);
    expect(massing.wallArea).toBeCloseTo(128 * 9);
    expect(massing.walls.every((w) => w.thickness === 1)).toBe(true);
    expect(massing.issues).toHaveLength(0);
  });

  it('carries each of the four nominal thicknesses through to the wall faces', () => {
    for (const [nominal, feet] of [
      [8, 8 / 12],
      [12, 1],
      [16, 16 / 12],
      [24, 2],
    ] as const) {
      const massing = buildMassing(modelOf(RECT, { thickness: nominal }));
      expect(massing.walls[0].thickness).toBeCloseTo(feet, 9);
    }
  });

  it('starts solid — no panels until the model is panelised', () => {
    const model = modelOf(RECT);
    const schedule = buildPanelSchedule(buildMassing(model), model);
    expect(schedule.panelized).toBe(false);
    expect(schedule.panels).toHaveLength(0);
    expect(schedule.totals.count).toBe(0);
  });
});

describe('openings', () => {
  it('takes opening area out of the wall it sits in', () => {
    const model = modelOf(RECT, {
      openings: [opening({ id: 'o1' }), opening({ id: 'o2', type: 'door', width: 3, height: 6.75, sill: 0, offset: 20 })],
    });
    const massing = buildMassing(model);
    const wall = massing.walls.find((w) => w.edgeIndex === 0)!;

    expect(wall.openings).toHaveLength(2);
    expect(wall.openingArea).toBeCloseTo(4 * 4 + 3 * 6.75);
    expect(wall.netArea).toBeCloseTo(wall.area - wall.openingArea);
    expect(massing.netWallArea).toBeCloseTo(massing.wallArea - massing.openingArea);
  });

  it('places sill and head elevations above the level it belongs to', () => {
    const model = modelOf(RECT, {
      levels: makeLevels(2),
      slabs: makeSlabs(2),
      openings: [opening({ id: 'o1', levelIndex: 1, sill: 3, height: 4 })],
    });
    const wall = buildMassing(model).walls.find((w) => w.levelIndex === 1 && w.edgeIndex === 0)!;
    expect(wall.openings[0].sillElevation).toBeCloseTo(9 + 3);
    expect(wall.openings[0].headElevation).toBeCloseTo(9 + 7);
  });

  it('reports openings that run off the wall or overlap each other', () => {
    const tooLong = buildMassing(
      modelOf(RECT, { openings: [opening({ id: 'o1', offset: 38, width: 4 })] }),
    );
    expect(tooLong.issues.join(' ')).toMatch(/past the end of the wall/);

    const tooTall = buildMassing(
      modelOf(RECT, { openings: [opening({ id: 'o1', sill: 6, height: 5 })] }),
    );
    expect(tooTall.issues.join(' ')).toMatch(/taller than the wall/);

    const overlapping = buildMassing(
      modelOf(RECT, {
        openings: [opening({ id: 'o1', offset: 8 }), opening({ id: 'o2', offset: 10 })],
      }),
    );
    expect(overlapping.issues.join(' ')).toMatch(/overlaps the opening beside it/);
  });

  it('holds a door down at the floor even if a sill is supplied', () => {
    const model = modelOf(RECT, {
      openings: [opening({ id: 'o1', type: 'door', sill: 4, height: 6.75 })],
    });
    const wall = buildMassing(model).walls[0];
    expect(wall.openings[0].sillElevation).toBeCloseTo(0);
  });
});

describe('panelising', () => {
  it('fits as many full-module panels as possible and leaves one make-up panel', () => {
    expect(divideRun(40, 4, 'max-then-remainder')).toEqual([4, 4, 4, 4, 4, 4, 4, 4, 4, 4]);
    expect(divideRun(24, 4, 'max-then-remainder')).toEqual([4, 4, 4, 4, 4, 4]);
    const uneven = divideRun(22, 4, 'max-then-remainder');
    expect(uneven).toHaveLength(6);
    expect(uneven.slice(0, 5)).toEqual([4, 4, 4, 4, 4]);
    expect(uneven[5]).toBeCloseTo(2);
    expect(divideRun(3, 4, 'max-then-remainder')).toEqual([3]);
    expect(divideRun(10, 4, 'equal')).toEqual([10 / 3, 10 / 3, 10 / 3]);
  });

  it('panelises a 40 × 24 box into whole 4 ft panels', () => {
    const model = modelOf(RECT, { panelized: true });
    const massing = buildMassing(model);
    const schedule = buildPanelSchedule(massing, model);

    expect(schedule.panelized).toBe(true);
    expect(schedule.totals.count).toBe(32);
    expect(schedule.totals.fullSize).toBe(32);
    expect(schedule.totals.remainder).toBe(0);
    expect(schedule.totals.area).toBeCloseTo(massing.wallArea, 6);
    for (const panel of schedule.panels) {
      expect(panel.width).toBeCloseTo(4, 9);
      expect(panel.height).toBeCloseTo(9, 9);
    }
  });

  it('leaves the leftover length as a shorter panel at the end of the run', () => {
    const model = modelOf(
      [
        { x: 0, z: 0 },
        { x: 22, z: 0 },
        { x: 22, z: 14 },
        { x: 0, z: 14 },
      ],
      { panelized: true },
    );
    const schedule = buildPanelSchedule(buildMassing(model), model);
    const run = schedule.panels.filter((p) => p.edgeIndex === 0);
    expect(run).toHaveLength(6);
    expect(run.slice(0, 5).every((p) => !p.isRemainder)).toBe(true);
    expect(run[5].isRemainder).toBe(true);
    expect(run[5].width).toBeCloseTo(2);
    expect(schedule.totals.remainder).toBe(4); // one per wall run
  });

  it('splits a tall wall into stacked rows', () => {
    const model = modelOf(RECT, { panelized: true });
    model.panel = { ...model.panel, maxHeight: 5 };
    const schedule = buildPanelSchedule(buildMassing(model), model);
    const rows = new Set(schedule.panels.map((p) => p.row));
    expect(rows).toEqual(new Set([1, 2]));
    expect(schedule.panels.every((p) => p.height <= 5 + 1e-9)).toBe(true);
  });

  it('deducts openings from the panels they land in and flags split openings', () => {
    const model = modelOf(RECT, {
      panelized: true,
      // 8–12 ft sits inside one panel; 6–10 ft straddles the joint at 8 ft.
      openings: [
        opening({ id: 'aligned', offset: 8, width: 4, height: 4, sill: 3 }),
        opening({ id: 'straddling', edgeIndex: 1, offset: 6, width: 4, height: 4, sill: 3 }),
      ],
    });
    const schedule = buildPanelSchedule(buildMassing(model), model);

    const aligned = schedule.panels.filter((p) => p.edgeIndex === 0 && p.openingArea > 0);
    expect(aligned).toHaveLength(1);
    expect(aligned[0].openingArea).toBeCloseTo(16);
    expect(aligned[0].netArea).toBeCloseTo(4 * 9 - 16);
    expect(aligned[0].fn).toBe('window');
    expect(aligned[0].splitsOpening).toBe(false);

    const straddling = schedule.panels.filter((p) => p.edgeIndex === 1 && p.openingArea > 0);
    expect(straddling).toHaveLength(2);
    expect(straddling.every((p) => p.splitsOpening)).toBe(true);
    expect(straddling.reduce((sum, p) => sum + p.openingArea, 0)).toBeCloseTo(16);
    expect(schedule.totals.splitOpenings).toBe(2);
  });

  it('marks panels by what they carry', () => {
    const model = modelOf(RECT, {
      panelized: true,
      openings: [
        opening({ id: 'w', offset: 8, width: 4 }),
        opening({ id: 'd', edgeIndex: 1, type: 'door', width: 3, height: 6.75, sill: 0, offset: 8.5 }),
      ],
    });
    const schedule = buildPanelSchedule(buildMassing(model), model);
    expect(schedule.panels.filter((p) => p.fn === 'window')).toHaveLength(1);
    expect(schedule.panels.filter((p) => p.fn === 'door')).toHaveLength(1);
    expect(schedule.panels.filter((p) => p.fn === 'solid').length).toBeGreaterThan(20);
  });

  it('groups identical panels under one type mark', () => {
    const model = modelOf(RECT, { panelized: true, openings: [opening({ id: 'o1', offset: 8 })] });
    const schedule = buildPanelSchedule(buildMassing(model), model);
    expect(schedule.types.reduce((sum, t) => sum + t.count, 0)).toBe(schedule.totals.count);
    expect(new Set(schedule.types.map((t) => t.mark)).size).toBe(schedule.types.length);
    // 31 identical solid panels plus the one with a window in it.
    expect(schedule.types).toHaveLength(2);
    expect(schedule.types[0].count).toBe(31);
    for (const panel of schedule.panels) expect(panel.mark).not.toBe('');
  });
});

describe('junctions and details', () => {
  it('schedules a corner detail for every footprint vertex', () => {
    const { junctions, details, massing } = computeDerived(modelOf(L_SHAPE));
    expect(junctions.filter((j) => j.type === 'wall-wall-corner-outside')).toHaveLength(5);
    expect(junctions.filter((j) => j.type === 'wall-wall-corner-inside')).toHaveLength(1);
    expect(junctions[0].quantity).toBeCloseTo(massing.totalHeight);
    expect(details.map((d) => d.code)).toEqual(expect.arrayContaining(['A-101', 'A-102']));
  });

  it('has no panel joint details until the walls are panelised', () => {
    const solid = computeDerived(modelOf(RECT));
    expect(solid.details.map((d) => d.code)).not.toContain('A-110');

    const panelised = computeDerived(modelOf(RECT, { panelized: true }));
    const joint = panelised.details.find((d) => d.code === 'A-110')!;
    expect(joint).toBeDefined();
    // 9 joints on each 40 ft run, 5 on each 24 ft run, each 9 ft tall.
    expect(joint.quantity).toBeCloseTo((9 + 9 + 5 + 5) * 9);
  });

  it('adds head, jamb and sill details for a window', () => {
    const { details } = computeDerived(
      modelOf(RECT, { openings: [opening({ id: 'o1', width: 4, height: 4 })] }),
    );
    const byCode = Object.fromEntries(details.map((d) => [d.code, d]));
    expect(byCode['D-401'].quantity).toBeCloseTo(4);
    expect(byCode['D-402'].quantity).toBeCloseTo(8);
    expect(byCode['D-403'].quantity).toBeCloseTo(4);
    expect(byCode['D-404']).toBeUndefined();
  });

  it('swaps the sill detail for a threshold when the opening is a door', () => {
    const { details } = computeDerived(
      modelOf(RECT, {
        openings: [opening({ id: 'o1', type: 'door', width: 3, height: 6.75, sill: 0 })],
      }),
    );
    const codes = details.map((d) => d.code);
    expect(codes).toContain('D-404');
    expect(codes).not.toContain('D-403');
    expect(details.find((d) => d.code === 'D-402')!.quantity).toBeCloseTo(13.5);
  });

  it('runs base, slab-edge and parapet details around the full perimeter', () => {
    const model = modelOf(L_SHAPE, { levels: makeLevels(3), slabs: makeSlabs(3) });
    const { junctions, massing } = computeDerived(model);
    expect(junctions.filter((j) => j.type === 'wall-floor-base-at-grade')).toHaveLength(1);
    expect(junctions.filter((j) => j.type === 'wall-floor-intermediate')).toHaveLength(2);
    const parapet = junctions.filter((j) => j.type === 'wall-roof-parapet');
    expect(parapet).toHaveLength(1);
    expect(parapet[0].quantity).toBeCloseTo(massing.perimeter);
  });

  it('switches the roof detail when the top slab is redesignated as a floor', () => {
    const model = modelOf(RECT);
    model.slabs = model.slabs.map((s) => (s.index === 1 ? { ...s, type: 'floor' } : s));
    const codes = computeDerived(model).details.map((d) => d.code);
    expect(codes).not.toContain('C-301');
    expect(codes).toContain('B-210');
  });

  it('adapts component lists to the selected envelope system', () => {
    const curtainwall = computeDerived(modelOf(RECT, { panelized: true }));
    const precastModel = modelOf(RECT, { panelized: true });
    precastModel.panel = { ...precastModel.panel, system: 'precast-concrete' };
    const precast = computeDerived(precastModel);

    const slabEdge = (details: typeof curtainwall.details) =>
      details.find((d) => d.code === 'B-201')!.components.join(' ');
    expect(slabEdge(curtainwall.details)).not.toMatch(/anchor channels/i);
    expect(precast.details.find((d) => d.code === 'A-110')!.notes.join(' ')).toMatch(/erection tolerance/i);
  });

  it('keeps every preset self-consistent once panelised', () => {
    for (const name of ['rectangle', 'l-shape', 'u-shape'] as const) {
      const model = { ...presetModel(name), panelized: true };
      const { massing, schedule, details } = computeDerived(model);
      expect(massing.issues).toHaveLength(0);
      expect(schedule.totals.count).toBeGreaterThan(0);
      expect(schedule.totals.area).toBeCloseTo(massing.wallArea, 6);
      expect(details.length).toBeGreaterThan(3);
    }
  });
});

describe('editing keeps openings attached to their wall', () => {
  beforeEach(() => {
    useStore.setState({ model: presetModel('rectangle'), past: [], future: [], snapStep: 1 });
  });

  const openingsOn = (edgeIndex: number) =>
    useStore.getState().model.openings.filter((o) => o.edgeIndex === edgeIndex);

  it('moves an opening to the far half when its wall is split', () => {
    const store = useStore.getState();
    // E1 runs 40 ft from V1. One opening at 5 ft, one at 30 ft.
    store.addOpening(0, 'window');
    store.updateOpening(useStore.getState().model.openings[0].id, { offset: 5 });
    store.addOpening(0, 'door');
    store.updateOpening(useStore.getState().model.openings[1].id, { offset: 30 });

    useStore.getState().insertPointOnEdge(0); // splits E1 at its midpoint, 20 ft

    expect(openingsOn(0)).toHaveLength(1);
    expect(openingsOn(0)[0].offset).toBeCloseTo(5);
    expect(openingsOn(1)).toHaveLength(1);
    expect(openingsOn(1)[0].offset).toBeCloseTo(10);
  });

  it('re-measures an opening when two walls are merged', () => {
    const store = useStore.getState();
    store.insertPointOnEdge(0); // V2 at the midpoint of the 40 ft run
    const midPointId = useStore.getState().model.footprint[1].id;
    useStore.getState().addOpening(1, 'window');
    useStore.getState().updateOpening(useStore.getState().model.openings[0].id, { offset: 4 });

    useStore.getState().removePoint(midPointId);

    expect(useStore.getState().model.footprint).toHaveLength(4);
    expect(openingsOn(0)).toHaveLength(1);
    // 20 ft of the first half, plus the original 4 ft.
    expect(openingsOn(0)[0].offset).toBeCloseTo(24);
  });

  it('sets an exact wall length by sliding the far corner', () => {
    useStore.getState().setEdgeLength(0, 32);
    const { footprint } = useStore.getState().model;
    expect(Math.hypot(footprint[1].x - footprint[0].x, footprint[1].z - footprint[0].z)).toBeCloseTo(32);
    expect(computeDerived(useStore.getState().model).massing.walls[0].length).toBeCloseTo(32);
  });

  it('panelize and unpanelize flip the schedule on and off', () => {
    expect(computeDerived(useStore.getState().model).schedule.panelized).toBe(false);
    useStore.getState().panelize();
    expect(computeDerived(useStore.getState().model).schedule.totals.count).toBe(32);
    useStore.getState().unpanelize();
    expect(computeDerived(useStore.getState().model).schedule.totals.count).toBe(0);
    useStore.getState().undo();
    expect(useStore.getState().model.panelized).toBe(true);
  });
});
