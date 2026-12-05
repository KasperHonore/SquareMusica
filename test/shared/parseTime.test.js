import { describe, it, expect } from 'vitest';
import { parseTime } from '../../src/shared/parseTime.js';

describe('parseTime', () => {
  it('accepts seconds as number or string', () => {
    expect(parseTime(90)).toBe(90);
    expect(parseTime(12.7)).toBe(12);
    expect(parseTime('90')).toBe(90);
  });

  it('accepts m:ss and h:mm:ss', () => {
    expect(parseTime('1:30')).toBe(90);
    expect(parseTime('1:00:05')).toBe(3605);
  });

  it('rejects invalid input', () => {
    expect(parseTime('abc')).toBeNull();
    expect(parseTime('1:2:3:4')).toBeNull();
    expect(parseTime('-5')).toBeNull();
    expect(parseTime(-5)).toBeNull();
    expect(parseTime('')).toBeNull();
    expect(parseTime(undefined)).toBeNull();
  });
});
