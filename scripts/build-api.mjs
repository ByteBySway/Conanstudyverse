import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const entryFile = path.join(rootDir, 'api/_server/vercelEntry.ts');
const outfile = path.join(rootDir, 'api/server.js');

if (!fs.existsSync(entryFile)) {
  console.warn('[build-api] api/_server/vercelEntry.ts not found; skipping bundle.');
  process.exit(0);
}

let esbuild;
try {
  esbuild = await import('esbuild');
} catch (err) {
  if (fs.existsSync(outfile)) {
    console.warn('[build-api] esbuild unavailable; keeping existing api/server.js');
    process.exit(0);
  }
  throw err;
}

await esbuild.build({
  entryPoints: [entryFile],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  packages: 'external',
  outfile,
  banner: {
    js: '// Auto-generated from api/_server/vercelEntry.ts via scripts/build-api.mjs',
  },
  logLevel: 'info',
});
