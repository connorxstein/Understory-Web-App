import { JUNCTION_LABELS, SYSTEM_LABELS } from './details';
import { edgeLabel } from './labels';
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
      `Width (${L})`, `Height (${L})`, `Offset along wall (${L})`, `Sill elevation (${L})`,
      'Full width?', `Gross area (${A})`, `Opening area (${A})`, `Net area (${A})`,
      'Function', 'Openings', 'Splits an opening?', 'Orientation', 'Azimuth (deg)', `Weight (${M})`,
    ],
  ];
  for (const p of schedule.panels) {
    rows.push([
      p.id, p.mark, p.levelName, p.wallId, p.column, p.row,
      n(toLength(p.width, unit)), n(toLength(p.height, unit)),
      n(toLength(p.offset, unit)), n(toLength(p.base, unit)),
      p.isSliver ? 'no — sliver' : p.isRemainder ? 'no — make-up' : 'yes',
      n(toArea(p.area, unit), 2), n(toArea(p.openingArea, unit), 2), n(toArea(p.netArea, unit), 2),
      p.fn, p.openings.map((o) => o.type).join(' + ') || '—',
      p.splitsOpening ? 'yes' : 'no',
      p.orientation, Math.round(p.azimuth), n(toMass(p.weight, unit), 1),
    ]);
  }
  return toCsv(rows);
}

export function panelTypesCsv(schedule: PanelSchedule, unit: UnitSystem): string {
  const L = lengthUnit(unit);
  const A = areaUnit(unit);
  const M = massUnit(unit);
  const rows: (string | number)[][] = [
    ['Type mark', 'Quantity', `Width (${L})`, `Height (${L})`, 'Full width?', `Gross area each (${A})`, `Opening area each (${A})`, `Net area each (${A})`, 'Function', `Weight each (${M})`, `Total net area (${A})`],
  ];
  for (const t of schedule.types) {
    rows.push([
      t.mark, t.count, n(toLength(t.width, unit)), n(toLength(t.height, unit)),
      t.isRemainder ? 'no — make-up' : 'yes',
      n(toArea(t.area, unit), 2), n(toArea(t.openingArea, unit), 2), n(toArea(t.netArea, unit), 2),
      t.fn, n(toMass(t.weight, unit), 1), n(toArea(t.netArea * t.count, unit), 2),
    ]);
  }
  return toCsv(rows);
}

export function openingScheduleCsv(model: BuildingModel, massing: Massing, unit: UnitSystem): string {
  const L = lengthUnit(unit);
  const A = areaUnit(unit);
  const rows: (string | number)[][] = [
    ['Opening ID', 'Type', 'Level', 'Wall', `Width (${L})`, `Height (${L})`, `Sill above floor (${L})`, `Offset along wall (${L})`, `Area (${A})`, 'Issues'],
  ];
  for (const wall of massing.walls) {
    for (const opening of wall.openings) {
      const source = model.openings.find((o) => o.id === opening.id);
      rows.push([
        opening.id, opening.type, wall.levelName, `${wall.id} (${edgeLabel(wall.edgeIndex)})`,
        n(toLength(opening.width, unit)), n(toLength(opening.height, unit)),
        n(toLength(source?.sill ?? 0, unit)), n(toLength(opening.offset, unit)),
        n(toArea(opening.area, unit), 2),
        opening.issues.join('; ') || '—',
      ]);
    }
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
      d.unit === 'ft' ? n(toLength(d.quantity, unit), 2) : d.quantity,
      d.unit === 'ft' ? L : 'ea',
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
    ['Wall thickness', model.thickness, 'in'],
    ['Wall height', n(toLength(model.levels[0]?.height ?? 0, unit), 2), L],
    ['Storeys', model.levels.length, 'ea'],
    ['Building height', n(toLength(massing.totalHeight, unit), 2), L],
    ['Footprint area', n(toArea(massing.footprintArea, unit), 2), A],
    ['Footprint perimeter', n(toLength(massing.perimeter, unit), 2), L],
    ['Gross floor area', n(toArea(massing.grossFloorArea, unit), 2), A],
    ['Gross wall area', n(toArea(massing.wallArea, unit), 2), A],
    ['Opening area', n(toArea(massing.openingArea, unit), 2), A],
    ['Net wall area', n(toArea(massing.netWallArea, unit), 2), A],
    ['Openings', model.openings.length, 'ea'],
    ['Windows', model.openings.filter((o) => o.type === 'window').length, 'ea'],
    ['Doors', model.openings.filter((o) => o.type === 'door').length, 'ea'],
    ['Panelised', schedule.panelized ? 'yes' : 'no — walls are solid', ''],
    ['Panel module', n(toLength(model.panel.maxWidth, unit), 2), L],
    ['Envelope panels', schedule.totals.count, 'ea'],
    ['Full-width panels', schedule.totals.fullSize, 'ea'],
    ['Make-up panels', schedule.totals.remainder, 'ea'],
    ['Sliver panels (under 1 ft)', schedule.totals.slivers, 'ea'],
    ['Panel types', schedule.types.length, 'ea'],
    ['Panels splitting an opening', schedule.totals.splitOpenings, 'ea'],
    ['Total panel weight', n(toMass(schedule.totals.weight, unit), 0), M],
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
