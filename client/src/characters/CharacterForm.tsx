import { useRef, useState, type ChangeEvent } from 'react';
import {
  roleColors,
  roleNames,
  roles,
  sizes,
  standardConditions,
  type Character,
  type CharacterChanges,
  type Role,
} from '@dnd/shared';
import { CommitField } from '../CommitField.tsx';
import { imageTypes, uploadErrorTexts } from '../map/upload-image.ts';
import { parseInteger } from '../parse-integer.ts';
import { useParty } from '../party/party-context.ts';
import { IconPicker } from '../icons/IconPicker.tsx';
import { colors } from './character-tools.ts';
import styles from './characters.module.css';
import { uploadPortrait } from './portrait.ts';

type NumberKey = 'hp' | 'maxHp' | 'tempHp' | 'ac' | 'initiativeBonus';

const numberFields: {
  key: NumberKey;
  label: string;
  min: number;
  max: number;
  forPlayers?: true;
}[] = [
  { key: 'hp', label: 'HP', min: 0, max: 9999, forPlayers: true },
  { key: 'maxHp', label: 'Максимум', min: 1, max: 9999 },
  { key: 'tempHp', label: 'Временные', min: 0, max: 9999, forPlayers: true },
  { key: 'ac', label: 'КД', min: 0, max: 999 },
  { key: 'initiativeBonus', label: 'Инициатива ±', min: -100, max: 100 },
];

export function CharacterForm({ character }: { character: Character }) {
  const { partyId, members, isMaster, canControl, act } = useParty();
  const canEdit = canControl(character);
  const fileInput = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const { id, conditions } = character;

  const update = (changes: CharacterChanges) =>
    act({ type: 'character.update', ids: [id], changes });

  const handleRole = (role: Role) => {
    const isDefaultColor = character.color === roleColors[character.role];
    update(isDefaultColor ? { role, color: roleColors[role] } : { role });
  };

  const handlePortrait = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setMessage('Загрузка портрета…');
    const result = await uploadPortrait(partyId, file);
    setMessage(result.ok ? null : uploadErrorTexts[result.error]);
    if (result.ok) update({ portraitId: result.image.id });
  };

  const toggleCondition = (condition: string) =>
    update({
      conditions: conditions.includes(condition)
        ? conditions.filter((item) => item !== condition)
        : [...conditions, condition],
    });

  const customConditions = conditions.filter(
    (condition) => !standardConditions.includes(condition),
  );

  return (
    <div className={styles.form}>
      {isMaster && (
        <CommitField
          label="Имя"
          value={character.name}
          maxLength={100}
          onCommit={(name) => name.trim() && update({ name })}
        />
      )}
      <div className={styles.numbers}>
        {numberFields.map(({ key, label, min, max, forPlayers }) => (
          <CommitField
            key={key}
            number
            disabled={!(isMaster || (canEdit && forPlayers))}
            label={label}
            value={String(character[key])}
            onCommit={(text) => {
              const value = parseInteger(text, min, max);
              if (value !== null) update({ [key]: value });
            }}
          />
        ))}
      </div>
      {isMaster && (
        <>
          <label>
            Игрок
            <select
              value={character.playerId ?? ''}
              onChange={(event) =>
                act({
                  type: 'character.assign',
                  ids: [id],
                  playerId: event.target.value || null,
                })
              }
            >
              <option value="">нет, управляет мастер</option>
              {members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Роль
            <select
              value={character.role}
              onChange={(event) => handleRole(event.target.value as Role)}
            >
              {roles.map((role) => (
                <option key={role} value={role}>
                  {roleNames[role]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Размер
            <select
              value={character.sizeFeet}
              onChange={(event) =>
                update({ sizeFeet: Number(event.target.value) })
              }
            >
              {sizes.map(({ feet, name }) => (
                <option key={feet} value={feet}>
                  {name}, {feet.toLocaleString('ru')} фт
                </option>
              ))}
            </select>
          </label>
          <div className={styles.colors} role="group" aria-label="Цвет">
            {colors.map((color) => (
              <button
                key={color}
                aria-label={`Цвет ${color}`}
                aria-pressed={color === character.color}
                style={{ background: color }}
                onClick={() => update({ color })}
              />
            ))}
          </div>
        </>
      )}
      {canEdit && (
        <>
          <IconPicker
            iconId={character.iconId}
            color={character.color}
            hiddenByPortrait={character.portraitId !== null}
            onPick={(iconId) => update({ iconId })}
          />
          <div className={styles.buttons}>
            <button onClick={() => fileInput.current?.click()}>
              {character.portraitId ? 'Сменить портрет' : 'Портрет'}
            </button>
            {character.portraitId && (
              <button onClick={() => update({ portraitId: null })}>
                Убрать портрет
              </button>
            )}
          </div>
          {message && <p role="status">{message}</p>}
          <input
            ref={fileInput}
            type="file"
            hidden
            accept={imageTypes.join(',')}
            aria-label="Файл портрета"
            onChange={handlePortrait}
          />
        </>
      )}
      <details open={conditions.length > 0 || undefined}>
        <summary>Состояния</summary>
        <div className={styles.conditions}>
          {[...standardConditions, ...customConditions].map((condition) => (
            <button
              key={condition}
              disabled={!canEdit}
              aria-pressed={conditions.includes(condition)}
              onClick={() => toggleCondition(condition)}
            >
              {condition}
            </button>
          ))}
        </div>
        <CommitField
          label="Своё состояние"
          disabled={!canEdit}
          value=""
          maxLength={50}
          onCommit={(text) => {
            const condition = text.trim();
            if (condition && !conditions.includes(condition)) {
              toggleCondition(condition);
            }
          }}
        />
      </details>
      <CommitField
        label="Заметки"
        multiline
        disabled={!canEdit}
        maxLength={5000}
        value={character.notes}
        onCommit={(notes) => update({ notes })}
      />
    </div>
  );
}
