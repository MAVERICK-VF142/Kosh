import { expect, it } from 'vitest';
import { weakPassword } from './passwords';

it.each(['Password@123', '1234567890', 'aaaaaaaaaaaa', 'abababababab', 'Jai Shree Ram', 'qwertyuiop', 'kayaking2004'])('refuses %s', (p) =>
  expect(weakPassword(p, 'kayaking@example.com')).not.toBeNull(),
);
it.each(['mango tractor seven', 'Tr0ub4dor&3x', 'कोश मेरा खज़ाना'])('accepts %s', (p) => expect(weakPassword(p, 'me@example.com')).toBeNull());
