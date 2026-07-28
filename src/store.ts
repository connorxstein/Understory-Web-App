import { create } from 'zustand';
import { closestPointOnSegment, distance, lerp, normalize, snap, sub } from './model/geometry';
import { OPENING_DEFAULTS } from './model/openings';
import type {
  BuildingModel,
  ControlPoint,
  Level,
  Opening,
  OpeningType,
  PanelConfig,
  Slab,
  SlabType,
  Vec2,
  WallHeight,
  WallThickness,
} from './model/types';
import type { UnitSystem } from './model/units';

let idCounter = 0;
const uid = (prefix: string) => `${prefix}${(idCounter += 1)}`;

export type PresetName = 'rectangle' | 'l-shape' | 'u-shape';

/** Footprints are in feet, measured to the outside face of the wall. */
const PRESET_FOOTPRINTS: Record<PresetName, Vec2[]> = {
  rectangle: [
    { x: -20, z: -12 },
    { x: 20, z: -12 },
    { x: 20, z: 12 },
    { x: -20, z: 12 },
  ],
  'l-shape': [
    { x: -24, z: -16 },
    { x: 8, z: -16 },
    { x: 8, z: 0 },
    { x: 24, z: 0 },
    { x: 24, z: 20 },
    { x: -24, z: 20 },
  ],
  'u-shape': [
    { x: -28, z: -16 },
    { x: -12, z: -16 },
    { x: -12, z: 8 },
    { x: 12, z: 8 },
    { x: 12, z: -16 },
    { x: 28, z: -16 },
    { x: 28, z: 20 },
    { x: -28, z: 20 },
  ],
};

export const DEFAULT_PANEL_CONFIG: PanelConfig = {
  maxWidth: 4,
  maxHeight: 10,
  strategy: 'max-then-remainder',
  system: 'rainscreen-stud',
  unitWeight: 45,
  roofEdge: 'parapet',
  parapetHeight: 3,
};

export const DEFAULT_WALL_HEIGHT: WallHeight = 9;
export const DEFAULT_THICKNESS: WallThickness = 12;

export const makeLevels = (count: number, height = DEFAULT_WALL_HEIGHT): Level[] =>
  Array.from({ length: count }, (_, i) => ({
    id: uid('lvl'),
    name: `Level ${i + 1}`,
    height,
  }));

export const makeSlabs = (levelCount: number): Slab[] =>
  Array.from({ length: levelCount + 1 }, (_, i) => ({
    id: uid('slab'),
    index: i,
    type: (i === levelCount ? 'roof' : 'floor') as SlabType,
  }));

export function presetModel(name: PresetName): BuildingModel {
  return {
    footprint: PRESET_FOOTPRINTS[name].map((p) => ({ ...p, id: uid('pt') })),
    levels: makeLevels(1),
    slabs: makeSlabs(1),
    openings: [],
    thickness: DEFAULT_THICKNESS,
    panelized: false,
    panel: { ...DEFAULT_PANEL_CONFIG },
  };
}

export type Selection =
  | { kind: 'wall'; id: string }
  | { kind: 'slab'; id: string }
  | { kind: 'point'; id: string }
  | { kind: 'opening'; id: string }
  | null;

export type ViewMode = '3d' | 'plan';
export type EditTool = 'select' | 'add-point' | 'delete-point';

interface AppState {
  model: BuildingModel;
  unit: UnitSystem;
  view: ViewMode;
  tool: EditTool;
  selection: Selection;
  snapStep: number;
  showPanels: boolean;
  showDimensions: boolean;
  past: BuildingModel[];
  future: BuildingModel[];

  pushHistory: () => void;
  undo: () => void;
  redo: () => void;

  setUnit: (unit: UnitSystem) => void;
  setView: (view: ViewMode) => void;
  setTool: (tool: EditTool) => void;
  select: (selection: Selection) => void;
  setSnapStep: (step: number) => void;
  toggleShowPanels: () => void;
  toggleShowDimensions: () => void;

  movePoint: (id: string, x: number, z: number, options?: { commit?: boolean }) => void;
  setEdgeLength: (edgeIndex: number, length: number) => void;
  insertPointOnEdge: (edgeIndex: number, at?: Vec2) => void;
  removePoint: (id: string) => void;
  loadPreset: (name: PresetName) => void;

  setThickness: (thickness: WallThickness) => void;
  setLevelCount: (count: number) => void;
  setLevelHeight: (index: number, height: number) => void;
  setAllLevelHeights: (height: number) => void;
  setSlabType: (index: number, type: SlabType) => void;

  addOpening: (edgeIndex: number, type: OpeningType, levelIndex?: number) => void;
  updateOpening: (id: string, patch: Partial<Opening>) => void;
  removeOpening: (id: string) => void;

  panelize: () => void;
  unpanelize: () => void;
  setPanelConfig: (patch: Partial<PanelConfig>) => void;
  loadModel: (model: BuildingModel) => void;
}

const clone = (model: BuildingModel): BuildingModel => ({
  ...model,
  footprint: model.footprint.map((p) => ({ ...p })),
  levels: model.levels.map((l) => ({ ...l })),
  slabs: model.slabs.map((s) => ({ ...s })),
  openings: model.openings.map((o) => ({ ...o })),
  panel: { ...model.panel },
});

const HISTORY_LIMIT = 60;

const edgeAt = (footprint: ControlPoint[], i: number) => ({
  start: footprint[i % footprint.length],
  end: footprint[(i + 1) % footprint.length],
});

/** Where along its wall an opening ends, used when edges are split or merged. */
const openingEnd = (opening: Opening) => opening.offset + opening.width;

export const useStore = create<AppState>((set, get) => ({
  model: presetModel('rectangle'),
  unit: 'imperial',
  view: '3d',
  tool: 'select',
  selection: null,
  snapStep: 1,
  showPanels: true,
  showDimensions: true,
  past: [],
  future: [],

  pushHistory: () =>
    set((state) => ({
      past: [...state.past, clone(state.model)].slice(-HISTORY_LIMIT),
      future: [],
    })),

  undo: () =>
    set((state) => {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      return {
        model: previous,
        past: state.past.slice(0, -1),
        future: [clone(state.model), ...state.future].slice(0, HISTORY_LIMIT),
      };
    }),

  redo: () =>
    set((state) => {
      if (state.future.length === 0) return state;
      const [next, ...rest] = state.future;
      return {
        model: next,
        past: [...state.past, clone(state.model)].slice(-HISTORY_LIMIT),
        future: rest,
      };
    }),

  setUnit: (unit) => set({ unit }),
  setView: (view) => set({ view }),
  setTool: (tool) => set({ tool }),
  select: (selection) => set({ selection }),
  setSnapStep: (snapStep) => set({ snapStep }),
  toggleShowPanels: () => set((s) => ({ showPanels: !s.showPanels })),
  toggleShowDimensions: () => set((s) => ({ showDimensions: !s.showDimensions })),

  movePoint: (id, x, z, options) => {
    if (options?.commit) get().pushHistory();
    const step = get().snapStep;
    set((state) => ({
      model: {
        ...state.model,
        footprint: state.model.footprint.map((p) =>
          p.id === id ? { ...p, x: snap(x, step), z: snap(z, step) } : p,
        ),
      },
    }));
  },

  /** Stretches a wall run to an exact length by sliding its end point. */
  setEdgeLength: (edgeIndex, length) => {
    get().pushHistory();
    set((state) => {
      const footprint = state.model.footprint;
      if (footprint.length < 3) return state;
      const { start, end } = edgeAt(footprint, edgeIndex);
      const direction = normalize(sub(end, start));
      if (direction.x === 0 && direction.z === 0) return state;
      const target = Math.max(1, length);
      const moved = { x: start.x + direction.x * target, z: start.z + direction.z * target };
      return {
        model: {
          ...state.model,
          footprint: footprint.map((p) =>
            p.id === end.id ? { ...p, x: moved.x, z: moved.z } : p,
          ),
        },
      };
    });
  },

  insertPointOnEdge: (edgeIndex, at) => {
    get().pushHistory();
    set((state) => {
      const ring = state.model.footprint;
      if (ring.length < 2) return state;
      const index = edgeIndex % ring.length;
      const a = ring[index];
      const b = ring[(index + 1) % ring.length];
      const raw = at ? closestPointOnSegment(at, a, b).point : lerp(a, b, 0.5);
      const step = state.snapStep;
      const point: ControlPoint = {
        id: uid('pt'),
        x: snap(raw.x, step),
        z: snap(raw.z, step),
      };
      const footprint = [...ring];
      footprint.splice(index + 1, 0, point);

      // The split edge becomes two walls; openings move to whichever side they
      // fall on, and everything downstream shifts up by one.
      const splitAt = distance(a, point);
      const openings = state.model.openings.map((opening) => {
        if (opening.edgeIndex > index) return { ...opening, edgeIndex: opening.edgeIndex + 1 };
        if (opening.edgeIndex < index) return opening;
        return openingEnd(opening) <= splitAt
          ? opening
          : { ...opening, edgeIndex: index + 1, offset: Math.max(0, opening.offset - splitAt) };
      });

      return {
        model: { ...state.model, footprint, openings },
        selection: { kind: 'point', id: point.id },
      };
    });
  },

  removePoint: (id) => {
    if (get().model.footprint.length <= 3) return;
    get().pushHistory();
    set((state) => {
      const ring = state.model.footprint;
      const index = ring.findIndex((p) => p.id === id);
      if (index < 0) return state;
      const previousEdge = (index - 1 + ring.length) % ring.length;
      const runBefore = distance(ring[previousEdge], ring[index]);
      // Edges (index-1) and (index) merge into one run. Removing the first point
      // merges across the wrap, so the survivor is the new last edge.
      const mergedEdge = index === 0 ? ring.length - 2 : previousEdge;

      const openings = state.model.openings
        .map((opening) => {
          if (opening.edgeIndex === index) {
            return { ...opening, edgeIndex: mergedEdge, offset: opening.offset + runBefore };
          }
          if (opening.edgeIndex > index) return { ...opening, edgeIndex: opening.edgeIndex - 1 };
          return opening;
        })
        // A wrap-around merge can leave an opening pointing past the last edge.
        .filter((opening) => opening.edgeIndex < ring.length - 1);

      return {
        model: { ...state.model, footprint: ring.filter((p) => p.id !== id), openings },
        selection: null,
      };
    });
  },

  loadPreset: (name) => {
    get().pushHistory();
    set((state) => {
      const next = presetModel(name);
      next.panel = { ...state.model.panel };
      next.thickness = state.model.thickness;
      next.levels = state.model.levels.map((l) => ({ ...l }));
      next.slabs = state.model.slabs.map((s) => ({ ...s }));
      return { model: next, selection: null };
    });
  },

  setThickness: (thickness) => {
    get().pushHistory();
    set((state) => ({ model: { ...state.model, thickness } }));
  },

  setLevelCount: (count) => {
    get().pushHistory();
    set((state) => {
      const target = Math.max(1, Math.min(12, Math.round(count)));
      const current = state.model.levels;
      const height = current[current.length - 1]?.height ?? DEFAULT_WALL_HEIGHT;
      const levels =
        target <= current.length
          ? current.slice(0, target)
          : [
              ...current,
              ...Array.from({ length: target - current.length }, (_, i) => ({
                id: uid('lvl'),
                name: `Level ${current.length + i + 1}`,
                height,
              })),
            ];

      // Preserve existing slab designations where the plane still exists; the
      // new top plane inherits the previous top designation.
      const previousTop = state.model.slabs.find((s) => s.index === current.length);
      const slabs: Slab[] = Array.from({ length: target + 1 }, (_, i) => {
        if (i === target) {
          return { id: uid('slab'), index: i, type: previousTop?.type ?? 'roof' };
        }
        const existing = state.model.slabs.find((s) => s.index === i);
        return {
          id: existing?.id ?? uid('slab'),
          index: i,
          type: existing && existing.index !== current.length ? existing.type : 'floor',
        };
      });

      return {
        model: {
          ...state.model,
          levels,
          slabs,
          openings: state.model.openings.filter((o) => o.levelIndex < target),
        },
      };
    });
  },

  setLevelHeight: (index, height) => {
    get().pushHistory();
    set((state) => ({
      model: {
        ...state.model,
        levels: state.model.levels.map((l, i) =>
          i === index ? { ...l, height: Math.max(8, Math.min(10, height)) } : l,
        ),
      },
    }));
  },

  setAllLevelHeights: (height) => {
    get().pushHistory();
    set((state) => ({
      model: {
        ...state.model,
        levels: state.model.levels.map((l) => ({
          ...l,
          height: Math.max(8, Math.min(10, height)),
        })),
      },
    }));
  },

  setSlabType: (index, type) => {
    get().pushHistory();
    set((state) => ({
      model: {
        ...state.model,
        slabs: state.model.slabs.map((s) => (s.index === index ? { ...s, type } : s)),
      },
    }));
  },

  addOpening: (edgeIndex, type, levelIndex = 0) => {
    get().pushHistory();
    set((state) => {
      const defaults = OPENING_DEFAULTS[type];
      const { start, end } = edgeAt(state.model.footprint, edgeIndex);
      const wallLength = distance(start, end);
      const onWall = state.model.openings.filter(
        (o) => o.edgeIndex === edgeIndex && o.levelIndex === levelIndex,
      );
      // Drop the new opening after the last one on this wall, or centre it.
      const lastEnd = onWall.reduce((max, o) => Math.max(max, openingEnd(o)), 0);
      const offset =
        onWall.length === 0
          ? Math.max(0, (wallLength - defaults.width) / 2)
          : Math.min(lastEnd + 2, Math.max(0, wallLength - defaults.width));
      const opening: Opening = {
        id: uid('op'),
        edgeIndex,
        levelIndex,
        type,
        ...defaults,
        offset,
      };
      return {
        model: { ...state.model, openings: [...state.model.openings, opening] },
        selection: { kind: 'opening', id: opening.id },
      };
    });
  },

  updateOpening: (id, patch) => {
    get().pushHistory();
    set((state) => ({
      model: {
        ...state.model,
        openings: state.model.openings.map((opening) => {
          if (opening.id !== id) return opening;
          const next = { ...opening, ...patch };
          // A door always starts at the floor.
          return next.type === 'door' ? { ...next, sill: 0 } : next;
        }),
      },
    }));
  },

  removeOpening: (id) => {
    get().pushHistory();
    set((state) => ({
      model: { ...state.model, openings: state.model.openings.filter((o) => o.id !== id) },
      selection: null,
    }));
  },

  panelize: () => {
    get().pushHistory();
    set((state) => ({ model: { ...state.model, panelized: true } }));
  },

  unpanelize: () => {
    get().pushHistory();
    set((state) => ({ model: { ...state.model, panelized: false } }));
  },

  setPanelConfig: (patch) => {
    get().pushHistory();
    set((state) => ({ model: { ...state.model, panel: { ...state.model.panel, ...patch } } }));
  },

  loadModel: (model) => {
    get().pushHistory();
    set({ model, selection: null });
  },
}));
