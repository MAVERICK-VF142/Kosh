import { expect, it } from 'vitest';
import { networkOf, readCardNumber, readExpiry, spaced } from './card';

// Numbers payment companies publish for testing. They belong to nobody.
it('reads a card number and catches a wrong digit', () => {
  expect(readCardNumber('4111 1111 1111 1111')).toBe('4111111111111111');
  expect(readCardNumber('3782-822463-10005')).toBe('378282246310005');
  expect(readCardNumber('4111 1111 1111 1112')).toBeNull();
  expect(readCardNumber('4111')).toBeNull();
  expect(readCardNumber('4111 1111 1111 111x')).toBeNull();
});

it('reads an expiry date', () => {
  expect(['9/27', '09/27', '0927', '09/2027', ' 12-30 '].map(readExpiry)).toEqual(['09/27', '09/27', '09/27', '09/27', '12/30']);
  expect(['13/27', '00/27', '927x', ''].map(readExpiry)).toEqual([null, null, null, null]);
});

it('knows the network and prints like the card', () => {
  expect(['4111', '5555', '2221', '3782', '6521', '5081', '3056', '9999'].map((n) => networkOf(n))).toEqual(['visa', 'mastercard', 'mastercard', 'amex', 'rupay', 'rupay', 'diners', 'other']);
  expect(spaced('4111111111111111')).toBe('4111 1111 1111 1111');
  expect(spaced('378282246310005')).toBe('3782 822463 10005');
});
