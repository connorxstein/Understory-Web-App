import { interiorAngle } from '../model/geometry';
import { edgeLabel, vertexLabel } from '../model/labels';
import { WALL_HEIGHTS, WALL_THICKNESSES } from '../model/types';
import type { Vec2, WallHeight, WallThickness } from '../model/types';
import { formatArea, formatLength } from '../model/units';
import { useDerived } from '../derived';
import { useStore } from '../store';
import { Field, NumberField, Section, Segmented, Stat } from './ui';

export default function WallTab() {
  const model = useStore((s) => s.model);
  const unit = useStore((s) => s.unit);
  const selection = useStore((s) => s.selection);
  const select = useStore((s) => s.select);
  const movePoint = useStore((s) => s.movePoint);
  const removePoint = useStore((s) => s.removePoint);
  const insertPointOnEdge = useStore((s) => s.insertPointOnEdge);
  const setEdgeLength = useStore((s) => s.setEdgeLength);
  const setThickness = useStore((s) => s.setThickness);
  const setLevelCount = useStore((s) => s.setLevelCount);
  const setAllLevelHeights = useStore((s) => s.setAllLevelHeights);
  const setSlabType = useStore((s) => s.setSlabType);
  const { massing } = useDerived();

  const ring: Vec2[] = model.footprint.map((p) => ({ x: p.x, z: p.z }));
  const groundWalls = massing.walls.filter((w) => w.levelIndex === 0);
  const wallHeight = model.levels[0]?.height ?? 9;
  const selectedWall =
    selection?.kind === 'wall' ? massing.walls.find((w) => w.id === selection.id) : undefined;

  return (
    <div className="tab-body">
      {massing.issues.length > 0 && (
        <div className="issues">
          {massing.issues.map((issue) => (
            <p key={issue}>⚠ {issue}</p>
          ))}
        </div>
      )}

      <Section title="Wall assembly">
        <Field label="Thickness" hint="nominal">
          <Segmented
            value={String(model.thickness) as `${WallThickness}`}
            onChange={(value) => setThickness(Number(value) as WallThickness)}
            options={WALL_THICKNESSES.map((t) => ({
              value: String(t) as `${WallThickness}`,
              label: `${t}"`,
            }))}
          />
        </Field>
        <Field label="Wall height" hint="floor to top of wall">
          <Segmented
            value={String(wallHeight) as `${WallHeight}`}
            onChange={(value) => setAllLevelHeights(Number(value))}
            options={WALL_HEIGHTS.map((h) => ({
              value: String(h) as `${WallHeight}`,
              label: `${h}'`,
            }))}
          />
        </Field>
        {model.levels.length > 1 && (
          <p className="hint">
            All {model.levels.length} storeys are set to {formatLength(wallHeight, unit)}.
          </p>
        )}
        <Field label="Storeys">
          <NumberField value={model.levels.length} min={1} max={12} step={1} onChange={setLevelCount} />
        </Field>
      </Section>

      <Section title="Wall runs">
        <p className="hint">
          Set each run to an exact length, or drag the corner handles in the viewport. Changing a
          length slides that wall's far corner along its own direction.
        </p>
        <table className="grid-table">
          <thead>
            <tr>
              <th>Wall</th>
              <th>Length</th>
              <th>Face</th>
              <th>Gross</th>
              <th>Openings</th>
            </tr>
          </thead>
          <tbody>
            {groundWalls.map((wall) => (
              <tr
                key={wall.id}
                className={selection?.kind === 'wall' && selection.id === wall.id ? 'selected' : ''}
                onClick={() => select({ kind: 'wall', id: wall.id })}
              >
                <td className="mono">{edgeLabel(wall.edgeIndex)}</td>
                <td>
                  <NumberField
                    value={wall.length}
                    min={1}
                    step={1}
                    onChange={(length) => setEdgeLength(wall.edgeIndex, length)}
                  />
                </td>
                <td>{wall.orientation}</td>
                <td>{formatArea(wall.area, unit)}</td>
                <td>{wall.openings.length || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title="Totals">
        <div className="stat-grid">
          <Stat label="Footprint" value={formatArea(massing.footprintArea, unit)} />
          <Stat label="Perimeter" value={formatLength(massing.perimeter, unit)} />
          <Stat
            label="Height"
            value={formatLength(massing.totalHeight, unit)}
            sub={model.levels.length > 1 ? `${model.levels.length} storeys` : undefined}
          />
          <Stat label="Gross wall" value={formatArea(massing.wallArea, unit)} />
          <Stat label="Openings" value={formatArea(massing.openingArea, unit)} sub={`${model.openings.length} total`} />
          <Stat label="Net wall" value={formatArea(massing.netWallArea, unit)} sub="area to build" />
        </div>
      </Section>

      <Section
        title={`Control points (${model.footprint.length})`}
        actions={
          <button type="button" className="ghost" onClick={() => insertPointOnEdge(model.footprint.length - 1)}>
            + Add on last run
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
                      step={1}
                      onChange={(x) => movePoint(point.id, x, point.z, { commit: true })}
                    />
                  </td>
                  <td>
                    <NumberField
                      value={point.z}
                      step={1}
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
          Use the “Add point” tool to insert a control point on a run and make an L- or U-shaped
          footprint.
        </p>
      </Section>

      <Section title="Horizontal slabs">
        <p className="hint">
          Every horizontal surface is a slab. Designate each one as a floor or a roof — the
          designation drives which junction details are scheduled at that elevation.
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
            <Stat label="Gross area" value={formatArea(selectedWall.area, unit)} />
            <Stat label="Net area" value={formatArea(selectedWall.netArea, unit)} />
            <Stat
              label="Orientation"
              value={selectedWall.orientation}
              sub={`${selectedWall.azimuth.toFixed(0)}° azimuth`}
            />
          </div>
        </Section>
      )}
    </div>
  );
}
