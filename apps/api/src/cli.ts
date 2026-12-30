/**
 * Run on the server:
 *   create-admin <email> <name>   asks for the password (or reads it from a pipe)
 *   backup <file>                 a consistent copy of the live database, checked
 *   check <file>                  opens a backup read-only and prints what is inside
 */
import { randomUUID } from 'node:crypto';
import { existsSync, rmSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { signupBody } from '@kosh/core';
import Database from 'better-sqlite3';
import { hashPassword } from './auth/passwords';
import { readConfig } from './config';
import { openDb } from './db';
import { users } from './db/schema';

async function askPassword(): Promise<string> {
  if (!process.stdin.isTTY) {
    const rl = createInterface({ input: process.stdin });
    for await (const line of rl) return line;
    return '';
  }
  process.stdout.write('Password (at least 10 characters, not shown): ');
  process.stdin.setRawMode(true).setEncoding('utf8');
  let typed = '';
  for await (const chunk of process.stdin) {
    for (const ch of String(chunk)) {
      if (ch === '\r' || ch === '\n') {
        process.stdin.setRawMode(false);
        process.stdout.write('\n');
        return typed;
      }
      if (ch === '\u0003') process.exit(130);
      typed = ch === '\u007f' ? typed.slice(0, -1) : typed + ch;
    }
  }
  return typed;
}

function check(file: string) {
  if (!existsSync(file)) throw new Error(`${file} doesn't exist`);
  const copy = new Database(file, { readonly: true });
  try {
    const result = copy.pragma('integrity_check', { simple: true });
    if (result !== 'ok') throw new Error(`${file} is damaged: ${String(result)}`);
    if ((copy.pragma('foreign_key_check') as unknown[]).length) throw new Error(`${file} has broken links between tables`);
    const n = copy.prepare('select count(*) as n from users').get() as { n: number };
    console.log(`ok: ${n.n} users`);
  } finally {
    copy.close();
  }
}

const [command, ...args] = process.argv.slice(2);
try {
  if (command === 'create-admin' && args.length >= 2) {
    const fields = signupBody.pick({ email: true, name: true, password: true });
    const v = fields.parse({ email: args[0], name: args.slice(1).join(' '), password: await askPassword() });
    const { db, close } = openDb(readConfig().DATABASE_FILE);
    db.insert(users)
      .values({ id: randomUUID(), email: v.email, name: v.name, passwordHash: await hashPassword(v.password), role: 'admin', createdAt: Date.now() })
      .run();
    close();
    console.log(`Admin ${v.email} created. Sign in on the website or in the app.`);
  } else if (command === 'backup' && args[0]) {
    if (existsSync(args[0])) throw new Error(`${args[0]} already exists`);
    const live = new Database(readConfig().DATABASE_FILE, { fileMustExist: true, readonly: true });
    await live.backup(args[0]);
    live.close();
    try {
      check(args[0]);
    } catch (err) {
      rmSync(args[0], { force: true });
      throw err;
    }
  } else if (command === 'check' && args[0]) {
    check(args[0]);
  } else {
    throw new Error('Use: create-admin <email> <name> | backup <file> | check <file>');
  }
  process.exit(0);
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}
