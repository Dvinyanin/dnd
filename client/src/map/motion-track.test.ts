import { expect, test } from 'vite-plus/test';
import { createMotionTrack } from './motion-track.ts';

const at = (x: number, time: number) => ({ x, y: 0, time });

const createTrack = () => createMotionTrack(['x', 'y']);

test('uneven delivery does not change the speed', () => {
  const track = createTrack();
  const clockDifference = 5000;
  const delays = [20, 60, 25, 70, 20, 55, 30, 65, 20, 40];
  const arrivals = delays.map((delay, index) => ({
    cursor: at(index * 50, index * 50),
    now: clockDifference + index * 50 + delay,
  }));
  const positions: number[] = [];
  for (let now = clockDifference; now < clockDifference + 520; now += 10) {
    while (arrivals[0] && arrivals[0].now <= now) {
      const { cursor, now: arrival } = arrivals.shift()!;
      track.add(cursor, arrival);
    }
    const position = track.getState(now);
    if (position) positions.push(position.values.x);
  }
  const moving = positions.filter((x) => x > 0 && x < 400);
  expect(moving.length).toBeGreaterThan(25);
  for (const [index, x] of moving.slice(1).entries()) {
    expect(x - moving[index]!).toBeCloseTo(10);
  }
});

test('a motion rests at the last point and starts again without a jump', () => {
  const track = createTrack();
  track.add(at(0, 0), 0);
  track.add(at(10, 50), 50);
  expect(track.getState(1000)).toEqual({
    values: { x: 10, y: 0 },
    isMoving: false,
  });
  track.add(at(20, 2000), 2000);
  expect(track.getState(2000)).toMatchObject({
    values: { x: 10 },
    isMoving: true,
  });
  const { x } = track.getState(2095)!.values;
  expect(x).toBeGreaterThan(12);
  expect(x).toBeLessThan(18);
  expect(track.getState(2120)).toMatchObject({
    values: { x: 20 },
    isMoving: false,
  });
});

test('an outdated point is ignored', () => {
  const track = createTrack();
  expect(track.getState(0)).toBeNull();
  track.add(at(10, 50), 50);
  track.add(at(0, 40), 60);
  expect(track.getState(500)).toMatchObject({ values: { x: 10 } });
});

test('an old first point does not hold back the next ones', () => {
  const track = createTrack();
  track.add(at(0, 0), 9000);
  track.add(at(10, 9500), 9520);
  expect(track.getState(9700)).toMatchObject({ values: { x: 10 } });
});
