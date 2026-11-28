import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const outfile = path.join(rootDir, 'api/server.mjs');

let esbuild;
try {
  esbuild = await import('esbuild');
} catch (err) {
  if (fs.existsSync(outfile)) {
    console.warn('[build-api] esbuild unavailable; using pre-built api/server.mjs');
    process.exit(0);
  }
  throw err;
}

await esbuild.build({
  entryPoints: [path.join(rootDir, 'api/_server/vercelEntry.ts')],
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
