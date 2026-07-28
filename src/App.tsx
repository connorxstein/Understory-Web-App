import { useEffect, useState } from 'react';
import DetailsTab from './components/DetailsTab';
import ExportTab from './components/ExportTab';
import OpeningsTab from './components/OpeningsTab';
import PanelsTab from './components/PanelsTab';
import PlanEditor from './components/PlanEditor';
import Toolbar from './components/Toolbar';
import Viewport3D from './components/Viewport3D';
import WallTab from './components/WallTab';
import { formatArea, formatLength } from './model/units';
import { useDerived } from './derived';
import { useStore } from './store';

type StepKey = 'wall' | 'openings' | 'panels' | 'details' | 'export';

const STEPS: { key: StepKey; label: string; step?: string }[] = [
  { key: 'wall', label: 'Wall', step: '1' },
  { key: 'openings', label: 'Openings', step: '2' },
  { key: 'panels', label: 'Panelize', step: '3' },
  { key: 'details', label: 'Details', step: '4' },
  { key: 'export', label: 'Export' },
];

export default function App() {
  const view = useStore((s) => s.view);
  const unit = useStore((s) => s.unit);
  const model = useStore((s) => s.model);
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const selection = useStore((s) => s.selection);
  const removePoint = useStore((s) => s.removePoint);
  const removeOpening = useStore((s) => s.removeOpening);
  const { massing, schedule, details } = useDerived();
  const [step, setStep] = useState<StepKey>('wall');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName)) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selection?.kind === 'point') {
          e.preventDefault();
          removePoint(selection.id);
        } else if (selection?.kind === 'opening') {
          e.preventDefault();
          removeOpening(selection.id);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, selection, removePoint, removeOpening]);

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <span className="mark">◱</span>
          <div>
            <h1>Understory</h1>
            <p>Solid walls → openings → panel schedule &amp; assembly details</p>
          </div>
        </div>
        <div className="header-stats">
          <span>
            <em>Wall</em> {model.thickness}" × {formatLength(model.levels[0]?.height ?? 0, unit)}
          </span>
          <span>
            <em>Runs</em> {massing.walls.length}
          </span>
          <span>
            <em>Openings</em> {model.openings.length}
          </span>
          <span>
            <em>Net wall</em> {formatArea(massing.netWallArea, unit)}
          </span>
          <span>
            <em>Panels</em> {schedule.panelized ? schedule.totals.count : '—'}
          </span>
          <span>
            <em>Details</em> {details.length}
          </span>
        </div>
      </header>

      <Toolbar />

      <main className="workspace">
        <div className="viewport">
          {view === '3d' ? <Viewport3D /> : <PlanEditor />}
          <div className="viewport-legend">
            <span>
              <i className="swatch wall" /> Solid wall ({model.thickness}")
            </span>
            <span>
              <i className="swatch floor" /> Floor slab
            </span>
            <span>
              <i className="swatch roof" /> Roof slab
            </span>
            <span>
              <i className="swatch glass" /> Window
            </span>
            <span>
              <i className="swatch door" /> Door
            </span>
            <span>
              <i className="swatch handle" /> Control point
            </span>
          </div>
        </div>

        <aside className="inspector">
          <nav className="tabs">
            {STEPS.map((entry) => (
              <button
                key={entry.key}
                type="button"
                className={step === entry.key ? 'active' : ''}
                onClick={() => setStep(entry.key)}
              >
                {entry.step && <span className="step-number">{entry.step}</span>}
                {entry.label}
              </button>
            ))}
          </nav>
          {step === 'wall' && <WallTab />}
          {step === 'openings' && <OpeningsTab />}
          {step === 'panels' && <PanelsTab />}
          {step === 'details' && <DetailsTab />}
          {step === 'export' && <ExportTab />}
        </aside>
      </main>
    </div>
  );
}
