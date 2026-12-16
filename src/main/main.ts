// Proses utama: nyambungin controller, profil, pendengar mod, dan jendela app.
import { BrowserWindow, app, ipcMain } from 'electron';
import { packagedBridge } from './emulation.ts';
import { XboxBridge } from '../core/xboxBridge.ts';
import { Rdr2Effects, gameOutput } from '../core/rdr2.ts';
import { Diagnostics } from '../core/diagnostics.ts';
import path from 'node:path';
import { applyDsxPacket } from '../core/dsxProtocol.ts';
import { DualSenseManager } from '../core/dualsense.ts';
import { ProcessWatcher } from '../core/processWatcher.ts';
import { ProfileStore } from '../core/profiles.ts';
import { DEFAULT_DSX_PORT, ModUdpServer } from '../core/udpServer.ts';
import type { ModStatus, OutputState, Profile, Snapshot } from '../shared/types.ts';

const SNAPSHOT_INTERVAL_MS = 50;
const RUMBLE_TEST_MS = 700;
const SHUTDOWN_TIMEOUT_MS = 1500;

let win: BrowserWindow | null = null;
let store: ProfileStore;
const pad = new DualSenseManager();

/** Setelan kiriman mod yang lagi menimpa profil. null = profil yang berlaku. */
let modState: OutputState | null = null;
const mod: ModStatus = { active: false, packets: 0, lastPacketAt: null };

/** Profil yang lagi kepilih otomatis gara-gara game-nya jalan. */
let autoProfileId: string | null = null;
let selectedBeforeAuto: string | null = null;

let snapshotDirty = false;
const diagnostics = new Diagnostics();
const effects = new Rdr2Effects();
const rdr2: Snapshot['rdr2'] = { mode: 'ps4', left: 0, right: 0, bursts: 0, color: null, running: false, active: false, pulses: 0, changes: 0 };
function effectiveOutput() {
  const base = toOutput(store.selected);
  return modState ?? gameOutput(base, rdr2, effects);
}

function updateEffects() {
  const info = pad.getInfo();
  const active = rdr2.mode !== 'profile' && rdr2.running && !modState && info.connected && xbox.status === 'active';
  const changed = active !== rdr2.active;
  rdr2.active = active;
  if (!active) {
    if (changed) effects.reset();
    return changed;
  }
  if (rdr2.mode !== 'pressure') return changed;
  const moved = effects.update(info.l2, info.r2, performance.now());
  if (moved) rdr2.changes++;
  return changed || moved;
}

const xbox = new XboxBridge(status => {
  if (status !== 'active') rdr2.color = null;
  if (updateEffects()) applyOutput();
  diagnostics.change('xbox', (xbox.mode === 'ds4' ? 'DualShock 4' : 'Xbox 360') + ' · ' + status);
  snapshotDirty = true;
}, (left, right, color) => {
  if (!pad.getInfo().connected) return;
  const motorsChanged = left !== rdr2.left || right !== rdr2.right;
  const rgbChanged = color && (color.r !== rdr2.color?.r || color.g !== rdr2.color?.g || color.b !== rdr2.color?.b);
  if (rdr2.running && (left || right) && !rdr2.left && !rdr2.right) rdr2.bursts++;
  rdr2.left = left;
  rdr2.right = right;
  if (color) rdr2.color = color;
  if (motorsChanged && !rumbleTimer) pad.setRumble(left, right);
  if (rdr2.active && rdr2.mode === 'pressure') {
    const before = effects.key;
    effects.rumble(Math.max(left, right), performance.now());
    if (effects.key !== before) {
      rdr2.pulses++;
      applyOutput();
    }
  }
  if (rdr2.active && (rgbChanged || (rdr2.mode === 'game' && motorsChanged))) applyOutput();
  if (motorsChanged || rgbChanged) snapshotDirty = true;
});
pad.on('inputReport', (bus: string, data: Buffer) => xbox.input(bus, data));
pad.on('hidWrite', (ok: boolean) => {
  diagnostics.write(ok);
  snapshotDirty = true;
});
let lastSentOutput = '';
let rumbleTimer: NodeJS.Timeout | null = null;

function toOutput(profile: Profile): OutputState {
  const { left, right, lightbar, playerLeds, micLed } = profile;
  return { left, right, lightbar, playerLeds, micLed };
}

/** Kirim setelan yang berlaku sekarang ke controller (kalau memang berubah). */
function applyOutput(): void {
  updateEffects();
  const output = effectiveOutput();
  const json = JSON.stringify(output);
  if (json !== lastSentOutput) {
    lastSentOutput = json;
    pad.setOutput(output);
  }
  diagnostics.change('source', modState ? 'Kontrol oleh mod' : rdr2.active ? 'RDR2 · ' + rdr2.mode : 'Kontrol oleh profil');
  diagnostics.change('profile', 'Profil ' + store.selected.name);
  mod.active = modState !== null;
  snapshotDirty = true;
}

function snapshot(): Snapshot {
  const output = effectiveOutput();
  const auto = store.selectedId === autoProfileId ? store.selected.exe : null;
  return {
    rdr2: { ...rdr2 },
    xbox: xbox.status, virtualMode: xbox.mode,
    version: app.getVersion(),
    controller: pad.getInfo(),
    profiles: store.profiles,
    selectedProfileId: store.selectedId,
    autoExe: auto || null,
    mod: { ...mod },
    udp: udp.getStatus(),
    diagnostics: diagnostics.read(),
    triggers: { left: output.left.kind, right: output.right.kind },
  };
}

const udp = new ModUdpServer(
  DEFAULT_DSX_PORT,
  (packet) => {
    const base = toOutput(store.selected);
    const result = applyDsxPacket(packet, modState ?? base, base, modState !== null);
    diagnostics.packet(result);
    mod.packets++;
    mod.lastPacketAt = Date.now();
    modState = result.override ? result.state : null;
    applyOutput();
    const info = pad.getInfo();
    return { isControllerConnected: info.connected, batteryLevel: info.battery ?? 0 };
  },
  () => {
    snapshotDirty = true;
  },
);

const watcher = new ProcessWatcher(
  () => ['rdr2.exe', ...store.profiles.map((p) => p.exe).filter(Boolean)],
  (running) => {
    if (rdr2.running !== running.has('rdr2.exe')) {
      rdr2.bursts = 0;
      if (rdr2.running) {
        rdr2.color = null;
        rdr2.left = rdr2.right = 0;
        pad.setRumble(0, 0);
      }
      rdr2.running = running.has('rdr2.exe');
      applyOutput();
    }
    const match = store.profiles.find((p) => p.exe && running.has(p.exe.toLowerCase()));
    const matchId = match?.id ?? null;
    if (matchId === autoProfileId) return;

    if (matchId) {
      if (!autoProfileId) selectedBeforeAuto = store.selectedId;
      store.select(matchId);
    } else {
      // Game-nya udah ditutup. Balik ke profil sebelumnya, kecuali pengguna udah ganti sendiri.
      if (store.selectedId === autoProfileId && selectedBeforeAuto) {
        store.select(selectedBeforeAuto);
      }
      selectedBeforeAuto = null;
    }
    diagnostics.change('game', match ? 'Game terdeteksi ' + match.exe : 'Game ditutup');
    autoProfileId = matchId;
    applyOutput();
  },
);

function registerIpc(): void {
  ipcMain.handle('snapshot:get', () => snapshot());

  ipcMain.handle('profile:save', (_event, profile: unknown) => {
    if (store.update(profile)) applyOutput();
  });

  ipcMain.handle('profile:create', () => {
    store.create();
    applyOutput();
  });

  ipcMain.handle('profile:delete', (_event, id: unknown) => {
    if (typeof id === 'string' && store.remove(id)) applyOutput();
  });

  ipcMain.handle('profile:select', (_event, id: unknown) => {
    if (typeof id === 'string' && store.select(id)) applyOutput();
  });

  ipcMain.handle('mod:clear', () => {
    modState = null;
    applyOutput();
  });

  ipcMain.handle('rdr2:set', (_event, mode: unknown) => {
    if (mode !== 'ps4' && mode !== 'game' && mode !== 'pressure' && mode !== 'profile') return;
    effects.reset();
    rdr2.mode = mode;
    applyOutput();
  });

  ipcMain.handle('xbox:set', (_event, enabled: unknown, mode: unknown) => {
    if (enabled === true && (mode === 'ds4' || mode === 'xbox')) {
      xbox.start(path.join(__dirname, '..'), mode, packagedBridge());
    }
    if (enabled === false) return xbox.stop();
  });

  ipcMain.handle('rumble:test', (_event, left: unknown, right: unknown) => {
    const clamp = (v: unknown) => Math.min(255, Math.max(0, Math.round(Number(v)) || 0));
    pad.setRumble(clamp(left), clamp(right));
    if (rumbleTimer) clearTimeout(rumbleTimer);
    rumbleTimer = setTimeout(() => {
      rumbleTimer = null;
      pad.setRumble(rdr2.left, rdr2.right);
    }, RUMBLE_TEST_MS);
  });
}

function createWindow(): void {
  win = new BrowserWindow({
    width: 1120,
    height: 760,
    minWidth: 880,
    minHeight: 600,
    backgroundColor: '#12141a',
    autoHideMenuBar: true,
    title: 'Pelatuk',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });

  // Jendela ini cuma buat tampilan app sendiri, bukan buat buka halaman lain.
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  void win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.on('closed', () => {
    win = null;
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });

  void app.whenReady().then(async () => {
    store = new ProfileStore(path.join(app.getPath('userData'), 'profiles.json'));
    await store.load();

    registerIpc();
    pad.on('info', () => {
      const info = pad.getInfo();
      if (!info.connected) {
        rdr2.left = rdr2.right = 0;
        rdr2.color = null;
        xbox.disconnect();
      }
      if (updateEffects()) applyOutput();
      diagnostics.change('connection', info.connected ? 'Terhubung lewat ' + info.bus : 'Controller terputus');
      snapshotDirty = true;
    });

    applyOutput();
    pad.start();
    udp.start();
    watcher.start();
    // Akhiri pulsa juga saat nilai trigger tidak berubah.
    const clock = setInterval(() => {
      if (rdr2.active && updateEffects()) applyOutput();
    }, 20);
    app.once('before-quit', () => clearInterval(clock));
    createWindow();

    setInterval(() => {
      if (!snapshotDirty || !win || win.isDestroyed()) return;
      snapshotDirty = false;
      win.webContents.send('snapshot', snapshot());
    }, SNAPSHOT_INTERVAL_MS);
  });

  app.on('window-all-closed', () => app.quit());

  let quitting = false;
  app.on('before-quit', (event) => {
    if (quitting) return;
    quitting = true;
    event.preventDefault();
    watcher.stop();
    udp.stop();
    // Lepasin trigger dan simpen profil dulu, tapi jangan sampai app nggantung kalau controller macet.
    const cleanup = Promise.allSettled([xbox.stop(), pad.shutdown(), store?.flush()]);
    const timeout = new Promise((resolve) => setTimeout(resolve, SHUTDOWN_TIMEOUT_MS));
    void Promise.race([cleanup, timeout]).then(() => app.quit());
  });
}
