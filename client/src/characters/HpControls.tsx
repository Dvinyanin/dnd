import { useState } from 'react';
import { useParty } from '../party/party-context.ts';
import { parseInteger } from '../parse-integer.ts';
import styles from './characters.module.css';

export function HpControls({ ids }: { ids: string[] }) {
  const { act } = useParty();
  const [text, setText] = useState('');
  const amount = parseInteger(text, 1, 9999);

  const apply = (sign: 1 | -1) => {
    if (amount === null) return;
    act({ type: 'character.damage', ids, amount: amount * sign });
    setText('');
  };

  return (
    <div className={styles.hpControls}>
      <input
        type="number"
        min={1}
        placeholder="HP"
        aria-label="Сколько HP"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => event.key === 'Enter' && apply(1)}
      />
      <button
        data-variant="danger"
        disabled={amount === null}
        onClick={() => apply(1)}
      >
        Урон
      </button>
      <button
        className={styles.heal}
        disabled={amount === null}
        onClick={() => apply(-1)}
      >
        Лечение
      </button>
    </div>
  );
}
