import { useCallback, useMemo, useRef, useState } from 'react';
import { bounds, lerp, normalize, normalFromAzimuth, outwardNormal, sub } from '../model/geometry';
import type { ControlPoint, Vec2, WallFace } from '../model/types';
import { formatArea, formatLength } from '../model/units';
import { useDerived } from '../derived';
import { useStore } from '../store';

/**
 * Orthographic plan editor. Screen y maps to world z, so north (-z) is up, and
 * the SVG viewBox is expressed directly in feet.
 */
export default function PlanEditor() {
  const model = useStore((s) => s.model);
  const unit = useStore((s) => s.unit);
  const tool = useStore((s) => s.tool);
  const selection = useStore((s) => s.selection);
  const showDimensions = useStore((s) => s.showDimensions);
  const showPanels = useStore((s) => s.showPanels);
  const movePoint = useStore((s) => s.movePoint);
  const pushHistory = useStore((s) => s.pushHistory);
  const insertPointOnEdge = useStore((s) => s.insertPointOnEdge);
  const removePoint = useStore((s) => s.removePoint);
  const select = useStore((s) => s.select);
  const { massing, schedule } = useDerived();

  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);

  const ring: ControlPoint[] = model.footprint;
  const view = useMemo(() => {
    const b = bounds(ring.length ? ring : [{ x: -20, z: -20 }, { x: 20, z: 20 }]);
    const width = Math.max(b.maxX - b.minX, 10);
    const height = Math.max(b.maxZ - b.minZ, 10);
    const margin = Math.max(width, height) * 0.22 + 6;
    return {
      x: b.minX - margin,
      y: b.minZ - margin,
      w: width + margin * 2,
      h: height + margin * 2,
      span: Math.max(width, height) + margin * 2,
    };
  }, [ring]);

  const r = view.span / 90;
  const font = view.span / 45;
  const thickness = model.thickness / 12;

  const toWorld = useCallback((clientX: number, clientY: number): Vec2 | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const local = pt.matrixTransform(ctm.inverse());
    return { x: local.x, z: local.y };
  }, []);

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragId) return;
    const world = toWorld(e.clientX, e.clientY);
    if (world) movePoint(dragId, world.x, world.z);
  };

  const endDrag = () => setDragId(null);

  /** Ground-floor walls, used to place openings and panel runs in plan. */
  const groundWalls = useMemo(
    () => massing.walls.filter((w) => w.levelIndex === 0),
    [massing.walls],
  );

  const openingMarks = useMemo(() => {
    const marks: {
      id: string;
      type: 'window' | 'door';
      a: Vec2;
      b: Vec2;
      inward: Vec2;
      along: Vec2;
    }[] = [];
    for (const wall of groundWalls) {
      const along = normalize(sub(wall.end, wall.start));
      const inward = { x: -wall.normal.x, z: -wall.normal.z };
      for (const opening of wall.openings) {
        marks.push({
          id: opening.id,
          type: opening.type,
          a: {
            x: wall.start.x + along.x * opening.offset,
            z: wall.start.z + along.z * opening.offset,
          },
          b: {
            x: wall.start.x + along.x * (opening.offset + opening.width),
            z: wall.start.z + along.z * (opening.offset + opening.width),
          },
          inward,
          along,
        });
      }
    }
    return marks;
  }, [groundWalls]);

  /**
   * Panel runs drawn just outside the footprint with a gap at each joint, so the
   * 4 ft module is legible in plan.
   */
  const panelRuns = useMemo(() => {
    if (!showPanels || !schedule.panelized) return [];
    const offset = thickness + view.span * 0.012;
    const gap = Math.min(0.35, view.span * 0.002);
    return schedule.panels
      .filter((p) => p.levelIndex === 0 && p.row === 1)
      .map((p) => {
        const n = normalFromAzimuth(p.azimuth);
        const d = normalize(sub(p.end, p.start));
        return {
          id: p.id,
          remainder: p.isRemainder,
          x1: p.start.x + n.x * offset + d.x * gap,
          y1: p.start.z + n.z * offset + d.z * gap,
          x2: p.end.x + n.x * offset - d.x * gap,
          y2: p.end.z + n.z * offset - d.z * gap,
        };
      });
  }, [schedule.panels, schedule.panelized, showPanels, thickness, view.span]);

  const gridStep = view.span > 260 ? 40 : view.span > 130 ? 20 : 10;
  const gridLines: number[] = [];
  for (let g = Math.ceil(view.x / gridStep) * gridStep; g < view.x + view.w; g += gridStep) {
    gridLines.push(g);
  }
  const gridLinesZ: number[] = [];
  for (let g = Math.ceil(view.y / gridStep) * gridStep; g < view.y + view.h; g += gridStep) {
    gridLinesZ.push(g);
  }

  const path = ring.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.z}`).join(' ') + ' Z';
  const selectedWall: WallFace | undefined =
    selection?.kind === 'wall' ? groundWalls.find((w) => w.id === selection.id) : undefined;

  return (
    <div className="plan-wrap">
      <svg
        ref={svgRef}
        className="plan-svg"
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
        onClick={(e) => {
          if (e.target === svgRef.current) select(null);
        }}
      >
        <g className="plan-grid">
          {gridLines.map((g) => (
            <line key={`gx-${g}`} x1={g} y1={view.y} x2={g} y2={view.y + view.h} />
          ))}
          {gridLinesZ.map((g) => (
            <line key={`gz-${g}`} x1={view.x} y1={g} x2={view.x + view.w} y2={g} />
          ))}
        </g>

        {ring.length >= 3 && <path className="plan-fill" d={path} />}

        {/* The wall itself, drawn as a stroke of the real thickness so corners mitre. */}
        {ring.length >= 3 && <path className="plan-wall" d={path} strokeWidth={thickness} />}

        {selectedWall && (
          <line
            className="plan-wall-selected"
            strokeWidth={thickness}
            x1={selectedWall.start.x}
            y1={selectedWall.start.z}
            x2={selectedWall.end.x}
            y2={selectedWall.end.z}
          />
        )}

        {/* Openings: knock a gap in the wall, then draw the glazing or door leaf. */}
        {openingMarks.map((mark) => {
          const selected = selection?.kind === 'opening' && selection.id === mark.id;
          const width = Math.hypot(mark.b.x - mark.a.x, mark.b.z - mark.a.z);
          return (
            <g
              key={mark.id}
              className={`plan-opening ${mark.type}${selected ? ' selected' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                select({ kind: 'opening', id: mark.id });
              }}
            >
              <line
                className="plan-opening-gap"
                strokeWidth={thickness}
                x1={mark.a.x}
                y1={mark.a.z}
                x2={mark.b.x}
                y2={mark.b.z}
              />
              {mark.type === 'window' ? (
                <line
                  className="plan-glazing"
                  x1={mark.a.x}
                  y1={mark.a.z}
                  x2={mark.b.x}
                  y2={mark.b.z}
                />
              ) : (
                <>
                  <line
                    className="plan-door-leaf"
                    x1={mark.a.x}
                    y1={mark.a.z}
                    x2={mark.a.x + mark.inward.x * width}
                    y2={mark.a.z + mark.inward.z * width}
                  />
                  <path
                    className="plan-door-swing"
                    d={`M${mark.a.x + mark.inward.x * width},${mark.a.z + mark.inward.z * width} A${width},${width} 0 0 0 ${mark.b.x},${mark.b.z}`}
                  />
                </>
              )}
            </g>
          );
        })}

        {panelRuns.map((run) => (
          <line
            key={run.id}
            className={`plan-panel${run.remainder ? ' remainder' : ''}`}
            x1={run.x1}
            y1={run.y1}
            x2={run.x2}
            y2={run.y2}
          />
        ))}

        {ring.length >= 3 && <path className="plan-outline" d={path} />}

        {showDimensions &&
          ring.map((a, i) => {
            const b = ring[(i + 1) % ring.length];
            const mid = lerp(a, b, 0.5);
            const len = Math.hypot(b.x - a.x, b.z - a.z);
            if (len < 2) return null;
            // Push the label clear of the wall, on the outside of the footprint.
            const n = outwardNormal(a, b, ring);
            const px = mid.x + n.x * font * 1.8;
            const pz = mid.z + n.z * font * 1.8;
            const angle = (Math.atan2(b.z - a.z, b.x - a.x) * 180) / Math.PI;
            // Keep vertical dimensions reading bottom-to-top, as on a drawing.
            const flipped = angle >= 90 || angle < -90;
            return (
              <text
                key={`len-${i}`}
                className="plan-dim"
                x={px}
                y={pz}
                fontSize={font}
                textAnchor="middle"
                dominantBaseline="middle"
                transform={`rotate(${flipped ? angle + 180 : angle} ${px} ${pz})`}
              >
                {formatLength(len, unit)}
              </text>
            );
          })}

        {tool === 'add-point' &&
          ring.map((a, i) => {
            const mid = lerp(a, ring[(i + 1) % ring.length], 0.5);
            return (
              <g
                key={`add-${i}`}
                className="plan-add"
                onClick={(e) => {
                  e.stopPropagation();
                  insertPointOnEdge(i, mid);
                }}
              >
                <circle cx={mid.x} cy={mid.z} r={r * 1.1} />
                <line x1={mid.x - r * 0.55} y1={mid.z} x2={mid.x + r * 0.55} y2={mid.z} />
                <line x1={mid.x} y1={mid.z - r * 0.55} x2={mid.x} y2={mid.z + r * 0.55} />
              </g>
            );
          })}

        {ring.map((p, i) => (
          <g key={p.id}>
            <circle
              className={`plan-handle${dragId === p.id ? ' dragging' : ''}${
                selection?.kind === 'point' && selection.id === p.id ? ' selected' : ''
              }${tool === 'delete-point' ? ' removable' : ''}`}
              cx={p.x}
              cy={p.z}
              r={r}
              onPointerDown={(e) => {
                e.stopPropagation();
                if (tool === 'delete-point') {
                  removePoint(p.id);
                  return;
                }
                (e.target as SVGCircleElement).setPointerCapture(e.pointerId);
                pushHistory();
                select({ kind: 'point', id: p.id });
                setDragId(p.id);
              }}
              onPointerUp={endDrag}
            />
            <text className="plan-vertex-label" x={p.x + r * 1.4} y={p.z - r * 0.9} fontSize={font * 0.8}>
              V{i + 1}
            </text>
          </g>
        ))}

        <g className="plan-north" transform={`translate(${view.x + view.w - font * 2.4} ${view.y + font * 2.6})`}>
          <line x1={0} y1={font * 1.4} x2={0} y2={-font * 1.1} />
          <polygon points={`0,${-font * 1.6} ${font * 0.42},${-font * 0.6} ${-font * 0.42},${-font * 0.6}`} />
          <text x={0} y={font * 2.6} fontSize={font * 0.9} textAnchor="middle">
            N
          </text>
        </g>
      </svg>

      <div className="plan-readout">
        <span>
          Footprint <strong>{formatArea(massing.footprintArea, unit)}</strong>
        </span>
        <span>
          Perimeter <strong>{formatLength(massing.perimeter, unit)}</strong>
        </span>
        <span>
          {model.thickness}" walls · {model.openings.length} opening
          {model.openings.length === 1 ? '' : 's'} · grid {gridStep} ft
        </span>
      </div>
    </div>
  );
}
