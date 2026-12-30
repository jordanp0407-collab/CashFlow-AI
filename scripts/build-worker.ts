import { cpSync, mkdirSync, rmSync } from 'node:fs';

const result = await Bun.build({
  entrypoints: ['server/worker.ts'],
  outdir: 'freebuff-sites-build',
  target: 'browser',
  format: 'esm',
  naming: 'worker.js',
  minify: false,
  sourcemap: 'none',
  splitting: false,
});

if (!result.success) {
  console.error('Worker build failed:');
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

rmSync('freebuff-sites-build/assets', { recursive: true, force: true });
mkdirSync('freebuff-sites-build', { recursive: true });
cpSync('dist', 'freebuff-sites-build/assets', { recursive: true });
console.log('Worker built:', result.outputs.map((o) => o.path).join(', '));
