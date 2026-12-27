import { CommitField } from '../CommitField.tsx';
import { useParty } from '../party/party-context.ts';
import styles from './CharacterSheet.module.css';
import type { SheetTabProps } from './use-sheet-actions.ts';

const textFields = [
  { key: 'features', label: 'Умения и черты' },
  { key: 'proficiencies', label: 'Языки и владения' },
  { key: 'personality', label: 'Личность и история' },
] as const;

export function TextsTab({ character, sheet, actions }: SheetTabProps) {
  const { act } = useParty();

  const handleDelete = () => {
    if (
      confirm(
        `Удалить лист персонажа «${character.name}» со всем, что в нём записано?`,
      )
    ) {
      act({ type: 'sheet.delete', id: character.id });
    }
  };

  return (
    <div className={styles.texts}>
      {textFields.map(({ key, label }) => (
        <CommitField
          key={key}
          multiline
          label={label}
          value={sheet[key]}
          maxLength={10_000}
          onCommit={(text) => actions.update({ [key]: text })}
        />
      ))}
      <button className={styles.addEntry} onClick={handleDelete}>
        Удалить лист персонажа
      </button>
    </div>
  );
}
