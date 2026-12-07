import { describe, it, expect } from 'vitest';
import { shuffled } from '../../src/shared/shuffle.js';

describe('shuffled', () => {
  it('returns a permutation without changing the input', () => {
    const input = [1, 2, 3, 4, 5];
    const result = shuffled(input);
    expect(input).toEqual([1, 2, 3, 4, 5]);
    expect([...result].sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it('uses the given randomness (Fisher-Yates)', () => {
    // random() = 0 always swaps with index 0: [1,2,3] -> [2,3,1]
    expect(shuffled([1, 2, 3], () => 0)).toEqual([2, 3, 1]);
  });

  it('handles empty and single lists', () => {
    expect(shuffled([])).toEqual([]);
    expect(shuffled(['a'])).toEqual(['a']);
  });
});
