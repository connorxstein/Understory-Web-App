import { useRef, useState } from 'react';
import {
  detailScheduleCsv,
  download,
  openingScheduleCsv,
  panelScheduleCsv,
  panelTypesCsv,
  summaryCsv,
} from '../model/exporters';
import { WALL_THICKNESSES } from '../model/types';
import type { BuildingModel, Opening, WallThickness } from '../model/types';
import { useDerived } from '../derived';
import { DEFAULT_PANEL_CONFIG, DEFAULT_THICKNESS, useStore } from '../store';
import { Section } from './ui';

const FILE_VERSION = 2;

/** Minimal shape check so a stray JSON file cannot corrupt the editor state. */
function parseModel(raw: string): BuildingModel {
  const data = JSON.parse(raw) as { model?: BuildingModel } & Partial<BuildingModel>;
  const model = (data.model ?? data) as BuildingModel;
  if (!Array.isArray(model.footprint) || model.footprint.length < 3) {
    throw new Error('File has no usable footprint.');
  }
  if (!Array.isArray(model.levels) || model.levels.length < 1) {
    throw new Error('File has no levels.');
  }

  const levels = model.levels.map((l, i) => ({
    id: l.id ?? `lvl-import-${i}`,
    name: l.name ?? `Level ${i + 1}`,
    height: Math.min(10, Math.max(8, Number(l.height) || 9)),
  }));

  const openings: Opening[] = (Array.isArray(model.openings) ? model.openings : [])
    .filter((o) => Number.isFinite(o?.edgeIndex) && o.edgeIndex < model.footprint.length)
    .map((o, i) => ({
      id: o.id ?? `op-import-${i}`,
      edgeIndex: Math.max(0, Math.trunc(o.edgeIndex)),
      levelIndex: Math.min(levels.length - 1, Math.max(0, Math.trunc(o.levelIndex ?? 0))),
      type: o.type === 'door' ? 'door' : 'window',
      width: Math.max(0.5, Number(o.width) || 3),
      height: Math.max(0.5, Number(o.height) || 4),
      sill: o.type === 'door' ? 0 : Math.max(0, Number(o.sill) || 0),
      offset: Math.max(0, Number(o.offset) || 0),
    }));

  const thickness = (WALL_THICKNESSES as readonly number[]).includes(Number(model.thickness))
    ? (Number(model.thickness) as WallThickness)
    : DEFAULT_THICKNESS;

  return {
    footprint: model.footprint.map((p, i) => ({
      id: p.id ?? `pt-import-${i}`,
      x: Number(p.x) || 0,
      z: Number(p.z) || 0,
    })),
    levels,
    slabs: Array.from({ length: levels.length + 1 }, (_, i) => {
      const existing = model.slabs?.find((s) => s.index === i);
      return {
        id: existing?.id ?? `slab-import-${i}`,
        index: i,
        type: existing?.type === 'roof' ? ('roof' as const) : ('floor' as const),
      };
    }),
    openings,
    thickness,
    panelized: model.panelized === true,
    panel: { ...DEFAULT_PANEL_CONFIG, ...(model.panel ?? {}) },
  };
}

export default function ExportTab() {
  const model = useStore((s) => s.model);
  const unit = useStore((s) => s.unit);
  const loadModel = useStore((s) => s.loadModel);
  const { massing, schedule, details } = useDerived();
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const stamp = new Date().toISOString().slice(0, 10);

  return (
    <div className="tab-body">
      <Section title="Schedules">
        <p className="hint">
          CSV columns carry the current display unit ({unit === 'imperial' ? 'feet' : 'metres'}).
          Switch units in the toolbar before exporting if the downstream tool expects the other.
        </p>
        <div className="button-stack">
          <button
            type="button"
            disabled={!schedule.panelized}
            title={schedule.panelized ? undefined : 'Panelize the walls first'}
            onClick={() => download(`panel-schedule-${stamp}.csv`, panelScheduleCsv(schedule, unit))}
          >
            Panel schedule ({schedule.totals.count} panels)
          </button>
          <button
            type="button"
            disabled={!schedule.panelized}
            title={schedule.panelized ? undefined : 'Panelize the walls first'}
            onClick={() => download(`panel-types-${stamp}.csv`, panelTypesCsv(schedule, unit))}
          >
            Panel type list ({schedule.types.length} types)
          </button>
          <button
            type="button"
            disabled={model.openings.length === 0}
            onClick={() =>
              download(`opening-schedule-${stamp}.csv`, openingScheduleCsv(model, massing, unit))
            }
          >
            Opening schedule ({model.openings.length} openings)
          </button>
          <button
            type="button"
            onClick={() => download(`assembly-details-${stamp}.csv`, detailScheduleCsv(details, unit))}
          >
            Assembly detail schedule ({details.length} details)
          </button>
          <button
            type="button"
            onClick={() => download(`envelope-summary-${stamp}.csv`, summaryCsv(model, massing, schedule, unit))}
          >
            Project summary
          </button>
        </div>
      </Section>

      <Section title="Model file">
        <div className="button-stack">
          <button
            type="button"
            onClick={() =>
              download(
                `wall-model-${stamp}.json`,
                JSON.stringify({ version: FILE_VERSION, model }, null, 2),
                'application/json',
              )
            }
          >
            Save model as JSON
          </button>
          <button type="button" onClick={() => fileInput.current?.click()}>
            Open model JSON…
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              try {
                loadModel(parseModel(await file.text()));
                setMessage(`Loaded ${file.name}.`);
              } catch (error) {
                setMessage(`Could not read that file: ${(error as Error).message}`);
              }
            }}
          />
        </div>
        {message && <p className="hint">{message}</p>}
      </Section>
    </div>
  );
}
