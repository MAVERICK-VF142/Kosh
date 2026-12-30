import { expect, it } from 'vitest';
import { guilloche } from './guilloche';

it('always draws the same note for an id, and a different one for another id', () => {
  expect(guilloche('hdfc')).toEqual(guilloche('hdfc'));
  expect(guilloche('hdfc')).not.toEqual(guilloche('sbi'));
});

it('never draws a broken line', () => {
  for (let i = 0; i < 200; i++) expect(guilloche(`id-${i}`).join('')).not.toMatch(/NaN|Infinity|e-/);
});
