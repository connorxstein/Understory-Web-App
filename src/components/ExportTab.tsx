import { useRef, useState } from 'react';
import {
  detailScheduleCsv,
  download,
  panelScheduleCsv,
  panelTypesCsv,
  summaryCsv,
} from '../model/exporters';
import type { BuildingModel } from '../model/types';
import { useDerived } from '../derived';
import { DEFAULT_PANEL_CONFIG, useStore } from '../store';
import { Section } from './ui';

const FILE_VERSION = 1;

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
  return {
    footprint: model.footprint.map((p, i) => ({
      id: p.id ?? `pt-import-${i}`,
      x: Number(p.x) || 0,
      z: Number(p.z) || 0,
    })),
    levels: model.levels.map((l, i) => ({
      id: l.id ?? `lvl-import-${i}`,
      name: l.name ?? `Level ${i + 1}`,
      height: Number(l.height) || 3.6,
    })),
    slabs: Array.from({ length: model.levels.length + 1 }, (_, i) => {
      const existing = model.slabs?.find((s) => s.index === i);
      return {
        id: existing?.id ?? `slab-import-${i}`,
        index: i,
        type: existing?.type === 'roof' ? ('roof' as const) : ('floor' as const),
      };
    }),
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
          CSV columns carry the current display unit ({unit === 'metric' ? 'metres' : 'feet'}). Switch
          units in the toolbar before exporting if the downstream tool expects the other.
        </p>
        <div className="button-stack">
          <button
            type="button"
            onClick={() => download(`panel-schedule-${stamp}.csv`, panelScheduleCsv(schedule, unit))}
          >
            Panel schedule ({schedule.totals.count} panels)
          </button>
          <button
            type="button"
            onClick={() => download(`panel-types-${stamp}.csv`, panelTypesCsv(schedule, unit))}
          >
            Panel type list ({schedule.types.length} types)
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
                `massing-${stamp}.json`,
                JSON.stringify({ version: FILE_VERSION, model }, null, 2),
                'application/json',
              )
            }
          >
            Save massing as JSON
          </button>
          <button type="button" onClick={() => fileInput.current?.click()}>
            Open massing JSON…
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
