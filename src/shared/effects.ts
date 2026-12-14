// Definisi tiap efek trigger: label, batas nilai, dan cara merapikan nilainya.
// Satu sumber kebenaran buat tampilan (slider) dan buat encoder HID.
import type { MicLed, OutputState, Profile, Rgb, TriggerEffect, TriggerKind } from './types.ts';

export interface ParamDef {
  key: string;
  label: string;
  min: number;
  max: number;
}

export interface EffectDef {
  label: string;
  hint: string;
  params: ParamDef[];
}

export const EFFECT_DEFS: Record<TriggerKind, EffectDef> = {
  off: {
    label: 'Mati',
    hint: 'Trigger biasa, tanpa tahanan.',
    params: [],
  },
  feedback: {
    label: 'Tahanan',
    hint: 'Trigger terasa berat mulai dari titik tertentu. Cocok buat gas dan rem.',
    params: [
      { key: 'position', label: 'Mulai dari posisi', min: 0, max: 9 },
      { key: 'strength', label: 'Kekuatan', min: 1, max: 8 },
    ],
  },
  weapon: {
    label: 'Senjata',
    hint: 'Ada tahanan yang "patah" kalau ditekan lewat, kayak pelatuk pistol.',
    params: [
      { key: 'start', label: 'Tahanan mulai', min: 2, max: 7 },
      { key: 'end', label: 'Titik lepas', min: 3, max: 8 },
      { key: 'strength', label: 'Kekuatan', min: 1, max: 8 },
    ],
  },
  vibration: {
    label: 'Getar',
    hint: 'Trigger bergetar selama ditekan. Cocok buat senapan otomatis.',
    params: [
      { key: 'position', label: 'Mulai dari posisi', min: 0, max: 9 },
      { key: 'amplitude', label: 'Kekuatan getar', min: 1, max: 8 },
      { key: 'frequency', label: 'Frekuensi (Hz)', min: 1, max: 255 },
    ],
  },
  bow: {
    label: 'Busur',
    hint: 'Makin ditarik makin berat, lalu "melenting" pas dilepas.',
    params: [
      { key: 'start', label: 'Tarikan mulai', min: 0, max: 7 },
      { key: 'end', label: 'Tarikan penuh', min: 1, max: 8 },
      { key: 'strength', label: 'Berat tarikan', min: 1, max: 8 },
      { key: 'snapForce', label: 'Kekuatan lenting', min: 1, max: 8 },
    ],
  },
  galloping: {
    label: 'Derap',
    hint: 'Ketukan berirama dua-dua, kayak derap kuda atau roda di jalan bergelombang.',
    params: [
      { key: 'start', label: 'Mulai', min: 0, max: 8 },
      { key: 'end', label: 'Selesai', min: 1, max: 9 },
      { key: 'firstFoot', label: 'Ketukan pertama', min: 0, max: 6 },
      { key: 'secondFoot', label: 'Ketukan kedua', min: 1, max: 7 },
      { key: 'frequency', label: 'Frekuensi (Hz)', min: 1, max: 255 },
    ],
  },
  machine: {
    label: 'Mesin',
    hint: 'Getaran yang gantian antara dua kekuatan, kayak mesin yang lagi nyala.',
    params: [
      { key: 'start', label: 'Mulai', min: 0, max: 8 },
      { key: 'end', label: 'Selesai', min: 1, max: 9 },
      { key: 'amplitudeA', label: 'Kekuatan A', min: 0, max: 7 },
      { key: 'amplitudeB', label: 'Kekuatan B', min: 0, max: 7 },
      { key: 'frequency', label: 'Frekuensi (Hz)', min: 1, max: 255 },
      { key: 'period', label: 'Periode', min: 0, max: 255 },
    ],
  },
  raw: {
    label: 'Khusus (dari mod)',
    hint: 'Nilai mentah kiriman mod. Nggak bisa diatur dari sini.',
    params: [],
  },
};

/** Bulatkan dan jepit ke rentang. Nilai ngaco (NaN, teks) jatuh ke `fallback`. */
function int(value: unknown, lo: number, hi: number, fallback = lo): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(hi, Math.max(lo, n));
}

/** Rapikan efek dari sumber mana pun (file profil, tampilan, mod) jadi efek yang pasti valid. */
export function normalizeEffect(input: unknown): TriggerEffect {
  const e = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  switch (e.kind) {
    case 'feedback':
      return {
        kind: 'feedback',
        position: int(e.position, 0, 9),
        strength: int(e.strength, 1, 8, 8),
      };
    case 'weapon': {
      const start = int(e.start, 2, 7);
      return {
        kind: 'weapon',
        start,
        end: int(e.end, start + 1, 8, 8),
        strength: int(e.strength, 1, 8, 8),
      };
    }
    case 'vibration':
      return {
        kind: 'vibration',
        position: int(e.position, 0, 9),
        amplitude: int(e.amplitude, 1, 8, 8),
        frequency: int(e.frequency, 1, 255, 30),
      };
    case 'bow': {
      const start = int(e.start, 0, 7);
      return {
        kind: 'bow',
        start,
        end: int(e.end, start + 1, 8, 8),
        strength: int(e.strength, 1, 8, 8),
        snapForce: int(e.snapForce, 1, 8, 8),
      };
    }
    case 'galloping': {
      const start = int(e.start, 0, 8);
      const firstFoot = int(e.firstFoot, 0, 6);
      return {
        kind: 'galloping',
        start,
        end: int(e.end, start + 1, 9, 9),
        firstFoot,
        secondFoot: int(e.secondFoot, firstFoot + 1, 7, 7),
        frequency: int(e.frequency, 1, 255, 10),
      };
    }
    case 'machine': {
      const start = int(e.start, 0, 8);
      return {
        kind: 'machine',
        start,
        end: int(e.end, start + 1, 9, 9),
        amplitudeA: int(e.amplitudeA, 0, 7),
        amplitudeB: int(e.amplitudeB, 0, 7),
        frequency: int(e.frequency, 1, 255, 30),
        period: int(e.period, 0, 255),
      };
    }
    case 'raw': {
      const params = Array.isArray(e.params) ? e.params.slice(0, 10) : [];
      return {
        kind: 'raw',
        mode: int(e.mode, 0, 255),
        params: params.map((p) => int(p, 0, 255)),
      };
    }
    default:
      return { kind: 'off' };
  }
}

/** Nilai awal yang enak dirasain pas pengguna baru milih sebuah efek. */
export function defaultEffect(kind: TriggerKind): TriggerEffect {
  switch (kind) {
    case 'feedback':
      return { kind, position: 2, strength: 5 };
    case 'weapon':
      return { kind, start: 3, end: 5, strength: 7 };
    case 'vibration':
      return { kind, position: 2, amplitude: 6, frequency: 30 };
    case 'bow':
      return { kind, start: 1, end: 6, strength: 6, snapForce: 6 };
    case 'galloping':
      return { kind, start: 0, end: 9, firstFoot: 2, secondFoot: 5, frequency: 12 };
    case 'machine':
      return { kind, start: 1, end: 9, amplitudeA: 6, amplitudeB: 2, frequency: 40, period: 4 };
    case 'raw':
      return { kind, mode: 0x05, params: [] };
    default:
      return { kind: 'off' };
  }
}

export function normalizeRgb(input: unknown): Rgb {
  const c = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  return { r: int(c.r, 0, 255), g: int(c.g, 0, 255), b: int(c.b, 0, 255) };
}

export function normalizeOutputState(input: unknown): OutputState {
  const s = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const micLed: MicLed = s.micLed === 'on' || s.micLed === 'pulse' ? s.micLed : 'off';
  return {
    left: normalizeEffect(s.left),
    right: normalizeEffect(s.right),
    lightbar: normalizeRgb(s.lightbar),
    playerLeds: int(s.playerLeds, 0, 0b11111),
    micLed,
  };
}

/** Rapikan profil dari file atau dari tampilan. Balikin null kalau id-nya nggak layak. */
export function normalizeProfile(input: unknown): Profile | null {
  const p = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  if (typeof p.id !== 'string' || !/^[\w-]{1,64}$/.test(p.id)) return null;
  const name = typeof p.name === 'string' ? p.name.trim().slice(0, 60) : '';
  const exe = typeof p.exe === 'string' ? p.exe.trim().slice(0, 120) : '';
  return {
    id: p.id,
    name: name || 'Tanpa nama',
    // Cuma nama file, bukan path, biar nggak ada yang nyelipin karakter aneh.
    exe: exe.replace(/[\\/:*?"<>|]/g, ''),
    ...normalizeOutputState(p),
  };
}

/** Pola lampu pemain yang dipakai PS5 buat pemain 1 sampai 5. */
export const PLAYER_LED_PATTERNS = [0b00000, 0b00100, 0b01010, 0b10101, 0b11011, 0b11111];
