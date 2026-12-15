import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Diagnostics } from '../src/core/diagnostics.ts';

test('diagnostik membedakan instruksi DSX dan hasil tulis HID', () => {
  const d = new Diagnostics();
  d.packet({ applied: 2, skipped: 1 });
  d.write(false);
  d.write(false);
  d.write(true);
  const s = d.read();
  assert.deepEqual([s.applied, s.skipped, s.writes, s.failures], [2, 1, 1, 2]);
  assert.equal(s.events.length, 3);
});

test('riwayat dibatasi dan koneksi berulang tidak membanjiri log', () => {
  const d = new Diagnostics();
  for (let i = 0; i < 60; i++) d.change('profile', String(i));
  d.change('connection', 'usb');
  d.change('connection', 'usb');
  assert.equal(d.read().events.length, 40);
  assert.equal(d.read().events[1]?.message, '59');
});
