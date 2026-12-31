import React, { useEffect, useRef, useState } from 'react';

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Ease-out cubic: fast start, gentle landing. */
export const easeOut = (t) => 1 - (1 - t) ** 3;

/** Value shown at progress t (0..1) when counting from `from` to `to`; integers stay whole. */
export const tweenValue = (from, to, t, decimals = 0) => {
  const v = from + (to - from) * easeOut(Math.min(Math.max(t, 0), 1));
  const f = 10 ** decimals;
  return Math.round(v * f) / f;
};

/**
 * Counts a number up when it first appears (and tweens when it changes). Anything that isn't a
 * finite number (e.g. "Open", "1½") is shown as-is. Off under "reduce motion".
 */
export const CountUp = ({ value, duration = 700, decimals }) => {
  const isNum = typeof value === 'number' && Number.isFinite(value);
  const places = decimals ?? (isNum && !Number.isInteger(value) ? 1 : 0);
  const [shown, setShown] = useState(isNum && !reduced() ? 0 : value);
  const fromRef = useRef(isNum ? 0 : value);

  useEffect(() => {
    if (!isNum || reduced()) { setShown(value); return undefined; }
    const from = typeof fromRef.current === 'number' ? fromRef.current : 0;
    let raf;
    const start = performance.now();
    const step = (now) => {
      const t = (now - start) / duration;
      setShown(tweenValue(from, value, t, places));
      if (t < 1) raf = requestAnimationFrame(step);
      else fromRef.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, isNum, duration, places]);

  return <>{isNum ? shown.toLocaleString('en-IN', { maximumFractionDigits: places }) : value}</>;
};

export default CountUp;
