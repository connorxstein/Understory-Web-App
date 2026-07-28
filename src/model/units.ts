export type UnitSystem = 'metric' | 'imperial';

const M_TO_FT = 3.280839895;
const M2_TO_FT2 = 10.76391042;
const KG_TO_LB = 2.20462262;

/** Formats a length in feet and inches to the nearest 1/8". */
export function feetInches(metres: number): string {
  const totalInches = metres * M_TO_FT * 12;
  const eighths = Math.round(totalInches * 8);
  const sign = eighths < 0 ? '-' : '';
  const abs = Math.abs(eighths);
  const feet = Math.floor(abs / 96);
  const remainder = abs - feet * 96;
  const inches = Math.floor(remainder / 8);
  const frac = remainder - inches * 8;
  const fractions = ['', '1/8', '1/4', '3/8', '1/2', '5/8', '3/4', '7/8'];
  const fracText = frac > 0 ? ` ${fractions[frac]}` : '';
  return `${sign}${feet}'-${inches}${fracText}"`;
}

export function formatLength(metres: number, unit: UnitSystem, digits = 2): string {
  if (unit === 'imperial') return feetInches(metres);
  return `${metres.toFixed(digits)} m`;
}

export function formatArea(m2: number, unit: UnitSystem, digits = 1): string {
  return unit === 'imperial'
    ? `${(m2 * M2_TO_FT2).toFixed(digits)} ft²`
    : `${m2.toFixed(digits)} m²`;
}

export function formatMass(kg: number, unit: UnitSystem): string {
  return unit === 'imperial'
    ? `${Math.round(kg * KG_TO_LB).toLocaleString()} lb`
    : `${Math.round(kg).toLocaleString()} kg`;
}

/** Raw numeric conversions, for CSV columns that carry their unit in the header. */
export const toLength = (m: number, unit: UnitSystem) => (unit === 'imperial' ? m * M_TO_FT : m);
export const toArea = (m2: number, unit: UnitSystem) => (unit === 'imperial' ? m2 * M2_TO_FT2 : m2);
export const toMass = (kg: number, unit: UnitSystem) => (unit === 'imperial' ? kg * KG_TO_LB : kg);

export const lengthUnit = (unit: UnitSystem) => (unit === 'imperial' ? 'ft' : 'm');
export const areaUnit = (unit: UnitSystem) => (unit === 'imperial' ? 'ft²' : 'm²');
export const massUnit = (unit: UnitSystem) => (unit === 'imperial' ? 'lb' : 'kg');
