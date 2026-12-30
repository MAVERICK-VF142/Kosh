import type { Capture } from './capture';
import type { FormStart } from './form';
import { store } from './store';

/** What the page for a new payment starts with. */
export interface Draft {
  start: FormStart;
  capture?: Capture;
  join?: string;
  /** One time of a repeating payment. */
  repeat?: { id: string; on: string };
}
export const draft = store<Draft | null>(null);

/** A half-done match, kept while the person looks at a payment that may explain the difference. */
export const matching = store<{ id: string; on: string; typed: string; below: boolean } | null>(null);

export interface Message {
  text: string;
  undo?: () => Promise<void>;
}
export const toast = store<Message | null>(null);

export const hidden = store(localStorage.getItem('hide') === '1');
export function setHidden(hide: boolean) {
  localStorage.setItem('hide', hide ? '1' : '0');
  hidden.set(hide);
}
