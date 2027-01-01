import { expect, test, vi } from 'vite-plus/test';
import { createCursorStore } from './cursor-store.ts';

const cursor = { sheetId: 'sheet-0001', x: 1, y: 2, time: 3 };

test('cursors are added, removed and dropped with their users', () => {
  const store = createCursorStore();
  const listener = vi.fn<() => void>();
  const unsubscribe = store.subscribe(listener);
  store.set('ann', cursor);
  store.set('bob', cursor);
  store.set('eve', cursor);
  store.set('bob', null);
  expect(store.getAll()).toEqual({ ann: cursor, eve: cursor });
  store.keepOnly(new Set(['ann']));
  expect(store.getAll()).toEqual({ ann: cursor });
  expect(listener).toHaveBeenCalledTimes(5);
  unsubscribe();
  store.set('ann', null);
  expect(listener).toHaveBeenCalledTimes(5);
});

test('listeners are not called when nothing changes', () => {
  const store = createCursorStore();
  store.set('ann', cursor);
  const listener = vi.fn<() => void>();
  store.subscribe(listener);
  store.set('bob', null);
  store.keepOnly(new Set(['ann', 'bob']));
  expect(listener).not.toHaveBeenCalled();
});
