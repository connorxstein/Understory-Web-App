import { useStore, type PresetName } from '../store';
import { Segmented } from './ui';

const PRESETS: { value: PresetName; label: string }[] = [
  { value: 'rectangle', label: 'Bar' },
  { value: 'l-shape', label: 'L-shape' },
  { value: 'u-shape', label: 'U-shape' },
  { value: 'tower', label: 'Tower' },
];

export default function Toolbar() {
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const tool = useStore((s) => s.tool);
  const setTool = useStore((s) => s.setTool);
  const unit = useStore((s) => s.unit);
  const setUnit = useStore((s) => s.setUnit);
  const snapStep = useStore((s) => s.snapStep);
  const setSnapStep = useStore((s) => s.setSnapStep);
  const showPanels = useStore((s) => s.showPanels);
  const toggleShowPanels = useStore((s) => s.toggleShowPanels);
  const showDimensions = useStore((s) => s.showDimensions);
  const toggleShowDimensions = useStore((s) => s.toggleShowDimensions);
  const loadPreset = useStore((s) => s.loadPreset);
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);

  return (
    <div className="toolbar">
      <div className="toolbar-group">
        <span className="toolbar-label">View</span>
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: '3d', label: '3D' },
            { value: 'plan', label: 'Plan' },
          ]}
        />
      </div>

      <div className="toolbar-group">
        <span className="toolbar-label">Edit</span>
        <Segmented
          value={tool}
          onChange={setTool}
          options={[
            { value: 'select', label: 'Move', title: 'Drag control points to reshape the footprint' },
            { value: 'add-point', label: 'Add point', title: 'Click an edge midpoint to insert a control point' },
            { value: 'delete-point', label: 'Remove', title: 'Click a control point to delete it' },
          ]}
        />
      </div>

      <div className="toolbar-group">
        <span className="toolbar-label">Massing</span>
        <div className="preset-row">
          {PRESETS.map((preset) => (
            <button key={preset.value} type="button" onClick={() => loadPreset(preset.value)}>
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="toolbar-group">
        <span className="toolbar-label">Snap</span>
        <select value={snapStep} onChange={(e) => setSnapStep(Number(e.target.value))}>
          <option value={0}>Off</option>
          <option value={0.1}>0.1 m</option>
          <option value={0.5}>0.5 m</option>
          <option value={1}>1.0 m</option>
        </select>
      </div>

      <div className="toolbar-group grow">
        <button type="button" className={showPanels ? 'toggle active' : 'toggle'} onClick={toggleShowPanels}>
          Panels
        </button>
        <button
          type="button"
          className={showDimensions ? 'toggle active' : 'toggle'}
          onClick={toggleShowDimensions}
        >
          Dimensions
        </button>
      </div>

      <div className="toolbar-group">
        <button type="button" onClick={undo} disabled={!canUndo} title="Undo">
          Undo
        </button>
        <button type="button" onClick={redo} disabled={!canRedo} title="Redo">
          Redo
        </button>
        <Segmented
          size="sm"
          value={unit}
          onChange={setUnit}
          options={[
            { value: 'metric', label: 'm' },
            { value: 'imperial', label: 'ft' },
          ]}
        />
      </div>
    </div>
  );
}
