import { balances, memoryDisk, newId, Replica, type Account, type Disk, type Group, type SyncReply } from '@kosh/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testServer } from './helpers';

/** The eight situations from docs/research/OFFLINE-SYNC-ARCHITECTURE.md, against the real server. */
let s: Awaited<ReturnType<typeof testServer>>;
let token: string;
beforeEach(async () => void ((s = await testServer()), (token = await s.login())));
afterEach(() => s.stop());

type Trouble = () => 'none' | 'lost request' | 'lost reply' | 'sent twice';
class Phone {
  disk: Disk = memoryDisk();
  book!: Replica;
  trouble: Trouble = () => 'none';
  private request = async (body: object): Promise<SyncReply> => {
    const post = async () => {
      const res = await s.call('POST', '/sync', { token, body });
      if (res.statusCode !== 200) throw new Error(res.body);
      return res.json() as SyncReply;
    };
    const t = this.trouble();
    if (t === 'lost request') throw new Error('offline');
    if (t === 'sent twice') await post();
    const reply = await post();
    if (t === 'lost reply') throw new Error('offline');
    return reply;
  };
  /** Also what happens after a crash: only what reached the disk is left. */
  async start() {
    this.book = await Replica.open(this.disk, this.request);
    return this;
  }
  put = async (g: Group, id = newId()) => (await this.book.commit([{ kind: 'group', id, body: g }]), id);
}
const phone = () => new Phone().start();

const bank: Account = { name: 'HDFC', kind: 'bank', digits: null, note: 500, openingPaise: 1_000_000, openingOn: '2026-01-01', limitPaise: null, statementDay: null, dueDay: null, archived: false };
let acc: string;
const spend = (rupees: number, payee = 'Shop'): Group => ({
  on: '2026-03-10', at: null, payee, note: '', status: 'posted', refs: [], refundOf: null, lines: [{ from: acc, to: null, paise: rupees * 100, category: 'food', adjustment: false }],
});
const pair = async () => {
  const [a, b] = [await phone(), await phone()];
  acc = newId();
  await a.book.commit([{ kind: 'account', id: acc, body: bank }]);
  await a.book.sync();
  await b.book.sync();
  return [a, b] as const;
};
const left = (p: Phone) => balances(p.book.books).get(acc);

describe('the eight situations', () => {
  it('1. twenty payments offline count at once and arrive once', async () => {
    const [a, b] = await pair();
    for (let i = 0; i < 20; i++) await a.put(spend(1));
    expect([left(a), a.book.unsent]).toEqual([998_000, 20]);
    await a.book.sync();
    await b.book.sync();
    expect([left(b), a.book.unsent]).toEqual([998_000, 0]);
  });

  it('2. the same payment changed on two phones is never mixed; each choice works', async () => {
    for (const [keep, expected] of [['mine', 980_000], ['theirs', 990_000], ['both', 970_000]] as const) {
      const [a, b] = await pair();
      const id = await a.put(spend(50));
      await a.book.sync();
      await b.book.sync();
      await a.put(spend(100, 'A'), id);
      await b.put(spend(200, 'B'), id);
      await a.book.sync();
      await b.book.sync();
      expect(left(b)).toBe(990_000);
      expect(b.book.clashes).toMatchObject([{ id, message: null, mine: { payee: 'B' }, theirs: { payee: 'A' } }]);
      await b.book.settle(b.book.clashes[0]!, keep);
      await b.book.sync();
      await a.book.sync();
      expect([left(a), left(b), b.book.clashes.length]).toEqual([expected, expected, 0]);
    }
  });

  it('3. deleted offline: gone everywhere, unless another phone changed it first', async () => {
    const [a, b] = await pair();
    const [x, y] = [await a.put(spend(10)), await a.put(spend(20))];
    await a.book.sync();
    await b.book.sync();
    await b.book.commit([{ kind: 'group', id: x, body: null }, { kind: 'group', id: y, body: null }]);
    await a.put(spend(25), y);
    await a.book.sync();
    await b.book.sync();
    await a.book.sync();
    expect([a.book.books.groups.has(x), left(a), left(b)]).toEqual([false, 997_500, 997_500]);
    expect(b.book.clashes).toMatchObject([{ id: y, mine: null }]);
  });

  it.each(['sent twice', 'lost reply', 'lost request'] as const)('4–5. %s: nothing doubled, nothing missing', async (t) => {
    const [a, b] = await pair();
    const id = await a.put(spend(10));
    await a.put(spend(15), id);
    a.trouble = () => t;
    await a.book.sync().catch(() => undefined);
    a.trouble = () => 'none';
    await a.book.sync();
    await b.book.sync();
    expect([left(a), left(b), b.book.books.groups.size, a.book.clashes.length]).toEqual([998_500, 998_500, 1, 0]);
  });

  it('6. a crash before the reply was saved repeats harmlessly', async () => {
    const [a, b] = await pair();
    await a.put(spend(10));
    a.trouble = () => 'lost reply';
    await a.book.sync().catch(() => undefined);
    a.trouble = () => 'none';
    await a.start();
    expect([left(a), a.book.unsent]).toEqual([999_000, 1]);
    await a.book.sync();
    await b.book.sync();
    expect([left(a), left(b)]).toEqual([999_000, 999_000]);
  });

  it('7. a server restored from an old backup gets everything back from the phones', async () => {
    const [a, b] = await pair();
    const kept = await a.put(spend(10));
    const gone = await a.put(spend(20));
    await a.book.sync();
    const sql = s.db.$client;
    const tables = ['records', 'revisions', 'ops'];
    const backup = tables.map((t) => sql.prepare(`select * from ${t}`).all() as Record<string, unknown>[]);
    await a.put(spend(11), kept);
    await a.book.commit([{ kind: 'group', id: gone, body: null }]);
    await a.put(spend(30));
    await a.book.sync();
    await b.book.sync();
    await b.put(spend(40)); // still unsent when the server is restored

    tables.forEach((t, i) => {
      sql.exec(`delete from ${t}`);
      for (const row of backup[i]!) sql.prepare(`insert into ${t} values (${Object.keys(row).map(() => '?').join(',')})`).run(...Object.values(row));
    });
    sql.exec("update meta set value = 'restored' where key = 'epoch'");

    await b.book.sync();
    await a.book.sync();
    await b.book.sync();
    const fresh = await phone();
    await fresh.book.sync();
    for (const p of [a, b, fresh]) expect([left(p), p.book.books.groups.has(gone), p.book.clashes.length, p.book.unsent]).toEqual([1_000_000 - 1100 - 3000 - 4000, false, 0, 0]);
  });

  it('8. a new phone gets it all; a refused change is kept and explained', async () => {
    const [a, b] = await pair();
    await a.put(spend(10));
    await a.book.sync();
    const fresh = await phone();
    expect(fresh.book.ready).toBe(false);
    await fresh.book.sync();
    expect([fresh.book.ready, left(fresh)]).toEqual([true, 999_000]);

    const empty = newId();
    await a.book.commit([{ kind: 'account', id: empty, body: { ...bank, name: 'Old' } }]);
    await a.book.sync();
    await b.book.sync();
    await a.book.commit([{ kind: 'account', id: empty, body: null }]);
    await a.book.sync();
    await b.put({ ...spend(5), lines: [{ ...spend(5).lines[0]!, from: empty }] });
    await b.book.sync();
    expect(b.book.clashes).toMatchObject([{ mine: { payee: 'Shop' }, message: expect.stringContaining('account') }]);
  });
});

it('breaking a rule saves nothing, not even the first half', async () => {
  const [a] = await pair();
  const before = a.book.books.groups.size;
  await expect(a.book.commit([{ kind: 'group', id: newId(), body: spend(1) }, { kind: 'group', id: newId(), body: spend(0) }])).rejects.toThrow('above zero');
  expect([a.book.books.groups.size, a.book.unsent, left(a)]).toEqual([before, 0, 1_000_000]);
});

it('three phones, random work, bad network and crashes: all end up the same', { timeout: 60_000 }, async () => {
  let seed = 20261230;
  const rnd = (n: number) => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0), (seed >>> 8) % n);
  for (let round = 0; round < 6; round++) {
    const [a, b] = await pair();
    const phones = [a, b, await phone()];
    await phones[2]!.book.sync();
    const kinds = ['none', 'none', 'none', 'lost request', 'lost reply', 'sent twice'] as const;
    for (const p of phones) p.trouble = () => kinds[rnd(kinds.length)]!;
    const made = new Set<string>();
    const deleted = new Set<string>();
    for (let i = 0; i < 90; i++) {
      const p = phones[rnd(3)]!;
      const known = [...p.book.books.groups.keys()];
      const what = rnd(10);
      if (what < 4) made.add(await p.put(spend(1 + rnd(500))));
      else if (what < 6 && known.length) await p.put(spend(1 + rnd(500)), known[rnd(known.length)]!);
      else if (what === 6 && known.length) {
        const id = known[rnd(known.length)]!;
        deleted.add(id);
        await p.book.commit([{ kind: 'group', id, body: null }]);
      } else if (what === 7) await p.start();
      else await p.book.sync().catch(() => undefined);
    }
    for (const p of phones) p.trouble = () => 'none';
    for (const p of phones) {
      await p.start();
      await p.book.sync();
    }
    for (const p of phones) while (p.book.clashes.length) await p.book.settle(p.book.clashes[0]!, 'theirs');
    for (const p of [...phones, ...phones]) await p.book.sync();
    const state = (p: Phone) => JSON.stringify([...p.book.books.groups].sort(([x], [y]) => (x < y ? -1 : 1)));
    expect(new Set(phones.map(state)).size).toBe(1);
    const books = a.book.books;
    for (const id of made) if (!deleted.has(id)) expect(books.groups.has(id)).toBe(true);
  }
});
