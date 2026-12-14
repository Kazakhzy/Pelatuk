// Bundel tiga bagian app: proses utama, preload, dan tampilan.
import { build } from 'esbuild';
import { cp, mkdir } from 'node:fs/promises';

const common = { bundle: true, sourcemap: true, logLevel: 'warning' };

await mkdir('dist/renderer', { recursive: true });

await Promise.all([
  build({
    ...common,
    entryPoints: ['src/main/main.ts'],
    outfile: 'dist/main.cjs',
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    // node-hid itu modul native, jadi jangan ikut dibundel.
    external: ['electron', 'node-hid'],
  }),
  build({
    ...common,
    entryPoints: ['src/main/preload.ts'],
    outfile: 'dist/preload.cjs',
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    external: ['electron'],
  }),
  build({
    ...common,
    entryPoints: ['src/renderer/app.ts'],
    outfile: 'dist/renderer/app.js',
    platform: 'browser',
    format: 'iife',
    target: 'chrome120',
  }),
  cp('src/renderer/index.html', 'dist/renderer/index.html'),
  cp('src/renderer/style.css', 'dist/renderer/style.css'),
]);

console.log('Build selesai -> dist/');
