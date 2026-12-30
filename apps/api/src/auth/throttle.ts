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

  /** Counts the try before the password is checked, so guesses sent at the same moment can't slip past the limit. */
  attempt(ip: string, email: string) {
    const now = this.now();
    if (this.fails.size > 10_000) for (const [k, f] of this.fails) if (f.until <= now) this.fails.delete(k);
    const current = this.keys(ip, email).map(([key, max]) => {
      const f = this.fails.get(key);
      return { key, max, count: f && f.until > now ? f.count : 0 };
    });
    if (current.some((c) => c.count >= c.max)) {
      throw new AppError(429, 'too_many_tries', 'Too many wrong tries. Try again in 15 minutes.');
    }
    for (const { key, count } of current) this.fails.set(key, { count: count + 1, until: now + WINDOW });
  }

  /** The password was right: forget this address's tries and take back the one just counted. */
  passed(ip: string, email: string) {
    this.fails.delete(`${ip} ${email}`);
    const all = this.fails.get(email);
    if (all) all.count = Math.max(0, all.count - 1);
  }
}
