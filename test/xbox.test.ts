import { test } from 'node:test';
import assert from 'node:assert/strict';
import { xboxReport } from '../src/core/xboxReport.ts';

for (const bus of ['usb', 'bluetooth']) {
  const offset = bus === 'usb' ? 1 : 2;
  const data = new Uint8Array(bus === 'usb' ? 64 : 78);
  data[0] = bus === 'usb' ? 1 : 49;
  data.set([128, 128, 128, 128, 0, 0, 0, 8], offset);
  test(bus + ' pusat dan batas analog', () => {
    const raw = data.slice();
    assert.deepEqual(xboxReport(bus, raw), [0,0,0,0,0,0,0]);
    raw.set([0,255,255,0,44,255], offset);
    assert.deepEqual(xboxReport(bus, raw), [0,44,255,-32768,-32768,32767,32767]);
  });
  test(bus + ' arah, tombol, dan kombinasi', () => {
    const raw = data.slice();
    for (const [i, expected] of [1,9,8,10,2,6,4,5,0].entries()) {
      raw[offset+7] = i;
      assert.equal(xboxReport(bus,raw)?.[0], expected);
    }
    for (const [bit, mask] of [0x4000,0x1000,0x2000,0x8000,256,512,0,0,32,16,64,128,1024,32].entries()) {
      raw.set([8,0,0],offset+7);
      raw[offset+7+Math.floor((bit+4)/8)] |= 1 << ((bit+4)%8);
      assert.equal(xboxReport(bus,raw)?.[0], mask);
    }
    raw.set([0x21,3,0],offset+7);
    assert.equal(xboxReport(bus,raw)?.[0],0x1309);
  });
  test(bus + ' laporan tidak lengkap', () => {
    assert.equal(xboxReport(bus, data.slice(0,10)), null);
    assert.equal(xboxReport(bus, new Uint8Array(78)), null);
  });
}
