import styles from './MapToolbar.module.css';
import { ToolIcon } from './ToolIcon.tsx';
import { toolHints, tools, type Tool } from './tools.ts';

const viewTools: Tool[] = ['pointer', 'marquee', 'ruler'];

type MapToolbarProps = {
  tool: Tool;
  canDraw: boolean;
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
  canDraw,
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
      {(canDraw ? (Object.keys(tools) as Tool[]) : viewTools).map((name) => (
        <button
          key={name}
          aria-label={tools[name]}
          title={`${tools[name]}: ${toolHints[name]}`}
          aria-pressed={name === tool}
          onClick={() => onToolChange(name)}
        >
          <ToolIcon name={name} />
        </button>
      ))}
      {canDraw && (
        <input
          type="color"
          aria-label="Цвет рисунков"
          title="Цвет рисунков"
          value={color}
          onChange={(event) => onColorChange(event.target.value)}
        />
      )}
      {canDraw && canDelete && (
        <button onClick={onDelete}>
          <ToolIcon name="erase" /> Стереть выбранное
        </button>
      )}
      {canDraw && hasDrawings && <button onClick={onClear}>Стереть всё</button>}
    </div>
  );
}
