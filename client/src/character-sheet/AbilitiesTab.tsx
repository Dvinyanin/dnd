import {
  abilities,
  abilityNames,
  getAbilityModifier,
  getLevelByExperience,
  getNextLevelExperience,
  getPassivePerception,
  getProficiencyBonus,
  getSaveBonus,
  getSkillBonus,
  skillIds,
  skills,
  type Proficiency,
} from '@dnd/shared';
import { CommitField } from '../CommitField.tsx';
import { NumberCommit } from '../NumberCommit.tsx';
import panelStyles from '../SidePanel.module.css';
import { withSign } from '../with-sign.ts';
import styles from './CharacterSheet.module.css';
import type { SheetTabProps } from './use-sheet-actions.ts';

const textFields = [
  { key: 'className', label: 'Класс' },
  { key: 'race', label: 'Раса' },
  { key: 'background', label: 'Предыстория' },
  { key: 'alignment', label: 'Мировоззрение' },
] as const;

const noProficiency: Proficiency = { rank: 0, bonus: 0 };

const rankNames = ['нет владения', 'владение', 'компетентность'];

const rankMarks = ['○', '●', '★'];

type CheckRowProps = {
  name: string;
  hint?: string;
  total: number;
  proficiency: Proficiency | undefined;
  maxRank: 1 | 2;
  onChange: (proficiency: Proficiency) => void;
  onRoll: () => void;
};

function CheckRow({
  name,
  hint,
  total,
  proficiency = noProficiency,
  maxRank,
  onChange,
  onRoll,
}: CheckRowProps) {
  const { rank, bonus } = proficiency;
  const nextRank = rank === maxRank ? 0 : rank === 0 ? 1 : 2;
  return (
    <li className={styles.check}>
      <button
        className={styles.rank}
        aria-label={`${name}: ${rankNames[rank]}`}
        title={`Сейчас: ${rankNames[rank]}. Нажмите, чтобы сменить`}
        onClick={() => onChange({ rank: nextRank, bonus })}
      >
        {rankMarks[rank]}
      </button>
      <button className={styles.rollRow} title="Бросить" onClick={onRoll}>
        <span>
          {name}
          {hint && <small> {hint}</small>}
        </span>
        <strong>{withSign(total)}</strong>
      </button>
      <span className={styles.extra} title="Дополнительный бонус">
        <NumberCommit
          hideLabel
          label={`Дополнительный бонус: ${name}`}
          value={bonus}
          min={-100}
          max={100}
          onCommit={(value) => onChange({ rank, bonus: value })}
        />
      </span>
    </li>
  );
}

export function AbilitiesTab({ character, sheet, actions }: SheetTabProps) {
  const { update, updateCharacter, roll } = actions;
  const experience = character.experience ?? 0;
  const nextExperience = getNextLevelExperience(sheet.level);
  const canLevelUp = getLevelByExperience(experience) > sheet.level;

  return (
    <>
      <div className={styles.fields}>
        {textFields.map(({ key, label }) => (
          <CommitField
            key={key}
            label={label}
            value={sheet[key]}
            maxLength={200}
            onCommit={(text) => update({ [key]: text })}
          />
        ))}
        <NumberCommit
          label="Уровень"
          value={sheet.level}
          min={1}
          max={20}
          onCommit={(level) => update({ level })}
        />
        <NumberCommit
          label="Опыт"
          value={experience}
          min={0}
          max={10_000_000}
          onCommit={(value) => updateCharacter({ experience: value })}
        />
      </div>
      <p className={panelStyles.hint} data-ready={canLevelUp || undefined}>
        {canLevelUp
          ? `Опыта хватает на ${getLevelByExperience(experience)} уровень: поднимите уровень и впишите, что изменилось.`
          : nextExperience === null
            ? 'Это последний уровень.'
            : `До следующего уровня: ${(nextExperience - experience).toLocaleString('ru')} опыта.`}
      </p>
      <div className={styles.facts}>
        <span>
          Бонус мастерства{' '}
          <strong>{withSign(getProficiencyBonus(sheet.level))}</strong>
        </span>
        <span>
          Пассивная внимательность{' '}
          <strong>{getPassivePerception(sheet)}</strong>
        </span>
        <button
          aria-pressed={sheet.inspiration}
          onClick={() => update({ inspiration: !sheet.inspiration })}
        >
          Вдохновение: {sheet.inspiration ? 'есть' : 'нет'}
        </button>
      </div>

      <h3>Характеристики</h3>
      <ul className={styles.abilities}>
        {abilities.map((ability) => (
          <li key={ability}>
            <span>{abilityNames[ability]}</span>
            <button
              aria-label={`Проверка: ${abilityNames[ability]}`}
              title="Бросить проверку"
              onClick={() => roll({ kind: 'ability', ability })}
            >
              {withSign(getAbilityModifier(sheet.abilities[ability]))}
            </button>
            <NumberCommit
              hideLabel
              label={abilityNames[ability]}
              value={sheet.abilities[ability]}
              min={1}
              max={30}
              onCommit={(value) => update({ abilities: { [ability]: value } })}
            />
          </li>
        ))}
      </ul>

      <h3>Спасброски</h3>
      <ul className={styles.checks}>
        {abilities.map((ability) => (
          <CheckRow
            key={ability}
            name={abilityNames[ability]}
            total={getSaveBonus(sheet, ability)}
            proficiency={sheet.saves[ability]}
            maxRank={1}
            onChange={(value) => update({ saves: { [ability]: value } })}
            onRoll={() => roll({ kind: 'save', ability })}
          />
        ))}
      </ul>

      <h3>Навыки</h3>
      <ul className={styles.checks}>
        {skillIds.map((skill) => (
          <CheckRow
            key={skill}
            name={skills[skill].name}
            hint={abilityNames[skills[skill].ability].slice(0, 3).toLowerCase()}
            total={getSkillBonus(sheet, skill)}
            proficiency={sheet.skills[skill]}
            maxRank={2}
            onChange={(value) => update({ skills: { [skill]: value } })}
            onRoll={() => roll({ kind: 'skill', skill })}
          />
        ))}
      </ul>
      <p className={panelStyles.hint}>
        ○ нет владения, ● владение, ★ компетентность. Поле справа добавляет
        бонус от предметов и умений.
      </p>
    </>
  );
}
