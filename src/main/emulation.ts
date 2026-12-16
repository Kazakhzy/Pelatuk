import { app } from 'electron';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createInterface } from 'node:readline';
import path from 'node:path';
import type { DualSenseManager } from '../core/dualsense.ts';
import { ds4Neutral, ds4Report } from '../core/ds4Report.ts';
import { xboxReport } from '../core/xboxReport.ts';
import type { EmulationMode, EmulationStatus } from '../shared/types.ts';

export function createEmulation(pad: DualSenseManager, changed: () => void) {
  let state: EmulationStatus = { mode: 'native', phase: 'idle', error: null };
  let child: ChildProcessWithoutNullStreams | null = null;
  let timer: NodeJS.Timeout | undefined;
  let pending = '', last = '', sent = 0, blocked = false;

  function set(next: EmulationStatus) {
    state = next;
    changed();
  }

  function stop(error: string | null = null) {
    clearTimeout(timer);
    const old = child;
    child = null;
    if (old) {
      old.stdin.end();
      const kill = setTimeout(() => old.kill(), 900);
      kill.unref();
      old.once('close', () => clearTimeout(kill));
      if (pad.getInfo().connected) pad.setRumble(0, 0);
    }
    set({ mode: 'native', phase: 'idle', error });
  }

  function send(line: string) {
    if (!child || state.phase !== 'ready') return;
    pending = line;
    if (blocked) return;
    const now = performance.now();
    if (line === last && now - sent < 150) return;
    last = line;
    sent = now;
    blocked = !child.stdin.write(line + '\n');
  }

  pad.on('inputReport', (bus: string, data: Buffer) => {
    if (state.phase !== 'ready') return;
    const report = state.mode === 'ds4' ? ds4Report(bus, data) : xboxReport(bus, data);
    if (report) send(JSON.stringify(report));
  });
  pad.on('info', () => {
    if (!pad.getInfo().connected) {
      send(JSON.stringify(state.mode === 'ds4' ? ds4Neutral : [0,0,0,0,0,0,0]));
    }
  });

  function select(mode: EmulationMode) {
    if (mode === state.mode) return;
    stop();
    if (mode === 'native') return;
    set({ mode, phase: 'starting', error: null });
    const python = path.join(__dirname, 'xbox-env', 'Scripts', 'python.exe');
    const script = path.join(__dirname, '..', 'scripts', 'xbox.py');
    const packaged = app.isPackaged;
    const executable = packaged ? path.join(process.resourcesPath, 'bridge', 'PelatukBridge.exe') : python;
    const args = packaged ? [] : ['-u', script];
    if (mode === 'ds4') args.push('--ds4');
    const failure = packaged
      ? 'Emulasi gagal. Cek ViGEmBus dan pastikan semua isi ZIP sudah diekstrak.'
      : 'Emulasi gagal. Cek ViGEmBus dan jalankan Siapkan-Emulasi.cmd.';
    let proc: ChildProcessWithoutNullStreams;
    try {
      proc = spawn(executable, args,
        { windowsHide: true, stdio: 'pipe' });
    } catch {
      stop(failure);
      return;
    }
    child = proc;
    blocked = false;
    pending = last = '';
    const fail = () => { if (child === proc) stop(failure); };
    timer = setTimeout(fail, 15000);
    proc.once('error', fail);
    proc.once('exit', fail);
    proc.stderr.on('data', chunk => console.error(String(chunk)));
    proc.stdin.on('error', fail);
    proc.stdin.on('drain', () => {
      if (child !== proc) return;
      blocked = false;
      if (pending) send(pending);
    });
    createInterface({ input: proc.stdout }).on('line', line => {
      if (child !== proc) return;
      if (line === 'ready') {
        clearTimeout(timer);
        set({ mode, phase: 'ready', error: null });
      } else if (state.phase === 'ready' && pad.getInfo().connected &&
                 /^rumble \d{1,3} \d{1,3}$/.test(line)) {
        const [, large, small] = line.split(' ').map(Number);
        pad.setRumble(large, small);
      }
    });
  }
  return { select, stop, status: () => state };
}
