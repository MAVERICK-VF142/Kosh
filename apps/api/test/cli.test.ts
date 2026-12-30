import { execFile, execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import { openDb } from '../src/db';

// The same bundle that ships.
const built = 'node_modules/.cache/kosh-cli-test';
beforeAll(() => void execFileSync('node', ['build.mjs', built]));

let dir: string;
beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), 'kosh-'))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const cli = (args: string[], input = '') =>
  new Promise<{ code: number; out: string }>((done) => {
    const child = execFile('node', [`${built}/cli.mjs`, ...args], { env: { ...process.env, DATABASE_FILE: join(dir, 'live.db') } }, (err, out, bad) =>
      done({ code: err ? 1 : 0, out: out + bad }),
    );
    child.stdin!.end(input);
  });
const epoch = () => {
  const db = new Database(join(dir, 'live.db'), { readonly: true });
  const row = db.prepare("select value from meta where key = 'epoch'").get() as { value: string };
  const n = db.prepare('select count(*) as n from users').get() as { n: number };
  db.close();
  return { epoch: row.value, users: n.n };
};

it('backs up, refuses a damaged file, and restores with a new epoch while keeping the old database', { timeout: 40_000 }, async () => {
  expect((await cli(['create-admin', 'me@kosh.test', 'Me'], 'Password@123\n')).code).toBe(1);
  expect((await cli(['create-admin', 'me@kosh.test', 'Me'], 'mango tractor seven\n')).out).toContain('Recovery code');
  const before = epoch();
  const copy = join(dir, 'copy.db');
  expect((await cli(['backup', copy])).out).toContain('ok: 1 users');

  const live = openDb(join(dir, 'live.db')); // reopening keeps the epoch
  live.db.$client.prepare('delete from users').run();
  live.close();
  expect(epoch()).toEqual({ epoch: before.epoch, users: 0 });

  writeFileSync(join(dir, 'bad.db'), 'not a database');
  expect((await cli(['restore', join(dir, 'bad.db')])).code).toBe(1);
  expect(epoch().users).toBe(0);

  expect((await cli(['restore', copy])).code).toBe(0);
  expect(epoch().users).toBe(1);
  expect(epoch().epoch).not.toBe(before.epoch);
  expect(readdirSync(dir).some((f) => f.includes('before-restore'))).toBe(true);
});
