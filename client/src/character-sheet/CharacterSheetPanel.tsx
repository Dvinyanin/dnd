import { useState, type ComponentType } from 'react';
import type { Character, CharacterSheet } from '@dnd/shared';
import { Avatar } from '../characters/Avatar.tsx';
import { RollModeSwitch } from '../dice/RollModeSwitch.tsx';
import panelStyles from '../SidePanel.module.css';
import { AbilitiesTab } from './AbilitiesTab.tsx';
import { CombatTab } from './CombatTab.tsx';
import styles from './CharacterSheet.module.css';
import { ItemsTab } from './ItemsTab.tsx';
import { SpellsTab } from './SpellsTab.tsx';
import { TextsTab } from './TextsTab.tsx';
import { useSheetActions, type SheetTabProps } from './use-sheet-actions.ts';

const tabs = {
  abilities: 'Характеристики',
  combat: 'Бой',
  items: 'Снаряжение',
  spells: 'Заклинания',
  texts: 'Описание',
};

type Tab = keyof typeof tabs;

const tabContents: Record<Tab, ComponentType<SheetTabProps>> = {
  abilities: AbilitiesTab,
  combat: CombatTab,
  items: ItemsTab,
  spells: SpellsTab,
  texts: TextsTab,
};

type CharacterSheetPanelProps = {
  character: Character;
  sheet: CharacterSheet;
  onClose: () => void;
};

export function CharacterSheetPanel({
  character,
  sheet,
  onClose,
}: CharacterSheetPanelProps) {
  const [tab, setTab] = useState<Tab>('abilities');
  const actions = useSheetActions(character.id);
  const Content = tabContents[tab];

  return (
    <section
      className={styles.panel}
      aria-label={`Лист персонажа: ${character.name}`}
    >
      <header className={styles.header}>
        <Avatar character={character} />
        <h2>{character.name}</h2>
        <button aria-label="Закрыть лист персонажа" onClick={onClose}>
          ✕
        </button>
      </header>
      <div className={styles.rolls}>
        <RollModeSwitch value={actions.mode} onChange={actions.setMode} />
        <label className={panelStyles.check}>
          <input
            type="checkbox"
            checked={actions.critical}
            onChange={(event) => actions.setCritical(event.target.checked)}
          />
          Урон с критом
        </label>
      </div>
      <nav className={styles.tabs} aria-label="Разделы листа персонажа">
        {(Object.keys(tabs) as Tab[]).map((name) => (
          <button
            key={name}
            aria-pressed={name === tab}
            onClick={() => setTab(name)}
          >
            {tabs[name]}
          </button>
        ))}
      </nav>
      <div className={styles.content}>
        <Content character={character} sheet={sheet} actions={actions} />
      </div>
    </section>
  );
}
