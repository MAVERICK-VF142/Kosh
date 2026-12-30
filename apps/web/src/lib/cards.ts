import { networkOf, type SavedCard } from '@kosh/core';
import { store } from './store';

/** What only the person can read. */
export interface CardSecret {
  number: string;
  holder: string;
  expiry: string;
  /** Missing or empty when the person left it out. */
  cvv?: string;
}

// The server keeps the locked cards, so someone who took them could guess passwords at their own
// speed. This many rounds makes each guess slow. Changing it would lock people out of saved cards.
const ROUNDS = 600_000;
const OPEN_FOR = 120_000;

const text = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const bytes = (code: string) => Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

interface CardKey {
  salt: string;
  key: CryptoKey;
}
async function keyFrom(password: string, salt: string): Promise<CardKey> {
  // The same letters can be typed as different characters on different phones.
  const typed = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(salt), iterations: ROUNDS }, typed, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return { salt, key };
}

async function seal({ salt, key }: CardKey, card: Pick<SavedCard, 'name' | 'type'>, secret: CardSecret): Promise<SavedCard> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const locked = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(secret))));
  return { name: card.name, type: card.type, network: networkOf(secret.number), digits: secret.number.slice(-4), salt, iv: text(iv), locked: text(locked) };
}

async function unseal({ key }: CardKey, card: SavedCard): Promise<CardSecret> {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(card.iv) }, key, bytes(card.locked)).catch(() => {
    throw new Error("That isn't your card password.");
  });
  const secret = JSON.parse(new TextDecoder().decode(plain)) as CardSecret;
  if (!secret.number.endsWith(card.digits)) throw new Error("This card's details don't belong to it. Remove it and add it again.");
  return secret;
}

/** One card, open on this screen for two minutes and never written down. */
export const openCard = store<{ card: SavedCard; secret: CardSecret } | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;
export function hideCard() {
  clearTimeout(timer);
  openCard.set(null);
}
export async function showCard(card: SavedCard, password: string) {
  const secret = await unseal(await keyFrom(password, card.salt), card);
  hideCard();
  openCard.set({ card, secret });
  timer = setTimeout(hideCard, OPEN_FOR);
}

/** Locks a card with the password the others already have, so there's only one to remember. */
export async function lockCard(password: string, others: Iterable<SavedCard>, card: Pick<SavedCard, 'name' | 'type'>, secret: CardSecret): Promise<SavedCard> {
  const [other] = others;
  const key = await keyFrom(password, other?.salt ?? text(crypto.getRandomValues(new Uint8Array(16))));
  if (other) await unseal(key, other);
  return seal(key, card, secret);
}

/** Every card again, under a new password. All of them or none. */
export async function relock(cards: ReadonlyMap<string, SavedCard>, current: string, next: string): Promise<[string, SavedCard][]> {
  const old = new Map<string, CardKey>();
  const key = await keyFrom(next, text(crypto.getRandomValues(new Uint8Array(16))));
  const out: [string, SavedCard][] = [];
  for (const [id, card] of cards) {
    if (!old.has(card.salt)) old.set(card.salt, await keyFrom(current, card.salt));
    out.push([id, await seal(key, card, await unseal(old.get(card.salt)!, card))]);
  }
  return out;
}
