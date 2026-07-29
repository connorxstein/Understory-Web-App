# Understory

Model a solid exterior wall, cut openings into it, then panelise it — and get back a
schedule of envelope panels plus the recommended assembly details for every junction the
model creates.

## The workflow

```
1. Wall       thickness 8" / 12" / 16" / 24", height 8' / 9' / 10',
              and the length of each wall run
                    │
2. Openings   windows and doors with editable width, height, sill and position
                    │
3. Panelize   one button: every run is broken into as many 4 ft panels as fit,
              and the leftover length becomes one shorter make-up panel
                    │
4. Details    each junction the model creates resolves to a recommended assembly
```

Nothing is panelised until you ask for it. Up to that point the envelope is a solid wall,
which is what the schedule and the details describe.

## What it does

**1 · Wall**
- Nominal thickness of 8, 12, 16 or 24 inches, carried through to the 3D solid and the plan.
- Wall height of 8, 9 or 10 feet.
- Set each wall run to an exact length, or drag its corner handles in the 3D view or the
  orthographic plan editor.
- Insert a control point on any run to make an L-, U- or any other shape; remove points you
  don't need. Presets for rectangle, L and U.
- Multi-storey if you want it, with each horizontal slab designated **floor** or **roof**.
- Warns about runs too short to turn a corner, and about self-intersecting footprints.

**2 · Openings**
- Add windows and doors to any run; each has an editable width, height, sill height and
  position along the wall.
- The window/door flag drives the geometry (a door sits on the floor) and the details
  (a window gets a sill, a door gets a threshold).
- Openings are cut through the solid wall in 3D, with the real reveal depth, and drawn in
  plan as a gap in the wall with glazing or a door swing.
- Flags openings that run past the end of a wall, are taller than the wall, overlap each
  other, or leave less than 6" of wall between them.
- Openings stay attached to their wall when runs are split or merged.

**3 · Panelize**
- Divides every run into as many full-module (4 ft by default) panels as fit, leaving the
  remainder as one shorter make-up panel at the end of the run.
- Walls taller than the maximum panel height are split into stacked rows.
- Each panel carries its share of any opening: gross area, opening area, net area, and
  whether it is solid, or carries a window, a door, or both.
- Panel type marks (P-A, P-B, …) group identical panels, with counts and weights.
- Flags the two things that make a panel layout unbuildable: openings that run across a
  panel joint, and make-up panels too narrow to fabricate.

**4 · Details**
- Thirteen junction conditions, each with a recommended assembly: outside and inside
  vertical corners, vertical and horizontal panel joints, base of wall at grade,
  intermediate slab edge, parapet, eave, parapet corner, and the opening head, jamb, window
  sill and door threshold.
- Each detail states how the **water, air, vapour, thermal and structural** layers carry
  through the junction, plus key components, coordination notes, and the failure modes to
  watch for.
- Recommendations adapt to the selected envelope system: rainscreen over stud backup,
  unitised curtain wall, architectural precast, or prefabricated mass timber.
- Quantities come off the model — linear feet of each condition, and where it occurs.

**Export**
- CSV: panel schedule, panel type list, opening schedule, assembly detail schedule, project
  summary.
- JSON: save and reload the model.

## Running it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # geometry, openings, panelising, details and editing tests
npm run typecheck
npm run build
```

## Deploying

The app is a fully static single-page build — no server, no environment variables, no
data leaves the browser. `vercel.json` pins the Vite preset, so Vercel needs no further
configuration:

```bash
npm i -g vercel
vercel          # preview deployment
vercel --prod   # production
```

Or import the repository at [vercel.com/new](https://vercel.com/new) and accept the
detected settings (build `npm run build`, output `dist`).

There is deliberately no SPA catch-all rewrite: the app has no client-side router, so an
unknown path should 404 rather than silently render the editor.

## Conventions

The internal base unit is the **foot**, because every dimension in the tool is imperial;
wall thickness is carried in inches since it is chosen from a fixed list. Metric is a
display conversion — the toolbar toggles it, and CSV headers carry whichever unit was
active at export.

Plan coordinates are `(x, z)` with `y` up, matching three.js: `+x` is east, `-z` is north,
so azimuths read clockwise from `-z`. The footprint is the **outside face** of the wall.
Openings are measured from a run's start corner, meaning its lower-numbered control point.

## Layout

```
src/model/       pure domain logic, no React
  geometry.ts    polygon maths: area, winding, outward normals, corner angles, intersections
  openings.ts    places openings on a wall run and validates them
  massing.ts     footprint + levels + openings → classified wall and slab faces
  panels.ts      wall runs → panels, type marks, opening take-off, totals
  junctions.ts   massing + openings + panels → junction conditions with quantities
  details.ts     the detail catalogue and the junction → recommendation rules
  exporters.ts   CSV writers
  units.ts       feet/inches and metric formatting
src/components/  3D viewport, plan editor, and the four workflow steps
src/store.ts     model state, editing operations, history
src/derived.ts   model → massing → panels → junctions → details pipeline
```

## Scope and limits

The volume is a single extruded prism: one footprint, uniform across storeys. Setbacks,
courtyards, sloped roofs and curved walls are not modelled. Panelising divides each run
independently, so a panel joint can land in the middle of an opening — the tool reports
this rather than moving the joints for you. Panel weights come from an assumed unit weight
per square foot, not from a real assembly build-up.

The recommended details are generic best practice meant to start a design conversation.
They are not project-specific detailing, and are no substitute for structural design, a
building and energy code review, or the judgement of the responsible professionals.
