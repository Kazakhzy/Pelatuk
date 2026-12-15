import assert from 'node:assert/strict';
import { test } from 'node:test';
import { xboxReport } from '../src/core/xboxReport.ts';

test('Bluetooth dan USB menghasilkan nilai XInput yang sama di seluruh rentang analog', () => {
  const usb = new Uint8Array(64);
  const bt = new Uint8Array(78);
  usb[0] = 1;
  bt.set([0x31, 0xff]);
  let previousX = -32768, previousY = 32767;
  for (let n = 0; n <= 255; n++) {
    usb.set([n, n, 255 - n, 255 - n, n, 255 - n, 0, 8], 1);
    bt.set(usb.subarray(1), 2);
    const report = xboxReport('bluetooth', bt);
    assert.ok(report);
    assert.deepEqual(report, xboxReport('usb', usb));
    const [buttons, lt, rt, x, y, rx, ry] = report;
    assert.deepEqual([buttons, lt, rt], [0, n, 255 - n]);
    assert.ok(x >= previousX && y <= previousY);
    for (const axis of [x, y, rx, ry]) {
      assert.ok(Number.isInteger(axis) && axis >= -32768 && axis <= 32767);
    }
    if (n >= 126 && n <= 130) assert.deepEqual([x, y], [0, 0]);
    previousX = x;
    previousY = y;
  }
});