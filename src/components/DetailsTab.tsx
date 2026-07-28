import { useState } from 'react';
import { JUNCTION_LABELS, SYSTEM_LABELS } from '../model/details';
import type { RoofEdgeCondition } from '../model/types';
import { formatLength } from '../model/units';
import { useDerived } from '../derived';
import { useStore } from '../store';
import { Field, NumberField, Section, Segmented } from './ui';

export default function DetailsTab() {
  const model = useStore((s) => s.model);
  const unit = useStore((s) => s.unit);
  const setPanelConfig = useStore((s) => s.setPanelConfig);
  const { details } = useDerived();
  const [open, setOpen] = useState<string | null>(details[0]?.code ?? null);

  return (
    <div className="tab-body">
      <Section title="Roof edge">
        <div className="field-row">
          <Field label="Condition">
            <Segmented
              value={model.panel.roofEdge}
              onChange={(roofEdge: RoofEdgeCondition) => setPanelConfig({ roofEdge })}
              options={[
                { value: 'parapet', label: 'Parapet' },
                { value: 'eave', label: 'Eave' },
              ]}
            />
          </Field>
          {model.panel.roofEdge === 'parapet' && (
            <Field label="Parapet height" hint="ft">
              <NumberField
                value={model.panel.parapetHeight}
                min={0}
                max={12}
                step={0.25}
                onChange={(parapetHeight) => setPanelConfig({ parapetHeight })}
              />
            </Field>
          )}
        </div>
        <p className="hint">
          Details are generated for <strong>{SYSTEM_LABELS[model.panel.system]}</strong>. Change the
          system on the Panels tab to see system-specific components and cautions.
        </p>
      </Section>

      <Section title={`Assembly details (${details.length})`}>
        <table className="grid-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Condition</th>
              <th>Occurrences</th>
              <th>Quantity</th>
            </tr>
          </thead>
          <tbody>
            {details.map((detail) => (
              <tr
                key={detail.code}
                className={open === detail.code ? 'selected' : ''}
                onClick={() => setOpen(open === detail.code ? null : detail.code)}
              >
                <td className="mono">{detail.code}</td>
                <td className="wrap">{detail.title}</td>
                <td>{detail.occurrences}</td>
                <td>
                  {detail.unit === 'ft'
                    ? formatLength(detail.quantity, unit, 1)
                    : `${detail.quantity} ea`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      {details.map((detail) => {
        const expanded = open === detail.code;
        return (
          <article key={detail.code} className={`detail-card${expanded ? ' expanded' : ''}`}>
            <header onClick={() => setOpen(expanded ? null : detail.code)}>
              <div>
                <span className="mono code">{detail.code}</span>
                <h4>{detail.title}</h4>
                <p className="junction">{JUNCTION_LABELS[detail.junctionType]}</p>
              </div>
              <div className="qty">
                <strong>
                  {detail.unit === 'ft'
                    ? formatLength(detail.quantity, unit, 1)
                    : `${detail.quantity}`}
                </strong>
                <span>{detail.unit === 'ft' ? 'total run' : 'locations'}</span>
              </div>
            </header>

            {expanded && (
              <div className="detail-body">
                <p className="condition">{detail.condition}</p>

                <h5>Control layer continuity</h5>
                <dl className="layers">
                  <dt>Water</dt>
                  <dd>{detail.layers.water}</dd>
                  <dt>Air</dt>
                  <dd>{detail.layers.air}</dd>
                  <dt>Vapour</dt>
                  <dd>{detail.layers.vapour}</dd>
                  <dt>Thermal</dt>
                  <dd>{detail.layers.thermal}</dd>
                  <dt>Structure</dt>
                  <dd>{detail.layers.structure}</dd>
                </dl>

                <h5>Key components</h5>
                <ul>
                  {detail.components.map((component) => (
                    <li key={component}>{component}</li>
                  ))}
                </ul>

                {detail.notes.length > 0 && (
                  <>
                    <h5>Notes</h5>
                    <ul>
                      {detail.notes.map((note) => (
                        <li key={note}>{note}</li>
                      ))}
                    </ul>
                  </>
                )}

                {detail.risks.length > 0 && (
                  <>
                    <h5>Watch out for</h5>
                    <ul className="risks">
                      {detail.risks.map((risk) => (
                        <li key={risk}>{risk}</li>
                      ))}
                    </ul>
                  </>
                )}

                <h5>Occurs at</h5>
                <ul className="locations">
                  {detail.locations.slice(0, 12).map((location) => (
                    <li key={location}>{location}</li>
                  ))}
                  {detail.locations.length > 12 && (
                    <li className="muted">+{detail.locations.length - 12} more</li>
                  )}
                </ul>
              </div>
            )}
          </article>
        );
      })}

      <p className="disclaimer">
        These recommendations are a starting point for design coordination — they are generic
        best-practice assemblies, not a substitute for project-specific detailing, structural design,
        or a building-code and energy-code review by the responsible professionals.
      </p>
    </div>
  );
}
