import { coinNames, coins, type Item } from '@dnd/shared';
import { CommitField } from '../CommitField.tsx';
import { createId } from '../create-id.ts';
import { NumberCommit } from '../NumberCommit.tsx';
import styles from './CharacterSheet.module.css';
import type { SheetTabProps } from './use-sheet-actions.ts';

export function ItemsTab({ sheet, actions }: SheetTabProps) {
  const { update, put, remove } = actions;

  const change = (item: Item, changes: Partial<Item>) =>
    put({ list: 'items', entry: { ...item, ...changes } });

  return (
    <>
      <h3>Монеты</h3>
      <div className={styles.coins}>
        {coins.map((coin) => (
          <NumberCommit
            key={coin}
            label={coinNames[coin]}
            value={sheet.coins[coin]}
            min={0}
            max={10_000_000}
            onCommit={(count) => update({ coins: { [coin]: count } })}
          />
        ))}
      </div>

      <h3>Предметы</h3>
      <ul className={styles.entries} aria-label="Предметы">
        {sheet.items.map((item) => (
          <li key={item.id} className={styles.item}>
            <CommitField
              hideLabel
              label="Предмет"
              value={item.name}
              maxLength={100}
              onCommit={(name) => name.trim() && change(item, { name })}
            />
            <NumberCommit
              hideLabel
              label={`Количество: ${item.name}`}
              value={item.count}
              min={0}
              max={1_000_000}
              onCommit={(count) => change(item, { count })}
            />
            <CommitField
              hideLabel
              label={`Заметка: ${item.name}`}
              value={item.notes}
              maxLength={1000}
              onCommit={(notes) => change(item, { notes })}
            />
            <button
              aria-label={`Удалить: ${item.name}`}
              onClick={() => remove('items', item.id)}
            >
              ✕
            </button>
          </li>
        ))}
        <li className={styles.item}>
          <CommitField
            hideLabel
            label="Новый предмет"
            placeholder="Новый предмет"
            value=""
            maxLength={100}
            onCommit={(name) => {
              if (!name.trim()) return;
              const entry = { id: createId(), name, count: 1, notes: '' };
              put({ list: 'items', entry });
            }}
          />
        </li>
      </ul>
    </>
  );
}
