// Format bridge: wButtons, LT, RT, LX, LY, RX, RY, bSpecial.
// DS4 memakai arah Y dan urutan tombol yang sama dengan DualSense.
export const ds4Neutral = [8, 0, 0, 128, 128, 128, 128, 0];

export function ds4Report(bus: string, data: ArrayLike<number>) {
  const i = bus === 'usb' && data[0] === 1 ? 1 :
    bus === 'bluetooth' && data[0] === 0x31 ? 2 : 0;
  if (!i || data.length < i + 53) return null;
  const face = data[i + 7];
  const hat = Math.min(face & 15, 8);
  const buttons = hat | (face & 0xf0) | (data[i + 8] << 8);
  // PS dan klik touchpad saja. Jangan teruskan tombol mic sebagai counter DS4.
  return [buttons, data[i + 4], data[i + 5], data[i], data[i + 1],
    data[i + 2], data[i + 3], data[i + 9] & 3];
}
