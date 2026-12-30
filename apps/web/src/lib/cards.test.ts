import { savedCardSchema } from '@kosh/core';
import { expect, it, vi } from 'vitest';
import { hideCard, lockCard, openCard, relock, showCard } from './cards';

// Each password check is slow on purpose.
vi.setConfig({ testTimeout: 30_000 });

const secret = { number: '4111111111111111', holder: 'A Person', expiry: '09/29', cvv: '737' }; // a published test number
const about = { name: 'HDFC debit', type: 'debit' as const };

it('locks a card so that only its password opens it', async () => {
  const card = await lockCard('mango tractor seven', [], about, secret);
  expect(savedCardSchema.parse(card)).toMatchObject({ ...about, network: 'visa', digits: '1111' });
  expect(JSON.stringify(card)).not.toMatch(/411111|A Person|09\/29|"cvv"/); // in quotes: random locked text can hold the bare letters
  await expect(showCard(card, 'mango tractor eight')).rejects.toThrow("isn't your card password");
  expect(openCard.get()).toBeNull();
  await showCard(card, 'mango tractor seven');
  expect(openCard.get()?.secret).toEqual(secret);
  hideCard();
  expect(openCard.get()).toBeNull();
});

it('keeps one password for all cards, and never locks two the same way', async () => {
  const first = await lockCard('mango tractor seven', [], about, secret);
  await expect(lockCard('another password', [first], about, secret)).rejects.toThrow("isn't your card password");
  const second = await lockCard('mango tractor seven', [first], about, secret);
  expect(second.salt).toBe(first.salt);
  expect(second.iv).not.toBe(first.iv);
  expect(second.locked).not.toBe(first.locked);
});

it('refuses details moved from another card', async () => {
  const card = await lockCard('mango tractor seven', [], about, secret);
  await expect(showCard({ ...card, digits: '9999' }, 'mango tractor seven')).rejects.toThrow("don't belong");
});

it('changes the password of every card or of none', async () => {
  const a = await lockCard('mango tractor seven', [], about, secret);
  const b = await lockCard('some other words', [], about, secret); // made on another phone before they met
  await expect(relock(new Map([['a', a], ['b', b]]), 'mango tractor seven', 'silver kettle four')).rejects.toThrow();
  const [[, again]] = (await relock(new Map([['a', a]]), 'mango tractor seven', 'silver kettle four')) as [[string, typeof a]];
  await expect(showCard(again, 'mango tractor seven')).rejects.toThrow();
  await showCard(again, 'silver kettle four');
  expect(openCard.get()?.secret).toEqual(secret);
  hideCard();
});
