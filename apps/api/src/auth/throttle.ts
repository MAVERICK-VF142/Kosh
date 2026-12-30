import { AppError } from '../errors';

const WINDOW = 15 * 60_000;

/** Counts failed sign-ins in memory. A restart clears it, which is fine for slowing down guesses. */
export class Throttle {
  private readonly fails = new Map<string, { count: number; until: number }>();

  constructor(private readonly now: () => number) {}

  private keys(ip: string, email: string): [string, number][] {
    // One address guessing one account stops early. Many addresses guessing one account stop later,
    // so a stranger can't easily lock the owner out.
    return [
      [`${ip} ${email}`, 5],
      [email, 50],
    ];
  }

  check(ip: string, email: string) {
    for (const [key, max] of this.keys(ip, email)) {
      const f = this.fails.get(key);
      if (f && f.until > this.now() && f.count >= max) {
        throw new AppError(429, 'too_many_tries', 'Too many wrong passwords. Try again in 15 minutes.');
      }
    }
  }

  failed(ip: string, email: string) {
    const now = this.now();
    if (this.fails.size > 10_000) for (const [k, f] of this.fails) if (f.until <= now) this.fails.delete(k);
    for (const [key] of this.keys(ip, email)) {
      const f = this.fails.get(key);
      this.fails.set(key, { count: f && f.until > now ? f.count + 1 : 1, until: now + WINDOW });
    }
  }

  passed(ip: string, email: string) {
    this.fails.delete(`${ip} ${email}`);
  }
}
