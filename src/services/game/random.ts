export type RandomSource = () => number;

export const defaultRandomSource: RandomSource = Math.random;

export function randomIndex(length: number, random: RandomSource = defaultRandomSource): number {
  if (!Number.isInteger(length) || length <= 0) {
    throw new RangeError("Length must be a positive integer");
  }

  const value = random();

  if (!Number.isFinite(value) || value < 0 || value >= 1) {
    throw new RangeError("Random source must return a number in the range [0, 1)");
  }

  return Math.floor(value * length);
}
