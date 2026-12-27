import { useState } from 'react';
import { getAttackBonus, type Attack } from '@dnd/shared';
import { CommitField } from '../CommitField.tsx';
import { createId } from '../create-id.ts';
import { NumberCommit } from '../NumberCommit.tsx';
import panelStyles from '../SidePanel.module.css';
import { withSign } from '../with-sign.ts';
import { AbilitySelect } from './AbilitySelect.tsx';
import styles from './CharacterSheet.module.css';
import { DamageButton } from './DamageButton.tsx';
import { DamageFields } from './DamageFields.tsx';
import { Pips } from './Pips.tsx';
import type { SheetTabProps } from './use-sheet-actions.ts';

const numberFields = [
  { key: 'hp', label: 'HP', min: 0, max: 9999 },
  { key: 'maxHp', label: 'Максимум HP', min: 1, max: 9999 },
  { key: 'tempHp', label: 'Временные HP', min: 0, max: 9999 },
  { key: 'ac', label: 'Класс доспеха', min: 0, max: 999 },
  { key: 'initiativeBonus', label: 'Инициатива ±', min: -100, max: 100 },
] as const;

export function CombatTab({ character, sheet, actions }: SheetTabProps) {
  const { update, updateCharacter, put, remove, roll, rollDamage } = actions;
  const [openId, setOpenId] = useState<string | null>(null);

  const addAttack = () => {
    const entry: Attack = {
      id: createId(),
      name: 'Новая атака',
      ability: 'str',
      proficient: true,
      bonus: 0,
      damage: '1к6',
      addAbility: true,
      damageType: '',
      notes: '',
    };
    put({ list: 'attacks', entry });
    setOpenId(entry.id);
  };

  const renderForm = (attack: Attack) => {
    const change = (changes: Partial<Attack>) =>
      put({ list: 'attacks', entry: { ...attack, ...changes } });
    return (
      <div className={styles.fields}>
        <CommitField
          label="Название"
          value={attack.name}
          maxLength={100}
          onCommit={(name) => name.trim() && change({ name })}
        />
        <AbilitySelect
          label="Характеристика"
          value={attack.ability}
          onChange={(ability) => change({ ability })}
        />
        <NumberCommit
          label="Дополнительный бонус атаки"
          value={attack.bonus}
          min={-100}
          max={100}
          onCommit={(bonus) => change({ bonus })}
        />
        <label className={panelStyles.check}>
          <input
            type="checkbox"
            checked={attack.proficient}
            onChange={(event) => change({ proficient: event.target.checked })}
          />
          Владение
        </label>
        <DamageFields entry={attack} onChange={change} />
        <div className={styles.wide}>
          <CommitField
            label="Заметка"
            value={attack.notes}
            maxLength={1000}
            onCommit={(notes) => change({ notes })}
          />
        </div>
        <button onClick={() => remove('attacks', attack.id)}>
          Удалить атаку
        </button>
      </div>
    );
  };

  return (
    <>
      <div className={styles.fields}>
        {numberFields.map(({ key, label, min, max }) => (
          <NumberCommit
            key={key}
            label={label}
            value={character[key]}
            min={min}
            max={max}
            onCommit={(value) => updateCharacter({ [key]: value })}
          />
        ))}
        <CommitField
          label="Скорость"
          value={sheet.speed}
          maxLength={200}
          onCommit={(speed) => update({ speed })}
        />
        <CommitField
          label="Кости хитов, например 5к8"
          value={sheet.hitDice}
          maxLength={200}
          onCommit={(hitDice) => update({ hitDice })}
        />
        <NumberCommit
          label="Потрачено костей хитов"
          value={sheet.hitDiceUsed}
          min={0}
          max={99}
          onCommit={(hitDiceUsed) => update({ hitDiceUsed })}
        />
      </div>

      <h3>Спасброски от смерти</h3>
      <div className={styles.facts}>
        <button onClick={() => roll({ kind: 'death' })}>Бросить</button>
        <span>
          Успехи{' '}
          <Pips
            label="Успехи"
            value={sheet.deathSuccesses}
            max={3}
            onChange={(deathSuccesses) => update({ deathSuccesses })}
          />
        </span>
        <span>
          Провалы{' '}
          <Pips
            label="Провалы"
            value={sheet.deathFailures}
            max={3}
            onChange={(deathFailures) => update({ deathFailures })}
          />
        </span>
      </div>

      <h3>Атаки</h3>
      <ul className={styles.entries} aria-label="Атаки">
        {sheet.attacks.map((attack) => (
          <li key={attack.id}>
            <div className={styles.entry}>
              <button
                className={styles.entryName}
                aria-expanded={attack.id === openId}
                title="Изменить"
                onClick={() =>
                  setOpenId(attack.id === openId ? null : attack.id)
                }
              >
                {attack.name}
                {attack.notes && <small>{attack.notes}</small>}
              </button>
              <button
                aria-label={`Атака: ${attack.name}`}
                onClick={() =>
                  roll({ kind: 'attack', list: 'attacks', entryId: attack.id })
                }
              >
                Атака {withSign(getAttackBonus(sheet, attack))}
              </button>
              <DamageButton
                sheet={sheet}
                entry={attack}
                onRoll={() => rollDamage('attacks', attack.id)}
              />
            </div>
            {attack.id === openId && renderForm(attack)}
          </li>
        ))}
      </ul>
      <button className={styles.addEntry} onClick={addAttack}>
        Добавить атаку
      </button>
    </>
  );
}
