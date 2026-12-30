import { resolve } from 'node:path';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import statics from '@fastify/static';
import type { ApiError } from '@kosh/core';
import fastify, { type FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import { findSession, type Session } from './auth/sessions';
import { Throttle } from './auth/throttle';
import type { Config } from './config';
import type { Db } from './db';
import { AppError, signedOut } from './errors';
import { adminRoutes } from './routes/admin';
import { authRoutes } from './routes/auth';
import { familyRoutes } from './routes/family';
import { syncRoutes } from './routes/sync';

export interface Context {
  db: Db;
  config: Config;
  now: () => number;
  throttle: Throttle;
  cookie: { name: string; options: { path: '/'; httpOnly: true; secure: boolean; sameSite: 'strict' } };
  /** Who is asking. Throws when nobody is signed in. The only source of a user id in any route. */
  session: (req: FastifyRequest) => Session;
}

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

export async function buildApp({ db, config, now = Date.now }: { db: Db; config: Config; now?: () => number }) {
  const app = fastify({
    logger: {
      level: config.LOG_LEVEL,
      // Addresses and bodies stay out of the log: only the route, never what was sent.
      serializers: {
        req: (req) => ({ method: req.method, route: req.routeOptions?.url ?? 'unknown' }),
        err: (err) => ({ type: err.name, message: err.message, stack: err.stack ?? '' }),
      },
    },
    bodyLimit: 256 * 1024,
    // nginx on this machine is the only thing that can reach us; it sets X-Forwarded-For.
    trustProxy: ['loopback', 'linklocal', 'uniquelocal'],
  });

  const secure = config.PUBLIC_ORIGIN.startsWith('https://');
  const cookieName = secure ? '__Host-kosh' : 'kosh';
  const bearer = (req: FastifyRequest) => /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1];

  const ctx: Context = {
    db,
    config,
    now,
    throttle: new Throttle(now),
    cookie: { name: cookieName, options: { path: '/', httpOnly: true, secure, sameSite: 'strict' } },
    session(req) {
      const token = bearer(req) ?? req.cookies[cookieName];
      const found = token ? findSession(db, token, now()) : null;
      if (!found) throw signedOut();
      return found;
    },
  };

  await app.register(helmet, {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
    referrerPolicy: { policy: 'no-referrer' },
  });
  await app.register(cookie);
  // No `credentials`: the app sends its token itself, and other sites never get to use the cookie.
  await app.register(cors, { origin: config.APP_ORIGINS, methods: ['GET', 'POST', 'PUT', 'DELETE'], maxAge: 3600 });
  await app.register(rateLimit, { max: 600, timeWindow: '1 minute' });

  app.addHook('onRequest', async (req) => {
    if (SAFE.has(req.method)) return;
    const { origin } = req.headers;
    const known = origin === config.PUBLIC_ORIGIN || (origin !== undefined && config.APP_ORIGINS.includes(origin));
    // A change made with the cookie has to come from our own page.
    if (origin ? !known : !bearer(req) && req.cookies[cookieName]) {
      throw new AppError(403, 'bad_origin', 'This request came from another site.');
    }
  });

  app.setErrorHandler((err: Error & { statusCode?: number }, req, reply) => {
    const send = (status: number, code: string, message: string) =>
      reply.code(status).send({ error: { code, message } } satisfies ApiError);
    if (err instanceof AppError) return send(err.status, err.code, err.message);
    if (err instanceof ZodError) return send(400, 'invalid', err.issues[0]?.message ?? 'Check what you entered.');
    if (err.statusCode === 429) return send(429, 'too_many_requests', 'Too many requests. Wait a minute and try again.');
    if (err.statusCode && err.statusCode < 500) return send(err.statusCode, 'bad_request', "The server couldn't read that request.");
    req.log.error(err);
    return send(500, 'server_error', 'Something broke on the server. Try again in a moment.');
  });

  app.get('/ready', { logLevel: 'silent', config: { rateLimit: false } }, () => {
    db.$client.prepare('select 1').get();
    return { ok: true };
  });

  await app.register(
    async (api) => {
      api.addHook('onSend', async (_req, reply) => void reply.header('cache-control', 'no-store'));
      authRoutes(api, ctx);
      adminRoutes(api, ctx);
      familyRoutes(api, ctx);
      syncRoutes(api, ctx);
    },
    { prefix: '/api/v1' },
  );

  if (config.WEB_DIR) {
    await app.register(statics, {
      root: resolve(config.WEB_DIR),
      cacheControl: false,
      setHeaders: (res, path) =>
        void res.header('cache-control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'),
    });
  }
  app.setNotFoundHandler((req, reply) => {
    const page = req.method === 'GET' && !req.url.startsWith('/api/') && !req.url.startsWith('/assets/');
    if (config.WEB_DIR && page) return reply.sendFile('index.html');
    return reply.code(404).send({ error: { code: 'not_found', message: "That address doesn't exist." } } satisfies ApiError);
  });

  return app;
}
