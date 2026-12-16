// Tes integrasi opsional untuk Windows. Tutup game dan emulator lain dulu.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { XboxBridge } from '../src/core/xboxBridge.ts';

const read = () => JSON.parse(execFileSync('python', ['-c', [
  'import ctypes as c, struct, json',
  'get = c.WinDLL("xinput1_4").XInputGetState',
  'buf = c.create_string_buffer(16)',
  'print(json.dumps([struct.unpack("<IHBBhhhh", buf.raw)[1:] if get(i, buf)==0 else None for i in range(4)]))',
].join('\n')], { encoding: 'utf8' })) as (number[] | null)[];

async function until(ok: () => boolean) {
  for (let i = 0; i < 100; i++) {
    if (ok()) return;
    await wait(75);
  }
  assert.fail('Waktu tunggu XInput habis');
}

let received = false;
const bridge = new XboxBridge(console.log, (left, right) => {
  if (left === 93 && right === 62) received = true;
});
const initial = read();
assert.ok(initial.includes(null), 'Keempat slot XInput sudah dipakai');
let slot = -1;
try {
  bridge.start(process.cwd());
  await until(() => bridge.status === 'active');
  await until(() => {
    slot = read().findIndex((state, i) => state && !initial[i]);
    return slot >= 0;
  });
  console.log('XInput slot', slot + 1);
  execFileSync('python', ['-c', [
    'import ctypes as c',
    'motors = (c.c_ushort * 2)(93 * 257, 62 * 257)',
    'assert c.WinDLL("xinput1_4").XInputSetState(' + slot + ', motors) == 0',
  ].join('\n')]);
  await until(() => received);
  console.log('Rumble XInput diterima.');
  const report = Buffer.alloc(64);
  report.set([1, 128, 128, 128, 128, 72, 190, 0, 0x28]);
  const neutral = [0, 0, 0, 0, 0, 0, 0];
  const pressed = [4096, 72, 190, 0, 0, 0, 0];
  for (const disconnect of [true, false]) {
    bridge.input('usb', report);
    await wait(50);
    assert.deepEqual(read()[slot], pressed);
    if (disconnect) bridge.disconnect();
    await wait(disconnect ? 60 : 850);
    assert.deepEqual(read()[slot], neutral);
  }
} finally {
  await bridge.stop();
  if (slot >= 0) await until(() => read()[slot] === null);
}
assert.equal(bridge.status, 'off');
console.log('Input, netral saat putus, timeout dan pelepasan slot OK.');
