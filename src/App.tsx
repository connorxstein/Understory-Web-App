import { useEffect, useState } from 'react';
import DetailsTab from './components/DetailsTab';
import ExportTab from './components/ExportTab';
import ModelTab from './components/ModelTab';
import PanelsTab from './components/PanelsTab';
import PlanEditor from './components/PlanEditor';
import Toolbar from './components/Toolbar';
import Viewport3D from './components/Viewport3D';
import { formatArea, formatLength } from './model/units';
import { useDerived } from './derived';
import { useStore } from './store';

type TabKey = 'model' | 'panels' | 'details' | 'export';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'model', label: 'Massing' },
  { key: 'panels', label: 'Panels' },
  { key: 'details', label: 'Details' },
  { key: 'export', label: 'Export' },
];

export default function App() {
  const view = useStore((s) => s.view);
  const unit = useStore((s) => s.unit);
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const selection = useStore((s) => s.selection);
  const removePoint = useStore((s) => s.removePoint);
  const { massing, schedule, details } = useDerived();
  const [tab, setTab] = useState<TabKey>('model');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName)) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selection?.kind === 'point') {
        e.preventDefault();
        removePoint(selection.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, selection, removePoint]);

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <span className="mark">◱</span>
          <div>
            <h1>Understory</h1>
            <p>Massing → envelope panel schedule &amp; assembly details</p>
          </div>
        </div>
        <div className="header-stats">
          <span>
            <em>Walls</em> {massing.walls.length}
          </span>
          <span>
            <em>Panels</em> {schedule.totals.count}
          </span>
          <span>
            <em>Details</em> {details.length}
          </span>
          <span>
            <em>Envelope</em> {formatArea(schedule.totals.area, unit)}
          </span>
          <span>
            <em>Height</em> {formatLength(massing.totalHeight, unit)}
          </span>
        </div>
      </header>

      <Toolbar />

      <main className="workspace">
        <div className="viewport">
          {view === '3d' ? <Viewport3D /> : <PlanEditor />}
          <div className="viewport-legend">
            <span>
              <i className="swatch wall" /> Wall (vertical)
            </span>
            <span>
              <i className="swatch floor" /> Floor slab
            </span>
            <span>
              <i className="swatch roof" /> Roof slab
            </span>
            <span>
              <i className="swatch vision" /> Vision glazing
            </span>
            <span>
              <i className="swatch handle" /> Control point
            </span>
          </div>
        </div>

        <aside className="inspector">
          <nav className="tabs">
            {TABS.map((entry) => (
              <button
                key={entry.key}
                type="button"
                className={tab === entry.key ? 'active' : ''}
                onClick={() => setTab(entry.key)}
              >
                {entry.label}
              </button>
            ))}
          </nav>
          {tab === 'model' && <ModelTab />}
          {tab === 'panels' && <PanelsTab />}
          {tab === 'details' && <DetailsTab />}
          {tab === 'export' && <ExportTab />}
        </aside>
      </main>
    </div>
  );
}
