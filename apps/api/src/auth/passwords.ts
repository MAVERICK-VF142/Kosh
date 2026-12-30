import { hash, verify } from '@node-rs/argon2';
import { AppError } from '../errors';

// OWASP's minimum for Argon2id. Each run needs 19 MB, so on a 1 GB server only two run at once.
const options = { memoryCost: 19456, timeCost: 2, parallelism: 1 };
const AT_ONCE = 2;
const MAX_WAITING = 20;

let running = 0;
const waiting: (() => void)[] = [];

async function limited<T>(work: () => Promise<T>): Promise<T> {
  if (running >= AT_ONCE) {
    if (waiting.length >= MAX_WAITING) throw new AppError(503, 'busy', 'The server is busy. Try again in a moment.');
    await new Promise<void>((go) => waiting.push(go)); // the finishing run hands its place over
  } else {
    running++;
  }
  try {
    return await work();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running--;
  }
}

export const hashPassword = (password: string) => limited(() => hash(password, options));

let decoy: Promise<string> | undefined;

/** Takes as long for an unknown email as for a known one, so timing doesn't reveal who has an account. */
export async function checkPassword(stored: string | undefined, password: string): Promise<boolean> {
  const against = stored ?? (await (decoy ??= hashPassword('no such user')));
  const ok = await limited(() => verify(against, password));
  return stored !== undefined && ok;
}
