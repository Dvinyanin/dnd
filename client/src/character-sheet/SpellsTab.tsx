import { useState } from 'react';
import {
  abilities,
  abilityNames,
  formatSpellLevel,
  getSpellAttackBonus,
  getSpellSaveDc,
  slotLevels,
  toCharacterSpell,
  type CharacterSpell,
  type SlotLevel,
} from '@dnd/shared';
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
import { SpellPicker } from './SpellPicker.tsx';
import type { SheetTabProps } from './use-sheet-actions.ts';

const maxPips = 9;

const checks = ['attack', ...abilities] as const;

export function SpellsTab({ sheet, actions }: SheetTabProps) {
  const { update, put, remove, roll, rollDamage } = actions;
  const [openId, setOpenId] = useState<string | null>(null);
  const [isPicking, setIsPicking] = useState(false);
  const { spells } = sheet;
  const levels = [...new Set(spells.map(({ level }) => level))].sort(
    (a, b) => a - b,
  );
  const saveDc = getSpellSaveDc(sheet);
  const attackBonus = withSign(getSpellAttackBonus(sheet));

  const addSpell = () => {
    const entry: CharacterSpell = {
      id: createId(),
      name: 'Новое заклинание',
      level: 0,
      prepared: false,
      check: null,
      damage: '',
      addAbility: false,
      damageType: '',
      notes: '',
      link: '',
    };
    put({ list: 'spells', entry });
    setOpenId(entry.id);
  };

  const renderSlot = (level: SlotLevel) => {
    const { max, used } = sheet.slots[level] ?? { max: 0, used: 0 };
    const change = (slot: { max: number; used: number }) =>
      update({ slots: { [level]: slot } });
    return (
      <li key={level}>
        <NumberCommit
          label={`${level} ур.`}
          value={max}
          min={0}
          max={maxPips}
          onCommit={(value) =>
            change({ max: value, used: Math.min(used, value) })
          }
        />
        <Pips
          label={`Потрачено ячеек ${level} уровня`}
          value={used}
          max={Math.min(max, maxPips)}
          onChange={(value) => change({ max, used: value })}
        />
      </li>
    );
  };

  const renderForm = (spell: CharacterSpell) => {
    const change = (changes: Partial<CharacterSpell>) =>
      put({ list: 'spells', entry: { ...spell, ...changes } });
    return (
      <div className={styles.fields}>
        <CommitField
          label="Название"
          value={spell.name}
          maxLength={100}
          onCommit={(name) => name.trim() && change({ name })}
        />
        <NumberCommit
          label="Уровень, 0 — заговор"
          value={spell.level}
          min={0}
          max={9}
          onCommit={(level) => change({ level })}
        />
        <label>
          Проверка
          <select
            value={spell.check ?? ''}
            onChange={(event) =>
              change({
                check: checks.find((id) => id === event.target.value) ?? null,
              })
            }
          >
            <option value="">нет</option>
            <option value="attack">бросок атаки</option>
            {abilities.map((ability) => (
              <option key={ability} value={ability}>
                спасбросок: {abilityNames[ability]}
              </option>
            ))}
          </select>
        </label>
        <DamageFields entry={spell} onChange={change} />
        <div className={styles.wide}>
          <CommitField
            multiline
            label="Описание"
            value={spell.notes}
            maxLength={4000}
            onCommit={(notes) => change({ notes })}
          />
        </div>
        {spell.link && (
          <a href={spell.link} target="_blank" rel="noreferrer">
            Полное описание на dnd.su
          </a>
        )}
        <button onClick={() => remove('spells', spell.id)}>
          Удалить заклинание
        </button>
      </div>
    );
  };

  const renderSpell = (spell: CharacterSpell) => (
    <li key={spell.id}>
      <div className={styles.entry}>
        <input
          type="checkbox"
          aria-label={`Подготовлено: ${spell.name}`}
          title="Подготовлено"
          checked={spell.prepared}
          onChange={(event) =>
            put({
              list: 'spells',
              entry: { ...spell, prepared: event.target.checked },
            })
          }
        />
        <button
          className={styles.entryName}
          aria-expanded={spell.id === openId}
          title="Описание и правка"
          onClick={() => setOpenId(spell.id === openId ? null : spell.id)}
        >
          {spell.name}
        </button>
        {spell.check === 'attack' ? (
          <button
            aria-label={`Атака: ${spell.name}`}
            onClick={() =>
              roll({ kind: 'attack', list: 'spells', entryId: spell.id })
            }
          >
            Атака {attackBonus}
          </button>
        ) : (
          spell.check && (
            <small>
              спасбросок {saveDc}, {abilityNames[spell.check].toLowerCase()}
            </small>
          )
        )}
        <DamageButton
          sheet={sheet}
          entry={spell}
          onRoll={() => rollDamage('spells', spell.id)}
        />
      </div>
      {spell.id === openId && renderForm(spell)}
    </li>
  );

  return (
    <>
      <div className={styles.fields}>
        <AbilitySelect
          label="Характеристика заклинаний"
          value={sheet.spellAbility}
          onChange={(spellAbility) => update({ spellAbility })}
        />
        <NumberCommit
          label="Дополнительный бонус"
          value={sheet.spellBonus}
          min={-100}
          max={100}
          onCommit={(spellBonus) => update({ spellBonus })}
        />
      </div>
      <div className={styles.facts}>
        <span>
          Сложность спасброска <strong>{saveDc}</strong>
        </span>
        <span>
          Бонус атаки <strong>{attackBonus}</strong>
        </span>
      </div>

      <h3>Ячейки</h3>
      <ul className={styles.slots}>{slotLevels.map(renderSlot)}</ul>
      <p className={panelStyles.hint}>
        Число — сколько всего ячеек, закрашенные кружки — потраченные.
      </p>

      {levels.map((level) => (
        <section key={level}>
          <h3>{level === 0 ? 'Заговоры' : formatSpellLevel(level)}</h3>
          <ul className={styles.entries} aria-label={formatSpellLevel(level)}>
            {spells
              .filter((spell) => spell.level === level)
              .map((spell) => renderSpell(spell))}
          </ul>
        </section>
      ))}

      <div className={styles.facts}>
        <button
          aria-pressed={isPicking}
          onClick={() => setIsPicking(!isPicking)}
        >
          Добавить из справочника
        </button>
        <button onClick={addSpell}>Вписать своё</button>
      </div>
      {isPicking && (
        <SpellPicker
          knownNames={new Set(spells.map(({ name }) => name))}
          onPick={(spell) =>
            put({ list: 'spells', entry: toCharacterSpell(createId(), spell) })
          }
        />
      )}
    </>
  );
}
