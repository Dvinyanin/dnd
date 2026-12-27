import { emptyLive } from '@dnd/shared';
import { expect, test } from 'vite-plus/test';
import { canFollow } from './follow.ts';

const follows = (followingId: string | null) => ({ ...emptyLive, followingId });

test('following in a circle is not allowed', () => {
  expect(canFollow({ bob: follows(null) }, 'ann', 'bob')).toBe(true);
  expect(canFollow({ bob: follows('ann') }, 'ann', 'bob')).toBe(false);
  expect(
    canFollow({ bob: follows('eve'), eve: follows('ann') }, 'ann', 'bob'),
  ).toBe(false);
});
