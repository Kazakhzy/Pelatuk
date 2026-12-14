// Baca laporan masukan dari DualSense. Buat sekarang kita cuma butuh posisi trigger dan baterai.
import type { Bus } from '../shared/types.ts';

export interface InputReading {
  l2: number;
  r2: number;
  /** Persen 0-100. */
  battery: number;
  charging: boolean;
}

const USB_REPORT_ID = 0x01;
const BT_FULL_REPORT_ID = 0x31;

// Posisi dihitung dari awal data (setelah byte id laporan).
const OFFSET_L2 = 4;
const OFFSET_R2 = 5;
const OFFSET_STATUS = 52;

/**
 * Balikin null kalau laporannya bukan yang kita kenal, misalnya laporan "mode sederhana"
 * Bluetooth sebelum controller pindah ke mode lengkap.
 */
export function parseInputReport(bus: Bus, data: ArrayLike<number>): InputReading | null {
  let start: number;
  if (bus === 'usb' && data[0] === USB_REPORT_ID) start = 1;
  else if (bus === 'bluetooth' && data[0] === BT_FULL_REPORT_ID) start = 2;
  else return null;

  if (data.length <= start + OFFSET_STATUS) return null;

  const status = data[start + OFFSET_STATUS]!;
  const level = status & 0x0f; // 0-10
  const chargeState = status >> 4; // 0 = pakai baterai, 1 = ngecas, 2 = penuh
  return {
    l2: data[start + OFFSET_L2]!,
    r2: data[start + OFFSET_R2]!,
    battery: chargeState === 2 ? 100 : Math.min(100, level * 10 + 5),
    charging: chargeState === 1,
  };
}
