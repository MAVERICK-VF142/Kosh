import { cpSync, rmSync } from 'node:fs';
import { build } from 'esbuild';

// The tests build a copy of their own.
const outdir = process.argv[2] ?? 'dist';
rmSync(outdir, { recursive: true, force: true });
await build({
  entryPoints: ['src/main.ts', 'src/cli.ts'],
  outdir,
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  outExtension: { '.js': '.mjs' },
  // The two packages with native code are installed next to the bundle.
  external: ['better-sqlite3', '@node-rs/argon2'],
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
});
cpSync('src/db/migrations', `${outdir}/migrations`, { recursive: true });
