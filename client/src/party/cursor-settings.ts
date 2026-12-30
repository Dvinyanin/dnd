import { useState } from 'react';

export type CursorSettings = {
  allHidden: boolean;
  hiddenUserIds: string[];
  ownHidden: boolean;
};

const storageKey = 'cursors';

const defaultSettings: CursorSettings = {
  allHidden: false,
  hiddenUserIds: [],
  ownHidden: false,
};

export function parseCursorSettings(text: string | null): CursorSettings {
  if (!text) return defaultSettings;
  try {
    const saved: Partial<Record<keyof CursorSettings, unknown>> | null =
      JSON.parse(text);
    const ids: unknown[] = Array.isArray(saved?.hiddenUserIds)
      ? saved.hiddenUserIds
      : [];
    return {
      allHidden: saved?.allHidden === true,
      hiddenUserIds: ids.filter((id) => typeof id === 'string'),
      ownHidden: saved?.ownHidden === true,
    };
  } catch {
    return defaultSettings;
  }
}

export function toggleHiddenUser(
  settings: CursorSettings,
  userId: string,
): CursorSettings {
  const others = settings.hiddenUserIds.filter((id) => id !== userId);
  const isHidden = others.length < settings.hiddenUserIds.length;
  return {
    ...settings,
    hiddenUserIds: isHidden ? others : [...others, userId],
  };
}

export const isCursorHidden = (settings: CursorSettings, userId: string) =>
  settings.allHidden || settings.hiddenUserIds.includes(userId);

function readSettings(): CursorSettings {
  try {
    return parseCursorSettings(localStorage.getItem(storageKey));
  } catch {
    return defaultSettings;
  }
}

export function useCursorSettings() {
  const [settings, setSettings] = useState(readSettings);
  const change = (next: CursorSettings) => {
    setSettings(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      return;
    }
  };
  return [settings, change] as const;
}
