import { describe, expect, it } from 'vitest';
import { easeOut, tweenValue } from './CountUp';

describe('count-up', () => {
  it('eases out and lands exactly', () => {
    expect(easeOut(0)).toBe(0);
    expect(easeOut(1)).toBe(1);
    expect(easeOut(0.5)).toBeGreaterThan(0.5);
    expect(tweenValue(0, 24, 1)).toBe(24);
    expect(tweenValue(0, 24, 2)).toBe(24);       // never overshoots
    expect(tweenValue(0, 24, 0)).toBe(0);
  });
  it('keeps integers whole and respects decimals', () => {
    expect(Number.isInteger(tweenValue(0, 7, 0.37))).toBe(true);
    expect(tweenValue(0, 205.5, 1, 1)).toBe(205.5);
  });
});
