import { useMemo, useState } from 'react';
import { SYSTEM_LABELS } from '../model/details';
import { MIN_PANEL_WIDTH } from '../model/panels';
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
  const panelize = useStore((s) => s.panelize);
  const unpanelize = useStore((s) => s.unpanelize);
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
      <Section title="Panelising rules">
        <Field label="Panel module" hint="ft — the target panel width">
          <NumberField
            value={config.maxWidth}
            min={1}
            max={20}
            step={0.5}
            onChange={(maxWidth) => setPanelConfig({ maxWidth })}
          />
        </Field>
        <Field label="Division">
          <Segmented
            value={config.strategy}
            onChange={(strategy: PanelStrategy) => setPanelConfig({ strategy })}
            options={[
              {
                value: 'max-then-remainder',
                label: `As many ${formatLength(config.maxWidth, unit)} panels as fit`,
                title: 'Repeat the full module and leave the leftover as one make-up panel',
              },
              { value: 'equal', label: 'Equal widths', title: 'Divide each wall into equal panels' },
            ]}
          />
        </Field>
        <div className="field-row">
          <Field label="Max panel height" hint="ft">
            <NumberField
              value={config.maxHeight}
              min={4}
              max={20}
              step={0.5}
              onChange={(maxHeight) => setPanelConfig({ maxHeight })}
            />
          </Field>
          <Field label="Unit weight" hint="lb/ft²">
            <NumberField
              value={config.unitWeight}
              min={2}
              max={200}
              step={5}
              onChange={(unitWeight) => setPanelConfig({ unitWeight })}
            />
          </Field>
        </div>
        <Field label="Envelope system" hint="drives the detail recommendations">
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
      </Section>

      {!schedule.panelized ? (
        <Section title="Solid walls">
          <p className="hint">
            The envelope is currently {formatArea(massing.netWallArea, unit)} of solid{' '}
            {model.thickness}" wall with {model.openings.length} opening
            {model.openings.length === 1 ? '' : 's'}. Panelising breaks every wall run into{' '}
            {formatLength(config.maxWidth, unit)} panels, with the leftover length at the end of each
            run as a shorter make-up panel.
          </p>
          <button type="button" className="primary big" onClick={panelize}>
            Panelize
          </button>
        </Section>
      ) : (
        <>
          <Section
            title="Panel take-off"
            actions={
              <button type="button" className="ghost" onClick={unpanelize}>
                Back to solid walls
              </button>
            }
          >
            <div className="stat-grid">
              <Stat
                label="Panels"
                value={String(schedule.totals.count)}
                sub={`${schedule.types.length} types`}
              />
              <Stat
                label={`Full ${formatLength(config.maxWidth, unit)}`}
                value={String(schedule.totals.fullSize)}
              />
              <Stat label="Make-up panels" value={String(schedule.totals.remainder)} sub="short ends" />
              <Stat label="Gross area" value={formatArea(schedule.totals.area, unit)} />
              <Stat label="Net of openings" value={formatArea(schedule.totals.netArea, unit)} />
              <Stat label="Heaviest panel" value={formatMass(schedule.totals.heaviest, unit)} sub="crane pick" />
            </div>
            {schedule.totals.splitOpenings > 0 && (
              <p className="warn-note">
                {schedule.totals.splitOpenings} panel
                {schedule.totals.splitOpenings === 1 ? '' : 's'} carry part of an opening that runs
                across a panel joint. Either move the opening or shift the panel module so each
                opening sits within a single panel.
              </p>
            )}
            {schedule.totals.slivers > 0 && (
              <p className="warn-note">
                {schedule.totals.slivers} make-up panel
                {schedule.totals.slivers === 1 ? ' is' : 's are'} under{' '}
                {formatLength(MIN_PANEL_WIDTH, unit)} wide — the narrowest is{' '}
                {formatLength(schedule.totals.narrowest, unit)}. Adjust the wall length or the module
                so the leftover is a buildable panel.
              </p>
            )}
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
                  <th>Net area</th>
                </tr>
              </thead>
              <tbody>
                {schedule.types.map((type) => (
                  <tr key={type.mark}>
                    <td className="mono">{type.mark}</td>
                    <td>{type.count}</td>
                    <td>
                      {formatLength(type.width, unit)}
                      {type.isRemainder && <span className="tag">make-up</span>}
                    </td>
                    <td>{formatLength(type.height, unit)}</td>
                    <td>
                      <span className={`chip ${type.fn}`}>{type.fn}</span>
                    </td>
                    <td>{formatArea(type.netArea * type.count, unit)}</td>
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
                  <th>Gross</th>
                  <th>Openings</th>
                </tr>
              </thead>
              <tbody>
                {schedule.byOrientation.map((row) => (
                  <tr key={row.orientation}>
                    <td className="mono">{row.orientation}</td>
                    <td>{row.count}</td>
                    <td>{formatArea(row.area, unit)}</td>
                    <td>{formatArea(row.openingArea, unit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>

          <Section
            title="Panel schedule"
            actions={
              <div className="inline-controls">
                {model.levels.length > 1 && (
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
                )}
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
                  <th>Fn</th>
                  <th>Net</th>
                  <th>Weight</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, MAX_ROWS).map((panel) => (
                  <tr
                    key={panel.id}
                    className={`${selectedWallId === panel.wallId ? 'selected' : ''}${
                      panel.splitsOpening ? ' flagged' : ''
                    }`}
                    onClick={() => select({ kind: 'wall', id: panel.wallId })}
                  >
                    <td className="mono">{panel.id}</td>
                    <td className="mono">{panel.mark}</td>
                    <td className="mono">{panel.wallId}</td>
                    <td>
                      {formatLength(panel.width, unit)}
                      {panel.isRemainder && <span className="tag">m</span>}
                    </td>
                    <td>{formatLength(panel.height, unit)}</td>
                    <td>
                      <span className={`chip ${panel.fn}`}>{panel.fn}</span>
                    </td>
                    <td>{formatArea(panel.netArea, unit)}</td>
                    <td>{formatMass(panel.weight, unit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="hint">
              Showing {Math.min(filtered.length, MAX_ROWS)} of {filtered.length} panels
              {filtered.length > MAX_ROWS ? ' — export to CSV for the full schedule.' : '.'} Rows
              marked <span className="tag">m</span> are make-up panels; highlighted rows carry part of
              an opening that crosses a joint.
            </p>
          </Section>
        </>
      )}
    </div>
  );
}
