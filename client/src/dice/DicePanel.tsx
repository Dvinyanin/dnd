import { useState } from 'react';
import { diceSides } from '@dnd/shared';
import { parseInteger } from '../parse-integer.ts';
import { useParty } from '../party/party-context.ts';
import panelStyles from '../SidePanel.module.css';
import styles from './DicePanel.module.css';
import { LogText } from './LogText.tsx';

export function DicePanel() {
  const { state, act, rollingIds, isDiceAnimated, setIsDiceAnimated } =
    useParty();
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
        <label className={panelStyles.check}>
          <input
            type="checkbox"
            checked={isDiceAnimated}
            onChange={(event) => setIsDiceAnimated(event.target.checked)}
          />
          Показывать, как катятся кубики
        </label>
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
              <span>
                {rollingIds.has(entry.id) ? (
                  'Кубики катятся…'
                ) : (
                  <LogText entry={entry} />
                )}
              </span>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
