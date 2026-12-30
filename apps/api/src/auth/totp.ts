import { createHmac, timingSafeEqual } from 'node:crypto';

const STEP = 30_000;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function bytes(base32: string): Buffer {
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const c of base32) {
    value = ((value << 5) | LETTERS.indexOf(c)) & 0xffff;
    bits += 5;
    if (bits >= 8) out.push((value >> (bits -= 8)) & 0xff);
  }
  return Buffer.from(out);
}

/** The six digits an authenticator app shows for that half minute (RFC 6238). */
export function codeFor(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hash = createHmac('sha1', bytes(secret)).update(counter).digest();
  const at = hash.at(-1)! & 0x0f;
  return String((hash.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** The half minute this code belongs to, or null. Codes up to `last` were used before and don't count. */
export function matchCode(secret: string, code: string, now: number, last: number): number | null {
  const here = Math.floor(now / STEP);
  for (const step of [here, here - 1, here + 1]) {
    if (step > last && timingSafeEqual(Buffer.from(codeFor(secret, step)), Buffer.from(code))) return step;
  }
  return null;
}
