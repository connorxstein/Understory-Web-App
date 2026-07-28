import { interiorAngle } from '../model/geometry';
import { vertexLabel } from '../model/massing';
import type { Vec2 } from '../model/types';
import { formatArea, formatLength } from '../model/units';
import { useDerived } from '../derived';
import { useStore } from '../store';
import { Field, NumberField, Section, Segmented, Stat } from './ui';

export default function ModelTab() {
  const model = useStore((s) => s.model);
  const unit = useStore((s) => s.unit);
  const selection = useStore((s) => s.selection);
  const select = useStore((s) => s.select);
  const movePoint = useStore((s) => s.movePoint);
  const removePoint = useStore((s) => s.removePoint);
  const insertPointOnEdge = useStore((s) => s.insertPointOnEdge);
  const setLevelCount = useStore((s) => s.setLevelCount);
  const setLevelHeight = useStore((s) => s.setLevelHeight);
  const setAllLevelHeights = useStore((s) => s.setAllLevelHeights);
  const setSlabType = useStore((s) => s.setSlabType);
  const { massing } = useDerived();

  const ring: Vec2[] = model.footprint.map((p) => ({ x: p.x, z: p.z }));
  const selectedWall =
    selection?.kind === 'wall' ? massing.walls.find((w) => w.id === selection.id) : undefined;
  const selectedSlab =
    selection?.kind === 'slab' ? massing.slabs.find((s) => s.id === selection.id) : undefined;

  return (
    <div className="tab-body">
      {massing.issues.length > 0 && (
        <div className="issues">
          {massing.issues.map((issue) => (
            <p key={issue}>⚠ {issue}</p>
          ))}
        </div>
      )}

      <Section title="Volume">
        <div className="stat-grid">
          <Stat label="Footprint" value={formatArea(massing.footprintArea, unit)} />
          <Stat label="Perimeter" value={formatLength(massing.perimeter, unit)} />
          <Stat label="Height" value={formatLength(massing.totalHeight, unit)} sub={`${model.levels.length} storeys`} />
          <Stat label="Gross floor area" value={formatArea(massing.grossFloorArea, unit)} />
        </div>
      </Section>

      <Section
        title={`Control points (${model.footprint.length})`}
        actions={
          <button type="button" className="ghost" onClick={() => insertPointOnEdge(model.footprint.length - 1)}>
            + Add on last edge
          </button>
        }
      >
        <table className="grid-table">
          <thead>
            <tr>
              <th>Pt</th>
              <th>X</th>
              <th>Z</th>
              <th>Corner</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {model.footprint.map((point, i) => {
              const angle = ring.length >= 3 ? interiorAngle(ring, i) : 180;
              const isSelected = selection?.kind === 'point' && selection.id === point.id;
              return (
                <tr
                  key={point.id}
                  className={isSelected ? 'selected' : ''}
                  onClick={() => select({ kind: 'point', id: point.id })}
                >
                  <td>{vertexLabel(i)}</td>
                  <td>
                    <NumberField
                      value={point.x}
                      step={0.5}
                      onChange={(x) => movePoint(point.id, x, point.z, { commit: true })}
                    />
                  </td>
                  <td>
                    <NumberField
                      value={point.z}
                      step={0.5}
                      onChange={(z) => movePoint(point.id, point.x, z, { commit: true })}
                    />
                  </td>
                  <td className={angle > 180 ? 'reentrant' : ''}>
                    {angle.toFixed(0)}° {angle > 180 ? 'inside' : 'outside'}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="ghost danger"
                      disabled={model.footprint.length <= 3}
                      onClick={(e) => {
                        e.stopPropagation();
                        removePoint(point.id);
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
        <p className="hint">
          Drag the orange handles in the viewport, or type exact coordinates here. Use the “Add point”
          tool to insert a control point on an edge and make an L- or U-shaped volume.
        </p>
      </Section>

      <Section title="Levels">
        <div className="field-row">
          <Field label="Storeys">
            <NumberField value={model.levels.length} min={1} max={60} step={1} onChange={setLevelCount} />
          </Field>
          <Field label="Set all floor-to-floor" hint="m">
            <NumberField
              value={model.levels[0]?.height ?? 3.6}
              min={2}
              max={12}
              step={0.1}
              onChange={setAllLevelHeights}
            />
          </Field>
        </div>
        <table className="grid-table">
          <thead>
            <tr>
              <th>Level</th>
              <th>Floor-to-floor</th>
              <th>Elevation</th>
            </tr>
          </thead>
          <tbody>
            {model.levels.map((level, i) => (
              <tr key={level.id}>
                <td>{level.name}</td>
                <td>
                  <NumberField
                    value={level.height}
                    min={2}
                    max={12}
                    step={0.1}
                    onChange={(h) => setLevelHeight(i, h)}
                  />
                </td>
                <td className="muted">{formatLength(massing.elevations[i], unit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title="Horizontal slabs">
        <p className="hint">
          Every horizontal surface is a slab. Designate each one as a floor or a roof — the designation
          drives which junction details are scheduled at that elevation.
        </p>
        <table className="grid-table">
          <thead>
            <tr>
              <th>Slab</th>
              <th>Elevation</th>
              <th>Designation</th>
            </tr>
          </thead>
          <tbody>
            {massing.slabs.map((slab) => (
              <tr
                key={slab.id}
                className={selection?.kind === 'slab' && selection.id === slab.id ? 'selected' : ''}
                onClick={() => select({ kind: 'slab', id: slab.id })}
              >
                <td>{slab.name}</td>
                <td className="muted">{formatLength(slab.elevation, unit)}</td>
                <td>
                  <Segmented
                    size="sm"
                    value={slab.type}
                    onChange={(type) => setSlabType(slab.slabIndex, type)}
                    options={[
                      { value: 'floor', label: 'Floor' },
                      { value: 'roof', label: 'Roof' },
                    ]}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      {selectedWall && (
        <Section title={`Selected wall · ${selectedWall.id}`}>
          <div className="stat-grid">
            <Stat label="Level" value={selectedWall.levelName} />
            <Stat label="Length" value={formatLength(selectedWall.length, unit)} />
            <Stat label="Height" value={formatLength(selectedWall.height, unit)} />
            <Stat label="Area" value={formatArea(selectedWall.area, unit)} />
            <Stat
              label="Orientation"
              value={selectedWall.orientation}
              sub={`${selectedWall.azimuth.toFixed(0)}° azimuth`}
            />
            <Stat label="Classification" value="Vertical → wall" />
          </div>
        </Section>
      )}

      {selectedSlab && (
        <Section title={`Selected slab · ${selectedSlab.name}`}>
          <div className="stat-grid">
            <Stat label="Elevation" value={formatLength(selectedSlab.elevation, unit)} />
            <Stat label="Area" value={formatArea(selectedSlab.area, unit)} />
            <Stat label="Perimeter" value={formatLength(selectedSlab.perimeter, unit)} />
            <Stat label="Designation" value={selectedSlab.type === 'roof' ? 'Roof' : 'Floor'} />
          </div>
          <Segmented
            value={selectedSlab.type}
            onChange={(type) => setSlabType(selectedSlab.slabIndex, type)}
            options={[
              { value: 'floor', label: 'Floor' },
              { value: 'roof', label: 'Roof' },
            ]}
          />
        </Section>
      )}
    </div>
  );
}
