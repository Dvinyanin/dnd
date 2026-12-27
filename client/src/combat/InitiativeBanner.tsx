import { useState } from 'react';
import type { RollMode } from '@dnd/shared';
import { RollModeSwitch } from '../dice/RollModeSwitch.tsx';
import { useParty } from '../party/party-context.ts';
import styles from './InitiativeBanner.module.css';

export function InitiativeBanner() {
  const { state, userId, act } = useParty();
  const [mode, setMode] = useState<RollMode>('normal');
  const { combat, characters } = state;
  const waiting = characters.filter(
    ({ id, playerId, initiative }) =>
      playerId === userId &&
      initiative === null &&
      combat?.participantIds.includes(id),
  );
  if (waiting.length === 0) return null;

  return (
    <div className={styles.banner} role="status">
      <strong>Начинается бой!</strong>
      <RollModeSwitch value={mode} onChange={setMode} />
      {waiting.map(({ id, name }) => (
        <button
          key={id}
          className={styles.roll}
          onClick={() => {
            act({ type: 'combat.rollInitiative', ids: [id], mode });
            setMode('normal');
          }}
        >
          Бросить инициативу: {name}
        </button>
      ))}
    </div>
  );
}
