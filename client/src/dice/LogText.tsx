import { type LogEntry, type RolledDice, sum } from '@dnd/shared';
import { withSign } from '../with-sign.ts';

const formatDice = (dice: RolledDice[]) =>
  dice.map(({ sides, results }) => `${results.length}к${sides}`).join(' + ');

type D20TextProps = { result: number; dropped?: number; bonus: number };

function D20Text({ result, dropped, bonus }: D20TextProps) {
  const details = [
    `на кубике ${result}`,
    dropped !== undefined && `отброшено ${dropped}`,
    bonus !== 0 && withSign(bonus),
  ].filter(Boolean);
  return (
    <>
      <strong>{result + bonus}</strong>
      {details.length > 1 && <small> ({details.join(', ')})</small>}
    </>
  );
}

export function LogText({ entry }: { entry: LogEntry }) {
  switch (entry.kind) {
    case 'roll': {
      const { count, sides, modifier } = entry.dice;
      const total = sum(entry.results) + modifier;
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
    case 'check': {
      const { characterName, title, dice, bonus, dropped } = entry;
      const [first] = dice;
      const [result] = first?.results ?? [];
      const isD20 = first?.sides === 20 && first.results.length === 1;
      return (
        <>
          {characterName}, {title}:{' '}
          {dice.length === 1 && isD20 && result !== undefined ? (
            <D20Text
              result={result}
              bonus={bonus}
              {...(dropped !== undefined && { dropped })}
            />
          ) : (
            <>
              <strong>
                {sum(dice.flatMap(({ results }) => results)) + bonus}
              </strong>
              {dice.length > 0 && (
                <small>
                  {' '}
                  ({formatDice(dice)}:{' '}
                  {dice.flatMap(({ results }) => results).join(' + ')}
                  {bonus !== 0 && `, ${withSign(bonus)}`})
                </small>
              )}
            </>
          )}
        </>
      );
    }
    case 'initiative':
      return (
        <>
          {entry.characterName}, инициатива: <D20Text {...entry} />
        </>
      );
    case 'experience':
      return (
        <>
          {entry.characterNames.join(', ')}:{' '}
          <strong>{withSign(entry.amount)}</strong> опыта
          {entry.characterNames.length > 1 && ' каждому'}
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
