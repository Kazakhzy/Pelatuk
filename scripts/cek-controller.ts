// Cek cepat tanpa buka app: controller kedetect nggak, dan bisa dikirimin perintah nggak.
// Jalanin: npm run cek
import { DualSenseManager } from '../src/core/dualsense.ts';
import type { ControllerInfo, OutputState } from '../src/shared/types.ts';

const pad = new DualSenseManager();
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const state = (r: number, g: number, b: number, heavy: boolean): OutputState => ({
  left: heavy ? { kind: 'feedback', position: 2, strength: 8 } : { kind: 'off' },
  right: heavy ? { kind: 'weapon', start: 3, end: 5, strength: 8 } : { kind: 'off' },
  lightbar: { r, g, b },
  playerLeds: 0b00100,
  micLed: 'off',
});

let last: ControllerInfo = pad.getInfo();
pad.on('info', (info: ControllerInfo) => {
  last = info;
});

console.log('Nyari DualSense...');
pad.start();

for (let i = 0; i < 20 && !last.connected; i++) await wait(250);

if (!last.connected) {
  console.log('Nggak ketemu.', last.error ? `Pesan error: ${last.error}` : '');
  console.log('Pastikan controller nyala dan nyambung lewat USB atau Bluetooth.');
  await pad.shutdown();
  process.exit(1);
}

console.log(`Ketemu: ${last.model} lewat ${last.bus === 'usb' ? 'USB' : 'Bluetooth'}`);
await wait(600);
console.log(
  last.battery === null
    ? 'Laporan masukan belum kebaca (baterai belum diketahui).'
    : `Baterai ${last.battery}%${last.charging ? ' (ngecas)' : ''}, L2=${last.l2}, R2=${last.r2}`,
);

console.log('Lightbar jadi hijau, L2 berat, R2 kayak pelatuk selama 4 detik. Coba tekan triggernya.');
pad.setOutput(state(0, 255, 60, true));
await wait(4000);

console.log('Balikin ke normal (lightbar biru, trigger lepas).');
pad.setOutput(state(0, 80, 255, false));
await wait(300);
await pad.shutdown();

console.log(last.error ? `Selesai, tapi ada error: ${last.error}` : 'Selesai tanpa error.');
process.exit(0);
