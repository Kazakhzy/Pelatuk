// Penerjemah protokol mod DSX: paket JSON lewat UDP yang isinya daftar "instruksi".
// Bentuk paketnya: { "instructions": [ { "type": 1, "parameters": [0, 2, 13, 4, 8] } ] }
// Dibuat ulang dari contoh klien UDP yang dipublikasikan DSX, supaya mod yang udah ada tetap jalan.
import { PLAYER_LED_PATTERNS, normalizeEffect } from '../shared/effects.ts';
import type { MicLed, OutputState, TriggerEffect } from '../shared/types.ts';

const INSTRUCTION_TYPES = [
  'Invalid',
  'TriggerUpdate',
  'RGBUpdate',
  'PlayerLED',
  'TriggerThreshold',
  'MicLED',
  'PlayerLEDNewRevision',
  'ResetToUserSettings',
];

const TRIGGERS = ['Invalid', 'Left', 'Right'];

const TRIGGER_MODES = [
  'Normal',
  'GameCube',
  'VerySoft',
  'Soft',
  'Hard',
  'VeryHard',
  'Hardest',
  'Rigid',
  'VibrateTrigger',
  'Choppy',
  'Medium',
  'VibrateTriggerPulse',
  'CustomTriggerValue',
  'Resistance',
  'Bow',
  'Galloping',
  'SemiAutomaticGun',
  'AutomaticGun',
  'Machine',
];

const CUSTOM_MODES = [
  'OFF',
  'Rigid',
  'RigidA',
  'RigidB',
  'RigidAB',
  'Pulse',
  'PulseA',
  'PulseB',
  'PulseAB',
  'VibrateResistance',
  'VibrateResistanceA',
  'VibrateResistanceB',
  'VibrateResistanceAB',
  'VibratePulse',
  'VibratePulseA',
  'VibratePulsB',
  'VibratePulseAB',
];

/**
 * Byte mode buat tiap CustomTriggerValueMode. Varian "Vibrate..." aslinya digerakin
 * DSX lewat software, jadi di sini disamain dengan varian tanpa "Vibrate" (pendekatan).
 */
const CUSTOM_MODE_BYTES = [
  0x05, 0x01, 0x21, 0x05, 0x25, 0x02, 0x22, 0x06, 0x26, 0x01, 0x21, 0x05, 0x25, 0x02, 0x22, 0x06,
  0x26,
];

const MIC_LED_MODES: MicLed[] = ['on', 'pulse', 'off'];

/** Mod bisa ngirim enum sebagai angka (bawaan), angka dalam teks, atau namanya. */
function enumIndex(value: unknown, names: string[]): number {
  if (typeof value === 'number') return Math.trunc(value);
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^-?\d+$/.test(trimmed)) return Number(trimmed);
    return names.findIndex((n) => n.toLowerCase() === trimmed.toLowerCase());
  }
  return -1;
}

function num(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function truthy(value: unknown): boolean {
  return value === true || value === 1 || value === '1' || String(value).toLowerCase() === 'true';
}

/**
 * Mode lama DSX pakai 7 "force". Enam yang pertama masuk parameter 1-6,
 * yang ketujuh masuk parameter ke-9 (di mode getar itu byte frekuensinya).
 */
function legacy(mode: number, forces: number[]): TriggerEffect {
  const f = (i: number) => num(forces[i]) & 0xff;
  return { kind: 'raw', mode, params: [f(0), f(1), f(2), f(3), f(4), f(5), 0, 0, f(6), 0] };
}

/** Ubah satu TriggerMode DSX (plus parameternya) jadi efek trigger kita. */
export function triggerEffectFromDsx(mode: number, p: unknown[]): TriggerEffect | null {
  const n = (i: number, fallback = 0) => num(p[i], fallback);
  switch (TRIGGER_MODES[mode]) {
    case 'Normal':
      return { kind: 'off' };
    case 'GameCube':
      return legacy(0x02, [144, 160, 255]);
    case 'VerySoft':
      return legacy(0x02, [128, 160, 255]);
    case 'Soft':
      return legacy(0x01, [69, 160, 255]);
    case 'Medium':
      // Pendekatan: di antara Soft dan Hard.
      return legacy(0x01, [48, 160, 255]);
    case 'Hard':
      return legacy(0x01, [32, 160, 255]);
    case 'VeryHard':
      return legacy(0x01, [16, 160, 255]);
    case 'Hardest':
      return legacy(0x02, [0, 255, 255, 255, 255, 255, 255]);
    case 'Rigid':
      return legacy(0x01, [0, 255]);
    case 'Choppy':
      return legacy(0x21, [0x02, 0x27, 0x21, 0x27, 0x26, 0x02]);
    case 'VibrateTrigger':
      return n(0, 10) > 0
        ? normalizeEffect({ kind: 'vibration', position: 0, amplitude: 8, frequency: n(0, 10) })
        : { kind: 'off' };
    case 'VibrateTriggerPulse':
      // Pendekatan: aslinya getar yang dinyala-matiin DSX, di sini getar yang lebih pelan.
      return n(0, 10) > 0
        ? normalizeEffect({ kind: 'vibration', position: 0, amplitude: 4, frequency: n(0, 10) })
        : { kind: 'off' };
    case 'CustomTriggerValue': {
      const custom = enumIndex(p[0], CUSTOM_MODES);
      const byte = CUSTOM_MODE_BYTES[custom];
      if (byte === undefined) return null;
      return legacy(byte, p.slice(1, 8).map((v) => num(v)));
    }
    case 'Resistance':
      return n(1) > 0
        ? normalizeEffect({ kind: 'feedback', position: n(0), strength: n(1) })
        : { kind: 'off' };
    case 'Bow':
      return n(2) > 0 && n(3) > 0
        ? normalizeEffect({ kind: 'bow', start: n(0), end: n(1), strength: n(2), snapForce: n(3) })
        : { kind: 'off' };
    case 'Galloping':
      return n(4) > 0
        ? normalizeEffect({
            kind: 'galloping',
            start: n(0),
            end: n(1),
            firstFoot: n(2),
            secondFoot: n(3),
            frequency: n(4),
          })
        : { kind: 'off' };
    case 'SemiAutomaticGun':
      return n(2) > 0
        ? normalizeEffect({ kind: 'weapon', start: n(0), end: n(1), strength: n(2) })
        : { kind: 'off' };
    case 'AutomaticGun':
      return n(1) > 0 && n(2) > 0
        ? normalizeEffect({ kind: 'vibration', position: n(0), amplitude: n(1), frequency: n(2) })
        : { kind: 'off' };
    case 'Machine':
      return n(4) > 0
        ? normalizeEffect({
            kind: 'machine',
            start: n(0),
            end: n(1),
            amplitudeA: n(2),
            amplitudeB: n(3),
            frequency: n(4),
            period: n(5),
          })
        : { kind: 'off' };
    default:
      return null;
  }
}

export interface DsxResult {
  /** Setelan controller setelah semua instruksi dijalanin. */
  state: OutputState;
  /** true kalau mod masih menimpa setelan profil, false kalau udah minta balik ke profil. */
  override: boolean;
  /** Jumlah instruksi yang kepakai. */
  applied: number;
  /** Jumlah instruksi yang nggak dikenal atau salah bentuk. */
  skipped: number;
}

/**
 * Jalanin satu paket DSX.
 * @param packet   hasil JSON.parse dari isi paket UDP
 * @param current  setelan yang lagi aktif sekarang
 * @param base     setelan profil pengguna (tujuan "ResetToUserSettings")
 * @param overridden apakah sebelum paket ini mod udah menimpa profil
 */
export function applyDsxPacket(
  packet: unknown,
  current: OutputState,
  base: OutputState,
  overridden: boolean,
): DsxResult {
  const result: DsxResult = { state: { ...current }, override: overridden, applied: 0, skipped: 0 };
  const instructions = (packet as { instructions?: unknown } | null)?.instructions;
  if (!Array.isArray(instructions)) return result;

  for (const raw of instructions) {
    const instruction = (raw ?? {}) as { type?: unknown; parameters?: unknown };
    const params = Array.isArray(instruction.parameters) ? instruction.parameters : [];
    // params[0] itu nomor controller. Kita cuma megang satu, jadi dilewatin.
    let ok = true;

    switch (INSTRUCTION_TYPES[enumIndex(instruction.type, INSTRUCTION_TYPES)]) {
      case 'TriggerUpdate': {
        const side = TRIGGERS[enumIndex(params[1], TRIGGERS)];
        const effect = triggerEffectFromDsx(enumIndex(params[2], TRIGGER_MODES), params.slice(3));
        if (!effect || (side !== 'Left' && side !== 'Right')) ok = false;
        else if (side === 'Left') result.state.left = effect;
        else result.state.right = effect;
        break;
      }
      case 'RGBUpdate':
        result.state.lightbar = {
          r: num(params[1]) & 0xff,
          g: num(params[2]) & 0xff,
          b: num(params[3]) & 0xff,
        };
        break;
      case 'PlayerLED': {
        let mask = 0;
        for (let i = 0; i < 5; i++) if (truthy(params[1 + i])) mask |= 1 << i;
        result.state.playerLeds = mask;
        break;
      }
      case 'PlayerLEDNewRevision': {
        // 0-4 = pemain 1-5, 5 = semua mati.
        const index = num(params[1], -1);
        const pattern = index === 5 ? 0 : PLAYER_LED_PATTERNS[index + 1];
        if (pattern === undefined || index < 0) ok = false;
        else result.state.playerLeds = pattern;
        break;
      }
      case 'MicLED': {
        const mode = MIC_LED_MODES[enumIndex(params[1], ['On', 'Pulse', 'Off'])];
        if (!mode) ok = false;
        else result.state.micLed = mode;
        break;
      }
      case 'TriggerThreshold':
        // Cuma kepakai buat emulasi controller Xbox, yang belum ada. Diterima tapi dicuekin.
        break;
      case 'ResetToUserSettings':
        result.state = { ...base };
        result.override = false;
        result.applied++;
        continue;
      default:
        ok = false;
    }

    if (ok) {
      result.applied++;
      result.override = true;
    } else {
      result.skipped++;
    }
  }

  return result;
}
