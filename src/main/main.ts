// Proses utama: nyambungin controller, profil, pendengar mod, dan jendela app.
import { BrowserWindow, app, ipcMain } from 'electron';
import { Diagnostics } from '../core/diagnostics.ts';
import { createEmulation } from './emulation.ts';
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
const emulation = createEmulation(pad, () => { snapshotDirty = true; });
const diagnostics = new Diagnostics();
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
  const output = modState ?? toOutput(store.selected);
  const json = JSON.stringify(output);
  if (json !== lastSentOutput) {
    lastSentOutput = json;
    pad.setOutput(output);
  }
  diagnostics.change('source', modState ? 'Kontrol oleh mod' : 'Kontrol oleh profil');
  diagnostics.change('profile', 'Profil ' + store.selected.name);
  mod.active = modState !== null;
  snapshotDirty = true;
}

function snapshot(): Snapshot {
  const output = modState ?? store.selected;
  const auto = store.selectedId === autoProfileId ? store.selected.exe : null;
  return {
    version: app.getVersion(),
    emulation: emulation.status(),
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
  () => store.profiles.map((p) => p.exe).filter(Boolean),
  (running) => {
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
  ipcMain.handle('emulation:set', (_event, mode: unknown) => {
    if (mode === 'native' || mode === 'xbox' || mode === 'ds4') emulation.select(mode);
  });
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

  ipcMain.handle('rumble:test', (_event, left: unknown, right: unknown) => {
    const clamp = (v: unknown) => Math.min(255, Math.max(0, Math.round(Number(v)) || 0));
    pad.setRumble(clamp(left), clamp(right));
    if (rumbleTimer) clearTimeout(rumbleTimer);
    rumbleTimer = setTimeout(() => pad.setRumble(0, 0), RUMBLE_TEST_MS);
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
      diagnostics.change('connection', info.connected ? 'Terhubung lewat ' + info.bus : 'Controller terputus');
      snapshotDirty = true;
    });

    applyOutput();
    pad.start();
    udp.start();
    watcher.start();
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
    emulation.stop();
    watcher.stop();
    udp.stop();
    // Lepasin trigger dan simpen profil dulu, tapi jangan sampai app nggantung kalau controller macet.
    const cleanup = Promise.allSettled([pad.shutdown(), store?.flush()]);
    const timeout = new Promise((resolve) => setTimeout(resolve, SHUTDOWN_TIMEOUT_MS));
    void Promise.race([cleanup, timeout]).then(() => app.quit());
  });
}
