import { edgeLabel } from './labels';
import type { BuildingModel, Opening, OpeningType, WallOpening } from './types';

/** Minimum solid wall a panel needs at a corner or between openings, in feet. */
export const MIN_PIER = 0.5;

export const OPENING_DEFAULTS: Record<OpeningType, { width: number; height: number; sill: number }> = {
  window: { width: 4, height: 4, sill: 3 },
  door: { width: 3, height: 6.75, sill: 0 },
};

/** Doors always start at the floor; everything else is clamped to sane bounds. */
export function normalizeOpening(opening: Opening): Opening {
  const width = Math.max(0.5, opening.width);
  const height = Math.max(0.5, opening.height);
  return {
    ...opening,
    width,
    height,
    sill: opening.type === 'door' ? 0 : Math.max(0, opening.sill),
    offset: Math.max(0, opening.offset),
  };
}

/**
 * Places the openings that belong to one wall run into that wall's local frame,
 * and reports anything that will not build: openings running off the end of the
 * wall, poking through the head of the wall, or overlapping each other.
 */
export function resolveOpenings(
  model: BuildingModel,
  edgeIndex: number,
  levelIndex: number,
  wallLength: number,
  wallHeight: number,
  wallBase: number,
): WallOpening[] {
  const onWall = model.openings
    .filter((o) => o.edgeIndex === edgeIndex && o.levelIndex === levelIndex)
    .map(normalizeOpening)
    .sort((a, b) => a.offset - b.offset);

  const resolved: WallOpening[] = [];

  for (const opening of onWall) {
    const issues: string[] = [];
    const where = `${opening.type === 'door' ? 'Door' : 'Window'} on ${edgeLabel(edgeIndex)}`;

    if (opening.width > wallLength) {
      issues.push(`${where} is wider than the wall.`);
    } else if (opening.offset + opening.width > wallLength + 1e-6) {
      issues.push(`${where} runs past the end of the wall.`);
    }
    if (opening.sill + opening.height > wallHeight + 1e-6) {
      issues.push(`${where} is taller than the wall.`);
    }

    // Clamp so the geometry stays buildable even while the user is mid-edit.
    const width = Math.min(opening.width, wallLength);
    const offset = Math.max(0, Math.min(opening.offset, wallLength - width));
    const height = Math.min(opening.height, wallHeight);
    const sill = Math.max(0, Math.min(opening.sill, wallHeight - height));

    const previous = resolved[resolved.length - 1];
    if (previous && offset < previous.offset + previous.width - 1e-6) {
      issues.push(`${where} overlaps the opening beside it.`);
    } else if (previous && offset < previous.offset + previous.width + MIN_PIER - 1e-6) {
      issues.push(`${where} leaves less than 6" of wall to the opening beside it.`);
    }

    resolved.push({
      id: opening.id,
      type: opening.type,
      offset,
      width,
      height,
      sillElevation: wallBase + sill,
      headElevation: wallBase + sill + height,
      area: width * height,
      issues,
    });
  }

  return resolved;
}

/** Total clear opening area on a wall. */
export const openingAreaOf = (openings: WallOpening[]): number =>
  openings.reduce((sum, o) => sum + o.area, 0);
