import { create } from 'zustand';
import { closestPointOnSegment, lerp, snap } from './model/geometry';
import type {
  BuildingModel,
  ControlPoint,
  Level,
  PanelConfig,
  Slab,
  SlabType,
  Vec2,
} from './model/types';
import type { UnitSystem } from './model/units';

let idCounter = 0;
const uid = (prefix: string) => `${prefix}${(idCounter += 1)}`;

export type PresetName = 'rectangle' | 'l-shape' | 'u-shape' | 'tower';

const PRESET_FOOTPRINTS: Record<PresetName, Vec2[]> = {
  rectangle: [
    { x: -12, z: -7 },
    { x: 12, z: -7 },
    { x: 12, z: 7 },
    { x: -12, z: 7 },
  ],
  'l-shape': [
    { x: -14, z: -8 },
    { x: 4, z: -8 },
    { x: 4, z: 0 },
    { x: 14, z: 0 },
    { x: 14, z: 10 },
    { x: -14, z: 10 },
  ],
  'u-shape': [
    { x: -15, z: -9 },
    { x: -5, z: -9 },
    { x: -5, z: 4 },
    { x: 5, z: 4 },
    { x: 5, z: -9 },
    { x: 15, z: -9 },
    { x: 15, z: 11 },
    { x: -15, z: 11 },
  ],
  tower: [
    { x: -9, z: -9 },
    { x: 9, z: -9 },
    { x: 9, z: 9 },
    { x: -9, z: 9 },
  ],
};

const PRESET_LEVELS: Record<PresetName, number> = {
  rectangle: 3,
  'l-shape': 4,
  'u-shape': 2,
  tower: 8,
};

export const DEFAULT_PANEL_CONFIG: PanelConfig = {
  maxWidth: 3,
  maxHeight: 4,
  strategy: 'equal',
  system: 'unitized-curtainwall',
  sillHeight: 0.9,
  headHeight: 2.7,
  unitWeight: 55,
  roofEdge: 'parapet',
  parapetHeight: 1.05,
};

export const makeLevels = (count: number, height = 3.6): Level[] =>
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
  const levelCount = PRESET_LEVELS[name];
  return {
    footprint: PRESET_FOOTPRINTS[name].map((p) => ({ ...p, id: uid('pt') })),
    levels: makeLevels(levelCount),
    slabs: makeSlabs(levelCount),
    panel: { ...DEFAULT_PANEL_CONFIG },
  };
}

export type Selection =
  | { kind: 'wall'; id: string }
  | { kind: 'slab'; id: string }
  | { kind: 'point'; id: string }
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
  insertPointOnEdge: (edgeIndex: number, at?: Vec2) => void;
  removePoint: (id: string) => void;
  loadPreset: (name: PresetName) => void;

  setLevelCount: (count: number) => void;
  setLevelHeight: (index: number, height: number) => void;
  setAllLevelHeights: (height: number) => void;
  setSlabType: (index: number, type: SlabType) => void;
  setPanelConfig: (patch: Partial<PanelConfig>) => void;
  loadModel: (model: BuildingModel) => void;
}

const clone = (model: BuildingModel): BuildingModel => ({
  footprint: model.footprint.map((p) => ({ ...p })),
  levels: model.levels.map((l) => ({ ...l })),
  slabs: model.slabs.map((s) => ({ ...s })),
  panel: { ...model.panel },
});

const HISTORY_LIMIT = 60;

export const useStore = create<AppState>((set, get) => ({
  model: presetModel('l-shape'),
  unit: 'metric',
  view: '3d',
  tool: 'select',
  selection: null,
  snapStep: 0.5,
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

  insertPointOnEdge: (edgeIndex, at) => {
    get().pushHistory();
    set((state) => {
      const ring = state.model.footprint;
      if (ring.length < 2) return state;
      const a = ring[edgeIndex % ring.length];
      const b = ring[(edgeIndex + 1) % ring.length];
      const raw = at ? closestPointOnSegment(at, a, b).point : lerp(a, b, 0.5);
      const step = state.snapStep;
      const point: ControlPoint = {
        id: uid('pt'),
        x: snap(raw.x, step),
        z: snap(raw.z, step),
      };
      const footprint = [...ring];
      footprint.splice(edgeIndex + 1, 0, point);
      return { model: { ...state.model, footprint }, selection: { kind: 'point', id: point.id } };
    });
  },

  removePoint: (id) => {
    if (get().model.footprint.length <= 3) return;
    get().pushHistory();
    set((state) => ({
      model: { ...state.model, footprint: state.model.footprint.filter((p) => p.id !== id) },
      selection: null,
    }));
  },

  loadPreset: (name) => {
    get().pushHistory();
    set((state) => {
      const next = presetModel(name);
      next.panel = { ...state.model.panel };
      return { model: next, selection: null };
    });
  },

  setLevelCount: (count) => {
    get().pushHistory();
    set((state) => {
      const target = Math.max(1, Math.min(60, Math.round(count)));
      const current = state.model.levels;
      const height = current[current.length - 1]?.height ?? 3.6;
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

      return { model: { ...state.model, levels, slabs } };
    });
  },

  setLevelHeight: (index, height) => {
    get().pushHistory();
    set((state) => ({
      model: {
        ...state.model,
        levels: state.model.levels.map((l, i) =>
          i === index ? { ...l, height: Math.max(2, Math.min(12, height)) } : l,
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
          height: Math.max(2, Math.min(12, height)),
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

  setPanelConfig: (patch) => {
    get().pushHistory();
    set((state) => ({ model: { ...state.model, panel: { ...state.model.panel, ...patch } } }));
  },

  loadModel: (model) => {
    get().pushHistory();
    set({ model, selection: null });
  },
}));
