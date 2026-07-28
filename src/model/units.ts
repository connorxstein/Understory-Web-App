export type UnitSystem = 'imperial' | 'metric';

/**
 * The internal base unit is the foot, because every dimension the tool works in
 * is imperial: 8/12/16/24 in wall thickness, 8/9/10 ft wall height, 4 ft panels.
 * Metric is a display conversion.
 */
const FT_TO_M = 0.3048;
const FT2_TO_M2 = 0.09290304;
const LB_TO_KG = 0.45359237;

const FRACTIONS = ['', '1/8', '1/4', '3/8', '1/2', '5/8', '3/4', '7/8'];

/** Formats a length in feet as feet and inches, to the nearest 1/8". */
export function feetInches(feet: number): string {
  const eighths = Math.round(feet * 12 * 8);
  const sign = eighths < 0 ? '-' : '';
  const abs = Math.abs(eighths);
  const ft = Math.floor(abs / 96);
  const remainder = abs - ft * 96;
  const inches = Math.floor(remainder / 8);
  const frac = remainder - inches * 8;
  const fracText = frac > 0 ? ` ${FRACTIONS[frac]}` : '';
  return `${sign}${ft}'-${inches}${fracText}"`;
}

/** Formats a length in inches, e.g. 12 → `12"`. */
export function inches(value: number): string {
  const eighths = Math.round(value * 8);
  const whole = Math.floor(eighths / 8);
  const frac = eighths - whole * 8;
  return `${whole}${frac > 0 ? ` ${FRACTIONS[frac]}` : ''}"`;
}

export function formatLength(feet: number, unit: UnitSystem, digits = 2): string {
  if (unit === 'imperial') return feetInches(feet);
  return `${(feet * FT_TO_M).toFixed(digits)} m`;
}

export function formatArea(sqft: number, unit: UnitSystem, digits = 1): string {
  return unit === 'imperial'
    ? `${sqft.toFixed(digits)} ft²`
    : `${(sqft * FT2_TO_M2).toFixed(digits)} m²`;
}

export function formatMass(lb: number, unit: UnitSystem): string {
  return unit === 'imperial'
    ? `${Math.round(lb).toLocaleString()} lb`
    : `${Math.round(lb * LB_TO_KG).toLocaleString()} kg`;
}

/** Raw numeric conversions, for CSV columns that carry their unit in the header. */
export const toLength = (ft: number, unit: UnitSystem) => (unit === 'metric' ? ft * FT_TO_M : ft);
export const toArea = (sqft: number, unit: UnitSystem) => (unit === 'metric' ? sqft * FT2_TO_M2 : sqft);
export const toMass = (lb: number, unit: UnitSystem) => (unit === 'metric' ? lb * LB_TO_KG : lb);

export const lengthUnit = (unit: UnitSystem) => (unit === 'metric' ? 'm' : 'ft');
export const areaUnit = (unit: UnitSystem) => (unit === 'metric' ? 'm²' : 'ft²');
export const massUnit = (unit: UnitSystem) => (unit === 'metric' ? 'kg' : 'lb');

export const IN_TO_FT = 1 / 12;
export const inToFt = (value: number) => value * IN_TO_FT;
export const ftToIn = (value: number) => value * 12;
