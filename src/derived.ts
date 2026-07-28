import { useMemo } from 'react';
import { buildDetailSchedule } from './model/details';
import { buildJunctions } from './model/junctions';
import { buildMassing } from './model/massing';
import { buildPanelSchedule } from './model/panels';
import type {
  BuildingModel,
  DetailRecommendation,
  Junction,
  Massing,
  PanelSchedule,
} from './model/types';
import { useStore } from './store';

export interface Derived {
  massing: Massing;
  schedule: PanelSchedule;
  junctions: Junction[];
  details: DetailRecommendation[];
}

/** Full model → schedule pipeline. Pure, so it can be memoised on the model. */
export function computeDerived(model: BuildingModel): Derived {
  const massing = buildMassing(model);
  const schedule = buildPanelSchedule(massing, model.panel);
  const junctions = buildJunctions(model, massing, schedule);
  const details = buildDetailSchedule(junctions, model.panel);
  return { massing, schedule, junctions, details };
}

export function useDerived(): Derived {
  const model = useStore((s) => s.model);
  return useMemo(() => computeDerived(model), [model]);
}
