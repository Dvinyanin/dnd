import { planSchema } from '@dnd/shared';
import { expect, test } from 'vite-plus/test';
import { checkPlan } from './check-plan.ts';

const check = (plan: object) =>
  checkPlan(planSchema.parse({ heightFeet: 50, ...plan }), 100);

const room = { shape: 'rect', x: 10, y: 10, width: 30, height: 20 };
const tower = { shape: 'circle', x: 70, y: 25, radius: 15 };

test('doors on the walls of rooms, towers and separate walls are fine', () => {
  const warnings = check({
    areas: [room, tower],
    walls: [
      [
        { x: 0, y: 45 },
        { x: 100, y: 45 },
      ],
    ],
    doors: [
      { kind: 'door', from: { x: 40, y: 15 }, to: { x: 40, y: 20 } },
      { kind: 'secret', from: { x: 55, y: 22.5 }, to: { x: 55, y: 27.5 } },
      { kind: 'opening', from: { x: 50, y: 45 }, to: { x: 55, y: 45 } },
    ],
  });
  expect(warnings).toEqual([]);
});

test('a door away from walls and an area outside the map are reported', () => {
  const warnings = check({
    areas: [
      { ...room, walls: false },
      { ...tower, name: 'Башня', x: 90 },
    ],
    doors: [{ kind: 'door', from: { x: 40, y: 15 }, to: { x: 40, y: 20 } }],
  });
  expect(warnings).toEqual([
    'areas[1] (Башня) goes beyond the map and is cut',
    'doors[0] is not on any wall',
  ]);
});
