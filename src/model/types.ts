/**
 * Core domain types.
 *
 * Coordinate convention: plan coordinates are (x, z) with y up, matching three.js.
 *   +x = East, -z = North, +y = up.
 * All internal lengths are metres; display units are converted at the edge (see units.ts).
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
  /** Floor-to-floor height in metres. */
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

export type EnvelopeSystem =
  | 'unitized-curtainwall'
  | 'rainscreen-stud'
  | 'precast-concrete'
  | 'mass-timber-panel';

export type PanelStrategy = 'equal' | 'max-then-remainder';

export type RoofEdgeCondition = 'parapet' | 'eave';

export interface PanelConfig {
  /** Maximum panel width in metres (shipping / crane limited). */
  maxWidth: number;
  /** Maximum panel height in metres. A storey taller than this is split into rows. */
  maxHeight: number;
  strategy: PanelStrategy;
  system: EnvelopeSystem;
  /** Vision glazing band, measured from the level's finished floor, in metres. */
  sillHeight: number;
  headHeight: number;
  /** Assumed self-weight of the envelope system, kg/m². Drives the lifting weight column. */
  unitWeight: number;
  roofEdge: RoofEdgeCondition;
  /** Parapet upstand above the roof slab, in metres. Only used when roofEdge = 'parapet'. */
  parapetHeight: number;
}

export interface BuildingModel {
  footprint: ControlPoint[];
  levels: Level[];
  slabs: Slab[];
  panel: PanelConfig;
}

/* ------------------------------------------------------------------ */
/* Derived geometry                                                    */
/* ------------------------------------------------------------------ */

export type Orientation = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';

export interface WallFace {
  id: string;
  kind: 'wall';
  levelIndex: number;
  levelName: string;
  edgeIndex: number;
  start: Vec2;
  end: Vec2;
  /** Elevation of the bottom / top of the face, in metres above grade. */
  base: number;
  top: number;
  length: number;
  height: number;
  area: number;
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
  /** Warnings about the footprint (self-intersection, degenerate edges, …). */
  issues: string[];
}

/* ------------------------------------------------------------------ */
/* Panels                                                              */
/* ------------------------------------------------------------------ */

export type PanelFunction = 'vision' | 'spandrel' | 'mixed' | 'opaque';

export interface EnvelopePanel {
  id: string;
  /** Type mark shared by all geometrically identical panels, e.g. "P-A". */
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
  /** Elevation of the panel sill above grade. */
  base: number;
  visionArea: number;
  spandrelArea: number;
  /** Absolute elevations of the vision glazing band within this panel. */
  visionBase: number;
  visionTop: number;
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
  visionRatio: number;
  weight: number;
}

export interface PanelSchedule {
  panels: EnvelopePanel[];
  types: PanelType[];
  totals: {
    count: number;
    area: number;
    visionArea: number;
    spandrelArea: number;
    weight: number;
    heaviest: number;
    wwr: number;
  };
  byOrientation: { orientation: Orientation; count: number; area: number; visionArea: number }[];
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
  | 'roof-parapet-corner';

export type QuantityUnit = 'm' | 'ea';

export interface Junction {
  id: string;
  type: JunctionType;
  /** Human-readable location, e.g. "Level 2 · grid E3". */
  location: string;
  /** Linear metres, or a count when unit is 'ea'. */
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
