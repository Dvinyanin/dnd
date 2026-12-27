import type { LogEntry } from '@dnd/shared';

const withSign = (value: number) => (value < 0 ? `−${-value}` : `+${value}`);

export function LogText({ entry }: { entry: LogEntry }) {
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
