import { expect, test } from 'vite-plus/test';
import {
  isCursorHidden,
  parseCursorSettings,
  toggleHiddenUser,
} from './cursor-settings.ts';

const initial = parseCursorSettings(null);

test('cursors of one user or of everyone can be hidden', () => {
  const settings = toggleHiddenUser(initial, 'ann');
  expect(isCursorHidden(settings, 'ann')).toBe(true);
  expect(isCursorHidden(settings, 'bob')).toBe(false);
  expect(isCursorHidden({ ...settings, allHidden: true }, 'bob')).toBe(true);
  expect(toggleHiddenUser(settings, 'ann')).toEqual(initial);
});

test('damaged saved settings are ignored', () => {
  expect(parseCursorSettings('{')).toEqual(initial);
  expect(parseCursorSettings('null')).toEqual(initial);
  expect(
    parseCursorSettings('{"allHidden":1,"hiddenUserIds":["ann",2]}'),
  ).toEqual({ ...initial, hiddenUserIds: ['ann'] });
});
