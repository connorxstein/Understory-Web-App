import { useCallback, useMemo, useRef, useState } from 'react';
import { bounds, lerp, normalFromAzimuth, outwardNormal } from '../model/geometry';
import type { ControlPoint, Vec2 } from '../model/types';
import { formatLength } from '../model/units';
import { useDerived } from '../derived';
import { useStore } from '../store';

/**
 * Orthographic plan editor. Screen y maps to world z, so north (-z) is up.
 * The SVG viewBox is expressed directly in metres.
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
    const b = bounds(ring.length ? ring : [{ x: -10, z: -10 }, { x: 10, z: 10 }]);
    const width = Math.max(b.maxX - b.minX, 4);
    const height = Math.max(b.maxZ - b.minZ, 4);
    const margin = Math.max(width, height) * 0.22 + 2;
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

  /**
   * Ground-floor panel runs, drawn just outside the footprint with a gap at each
   * joint so the panel module is legible in plan.
   */
  const panelRuns = useMemo(() => {
    if (!showPanels) return [];
    const offset = view.span * 0.012;
    const gap = Math.min(0.12, view.span * 0.002);
    return schedule.panels
      .filter((p) => p.levelIndex === 0 && p.row === 1)
      .map((p) => {
        const n = normalFromAzimuth(p.azimuth);
        const dx = p.end.x - p.start.x;
        const dz = p.end.z - p.start.z;
        const len = Math.hypot(dx, dz) || 1;
        const ux = (dx / len) * gap;
        const uz = (dz / len) * gap;
        return {
          id: p.id,
          x1: p.start.x + n.x * offset + ux,
          y1: p.start.z + n.z * offset + uz,
          x2: p.end.x + n.x * offset - ux,
          y2: p.end.z + n.z * offset - uz,
        };
      });
  }, [schedule.panels, showPanels, view.span]);

  const gridStep = view.span > 120 ? 20 : view.span > 60 ? 10 : 5;
  const gridLines: number[] = [];
  for (let g = Math.ceil(view.x / gridStep) * gridStep; g < view.x + view.w; g += gridStep) {
    gridLines.push(g);
  }
  const gridLinesZ: number[] = [];
  for (let g = Math.ceil(view.y / gridStep) * gridStep; g < view.y + view.h; g += gridStep) {
    gridLinesZ.push(g);
  }

  const path = ring.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.z}`).join(' ') + ' Z';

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

        {panelRuns.map((run) => (
          <line key={run.id} className="plan-panel" x1={run.x1} y1={run.y1} x2={run.x2} y2={run.y2} />
        ))}

        {ring.length >= 3 && <path className="plan-outline" d={path} />}

        {showDimensions &&
          ring.map((a, i) => {
            const b = ring[(i + 1) % ring.length];
            const mid = lerp(a, b, 0.5);
            const len = Math.hypot(b.x - a.x, b.z - a.z);
            if (len < 0.5) return null;
            // Push the label clear of the wall, on the outside of the footprint.
            const n = outwardNormal(a, b, ring);
            const px = mid.x + n.x * font * 1.4;
            const pz = mid.z + n.z * font * 1.4;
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
          Footprint <strong>{massing.footprintArea.toFixed(1)} m²</strong>
        </span>
        <span>
          Perimeter <strong>{massing.perimeter.toFixed(1)} m</strong>
        </span>
        <span>
          {ring.length} control points · grid {gridStep} m
        </span>
      </div>
    </div>
  );
}
