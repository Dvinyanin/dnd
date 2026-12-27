import type {
  Character,
  CharacterChanges,
  CharacterSheet,
  RollMode,
  SheetChanges,
  SheetEntry,
  SheetListName,
  SheetRoll,
} from '@dnd/shared';
import { useState } from 'react';
import { useParty } from '../party/party-context.ts';

export type SheetActions = ReturnType<typeof useSheetActions>;

export type SheetTabProps = {
  character: Character;
  sheet: CharacterSheet;
  actions: SheetActions;
};

export function useSheetActions(id: string) {
  const { act } = useParty();
  const [mode, setMode] = useState<RollMode>('normal');
  const [critical, setCritical] = useState(false);

  return {
    mode,
    setMode,
    critical,
    setCritical,

    update(changes: SheetChanges) {
      act({ type: 'sheet.update', id, changes });
    },

    updateCharacter(changes: CharacterChanges) {
      act({ type: 'character.update', ids: [id], changes });
    },

    put(change: SheetEntry) {
      act({ type: 'sheet.put', id, change });
    },

    remove(list: SheetListName, entryId: string) {
      act({ type: 'sheet.remove', id, list, entryId });
    },

    roll(roll: SheetRoll) {
      act({ type: 'sheet.roll', id, roll, mode });
      setMode('normal');
    },

    rollDamage(list: 'attacks' | 'spells', entryId: string) {
      const roll = { kind: 'damage' as const, list, entryId, critical };
      act({ type: 'sheet.roll', id, roll, mode: 'normal' });
      setCritical(false);
    },
  };
}
