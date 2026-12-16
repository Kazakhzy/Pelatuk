import { fileURLToPath } from 'node:url';
import { DualSenseManager } from '../src/core/dualsense.ts';
import { XboxBridge } from '../src/core/xboxBridge.ts';
import type { ControllerInfo } from '../src/shared/types.ts';

const pad = new DualSenseManager();
let stopping = false;
const xbox = new XboxBridge(status => {
  if (status === 'error' || status === 'missing') {
    console.error('Cek ViGEmBus dan jalankan npm run setup:xbox.');
    process.exitCode = 1;
    void stop();
  } else if (status === 'active') {
    console.log('Xbox virtual aktif. Nunggu DualSense. Ctrl+C buat selesai.');
    console.log('Win+R > joy.cpl > Xbox 360 > Properties. Tes tombol sebelum buka game.');
    console.log('Buat tes RDR2, matiin Steam Input khusus game ini kalau perlu.');
    pad.setOutput({
      left: process.argv.includes('--rdr2') ? { kind: 'feedback', position: 3, strength: 5 } : { kind: 'off' },
      right: { kind: 'off' }, lightbar: { r: 0, g: 190, b: 125 }, playerLeds: 1, micLed: 'off',
    });
    pad.start();
  }
}, (left, right) => {
  if (pad.getInfo().connected) pad.setRumble(left, right);
});

pad.on('inputReport', (bus: string, data: Buffer) => xbox.input(bus, data));
let status = '';
pad.on('info', (info: ControllerInfo) => {
  const next = info.connected ? info.bus! : 'Terputus';
  if (!info.connected) xbox.disconnect();
  if (next !== status) console.log(next, info.error ?? '');
  status = next;
});

async function stop() {
  if (stopping) return;
  stopping = true;
  await Promise.all([xbox.stop(), pad.shutdown()]);
}

process.once('SIGINT', () => void stop());
process.once('SIGTERM', () => void stop());
xbox.start(fileURLToPath(new URL('../', import.meta.url)));
