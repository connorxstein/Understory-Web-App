import { lerp } from './geometry';
import type {
  EnvelopePanel,
  Massing,
  Orientation,
  PanelConfig,
  PanelFunction,
  PanelSchedule,
  PanelType,
  WallFace,
} from './types';

const GLAZED_SYSTEMS = new Set(['unitized-curtainwall']);

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/** Splits a run into panel widths according to the chosen strategy. */
export function divideRun(total: number, max: number, strategy: PanelConfig['strategy']): number[] {
  const limit = Math.max(0.1, max);
  if (total <= limit + 1e-9) return [total];
  const count = Math.ceil(total / limit - 1e-9);
  if (strategy === 'equal') return Array.from({ length: count }, () => total / count);
  const full = Math.floor(total / limit - 1e-9);
  const remainder = total - full * limit;
  const widths = Array.from({ length: full }, () => limit);
  if (remainder > 1e-6) widths.push(remainder);
  return widths;
}

function classify(visionArea: number, area: number, config: PanelConfig): PanelFunction {
  const ratio = area > 0 ? visionArea / area : 0;
  if (ratio < 0.02) return GLAZED_SYSTEMS.has(config.system) ? 'spandrel' : 'opaque';
  if (ratio > 0.98) return 'vision';
  return 'mixed';
}

function panelsForWall(wall: WallFace, config: PanelConfig): EnvelopePanel[] {
  const widths = divideRun(wall.length, config.maxWidth, config.strategy);
  const heights = divideRun(wall.height, config.maxHeight, 'equal');
  const bandBase = wall.base + Math.max(0, config.sillHeight);
  const bandTop = wall.base + Math.max(config.sillHeight, config.headHeight);

  const panels: EnvelopePanel[] = [];
  let rowBase = wall.base;

  heights.forEach((height, rowIdx) => {
    const rowTop = rowBase + height;
    const visionLow = Math.max(bandBase, rowBase);
    const visionHigh = Math.min(bandTop, rowTop);
    const visionHeight = Math.max(0, visionHigh - visionLow);
    let run = 0;

    widths.forEach((width, colIdx) => {
      const t0 = run / wall.length;
      const t1 = (run + width) / wall.length;
      run += width;
      const area = width * height;
      const visionArea = width * visionHeight;
      panels.push({
        id: `P-L${pad(wall.levelIndex + 1)}-E${pad(wall.edgeIndex + 1)}-C${pad(colIdx + 1)}-R${pad(rowIdx + 1)}`,
        mark: '',
        wallId: wall.id,
        levelIndex: wall.levelIndex,
        levelName: wall.levelName,
        edgeIndex: wall.edgeIndex,
        column: colIdx + 1,
        row: rowIdx + 1,
        width,
        height,
        area,
        base: rowBase,
        visionArea,
        spandrelArea: area - visionArea,
        visionBase: visionHeight > 0 ? visionLow : rowBase,
        visionTop: visionHeight > 0 ? visionHigh : rowBase,
        fn: classify(visionArea, area, config),
        orientation: wall.orientation,
        azimuth: wall.azimuth,
        weight: area * config.unitWeight,
        start: lerp(wall.start, wall.end, t0),
        end: lerp(wall.start, wall.end, t1),
      });
    });

    rowBase = rowTop;
  });

  return panels;
}

const markLabel = (index: number): string => {
  let n = index;
  let out = '';
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return `P-${out}`;
};

/** Panels within 5 mm of each other are the same manufactured type. */
const typeKey = (p: EnvelopePanel) =>
  `${p.width.toFixed(3)}|${p.height.toFixed(3)}|${p.fn}`;

export function buildPanelSchedule(massing: Massing, config: PanelConfig): PanelSchedule {
  const panels = massing.walls.flatMap((wall) => panelsForWall(wall, config));

  const groups = new Map<string, EnvelopePanel[]>();
  for (const panel of panels) {
    const key = typeKey(panel);
    const bucket = groups.get(key);
    if (bucket) bucket.push(panel);
    else groups.set(key, [panel]);
  }

  const ordered = [...groups.values()].sort(
    (a, b) => b.length - a.length || b[0].area - a[0].area,
  );

  const types: PanelType[] = ordered.map((group, i) => {
    const mark = markLabel(i);
    for (const panel of group) panel.mark = mark;
    const sample = group[0];
    return {
      mark,
      width: sample.width,
      height: sample.height,
      fn: sample.fn,
      count: group.length,
      area: sample.area,
      visionRatio: sample.area > 0 ? sample.visionArea / sample.area : 0,
      weight: sample.weight,
    };
  });

  const area = panels.reduce((s, p) => s + p.area, 0);
  const visionArea = panels.reduce((s, p) => s + p.visionArea, 0);

  const orientations = new Map<Orientation, { count: number; area: number; visionArea: number }>();
  for (const panel of panels) {
    const entry = orientations.get(panel.orientation) ?? { count: 0, area: 0, visionArea: 0 };
    entry.count += 1;
    entry.area += panel.area;
    entry.visionArea += panel.visionArea;
    orientations.set(panel.orientation, entry);
  }

  return {
    panels,
    types,
    totals: {
      count: panels.length,
      area,
      visionArea,
      spandrelArea: area - visionArea,
      weight: panels.reduce((s, p) => s + p.weight, 0),
      heaviest: panels.reduce((m, p) => Math.max(m, p.weight), 0),
      wwr: area > 0 ? visionArea / area : 0,
    },
    byOrientation: [...orientations.entries()]
      .map(([orientation, v]) => ({ orientation, ...v }))
      .sort((a, b) => b.area - a.area),
  };
}
