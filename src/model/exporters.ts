import { JUNCTION_LABELS, SYSTEM_LABELS } from './details';
import type {
  BuildingModel,
  DetailRecommendation,
  Massing,
  PanelSchedule,
} from './types';
import {
  areaUnit,
  lengthUnit,
  massUnit,
  toArea,
  toLength,
  toMass,
  type UnitSystem,
} from './units';

const escape = (value: string | number): string => {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const toCsv = (rows: (string | number)[][]): string =>
  `${rows.map((row) => row.map(escape).join(',')).join('\n')}\n`;

const n = (value: number, digits = 3) => Number(value.toFixed(digits));

export function panelScheduleCsv(schedule: PanelSchedule, unit: UnitSystem): string {
  const L = lengthUnit(unit);
  const A = areaUnit(unit);
  const M = massUnit(unit);
  const rows: (string | number)[][] = [
    [
      'Panel ID', 'Type mark', 'Level', 'Wall', 'Column', 'Row',
      `Width (${L})`, `Height (${L})`, `Sill elevation (${L})`,
      `Area (${A})`, `Vision area (${A})`, `Spandrel area (${A})`,
      'Function', 'Orientation', 'Azimuth (deg)', `Weight (${M})`,
    ],
  ];
  for (const p of schedule.panels) {
    rows.push([
      p.id, p.mark, p.levelName, p.wallId, p.column, p.row,
      n(toLength(p.width, unit)), n(toLength(p.height, unit)), n(toLength(p.base, unit)),
      n(toArea(p.area, unit), 2), n(toArea(p.visionArea, unit), 2), n(toArea(p.spandrelArea, unit), 2),
      p.fn, p.orientation, Math.round(p.azimuth), n(toMass(p.weight, unit), 1),
    ]);
  }
  return toCsv(rows);
}

export function panelTypesCsv(schedule: PanelSchedule, unit: UnitSystem): string {
  const L = lengthUnit(unit);
  const A = areaUnit(unit);
  const M = massUnit(unit);
  const rows: (string | number)[][] = [
    ['Type mark', 'Quantity', `Width (${L})`, `Height (${L})`, `Area each (${A})`, 'Function', 'Vision ratio', `Weight each (${M})`, `Total area (${A})`],
  ];
  for (const t of schedule.types) {
    rows.push([
      t.mark, t.count, n(toLength(t.width, unit)), n(toLength(t.height, unit)),
      n(toArea(t.area, unit), 2), t.fn, n(t.visionRatio, 3),
      n(toMass(t.weight, unit), 1), n(toArea(t.area * t.count, unit), 2),
    ]);
  }
  return toCsv(rows);
}

export function detailScheduleCsv(details: DetailRecommendation[], unit: UnitSystem): string {
  const L = lengthUnit(unit);
  const rows: (string | number)[][] = [
    ['Detail code', 'Title', 'Junction', 'Condition', 'Occurrences', `Quantity (${L} or ea)`, 'Unit', 'Locations', 'Water', 'Air', 'Vapour', 'Thermal', 'Structure', 'Key components', 'Notes', 'Risks'],
  ];
  for (const d of details) {
    rows.push([
      d.code, d.title, JUNCTION_LABELS[d.junctionType], d.condition, d.occurrences,
      d.unit === 'm' ? n(toLength(d.quantity, unit), 2) : d.quantity,
      d.unit === 'm' ? L : 'ea',
      d.locations.join('; '),
      d.layers.water, d.layers.air, d.layers.vapour, d.layers.thermal, d.layers.structure,
      d.components.join('; '), d.notes.join('; '), d.risks.join('; '),
    ]);
  }
  return toCsv(rows);
}

export function summaryCsv(
  model: BuildingModel,
  massing: Massing,
  schedule: PanelSchedule,
  unit: UnitSystem,
): string {
  const L = lengthUnit(unit);
  const A = areaUnit(unit);
  const M = massUnit(unit);
  const rows: (string | number)[][] = [
    ['Metric', 'Value', 'Unit'],
    ['Envelope system', SYSTEM_LABELS[model.panel.system], ''],
    ['Storeys', model.levels.length, 'ea'],
    ['Building height', n(toLength(massing.totalHeight, unit), 2), L],
    ['Footprint area', n(toArea(massing.footprintArea, unit), 2), A],
    ['Footprint perimeter', n(toLength(massing.perimeter, unit), 2), L],
    ['Gross floor area', n(toArea(massing.grossFloorArea, unit), 2), A],
    ['Gross wall area', n(toArea(massing.wallArea, unit), 2), A],
    ['Envelope panels', schedule.totals.count, 'ea'],
    ['Panel types', schedule.types.length, 'ea'],
    ['Vision area', n(toArea(schedule.totals.visionArea, unit), 2), A],
    ['Spandrel / opaque area', n(toArea(schedule.totals.spandrelArea, unit), 2), A],
    ['Window-to-wall ratio', n(schedule.totals.wwr, 3), '-'],
    ['Total envelope weight', n(toMass(schedule.totals.weight, unit), 0), M],
    ['Heaviest panel', n(toMass(schedule.totals.heaviest, unit), 1), M],
  ];
  return toCsv(rows);
}

export function download(filename: string, content: string, mime = 'text/csv;charset=utf-8;') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
