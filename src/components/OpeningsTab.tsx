import { edgeLabel } from '../model/labels';
import type { OpeningType } from '../model/types';
import { formatArea, formatLength } from '../model/units';
import { useDerived } from '../derived';
import { useStore } from '../store';
import { NumberField, Section, Segmented, Stat } from './ui';

export default function OpeningsTab() {
  const model = useStore((s) => s.model);
  const unit = useStore((s) => s.unit);
  const selection = useStore((s) => s.selection);
  const select = useStore((s) => s.select);
  const addOpening = useStore((s) => s.addOpening);
  const updateOpening = useStore((s) => s.updateOpening);
  const removeOpening = useStore((s) => s.removeOpening);
  const { massing } = useDerived();

  const windows = model.openings.filter((o) => o.type === 'window').length;
  const doors = model.openings.filter((o) => o.type === 'door').length;
  const wallsByLevel = massing.walls.filter((w) => w.levelIndex === 0);
  const openingIssues = massing.walls.flatMap((w) => w.openings.flatMap((o) => o.issues));

  return (
    <div className="tab-body">
      {openingIssues.length > 0 && (
        <div className="issues">
          {[...new Set(openingIssues)].map((issue) => (
            <p key={issue}>⚠ {issue}</p>
          ))}
        </div>
      )}

      <Section title="Totals">
        <div className="stat-grid">
          <Stat label="Windows" value={String(windows)} />
          <Stat label="Doors" value={String(doors)} />
          <Stat label="Opening area" value={formatArea(massing.openingArea, unit)} />
          <Stat
            label="Wall to open"
            value={
              massing.wallArea > 0
                ? `${((massing.openingArea / massing.wallArea) * 100).toFixed(0)}%`
                : '—'
            }
            sub="of gross wall"
          />
        </div>
      </Section>

      {wallsByLevel.map((wall) => {
        const openings = model.openings.filter(
          (o) => o.edgeIndex === wall.edgeIndex && o.levelIndex === 0,
        );
        return (
          <Section
            key={wall.id}
            title={`${edgeLabel(wall.edgeIndex)} · ${formatLength(wall.length, unit)} · ${wall.orientation}`}
            actions={
              <div className="inline-controls">
                <button type="button" className="ghost" onClick={() => addOpening(wall.edgeIndex, 'window')}>
                  + Window
                </button>
                <button type="button" className="ghost" onClick={() => addOpening(wall.edgeIndex, 'door')}>
                  + Door
                </button>
              </div>
            }
          >
            {openings.length === 0 ? (
              <p className="hint">Solid wall — no openings.</p>
            ) : (
              <table className="grid-table">
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Width</th>
                    <th>Height</th>
                    <th>Sill</th>
                    <th>From start</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {openings.map((opening) => {
                    const isSelected = selection?.kind === 'opening' && selection.id === opening.id;
                    return (
                      <tr
                        key={opening.id}
                        className={isSelected ? 'selected' : ''}
                        onClick={() => select({ kind: 'opening', id: opening.id })}
                      >
                        <td>
                          <Segmented
                            size="sm"
                            value={opening.type}
                            onChange={(type: OpeningType) => updateOpening(opening.id, { type })}
                            options={[
                              { value: 'window', label: 'Window' },
                              { value: 'door', label: 'Door' },
                            ]}
                          />
                        </td>
                        <td>
                          <NumberField
                            value={opening.width}
                            min={0.5}
                            step={0.5}
                            onChange={(width) => updateOpening(opening.id, { width })}
                          />
                        </td>
                        <td>
                          <NumberField
                            value={opening.height}
                            min={0.5}
                            step={0.25}
                            onChange={(height) => updateOpening(opening.id, { height })}
                          />
                        </td>
                        <td>
                          <NumberField
                            value={opening.sill}
                            min={0}
                            step={0.25}
                            onChange={(sill) => updateOpening(opening.id, { sill })}
                          />
                        </td>
                        <td>
                          <NumberField
                            value={opening.offset}
                            min={0}
                            step={0.5}
                            onChange={(offset) => updateOpening(opening.id, { offset })}
                          />
                        </td>
                        <td>
                          <button
                            type="button"
                            className="ghost danger"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeOpening(opening.id);
                            }}
                          >
                            ✕
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Section>
        );
      })}

      <p className="hint">
        Dimensions are in feet. A door's sill is fixed at the floor. Openings are measured from the
        wall's start corner (its lower-numbered control point), and each one adds head, jamb and
        sill or threshold details to the schedule.
      </p>
    </div>
  );
}
