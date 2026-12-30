import type { Capture } from './capture';
import type { FormStart } from './form';
import { store } from './store';

/** The add and edit sheet, which can be opened from anywhere. */
export const entrySheet = store<{ id: string } | { start: FormStart; capture?: Capture; join?: string } | { paste: true } | null>(null);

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
