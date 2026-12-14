// Nyimpen dan ngambil profil dari satu file JSON di folder data app.
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PLAYER_LED_PATTERNS, normalizeProfile } from '../shared/effects.ts';
import type { Profile } from '../shared/types.ts';

const SAVE_DELAY_MS = 400;

export function starterProfiles(): Profile[] {
  const lamp = PLAYER_LED_PATTERNS[1]!;
  return [
    {
      id: 'bawaan',
      name: 'Bawaan',
      exe: '',
      left: { kind: 'off' },
      right: { kind: 'off' },
      lightbar: { r: 0, g: 80, b: 255 },
      playerLeds: lamp,
      micLed: 'off',
    },
    {
      id: 'tembak',
      name: 'Tembak-tembakan',
      exe: '',
      left: { kind: 'feedback', position: 3, strength: 4 },
      right: { kind: 'weapon', start: 3, end: 5, strength: 8 },
      lightbar: { r: 255, g: 60, b: 0 },
      playerLeds: lamp,
      micLed: 'off',
    },
    {
      id: 'balap',
      name: 'Balapan',
      exe: '',
      left: { kind: 'feedback', position: 2, strength: 7 },
      right: { kind: 'feedback', position: 1, strength: 3 },
      lightbar: { r: 0, g: 220, b: 90 },
      playerLeds: lamp,
      micLed: 'off',
    },
    {
      id: 'busur',
      name: 'Panahan',
      exe: '',
      left: { kind: 'feedback', position: 4, strength: 3 },
      right: { kind: 'bow', start: 1, end: 6, strength: 6, snapForce: 7 },
      lightbar: { r: 170, g: 60, b: 255 },
      playerLeds: lamp,
      micLed: 'off',
    },
  ];
}

export class ProfileStore {
  profiles: Profile[] = starterProfiles();
  selectedId = 'bawaan';
  private readonly file: string;
  private saveTimer: NodeJS.Timeout | null = null;

  constructor(file: string) {
    this.file = file;
  }

  async load(): Promise<void> {
    let raw: string;
    try {
      raw = await readFile(this.file, 'utf8');
    } catch {
      return; // pertama kali jalan, pakai profil contoh
    }
    try {
      const data = JSON.parse(raw) as { profiles?: unknown; selectedId?: unknown };
      const list = Array.isArray(data.profiles) ? data.profiles : [];
      const seen = new Set<string>();
      const profiles: Profile[] = [];
      for (const item of list) {
        const profile = normalizeProfile(item);
        if (profile && !seen.has(profile.id)) {
          seen.add(profile.id);
          profiles.push(profile);
        }
      }
      if (profiles.length > 0) {
        this.profiles = profiles;
        this.selectedId =
          typeof data.selectedId === 'string' && seen.has(data.selectedId)
            ? data.selectedId
            : profiles[0]!.id;
      }
    } catch {
      // File rusak: simpan salinannya biar nggak ketimpa diam-diam, lalu mulai dari contoh.
      await rename(this.file, `${this.file}.rusak`).catch(() => {});
    }
  }

  get selected(): Profile {
    return this.profiles.find((p) => p.id === this.selectedId) ?? this.profiles[0]!;
  }

  select(id: string): boolean {
    if (id === this.selectedId || !this.profiles.some((p) => p.id === id)) return false;
    this.selectedId = id;
    this.scheduleSave();
    return true;
  }

  /** Timpa profil yang id-nya sama. Balikin false kalau profilnya nggak ada. */
  update(input: unknown): boolean {
    const profile = normalizeProfile(input);
    if (!profile) return false;
    const index = this.profiles.findIndex((p) => p.id === profile.id);
    if (index < 0) return false;
    this.profiles[index] = profile;
    this.scheduleSave();
    return true;
  }

  /** Bikin profil baru sebagai salinan profil yang lagi dipilih, lalu pilih yang baru. */
  create(): Profile {
    const source = this.selected;
    const profile: Profile = {
      ...structuredClone(source),
      id: randomUUID(),
      name: `Profil ${this.profiles.length + 1}`,
      exe: '',
    };
    this.profiles.push(profile);
    this.selectedId = profile.id;
    this.scheduleSave();
    return profile;
  }

  /** Hapus profil. Profil terakhir nggak bisa dihapus. */
  remove(id: string): boolean {
    if (this.profiles.length <= 1) return false;
    const index = this.profiles.findIndex((p) => p.id === id);
    if (index < 0) return false;
    this.profiles.splice(index, 1);
    if (this.selectedId === id) {
      this.selectedId = this.profiles[Math.max(0, index - 1)]!.id;
    }
    this.scheduleSave();
    return true;
  }

  private scheduleSave(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.flush(), SAVE_DELAY_MS);
  }

  /** Tulis ke disk sekarang juga. Lewat file sementara dulu biar nggak setengah jadi kalau app mati. */
  async flush(): Promise<void> {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    const data = JSON.stringify(
      { version: 1, selectedId: this.selectedId, profiles: this.profiles },
      null,
      2,
    );
    try {
      await mkdir(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      await writeFile(tmp, data, 'utf8');
      await rename(tmp, this.file);
    } catch (err) {
      console.error('Gagal nyimpen profil:', err);
    }
  }
}
