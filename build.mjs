// Bundel tiga bagian app: proses utama, preload, dan tampilan.
import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

// Semua import lokal hanya mengarah ke berkas TS dengan ekstensi eksplisit.
const localFiles = {
  name: 'pelatuk-ts',
  setup(api) {
    api.onResolve({ filter: /\.ts$/ }, args => ({
      path: resolve(args.resolveDir, args.path),
    }));
  },
};
const common = { bundle: true, sourcemap: true, logLevel: 'warning', plugins: [localFiles], tsconfigRaw: {} };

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
  copyFile('src/renderer/index.html', 'dist/renderer/index.html'),
  copyFile('src/renderer/style.css', 'dist/renderer/style.css'),
]);

console.log('Build selesai -> dist/');
