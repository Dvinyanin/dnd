import { useState } from 'react';
import { parseInteger } from '../parse-integer.ts';
import { useParty } from '../party/party-context.ts';
import styles from './characters.module.css';

const maxAmount = 10_000_000;

export function ExperienceForm({ ids }: { ids: string[] }) {
  const { act } = useParty();
  const [text, setText] = useState('');
  const amount = parseInteger(text, -maxAmount, maxAmount);
  const share = amount === null ? 0 : Math.trunc(amount / ids.length);

  const give = (value: number) => {
    act({ type: 'character.addExperience', ids, amount: value });
    setText('');
  };

  return (
    <div className={styles.hpControls}>
      <input
        type="number"
        placeholder="Опыт"
        aria-label="Сколько опыта"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <button disabled={!amount} onClick={() => amount && give(amount)}>
        {ids.length > 1 ? 'Каждому' : 'Добавить'}
      </button>
      {ids.length > 1 && (
        <button
          disabled={share === 0}
          title="Поделить поровну, остаток отбрасывается"
          onClick={() => give(share)}
        >
          Поделить
        </button>
      )}
    </div>
  );
}
