# Understory

Turn a simple building massing model into an envelope panel schedule and a set of
recommended assembly details.

Draw a volume, drag its corners, tell it which horizontal slabs are floors and which are
roofs — and the app derives the walls, panelises them, and schedules the junction details
(wall-to-wall, wall-to-floor, wall-to-roof) with quantities.

## The idea

```
footprint + storey heights
        │
        ├─► massing        every vertical face is a wall, every horizontal face is a slab
        │                  the user designates each slab as a floor or a roof
        │
        ├─► panels         each wall is divided by max panel width/height into panels,
        │                  identical panels are grouped under a type mark
        │
        ├─► junctions      every place two envelope surfaces meet is enumerated:
        │                  corners, panel joints, slab edges, base of wall, roof edge
        │
        └─► details        each junction resolves to a recommended assembly detail with
                           control-layer continuity, components, notes and quantities
```

## What it does

**Massing editor**
- Footprint with draggable control points, in a 3D viewport or an orthographic plan editor.
- Add a control point on any edge to make an L-, U- or any other orthogonal or angled shape;
  remove points you don't need.
- Grid snapping (off / 0.1 / 0.5 / 1.0 m), typed coordinates, undo/redo, metric or imperial.
- Storey count and per-level floor-to-floor heights.
- Presets: bar, L-shape, U-shape, tower.
- Warns about degenerate edges and self-intersecting footprints.

**Classification**
- Vertical faces become walls, tagged with level, edge, length, height, area, azimuth and
  compass orientation.
- Horizontal faces become slabs. Each one is designated **floor** or **roof**; the lowest
  slab is always treated as bearing on grade. The designation drives which details get
  scheduled at that elevation.

**Panel schedule**
- Max panel width and height, with an *equal panels* or *max + remainder* division strategy.
- Vision glazing band (sill/head above finished floor) splits every panel into vision and
  spandrel area, and classifies it as vision / spandrel / mixed / opaque.
- Panel type marks (P-A, P-B, …) grouping geometrically identical panels, with counts.
- Totals: envelope area, WWR, weight from the system's unit weight, heaviest crane pick.
- Breakdown by orientation, filterable instance schedule.

**Assembly details**
- Nine junction conditions, each with a recommended detail: outside/inside vertical corner,
  vertical panel joint, horizontal stack joint, base of wall at grade, intermediate slab
  edge, parapet, eave, and parapet corner.
- Each detail states how the **water, air, vapour, thermal and structural** layers carry
  through the junction, plus key components, coordination notes and the failure modes to
  watch for.
- Recommendations adapt to the selected envelope system: unitised curtain wall, rainscreen
  over stud backup, architectural precast, or prefabricated mass timber panel.
- Quantities are taken off the model — linear metres of each condition, and where it occurs.

**Export**
- CSV: panel schedule, panel type list, assembly detail schedule, project summary.
- JSON: save and reload the massing model.

## Running it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # geometry, panelisation and detail-engine tests
npm run typecheck
npm run build
```

## Coordinate and unit conventions

Plan coordinates are `(x, z)` with `y` up, matching three.js. `+x` is east and `-z` is
north, so azimuths are measured clockwise from `-z`. All internal lengths are metres;
imperial display converts at the edge, and CSV headers carry the unit that was active at
export time.

## Layout

```
src/model/       pure domain logic, no React
  geometry.ts    polygon maths: area, winding, outward normals, corner angles, intersections
  massing.ts     footprint + levels → classified wall and slab faces
  panels.ts      wall faces → panels, type marks and totals
  junctions.ts   massing + panels → enumerated junction conditions with quantities
  details.ts     the detail catalogue and the junction → recommendation rules
  exporters.ts   CSV writers
  units.ts       metric / imperial formatting, including feet-and-inches
src/components/  3D viewport, plan editor, inspector tabs
src/store.ts     model state, editing operations, history
src/derived.ts   model → massing → panels → junctions → details pipeline
```

## Scope and limits

The massing is a single extruded prism: one footprint, uniform across all storeys. Setbacks,
podiums, holes/courtyards, sloped roofs and openings placed individually are not modelled —
the vision band is a continuous horizontal band rather than discrete windows. Panel weights
come from an assumed unit weight, not a real system.

The recommended details are generic best practice meant to start a design conversation. They
are not project-specific detailing and are no substitute for structural design, a building
and energy code review, or the judgement of the responsible professionals.
