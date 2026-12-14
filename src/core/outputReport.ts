// Susun laporan keluaran HID buat DualSense, versi USB maupun Bluetooth.
// Tata letak byte-nya sama dengan yang dipakai driver hid-playstation di Linux dan SDL.
import type { Bus, OutputState } from '../shared/types.ts';
import { crc32 } from './crc32.ts';
import { encodeTriggerEffect } from './triggerEffects.ts';

/** Bagian yang sama di laporan USB dan Bluetooth. */
export const COMMON_SIZE = 47;
export const USB_REPORT_SIZE = 63;
export const BT_REPORT_SIZE = 78;

const USB_REPORT_ID = 0x02;
const BT_REPORT_ID = 0x31;
/** Byte awalan yang ikut dihitung di CRC laporan keluaran Bluetooth. */
const BT_CRC_SEED = [0xa2];

// "Valid flag": controller cuma ngubah bagian yang bit-nya dinyalain.
const FLAG0_RUMBLE = 0x01 | 0x02;
const FLAG0_RIGHT_TRIGGER = 0x04;
const FLAG0_LEFT_TRIGGER = 0x08;
const FLAG1_MIC_LED = 0x01;
const FLAG1_LIGHTBAR = 0x04;
const FLAG1_PLAYER_LEDS = 0x10;
const FLAG2_LIGHTBAR_SETUP = 0x02;
const LIGHTBAR_SETUP_LIGHT_OUT = 0x02;

const MIC_LED_VALUE = { off: 0, on: 1, pulse: 2 } as const;

export interface ReportParts {
  /** Kirim efek trigger kiri dan kanan. */
  triggers?: boolean;
  /** Kirim lightbar, lampu pemain, dan lampu mic. */
  leds?: boolean;
  /** Kirim kekuatan motor getar (0-255). null/undefined = motor nggak disentuh. */
  rumble?: { left: number; right: number } | null;
  /** Matikan animasi biru bawaan pas baru nyambung, biar lightbar bisa kita atur. */
  lightbarSetup?: boolean;
}

/** 47 byte inti. Cuma bagian yang diminta di `parts` yang ditandai buat diubah. */
export function buildCommon(state: OutputState, parts: ReportParts): Uint8Array {
  const c = new Uint8Array(COMMON_SIZE);

  if (parts.rumble) {
    c[0]! |= FLAG0_RUMBLE;
    c[2] = parts.rumble.right & 0xff;
    c[3] = parts.rumble.left & 0xff;
  }

  if (parts.triggers) {
    c[0]! |= FLAG0_RIGHT_TRIGGER | FLAG0_LEFT_TRIGGER;
    c.set(encodeTriggerEffect(state.right), 10);
    c.set(encodeTriggerEffect(state.left), 21);
  }

  if (parts.leds) {
    c[1]! |= FLAG1_MIC_LED | FLAG1_LIGHTBAR | FLAG1_PLAYER_LEDS;
    c[8] = MIC_LED_VALUE[state.micLed];
    c[43] = state.playerLeds & 0b11111;
    c[44] = state.lightbar.r & 0xff;
    c[45] = state.lightbar.g & 0xff;
    c[46] = state.lightbar.b & 0xff;
  }

  if (parts.lightbarSetup) {
    c[38]! |= FLAG2_LIGHTBAR_SETUP;
    c[41] = LIGHTBAR_SETUP_LIGHT_OUT;
  }

  return c;
}

export function buildOutputReport(bus: Bus, state: OutputState, parts: ReportParts): Uint8Array {
  const common = buildCommon(state, parts);

  if (bus === 'usb') {
    const report = new Uint8Array(USB_REPORT_SIZE);
    report[0] = USB_REPORT_ID;
    report.set(common, 1);
    return report;
  }

  const report = new Uint8Array(BT_REPORT_SIZE);
  report[0] = BT_REPORT_ID;
  report[1] = 0x02; // tanda "isi laporan mulai di byte berikutnya"
  report.set(common, 2);
  const crc = crc32(BT_CRC_SEED, report.subarray(0, BT_REPORT_SIZE - 4));
  report[BT_REPORT_SIZE - 4] = crc & 0xff;
  report[BT_REPORT_SIZE - 3] = (crc >>> 8) & 0xff;
  report[BT_REPORT_SIZE - 2] = (crc >>> 16) & 0xff;
  report[BT_REPORT_SIZE - 1] = (crc >>> 24) & 0xff;
  return report;
}
