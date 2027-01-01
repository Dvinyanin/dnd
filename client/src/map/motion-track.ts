type Values<Key extends string> = Record<Key, number>;

type Sample<Key extends string> = { values: Values<Key>; time: number };

const delay = 120;
const maxGap = 150;
const stepBeforeMove = 50;
const maxSamples = 40;
const clockCorrection = 0.1;

export function createMotionTrack<Key extends string>(keys: readonly Key[]) {
  let samples: Sample<Key>[] = [];
  let lags: number[] = [];
  let clockLag: number | null = null;

  const pick = (values: Values<Key>) =>
    Object.fromEntries(keys.map((key) => [key, values[key]])) as Values<Key>;

  const isSame = (a: Sample<Key>, b: Sample<Key>) =>
    keys.every((key) => a.values[key] === b.values[key]);

  const getCurve = (index: number, time: number): Values<Key> => {
    const from = samples[index - 1]!;
    const to = samples[index]!;
    if (isSame(from, to)) return to.values;
    const before = samples[index - 2] ?? from;
    const after = samples[index + 1] ?? to;
    const startsFromRest = before !== from && isSame(before, from);
    const endsAtRest = after !== to && isSame(to, after);
    const duration = to.time - from.time;
    const t = (time - from.time) / duration;
    const getTangent = (a: Sample<Key>, b: Sample<Key>, key: Key) =>
      ((b.values[key] - a.values[key]) / (b.time - a.time)) * duration;
    const entries = keys.map((key) => {
      const start = startsFromRest ? 0 : getTangent(before, to, key);
      const end = endsAtRest ? 0 : getTangent(from, after, key);
      const value =
        (2 * t ** 3 - 3 * t ** 2 + 1) * from.values[key] +
        (t ** 3 - 2 * t ** 2 + t) * start +
        (3 * t ** 2 - 2 * t ** 3) * to.values[key] +
        (t ** 3 - t ** 2) * end;
      return [key, value];
    });
    return Object.fromEntries(entries) as Values<Key>;
  };

  return {
    add(point: Values<Key> & { time: number }, now: number) {
      const { time } = point;
      const last = samples.at(-1);
      if (last && time <= last.time) return;
      lags = [...lags, now - time].slice(-maxSamples);
      const lag = Math.min(...lags);
      clockLag =
        clockLag === null || clockLag - lag > delay
          ? lag
          : clockLag + (lag - clockLag) * clockCorrection;
      if (last && time - last.time > maxGap) {
        samples.push({ ...last, time: time - stepBeforeMove });
      }
      samples = [...samples, { values: pick(point), time }].slice(-maxSamples);
    },

    getState(now: number): { values: Values<Key>; isMoving: boolean } | null {
      const first = samples[0];
      const last = samples.at(-1);
      if (!first || !last || clockLag === null) return null;
      const time = now - clockLag - delay;
      if (time >= last.time) return { values: last.values, isMoving: false };
      if (time <= first.time) return { values: first.values, isMoving: true };
      const index = samples.findIndex((sample) => sample.time > time);
      return { values: getCurve(index, time), isMoving: true };
    },
  };
}
