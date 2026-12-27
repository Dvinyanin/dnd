import { useEffect, useRef, useState } from 'react';
import { getRollDuration, planRoll } from './dice-motion.ts';
import type { DiceThrow } from './dice-throw.ts';
import styles from './DiceOverlay.module.css';
import { drawDice } from './draw-dice.ts';
import { LogText } from './LogText.tsx';

const holdMs = 2200;

const hurriedHoldMs = 700;

type DiceOverlayProps = {
  diceThrow: DiceThrow;
  hasNext: boolean;
  onStop: (id: number) => void;
  onEnd: (id: number) => void;
};

export function DiceOverlay({
  diceThrow: { id, dice, entries },
  hasNext,
  onStop,
  onEnd,
}: DiceOverlayProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [{ width, height }] = useState(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }));
  const [plan] = useState(() => planRoll(dice, width, height, Math.random));
  const [isStopped, setIsStopped] = useState(false);
  const duration = getRollDuration(plan);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let request = 0;
    const start = performance.now();
    const draw = () => {
      const time = isStopped ? duration : performance.now() - start;
      drawDice(element, plan, time, isStopped);
      if (time < duration) request = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(request);
  }, [plan, duration, isStopped]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsStopped(true);
      onStop(id);
    }, duration);
    return () => clearTimeout(timer);
  }, [duration, id, onStop]);

  useEffect(() => {
    if (!isStopped) return;
    const timer = setTimeout(() => onEnd(id), hasNext ? hurriedHoldMs : holdMs);
    return () => clearTimeout(timer);
  }, [isStopped, hasNext, id, onEnd]);

  const ratio = window.devicePixelRatio || 1;
  const [first] = entries;
  const lowest = Math.max(
    ...plan.map(({ die, y, radius }) => radius * (die.caption ? 2.5 : 1.4) - y),
  );
  return (
    <div className={styles.overlay}>
      <canvas
        ref={canvas}
        width={width * ratio}
        height={height * ratio}
        aria-hidden
      />
      {isStopped && first && (
        <p
          className={styles.result}
          role="status"
          style={{ top: height / 2 + lowest }}
        >
          <small>{first.author}</small>
          {entries.length === 1 ? <LogText entry={first} /> : 'Инициатива'}
        </p>
      )}
    </div>
  );
}
