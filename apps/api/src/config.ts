import { z } from 'zod';

const origin = z.url().refine((v) => new URL(v).origin === v, 'Must be an origin like https://kosh.example.com');

const env = z.object({
  /** Where people open the website. Invite links start with this. */
  PUBLIC_ORIGIN: origin.default('http://localhost:5173'),
  /** Origins of the Android app. Only these are given a token instead of a cookie. */
  APP_ORIGINS: z.string().default('https://localhost').transform((v) => v.split(',').filter(Boolean)).pipe(z.array(origin)),
  DATABASE_FILE: z.string().default('kosh-dev.db'),
  WEB_DIR: z.string().optional(),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().default(4000),
  LOG_LEVEL: z.enum(['silent', 'error', 'warn', 'info', 'debug']).default('info'),
});

export type Config = z.infer<typeof env>;

export function readConfig(source: Record<string, string | undefined> = process.env): Config {
  const parsed = env.safeParse(source);
  if (!parsed.success) throw new Error(`Bad settings:\n${z.prettifyError(parsed.error)}`);
  const c = parsed.data;
  if (source.NODE_ENV === 'production' && !c.PUBLIC_ORIGIN.startsWith('https://')) {
    throw new Error('PUBLIC_ORIGIN must start with https:// in production');
  }
  return c;
}
