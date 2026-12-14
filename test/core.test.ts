import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crc32 } from '../src/core/crc32.ts';
import { parseInputReport } from '../src/core/inputReport.ts';
import {
  BT_REPORT_SIZE,
  USB_REPORT_SIZE,
  buildCommon,
  buildOutputReport,
} from '../src/core/outputReport.ts';
import { parseTasklistCsv } from '../src/core/processWatcher.ts';
import { encodeTriggerEffect } from '../src/core/triggerEffects.ts';
import { normalizeEffect, normalizeProfile } from '../src/shared/effects.ts';
import type { OutputState } from '../src/shared/types.ts';

const STATE: OutputState = {
  left: { kind: 'feedback', position: 2, strength: 5 },
  right: { kind: 'weapon', start: 3, end: 5, strength: 8 },
  lightbar: { r: 10, g: 20, b: 30 },
  playerLeds: 0b00100,
  micLed: 'pulse',
};

const bytes = (data: Uint8Array) => Array.from(data);

test('crc32 cocok dengan nilai acuan standar', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  // Dipotong-potong hasilnya harus sama.
  assert.equal(
    crc32(new TextEncoder().encode('1234'), new TextEncoder().encode('56789')),
    0xcbf43926,
  );
});

test('efek mati = mode 0x05 tanpa parameter', () => {
  assert.deepEqual(bytes(encodeTriggerEffect({ kind: 'off' })), [5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
});

test('tahanan dari posisi 0 kekuatan penuh ngisi semua zona', () => {
  // 10 zona aktif = 0x03ff, tiap zona 3 bit bernilai 7 = 30 bit nyala = 0x3fffffff.
  assert.deepEqual(
    bytes(encodeTriggerEffect({ kind: 'feedback', position: 0, strength: 8 })),
    [0x21, 0xff, 0x03, 0xff, 0xff, 0xff, 0x3f, 0, 0, 0, 0],
  );
});

test('tahanan dari posisi 8 cuma ngisi dua zona terakhir', () => {
  // Zona 8 dan 9 aktif = 0x0300. Kekuatan 3 -> nilai 2 di bit 24-26 dan 27-29 = 0x12000000.
  assert.deepEqual(
    bytes(encodeTriggerEffect({ kind: 'feedback', position: 8, strength: 3 })),
    [0x21, 0x00, 0x03, 0x00, 0x00, 0x00, 0x12, 0, 0, 0, 0],
  );
});

test('senjata nandain zona mulai dan lepas', () => {
  assert.deepEqual(
    bytes(encodeTriggerEffect({ kind: 'weapon', start: 2, end: 5, strength: 8 })),
    [0x25, 0b00100100, 0x00, 7, 0, 0, 0, 0, 0, 0, 0],
  );
});

test('getar naruh frekuensi di parameter ke-9', () => {
  const block = bytes(
    encodeTriggerEffect({ kind: 'vibration', position: 9, amplitude: 8, frequency: 40 }),
  );
  // Zona 9 aja = 0x0200, nilai 7 di bit 27-29 = 0x38000000.
  assert.deepEqual(block, [0x26, 0x00, 0x02, 0x00, 0x00, 0x00, 0x38, 0, 0, 40, 0]);
});

test('busur, derap, dan mesin', () => {
  assert.deepEqual(
    bytes(encodeTriggerEffect({ kind: 'bow', start: 1, end: 4, strength: 8, snapForce: 8 })),
    [0x22, 0b00010010, 0x00, 0b00111111, 0, 0, 0, 0, 0, 0, 0],
  );
  assert.deepEqual(
    bytes(
      encodeTriggerEffect({
        kind: 'galloping',
        start: 0,
        end: 9,
        firstFoot: 2,
        secondFoot: 5,
        frequency: 12,
      }),
    ),
    [0x23, 0x01, 0x02, (2 << 3) | 5, 12, 0, 0, 0, 0, 0, 0],
  );
  assert.deepEqual(
    bytes(
      encodeTriggerEffect({
        kind: 'machine',
        start: 1,
        end: 9,
        amplitudeA: 6,
        amplitudeB: 2,
        frequency: 40,
        period: 4,
      }),
    ),
    [0x27, 0x02, 0x02, (2 << 3) | 6, 40, 4, 0, 0, 0, 0, 0],
  );
});

test('nilai ngaco dijepit jadi efek yang valid', () => {
  assert.deepEqual(normalizeEffect({ kind: 'weapon', start: 99, end: -5, strength: 'x' }), {
    kind: 'weapon',
    start: 7,
    end: 8,
    strength: 8,
  });
  assert.deepEqual(normalizeEffect({ kind: 'entah' }), { kind: 'off' });
  assert.deepEqual(normalizeEffect(null), { kind: 'off' });
});

test('profil: id aneh ditolak, nama dan exe dirapikan', () => {
  assert.equal(normalizeProfile({ id: '../x', name: 'a' }), null);
  const profile = normalizeProfile({ id: 'p1', name: '  ', exe: 'C:\\Game\\main.exe' });
  assert.equal(profile?.name, 'Tanpa nama');
  assert.equal(profile?.exe, 'CGamemain.exe');
  assert.deepEqual(profile?.left, { kind: 'off' });
});

test('laporan cuma nandain bagian yang diminta', () => {
  const none = buildCommon(STATE, {});
  assert.equal(none[0], 0);
  assert.equal(none[1], 0);

  const triggers = buildCommon(STATE, { triggers: true });
  assert.equal(triggers[0], 0x04 | 0x08);
  assert.equal(triggers[1], 0);
  assert.equal(triggers[10], 0x25, 'trigger kanan duluan');
  assert.equal(triggers[21], 0x21, 'trigger kiri setelahnya');

  const leds = buildCommon(STATE, { leds: true });
  assert.equal(leds[0], 0);
  assert.equal(leds[1], 0x01 | 0x04 | 0x10);
  assert.equal(leds[8], 2);
  assert.equal(leds[43], 0b00100);
  assert.deepEqual(bytes(leds.subarray(44, 47)), [10, 20, 30]);

  const rumble = buildCommon(STATE, { rumble: { left: 200, right: 100 } });
  assert.equal(rumble[0], 0x03);
  assert.equal(rumble[2], 100);
  assert.equal(rumble[3], 200);
});

test('laporan USB: 63 byte, id 0x02, isi mulai byte 1', () => {
  const report = buildOutputReport('usb', STATE, { triggers: true, leds: true });
  assert.equal(report.length, USB_REPORT_SIZE);
  assert.equal(report[0], 0x02);
  assert.equal(report[1], 0x0c);
  assert.equal(report[11], 0x25);
});

test('laporan Bluetooth: 78 byte, id 0x31, CRC di 4 byte terakhir', () => {
  const report = buildOutputReport('bluetooth', STATE, { triggers: true, leds: true });
  assert.equal(report.length, BT_REPORT_SIZE);
  assert.equal(report[0], 0x31);
  assert.equal(report[1], 0x02);
  assert.equal(report[2], 0x0c);
  assert.equal(report[12], 0x25);

  const expected = crc32([0xa2], report.subarray(0, 74));
  const stored = new DataView(report.buffer).getUint32(74, true);
  assert.equal(stored, expected);
});

test('laporan masukan: posisi trigger dan baterai', () => {
  const usb = new Uint8Array(64);
  usb[0] = 0x01;
  usb[1 + 4] = 80;
  usb[1 + 5] = 255;
  usb[1 + 52] = 0x17; // ngecas, level 7
  assert.deepEqual(parseInputReport('usb', usb), { l2: 80, r2: 255, battery: 75, charging: true });

  const bt = new Uint8Array(78);
  bt[0] = 0x31;
  bt[2 + 4] = 12;
  bt[2 + 52] = 0x0a; // pakai baterai, level 10
  assert.deepEqual(parseInputReport('bluetooth', bt), {
    l2: 12,
    r2: 0,
    battery: 100,
    charging: false,
  });

  // Mode sederhana Bluetooth (id 0x01) belum bisa dibaca.
  const simple = new Uint8Array(78);
  simple[0] = 0x01;
  assert.equal(parseInputReport('bluetooth', simple), null);
});

test('daftar proses dari tasklist', () => {
  const output =
    '"System Idle Process","0","Services","0","8 K"\r\n' +
    '"Cyberpunk2077.exe","1234","Console","1","2,000,000 K"\r\n' +
    '\r\n';
  const names = parseTasklistCsv(output);
  assert.ok(names.has('cyberpunk2077.exe'));
  assert.ok(names.has('system idle process'));
  assert.equal(names.size, 2);
});
