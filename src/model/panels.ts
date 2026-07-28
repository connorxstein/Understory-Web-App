import { lerp } from './geometry';
import type {
  BuildingModel,
  EnvelopePanel,
  Massing,
  Orientation,
  PanelConfig,
  PanelFunction,
  PanelSchedule,
  PanelType,
  WallFace,
  WallOpening,
} from './types';

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/** A make-up panel narrower than this is not worth fabricating, in feet. */
export const MIN_PANEL_WIDTH = 1;

/**
 * Splits a wall run into panel widths.
 *
 * 'max-then-remainder' is the panelising rule: fit as many full-width panels as
 * possible and leave the leftover as one shorter make-up panel.
 */
export function divideRun(total: number, max: number, strategy: PanelConfig['strategy']): number[] {
  const limit = Math.max(0.5, max);
  if (total <= limit + 1e-9) return [total];
  if (strategy === 'equal') {
    const count = Math.ceil(total / limit - 1e-9);
    return Array.from({ length: count }, () => total / count);
  }
  const full = Math.floor(total / limit + 1e-9);
  const remainder = total - full * limit;
  const widths = Array.from({ length: full }, () => limit);
  if (remainder > 1e-6) widths.push(remainder);
  return widths;
}

function classify(openings: WallOpening[]): PanelFunction {
  if (openings.length === 0) return 'solid';
  const hasWindow = openings.some((o) => o.type === 'window');
  const hasDoor = openings.some((o) => o.type === 'door');
  if (hasWindow && hasDoor) return 'mixed';
  return hasDoor ? 'door' : 'window';
}

function panelsForWall(wall: WallFace, config: PanelConfig): EnvelopePanel[] {
  const widths = divideRun(wall.length, config.maxWidth, config.strategy);
  const heights = divideRun(wall.height, config.maxHeight, 'equal');
  const fullWidth = Math.min(config.maxWidth, wall.length);

  const panels: EnvelopePanel[] = [];
  let rowBase = wall.base;

  heights.forEach((height, rowIdx) => {
    const rowTop = rowBase + height;
    let run = 0;

    widths.forEach((width, colIdx) => {
      const left = run;
      const right = run + width;
      run = right;

      // Openings clipped to this panel's slice of the wall.
      const overlapping: WallOpening[] = [];
      let openingArea = 0;
      let splitsOpening = false;
      for (const opening of wall.openings) {
        const overlapWidth =
          Math.min(right, opening.offset + opening.width) - Math.max(left, opening.offset);
        const overlapHeight =
          Math.min(rowTop, opening.headElevation) - Math.max(rowBase, opening.sillElevation);
        if (overlapWidth <= 1e-6 || overlapHeight <= 1e-6) continue;
        overlapping.push(opening);
        openingArea += overlapWidth * overlapHeight;
        if (opening.offset < left - 1e-6 || opening.offset + opening.width > right + 1e-6) {
          splitsOpening = true;
        }
      }

      const area = width * height;
      const netArea = area - openingArea;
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
        offset: left,
        base: rowBase,
        isRemainder: width < fullWidth - 1e-6,
        isSliver: width < Math.min(MIN_PANEL_WIDTH, fullWidth) - 1e-6,
        openingArea,
        netArea,
        openings: overlapping,
        splitsOpening,
        fn: classify(overlapping),
        orientation: wall.orientation,
        azimuth: wall.azimuth,
        weight: netArea * config.unitWeight,
        start: lerp(wall.start, wall.end, left / wall.length),
        end: lerp(wall.start, wall.end, right / wall.length),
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

/** Panels matching to 1/8" with the same openings are the same manufactured type. */
const typeKey = (p: EnvelopePanel) =>
  `${p.width.toFixed(3)}|${p.height.toFixed(3)}|${p.fn}|${p.openingArea.toFixed(2)}`;

const EMPTY_TOTALS = {
  count: 0,
  fullSize: 0,
  remainder: 0,
  area: 0,
  openingArea: 0,
  netArea: 0,
  weight: 0,
  heaviest: 0,
  splitOpenings: 0,
  slivers: 0,
  narrowest: 0,
};

export function buildPanelSchedule(massing: Massing, model: BuildingModel): PanelSchedule {
  if (!model.panelized) {
    return { panelized: false, panels: [], types: [], totals: { ...EMPTY_TOTALS }, byOrientation: [] };
  }

  const panels = massing.walls.flatMap((wall) => panelsForWall(wall, model.panel));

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
      netArea: sample.netArea,
      openingArea: sample.openingArea,
      weight: sample.weight,
      isRemainder: sample.isRemainder,
    };
  });

  const orientations = new Map<Orientation, { count: number; area: number; openingArea: number }>();
  for (const panel of panels) {
    const entry = orientations.get(panel.orientation) ?? { count: 0, area: 0, openingArea: 0 };
    entry.count += 1;
    entry.area += panel.area;
    entry.openingArea += panel.openingArea;
    orientations.set(panel.orientation, entry);
  }

  const area = panels.reduce((s, p) => s + p.area, 0);
  const openingArea = panels.reduce((s, p) => s + p.openingArea, 0);

  return {
    panelized: true,
    panels,
    types,
    totals: {
      count: panels.length,
      fullSize: panels.filter((p) => !p.isRemainder).length,
      remainder: panels.filter((p) => p.isRemainder).length,
      area,
      openingArea,
      netArea: area - openingArea,
      weight: panels.reduce((s, p) => s + p.weight, 0),
      heaviest: panels.reduce((m, p) => Math.max(m, p.weight), 0),
      splitOpenings: panels.filter((p) => p.splitsOpening).length,
      slivers: panels.filter((p) => p.isSliver).length,
      narrowest: panels.reduce((m, p) => Math.min(m, p.width), Infinity),
    },
    byOrientation: [...orientations.entries()]
      .map(([orientation, v]) => ({ orientation, ...v }))
      .sort((a, b) => b.area - a.area),
  };
}
