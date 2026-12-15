// Tes profil statis tanpa Electron, mod, atau perubahan file game.
import { DualSenseManager } from '../src/core/dualsense.ts';
import { Diagnostics } from '../src/core/diagnostics.ts';
import type { ControllerInfo } from '../src/shared/types.ts';
import { writeFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';

const pid = Number(process.argv[2]);
if (!Number.isSafeInteger(pid) || pid <= 0) throw new Error('Pakai Tes-RDR2.cmd');
const running = () => {
  try { process.kill(pid, 0); return true; }
  catch { return false; }
};
if (!running()) throw new Error('Proses game tidak terdeteksi');
const pad = new DualSenseManager();
const diag = new Diagnostics();
let left = 0, right = 0, stopping = false;
let status = '';
pad.on('hidWrite', (ok: boolean) => diag.write(ok));
pad.on('info', (i: ControllerInfo) => {
  if (stopping) return;
  const current = i.connected ? String(i.bus) : 'Terputus';
  if (status !== current) {
    status = current;
    diag.change('connection', current);
    console.log(current, i.error ?? '');
  }
  left = Math.max(left, i.l2);
  right = Math.max(right, i.r2);
});
async function stop() {
  if (stopping) return;
  stopping = true;
  clearInterval(timer);
  await pad.shutdown();
  const summary = { ...diag.read(), maxL2: left, maxR2: right, ended: Date.now() };
  console.log(summary);
  writeFileSync('dist/rdr2-test.json', JSON.stringify(summary, null, 2));
}
const timer = setInterval(() => { if (!running()) void stop(); }, 1000);
process.on('SIGINT', () => void stop());
pad.setOutput({
  left: {kind: 'feedback', position: 3, strength: 5}, right: {kind: 'off'},
  lightbar: { r: 0, g: 190, b: 125 }, playerLeds: 1, micLed: 'off',
});
pad.start();
console.log('Tes RDR2 aktif. L2 agak berat, R2 bebas. Tutup game untuk selesai.');
if (process.argv[3] === '--check') {
  await wait(2400);
  console.log('Status', pad.getInfo().connected, pad.getInfo().battery);
  await stop();
}
