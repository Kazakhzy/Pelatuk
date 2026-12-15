// DualSense full report -> XUSB_REPORT (urutan tombol, LT, RT, LX, LY, RX, RY).
const directions = [1, 9, 8, 10, 2, 6, 4, 5, 0];

function axis(n: number, invert: boolean) {
  const delta = (n - 128) * (invert ? -1 : 1);
  if (Math.abs(delta) <= 2) return 0;
  return Math.round(delta * (delta < 0 ? 32768 : 32767) / (n < 128 ? 128 : 127));
}

export function xboxReport(bus: string, data: ArrayLike<number>) {
  const i = bus === 'usb' && data[0] === 1 ? 1 :
    bus === 'bluetooth' && data[0] === 0x31 ? 2 : 0;
  if (!i || data.length < i + 53) return null;
  const face = data[i + 7], shoulder = data[i + 8], extra = data[i + 9];
  let buttons = directions[face & 15] ?? 0;
  if (face & 16) buttons |= 0x4000;
  if (face & 32) buttons |= 0x1000;
  if (face & 64) buttons |= 0x2000;
  if (face & 128) buttons |= 0x8000;
  buttons |= (shoulder & 3) << 8;
  buttons |= shoulder & 0xc0;
  if (shoulder & 32) buttons |= 16;
  if ((shoulder & 16) || (extra & 2)) buttons |= 32;
  if (extra & 1) buttons |= 0x400;
  return [buttons, data[i+4], data[i+5], axis(data[i], false),
    axis(data[i+1], true), axis(data[i+2], false), axis(data[i+3], true)];
}
