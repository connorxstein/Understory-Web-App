/**
 * Core domain types.
 *
 * Coordinate convention: plan coordinates are (x, z) with y up, matching three.js.
 *   +x = East, -z = North, +y = up.
 * All internal lengths are FEET (see units.ts); wall thickness is carried in
 * inches because it is chosen from a fixed list of nominal thicknesses.
 */

export interface Vec2 {
  x: number;
  z: number;
}

export interface ControlPoint extends Vec2 {
  id: string;
}

/** A storey: the volume between two consecutive horizontal slabs. */
export interface Level {
  id: string;
  name: string;
  /** Wall height in feet — 8, 9 or 10. */
  height: number;
}

/** How a horizontal slab is designated by the user. */
export type SlabType = 'floor' | 'roof';

/** A horizontal slab plane. There are levels.length + 1 of them, bottom-up. */
export interface Slab {
  id: string;
  /** 0 = lowest plane (grade), levels.length = top plane. */
  index: number;
  type: SlabType;
}

/** Nominal wall thicknesses, in inches. */
export const WALL_THICKNESSES = [8, 12, 16, 24] as const;
export type WallThickness = (typeof WALL_THICKNESSES)[number];

/** Available wall heights, in feet. */
export const WALL_HEIGHTS = [8, 9, 10] as const;
export type WallHeight = (typeof WALL_HEIGHTS)[number];

export type OpeningType = 'window' | 'door';

/**
 * A hole in a wall run. `offset` and `sill` are measured from the wall's start
 * corner and from the finished floor of its level.
 */
export interface Opening {
  id: string;
  edgeIndex: number;
  levelIndex: number;
  type: OpeningType;
  /** Feet. */
  width: number;
  height: number;
  sill: number;
  offset: number;
}

export type EnvelopeSystem =
  | 'unitized-curtainwall'
  | 'rainscreen-stud'
  | 'precast-concrete'
  | 'mass-timber-panel';

export type PanelStrategy = 'max-then-remainder' | 'equal';

export type RoofEdgeCondition = 'parapet' | 'eave';

export interface PanelConfig {
  /** Maximum panel width in feet. Defaults to the 4 ft module. */
  maxWidth: number;
  /** Maximum panel height in feet. A taller wall is split into stacked rows. */
  maxHeight: number;
  strategy: PanelStrategy;
  system: EnvelopeSystem;
  /** Assumed self-weight of the wall, lb/ft². Drives the lifting weight column. */
  unitWeight: number;
  roofEdge: RoofEdgeCondition;
  /** Parapet upstand above the roof slab, in feet. Only used when roofEdge = 'parapet'. */
  parapetHeight: number;
}

export interface BuildingModel {
  footprint: ControlPoint[];
  levels: Level[];
  slabs: Slab[];
  openings: Opening[];
  /** Nominal wall thickness in inches. */
  thickness: WallThickness;
  /**
   * Walls start solid. Panelising is an explicit step, so the schedule only
   * exists once the user has asked for it.
   */
  panelized: boolean;
  panel: PanelConfig;
}

/* ------------------------------------------------------------------ */
/* Derived geometry                                                    */
/* ------------------------------------------------------------------ */

export type Orientation = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';

/** An opening resolved onto a specific wall face, in that wall's local frame. */
export interface WallOpening {
  id: string;
  type: OpeningType;
  /** Distance along the wall from its start corner to the opening's near edge, in feet. */
  offset: number;
  width: number;
  /** Elevation above grade of the opening's sill and head, in feet. */
  sillElevation: number;
  headElevation: number;
  height: number;
  area: number;
  /** Problems with this opening's placement, reported rather than silently fixed. */
  issues: string[];
}

export interface WallFace {
  id: string;
  kind: 'wall';
  levelIndex: number;
  levelName: string;
  edgeIndex: number;
  start: Vec2;
  end: Vec2;
  /** Elevation of the bottom / top of the face, in feet above grade. */
  base: number;
  top: number;
  length: number;
  height: number;
  /** Gross area, before openings are taken out. */
  area: number;
  openingArea: number;
  /** Gross area less openings — the area that is actually built. */
  netArea: number;
  /** Wall thickness in feet. */
  thickness: number;
  openings: WallOpening[];
  /** Outward-pointing unit normal in plan. */
  normal: Vec2;
  /** Degrees clockwise from north (0–360). */
  azimuth: number;
  orientation: Orientation;
}

export interface SlabFace {
  id: string;
  kind: 'slab';
  slabIndex: number;
  type: SlabType;
  name: string;
  elevation: number;
  outline: Vec2[];
  area: number;
  perimeter: number;
  /** True for the lowest slab, which bears on grade. */
  atGrade: boolean;
}

export type Face = WallFace | SlabFace;

export interface Massing {
  walls: WallFace[];
  slabs: SlabFace[];
  /** Cumulative elevation of every horizontal plane, bottom-up. */
  elevations: number[];
  totalHeight: number;
  footprintArea: number;
  perimeter: number;
  grossFloorArea: number;
  wallArea: number;
  openingArea: number;
  netWallArea: number;
  /** Warnings about the footprint or the openings. */
  issues: string[];
}

/* ------------------------------------------------------------------ */
/* Panels                                                              */
/* ------------------------------------------------------------------ */

export type PanelFunction = 'solid' | 'window' | 'door' | 'mixed';

export interface EnvelopePanel {
  id: string;
  /** Type mark shared by all identical panels, e.g. "P-A". */
  mark: string;
  wallId: string;
  levelIndex: number;
  levelName: string;
  edgeIndex: number;
  /** Column index along the wall, 1-based. */
  column: number;
  /** Row index up the wall, 1-based. */
  row: number;
  width: number;
  height: number;
  area: number;
  /** Distance from the wall's start corner to this panel's near edge. */
  offset: number;
  /** Elevation of the panel sill above grade. */
  base: number;
  /** True when this panel is the short make-up panel at the end of a run. */
  isRemainder: boolean;
  /** True when the make-up panel is too narrow to be worth fabricating. */
  isSliver: boolean;
  openingArea: number;
  netArea: number;
  /** Openings that fall wholly or partly within this panel. */
  openings: WallOpening[];
  /** True when an opening runs across one of this panel's vertical joints. */
  splitsOpening: boolean;
  fn: PanelFunction;
  orientation: Orientation;
  azimuth: number;
  weight: number;
  /** Plan position of the panel's two vertical edges. */
  start: Vec2;
  end: Vec2;
}

export interface PanelType {
  mark: string;
  width: number;
  height: number;
  fn: PanelFunction;
  count: number;
  area: number;
  netArea: number;
  openingArea: number;
  weight: number;
  isRemainder: boolean;
}

export interface PanelSchedule {
  panelized: boolean;
  panels: EnvelopePanel[];
  types: PanelType[];
  totals: {
    count: number;
    fullSize: number;
    remainder: number;
    area: number;
    openingArea: number;
    netArea: number;
    weight: number;
    heaviest: number;
    splitOpenings: number;
    slivers: number;
    narrowest: number;
  };
  byOrientation: { orientation: Orientation; count: number; area: number; openingArea: number }[];
}

/* ------------------------------------------------------------------ */
/* Junctions & assembly details                                        */
/* ------------------------------------------------------------------ */

export type JunctionType =
  | 'wall-wall-corner-outside'
  | 'wall-wall-corner-inside'
  | 'wall-wall-vertical-joint'
  | 'wall-wall-horizontal-joint'
  | 'wall-floor-base-at-grade'
  | 'wall-floor-intermediate'
  | 'wall-roof-parapet'
  | 'wall-roof-eave'
  | 'roof-parapet-corner'
  | 'opening-head'
  | 'opening-jamb'
  | 'window-sill'
  | 'door-threshold';

export type QuantityUnit = 'ft' | 'ea';

export interface Junction {
  id: string;
  type: JunctionType;
  /** Human-readable location, e.g. "Level 2 · E3". */
  location: string;
  /** Linear feet, or a count when unit is 'ea'. */
  quantity: number;
  unit: QuantityUnit;
  /** Included angle in plan, for corner junctions. */
  angle?: number;
  /** Elevation the junction occurs at, when it is horizontal. */
  elevation?: number;
}

export interface DetailRecommendation {
  code: string;
  title: string;
  junctionType: JunctionType;
  /** Short statement of the condition being detailed. */
  condition: string;
  /** Continuity strategy for each control layer. */
  layers: {
    water: string;
    air: string;
    vapour: string;
    thermal: string;
    structure: string;
  };
  components: string[];
  notes: string[];
  risks: string[];
  quantity: number;
  unit: QuantityUnit;
  occurrences: number;
  locations: string[];
}
