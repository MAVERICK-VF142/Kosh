import { expect, it } from 'vitest';
import { guilloche } from './guilloche';

it('always draws the same note for an id, and a different one for another id', () => {
  expect(guilloche('hdfc')()).toEqual(guilloche('hdfc')());
  expect(guilloche('hdfc')()).not.toEqual(guilloche('sbi')());
});

it('never draws a broken line, however it is turned', () => {
  for (let i = 0; i < 100; i++) {
    const numbers = guilloche(`id-${i}`)(i / 10 - 5).flatMap((l) => l.points.flat());
    expect(numbers.every(Number.isFinite)).toBe(true);
  }
});
