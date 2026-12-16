import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ds4Neutral, ds4Report } from '../src/core/ds4Report.ts';

for (const bus of ['usb', 'bluetooth']) {
  const offset = bus === 'usb' ? 1 : 2;
  function sample() {
    const raw = new Uint8Array(offset === 1 ? 64 : 78);
    raw[0] = offset === 1 ? 1 : 0x31;
    raw.set([128, 128, 128, 128, 0, 0, 0, 8], offset);
    return raw;
  }

  test(bus + ' DS4 netral dan laporan tidak valid', () => {
    const raw = sample();
    assert.deepEqual(ds4Report(bus, raw), ds4Neutral);
    assert.equal(ds4Report(bus, raw.slice(0, 12)), null);
    raw[0] = 0;
    assert.equal(ds4Report(bus, raw), null);
  });

  test(bus + ' DS4 semua tombol, arah, PS dan klik touchpad', () => {
    const raw = sample();
    for (let n = 0; n < 256; n++) {
      raw.set([n, 255 - n, n], offset + 7);
      const expected = ((255 - n) << 8) | (n & 240) | Math.min(n & 15, 8);
      assert.deepEqual(ds4Report(bus, raw), [expected, 0, 0, 128, 128, 128, 128, n & 3]);
    }
    raw.set([0x21, 0x41, 0x06], offset + 7);
    assert.deepEqual(ds4Report(bus, raw), [0x4121, 0, 0, 128, 128, 128, 128, 2]);
  });

  test(bus + ' DS4 mempertahankan sumbu Y dan rentang trigger', () => {
    const raw = sample();
    for (let n = 0; n < 256; n++) {
      raw.set([n, 255 - n, 42, 201, 255 - n, n], offset);
      assert.deepEqual(ds4Report(bus, raw), [8, 255 - n, n, n, 255 - n, 42, 201, 0]);
    }
  });
}
