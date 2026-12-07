/**
 * Return a shuffled copy of a list (Fisher-Yates). The input is not changed.
 * @template T
 * @param {T[]} items
 * @param {() => number} [random] - Source of randomness in [0, 1)
 * @returns {T[]}
 */
export function shuffled(items, random = Math.random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
