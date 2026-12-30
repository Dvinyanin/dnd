import {
  gridLimits,
  heightFeet,
  widthFeetLimits,
  type SheetMap,
} from '@dnd/shared';
import { SidePanel } from '../SidePanel.tsx';
import styles from '../SidePanel.module.css';
import { NumberField } from './NumberField.tsx';
import type { MapChanges } from './use-map-draft.ts';

type MapPanelProps = {
  map: SheetMap;
  selectingCells: boolean;
  cellCount: number;
  onChange: (changes: MapChanges) => void;
  onCellCountChange: (count: number) => void;
  onToggleSelecting: () => void;
  onReplace: () => void;
  onRemove: () => void;
};

const format = (value: number) =>
  value.toLocaleString('ru', { maximumFractionDigits: 1 });

export function MapPanel({
  map,
  selectingCells,
  cellCount,
  onChange,
  onCellCountChange,
  onToggleSelecting,
  onReplace,
  onRemove,
}: MapPanelProps) {
  const { grid, widthFeet, plan } = map;
  const height = heightFeet(map);

  return (
    <SidePanel label="Карта">
      <section>
        <h3>Размер</h3>
        {!plan && (
          <NumberField
            label="Ширина карты, футы"
            {...widthFeetLimits}
            step={5}
            value={widthFeet}
            onChange={(value) => onChange({ widthFeet: value })}
          />
        )}
        <p className={styles.hint}>
          {format(widthFeet)} × {format(height)} футов,{' '}
          {format(widthFeet / grid.cellFeet)} × {format(height / grid.cellFeet)}{' '}
          клеток
        </p>
      </section>

      <section>
        <h3>Сетка</h3>
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={grid.visible}
            onChange={(event) =>
              onChange({ grid: { visible: event.target.checked } })
            }
          />
          Показывать сетку
        </label>
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={grid.snap}
            onChange={(event) =>
              onChange({ grid: { snap: event.target.checked } })
            }
          />
          Ставить фишки по клеткам
        </label>
        <NumberField
          label="Клетка, футы"
          {...gridLimits.cellFeet}
          step={0.5}
          value={grid.cellFeet}
          onChange={(cellFeet) => onChange({ grid: { cellFeet } })}
        />
        <label>
          Толщина линий: {format(grid.thickness)}
          <input
            type="range"
            {...gridLimits.thickness}
            step={0.5}
            value={grid.thickness}
            onChange={(event) =>
              onChange({ grid: { thickness: event.target.valueAsNumber } })
            }
          />
        </label>
        <label>
          Непрозрачность: {Math.round(grid.opacity * 100)}%
          <input
            type="range"
            {...gridLimits.opacity}
            step={0.05}
            value={grid.opacity}
            onChange={(event) =>
              onChange({ grid: { opacity: event.target.valueAsNumber } })
            }
          />
        </label>
        <label>
          Цвет
          <input
            type="color"
            value={grid.color}
            onChange={(event) =>
              onChange({ grid: { color: event.target.value } })
            }
          />
        </label>
        <div className={styles.pair}>
          <NumberField
            label="Сдвиг вправо"
            {...gridLimits.offset}
            step={0.1}
            value={grid.offsetX}
            onChange={(offsetX) => onChange({ grid: { offsetX } })}
          />
          <NumberField
            label="Сдвиг вниз"
            {...gridLimits.offset}
            step={0.1}
            value={grid.offsetY}
            onChange={(offsetY) => onChange({ grid: { offsetY } })}
          />
        </div>
      </section>

      {!plan && (
        <section>
          <h3>На картинке уже есть сетка</h3>
          <p className={styles.hint}>
            Обведите на карте квадрат по её клеткам, и масштаб посчитается сам.
            Чем больше клеток, тем точнее.
          </p>
          <NumberField
            label="Клеток по стороне квадрата"
            min={1}
            max={1000}
            step={1}
            value={cellCount}
            onChange={(count) => onCellCountChange(Math.round(count))}
          />
          <button aria-pressed={selectingCells} onClick={onToggleSelecting}>
            {selectingCells ? 'Отменить' : 'Обвести клетки'}
          </button>
        </section>
      )}

      <section>
        <h3>{plan ? 'Схема' : 'Картинка'}</h3>
        <button onClick={onReplace}>
          {plan ? 'Заменить картинкой' : 'Заменить'}
        </button>
        <button data-variant="danger" onClick={onRemove}>
          Убрать карту
        </button>
      </section>
    </SidePanel>
  );
}
