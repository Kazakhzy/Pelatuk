// Tipe yang dipakai bareng oleh proses utama, preload, dan tampilan.

/** Satu efek adaptive trigger. Posisi/zona dihitung 0 (trigger lepas) sampai 9 (mentok). */
export type TriggerEffect =
  | { kind: 'off' }
  | { kind: 'feedback'; position: number; strength: number }
  | { kind: 'weapon'; start: number; end: number; strength: number }
  | { kind: 'vibration'; position: number; amplitude: number; frequency: number }
  | { kind: 'bow'; start: number; end: number; strength: number; snapForce: number }
  | {
      kind: 'galloping';
      start: number;
      end: number;
      firstFoot: number;
      secondFoot: number;
      frequency: number;
    }
  | {
      kind: 'machine';
      start: number;
      end: number;
      amplitudeA: number;
      amplitudeB: number;
      frequency: number;
      period: number;
    }
  /** Byte mentah: 1 byte mode + sampai 10 byte parameter. Dipakai buat mode lama ala DSX. */
  | { kind: 'raw'; mode: number; params: number[] };

export type TriggerKind = TriggerEffect['kind'];

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export type MicLed = 'off' | 'on' | 'pulse';

/** Semua yang bisa kita kirim ke controller. */
export interface OutputState {
  left: TriggerEffect;
  right: TriggerEffect;
  lightbar: Rgb;
  /** Bitmask 5 lampu pemain, bit 0 = paling kiri. */
  playerLeds: number;
  micLed: MicLed;
}

export interface Profile extends OutputState {
  id: string;
  name: string;
  /** Nama file .exe game buat ganti profil otomatis. Kosong = manual aja. */
  exe: string;
}

export type Bus = 'usb' | 'bluetooth';

export interface ControllerInfo {
  connected: boolean;
  model: string | null;
  bus: Bus | null;
  /** Persen, null kalau belum kebaca. */
  battery: number | null;
  charging: boolean;
  /** Seberapa dalam trigger ditekan, 0-255. */
  l2: number;
  r2: number;
  error: string | null;
}

export interface ModStatus {
  /** true kalau ada mod yang lagi menimpa setelan profil. */
  active: boolean;
  packets: number;
  lastPacketAt: number | null;
}

export interface UdpStatus {
  port: number;
  listening: boolean;
  error: string | null;
}

export type XboxStatus = 'off' | 'starting' | 'active' | 'stopping' | 'error' | 'missing';

export type Rdr2Mode = 'ps4' | 'game' | 'pressure' | 'profile';

export interface Snapshot {
  rdr2: { mode: Rdr2Mode; left: number; right: number; bursts: number; color: Rgb | null; running: boolean; active: boolean; pulses: number; changes: number };
  xbox: XboxStatus;
  virtualMode: 'ds4' | 'xbox';
  version: string;
  controller: ControllerInfo;
  profiles: Profile[];
  selectedProfileId: string;
  /** Nama .exe yang bikin profil sekarang kepilih otomatis, kalau ada. */
  autoExe: string | null;
  mod: ModStatus;
  udp: UdpStatus;
  diagnostics: ReturnType<import('../core/diagnostics.ts').Diagnostics['read']>;
  triggers: { left: TriggerKind; right: TriggerKind };
}

/** API yang dibuka preload ke tampilan lewat `window.pelatuk`. */
export interface PelatukApi {
  getSnapshot(): Promise<Snapshot>;
  onSnapshot(listener: (snapshot: Snapshot) => void): void;
  saveProfile(profile: Profile): Promise<void>;
  createProfile(): Promise<void>;
  deleteProfile(id: string): Promise<void>;
  selectProfile(id: string): Promise<void>;
  clearMod(): Promise<void>;
  setRdr2(mode: Rdr2Mode): Promise<void>;
  setXbox(enabled: boolean, mode: Snapshot['virtualMode']): Promise<void>;
  testRumble(left: number, right: number): Promise<void>;
}
