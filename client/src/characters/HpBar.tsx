import type { Character } from '@dnd/shared';
import styles from './characters.module.css';

export function HpBar({ character }: { character: Character }) {
  const { hp, maxHp, tempHp } = character;
  return (
    <span className={styles.hp}>
      <span className={styles.hpTrack}>
        <span style={{ width: `${(hp / maxHp) * 100}%` }} />
      </span>
      {hp}/{maxHp}
      {tempHp > 0 && ` +${tempHp}`}
    </span>
  );
}
