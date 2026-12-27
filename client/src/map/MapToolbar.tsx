import styles from './MapToolbar.module.css';
import { tools, type Tool } from './tools.ts';

type MapToolbarProps = {
  tool: Tool;
  color: string;
  canDelete: boolean;
  hasDrawings: boolean;
  onToolChange: (tool: Tool) => void;
  onColorChange: (color: string) => void;
  onDelete: () => void;
  onClear: () => void;
};

export function MapToolbar({
  tool,
  color,
  canDelete,
  hasDrawings,
  onToolChange,
  onColorChange,
  onDelete,
  onClear,
}: MapToolbarProps) {
  return (
    <div className={styles.toolbar} role="toolbar" aria-label="Инструменты">
      {(Object.keys(tools) as Tool[]).map((name) => (
        <button
          key={name}
          aria-pressed={name === tool}
          onClick={() => onToolChange(name)}
        >
          {tools[name]}
        </button>
      ))}
      <input
        type="color"
        aria-label="Цвет рисунков"
        value={color}
        onChange={(event) => onColorChange(event.target.value)}
      />
      {canDelete && <button onClick={onDelete}>Стереть выбранное</button>}
      {hasDrawings && <button onClick={onClear}>Стереть всё</button>}
    </div>
  );
}
