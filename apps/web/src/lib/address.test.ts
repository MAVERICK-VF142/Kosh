import { expect, it } from 'vitest';
import { cleanServer, readLink } from './address';

it.each([
  ['kosh.example.com', 'https://kosh.example.com'],
  [' https://kosh.example.com/home ', 'https://kosh.example.com'],
  ['http://kosh.example.com', null],
  ['javascript:alert(1)', null],
  ['https://me@evil.example', null],
  ['kosh', null],
  ['', null],
])('server address %s → %s', (typed, clean) => expect(cleanServer(typed)).toBe(clean));

it('reads invite and reset links only', () => {
  const code = 'a'.repeat(43);
  expect(readLink(`https://kosh.example.com/join#${code}`)).toEqual({ server: 'https://kosh.example.com', kind: 'join', code });
  expect(readLink(`https://kosh.example.com/reset#${code}`)?.kind).toBe('reset');
  expect(readLink(`https://kosh.example.com/other#${code}`)).toBeNull();
  expect(readLink('https://kosh.example.com/join')).toBeNull();
  expect(readLink('hello')).toBeNull();
});
