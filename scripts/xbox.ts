import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { DualSenseManager } from '../src/core/dualsense.ts';
import { xboxReport } from '../src/core/xboxReport.ts';
import type { ControllerInfo } from '../src/shared/types.ts';

const path = (name: string) => fileURLToPath(new URL(name, import.meta.url));
const child = spawn(path('../dist/xbox-env/Scripts/python.exe'), ['-u', path('xbox.py')], {
  windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'],
});
const pad = new DualSenseManager();
let ready = false, stopping = false, blocked = false;
let last = '', sentAt = 0;
const neutral = '[0,0,0,0,0,0,0]';
let pending = neutral;

function send(line: string) {
  pending = line;
  if (!ready || blocked || stopping) return;
  const now = performance.now();
  if (line === last && now - sentAt < 150) return;
  sentAt = now;
  last = line;
  blocked = !child.stdin.write(line + '\n');
}
child.stdin.on('drain', () => { blocked = false; send(pending); });
pad.on('inputReport', (bus: string, data: Buffer) => {
  const report = xboxReport(bus, data);
  if (report) send(JSON.stringify(report));
});
let status = '';
pad.on('info', (info: ControllerInfo) => {
  const next = info.connected ? info.bus! : 'Terputus';
  if (!info.connected) send(neutral);
  if (next !== status) console.log(next, info.error ?? '');
  status = next;
});

async function stop(failed: boolean) {
  if (stopping) return;
  stopping = true;
  clearTimeout(timeout);
  if (failed) {
    console.error('Emulasi berhenti. Cek Python, ViGEmBus, dan pesan error di atas.');
    process.exitCode = 1;
  }
  child.stdin.end();
  const kill = setTimeout(() => child.kill(), 1500);
  kill.unref();
  await pad.shutdown();
}
const timeout = setTimeout(() => void stop(true), 15000);
child.once('error', error => { console.error(error.message); void stop(true); });
child.once('exit', () => void stop(true));
child.stdin.on('error', () => void stop(true));
process.once('SIGINT', () => void stop(false));
process.once('SIGTERM', () => void stop(false));
createInterface({ input: child.stdout }).on('line', line => {
  if (stopping) return;
  if (line === 'ready' && !ready) {
    clearTimeout(timeout);
    ready = true;
    console.log('Xbox virtual aktif. Nunggu DualSense. Ctrl+C buat selesai.');
    console.log('Win+R > joy.cpl > Xbox 360 > Properties. Tes tombol sebelum buka game.');
    console.log('Buat tes RDR2, matiin Steam Input khusus game ini kalau perlu.');
    pad.setOutput({
      left: process.argv.includes('--rdr2') ? { kind: 'feedback', position: 3, strength: 5 } : { kind: 'off' },
      right: { kind: 'off' }, lightbar: { r: 0, g: 190, b: 125 }, playerLeds: 1, micLed: 'off',
    });
    pad.start();
  } else if (/^rumble \d{1,3} \d{1,3}$/.test(line) && pad.getInfo().connected) {
    const [, large, small] = line.split(' ').map(Number);
    pad.setRumble(large, small);
  }
});
