import { iconGroups } from '@dnd/shared';
import { expect, test } from 'vite-plus/test';
import iconPaths from './icon-paths.json';

test('every icon has a picture and every picture is offered', () => {
  const ids = iconGroups.flatMap(({ icons }) => icons.map(({ id }) => id));
  expect(ids.toSorted()).toEqual(Object.keys(iconPaths).toSorted());
});
