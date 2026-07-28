import { useMemo, useState } from 'react';
import { SYSTEM_LABELS } from '../model/details';
import type { EnvelopeSystem, PanelStrategy } from '../model/types';
import { formatArea, formatLength, formatMass } from '../model/units';
import { useDerived } from '../derived';
import { useStore } from '../store';
import { Field, NumberField, Section, Segmented, Stat } from './ui';

const MAX_ROWS = 300;

export default function PanelsTab() {
  const model = useStore((s) => s.model);
  const unit = useStore((s) => s.unit);
  const selection = useStore((s) => s.selection);
  const select = useStore((s) => s.select);
  const setPanelConfig = useStore((s) => s.setPanelConfig);
  const { schedule, massing } = useDerived();
  const [levelFilter, setLevelFilter] = useState<'all' | number>('all');
  const [onlySelectedWall, setOnlySelectedWall] = useState(false);

  const config = model.panel;
  const selectedWallId = selection?.kind === 'wall' ? selection.id : null;

  const filtered = useMemo(() => {
    return schedule.panels.filter((p) => {
      if (levelFilter !== 'all' && p.levelIndex !== levelFilter) return false;
      if (onlySelectedWall && selectedWallId && p.wallId !== selectedWallId) return false;
      return true;
    });
  }, [schedule.panels, levelFilter, onlySelectedWall, selectedWallId]);

  return (
    <div className="tab-body">
      <Section title="Panelisation rules">
        <Field label="Envelope system">
          <select
            value={config.system}
            onChange={(e) => setPanelConfig({ system: e.target.value as EnvelopeSystem })}
          >
            {(Object.keys(SYSTEM_LABELS) as EnvelopeSystem[]).map((key) => (
              <option key={key} value={key}>
                {SYSTEM_LABELS[key]}
              </option>
            ))}
          </select>
        </Field>
        <div className="field-row">
          <Field label="Max panel width" hint="m">
            <NumberField
              value={config.maxWidth}
              min={0.5}
              max={12}
              step={0.1}
              onChange={(maxWidth) => setPanelConfig({ maxWidth })}
            />
          </Field>
          <Field label="Max panel height" hint="m">
            <NumberField
              value={config.maxHeight}
              min={1}
              max={12}
              step={0.1}
              onChange={(maxHeight) => setPanelConfig({ maxHeight })}
            />
          </Field>
        </div>
        <Field label="Division strategy">
          <Segmented
            value={config.strategy}
            onChange={(strategy: PanelStrategy) => setPanelConfig({ strategy })}
            options={[
              { value: 'equal', label: 'Equal panels', title: 'Divide each wall into equal widths' },
              { value: 'max-then-remainder', label: 'Max + remainder', title: 'Repeat the maximum width and leave a make-up panel' },
            ]}
          />
        </Field>
        <div className="field-row">
          <Field label="Vision sill" hint="m above FFL">
            <NumberField
              value={config.sillHeight}
              min={0}
              max={6}
              step={0.05}
              onChange={(sillHeight) => setPanelConfig({ sillHeight })}
            />
          </Field>
          <Field label="Vision head" hint="m above FFL">
            <NumberField
              value={config.headHeight}
              min={0}
              max={12}
              step={0.05}
              onChange={(headHeight) => setPanelConfig({ headHeight })}
            />
          </Field>
          <Field label="Unit weight" hint="kg/m²">
            <NumberField
              value={config.unitWeight}
              min={5}
              max={600}
              step={5}
              onChange={(unitWeight) => setPanelConfig({ unitWeight })}
            />
          </Field>
        </div>
      </Section>

      <Section title="Totals">
        <div className="stat-grid">
          <Stat label="Panels" value={String(schedule.totals.count)} sub={`${schedule.types.length} types`} />
          <Stat label="Envelope area" value={formatArea(schedule.totals.area, unit)} />
          <Stat
            label="Vision area"
            value={formatArea(schedule.totals.visionArea, unit)}
            sub={`WWR ${(schedule.totals.wwr * 100).toFixed(0)}%`}
          />
          <Stat label="Spandrel / opaque" value={formatArea(schedule.totals.spandrelArea, unit)} />
          <Stat label="Total weight" value={formatMass(schedule.totals.weight, unit)} />
          <Stat label="Heaviest panel" value={formatMass(schedule.totals.heaviest, unit)} sub="crane pick" />
        </div>
      </Section>

      <Section title="Panel types">
        <table className="grid-table">
          <thead>
            <tr>
              <th>Mark</th>
              <th>Qty</th>
              <th>Width</th>
              <th>Height</th>
              <th>Function</th>
              <th>Vision</th>
              <th>Total area</th>
            </tr>
          </thead>
          <tbody>
            {schedule.types.map((type) => (
              <tr key={type.mark}>
                <td className="mono">{type.mark}</td>
                <td>{type.count}</td>
                <td>{formatLength(type.width, unit)}</td>
                <td>{formatLength(type.height, unit)}</td>
                <td>
                  <span className={`chip ${type.fn}`}>{type.fn}</span>
                </td>
                <td>{(type.visionRatio * 100).toFixed(0)}%</td>
                <td>{formatArea(type.area * type.count, unit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title="By orientation">
        <table className="grid-table">
          <thead>
            <tr>
              <th>Face</th>
              <th>Panels</th>
              <th>Area</th>
              <th>Vision</th>
              <th>WWR</th>
            </tr>
          </thead>
          <tbody>
            {schedule.byOrientation.map((row) => (
              <tr key={row.orientation}>
                <td className="mono">{row.orientation}</td>
                <td>{row.count}</td>
                <td>{formatArea(row.area, unit)}</td>
                <td>{formatArea(row.visionArea, unit)}</td>
                <td>{row.area > 0 ? `${((row.visionArea / row.area) * 100).toFixed(0)}%` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section
        title="Panel schedule"
        actions={
          <div className="inline-controls">
            <select
              value={levelFilter}
              onChange={(e) =>
                setLevelFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
            >
              <option value="all">All levels</option>
              {model.levels.map((level, i) => (
                <option key={level.id} value={i}>
                  {level.name}
                </option>
              ))}
            </select>
            <label className="check">
              <input
                type="checkbox"
                checked={onlySelectedWall}
                disabled={!selectedWallId}
                onChange={(e) => setOnlySelectedWall(e.target.checked)}
              />
              Selected wall only
            </label>
          </div>
        }
      >
        <table className="grid-table dense">
          <thead>
            <tr>
              <th>Panel ID</th>
              <th>Mark</th>
              <th>Wall</th>
              <th>W</th>
              <th>H</th>
              <th>Sill</th>
              <th>Fn</th>
              <th>Face</th>
              <th>Weight</th>
            </tr>
          </thead>
          <tbody>
            {filtered.slice(0, MAX_ROWS).map((panel) => (
              <tr
                key={panel.id}
                className={selectedWallId === panel.wallId ? 'selected' : ''}
                onClick={() => select({ kind: 'wall', id: panel.wallId })}
              >
                <td className="mono">{panel.id}</td>
                <td className="mono">{panel.mark}</td>
                <td className="mono">{panel.wallId}</td>
                <td>{formatLength(panel.width, unit)}</td>
                <td>{formatLength(panel.height, unit)}</td>
                <td>{formatLength(panel.base, unit)}</td>
                <td>
                  <span className={`chip ${panel.fn}`}>{panel.fn}</span>
                </td>
                <td>{panel.orientation}</td>
                <td>{formatMass(panel.weight, unit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="hint">
          Showing {Math.min(filtered.length, MAX_ROWS)} of {filtered.length} panels
          {filtered.length > MAX_ROWS ? ' — export to CSV for the full schedule.' : '.'} Gross wall area{' '}
          {formatArea(massing.wallArea, unit)}.
        </p>
      </Section>
    </div>
  );
}
