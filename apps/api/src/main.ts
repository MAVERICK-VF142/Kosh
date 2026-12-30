import { buildApp } from './app';
import { readConfig } from './config';
import { openDb } from './db';

const config = readConfig();
const { db, close } = openDb(config.DATABASE_FILE);
const app = await buildApp({ db, config });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void app.close().then(() => (close(), process.exit(0))));
}
await app.listen({ host: config.HOST, port: config.PORT });
