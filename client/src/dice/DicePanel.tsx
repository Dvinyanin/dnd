import { useState } from 'react';
import { diceSides, type LogEntry } from '@dnd/shared';
import { parseInteger } from '../parse-integer.ts';
import { useParty } from '../party/party-context.ts';
import styles from './DicePanel.module.css';

const withSign = (value: number) => (value < 0 ? `−${-value}` : `+${value}`);

function describe(entry: LogEntry) {
  switch (entry.kind) {
    case 'roll': {
      const { count, sides, modifier } = entry.dice;
      const total = entry.results.reduce((sum, value) => sum + value, modifier);
      const details = count > 1 || modifier !== 0;
      return (
        <>
          {count}к{sides}
          {modifier !== 0 && withSign(modifier)}: <strong>{total}</strong>
          {details && (
            <small>
              {' '}
              ({entry.results.join(' + ')}
              {modifier !== 0 && `, ${withSign(modifier)}`})
            </small>
          )}
        </>
      );
    }
    case 'initiative':
      return (
        <>
          {entry.characterName}, инициатива:{' '}
          <strong>{entry.result + entry.bonus}</strong>
          {entry.bonus !== 0 && (
            <small>
              {' '}
              ({entry.result}, {withSign(entry.bonus)})
            </small>
          )}
        </>
      );
    case 'hp':
      return (
        <>
          {entry.characterName}: {withSign(-entry.amount)} HP, осталось{' '}
          <strong>{entry.hp}</strong>
          {entry.tempHp > 0 && ` и ${entry.tempHp} временных`}
        </>
      );
  }
}

export function DicePanel() {
  const { state, act } = useParty();
  const [count, setCount] = useState('1');
  const [modifier, setModifier] = useState('0');

  const roll = (sides: (typeof diceSides)[number]) =>
    act({
      type: 'dice.roll',
      dice: {
        sides,
        count: parseInteger(count, 1, 50) ?? 1,
        modifier: parseInteger(modifier, -1000, 1000) ?? 0,
      },
    });

  return (
    <>
      <section>
        <h3>Кубики</h3>
        <div className={styles.options}>
          <label>
            Сколько
            <input
              type="number"
              min={1}
              max={50}
              value={count}
              onChange={(event) => setCount(event.target.value)}
            />
          </label>
          <label>
            Модификатор
            <input
              type="number"
              value={modifier}
              onChange={(event) => setModifier(event.target.value)}
            />
          </label>
        </div>
        <div className={styles.dice}>
          {diceSides.map((sides) => (
            <button key={sides} onClick={() => roll(sides)}>
              к{sides}
            </button>
          ))}
        </div>
      </section>
      <section>
        <h3>Журнал</h3>
        {state.log.length === 0 && <p>Бросков ещё не было.</p>}
        <ol className={styles.log} aria-label="Журнал">
          {state.log.toReversed().map((entry) => (
            <li key={entry.id}>
              <small>
                {new Date(entry.time).toLocaleTimeString('ru', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                {entry.author}
              </small>
              <span>{describe(entry)}</span>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
