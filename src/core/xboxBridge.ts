import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { ds4Neutral, ds4Report } from './ds4Report.ts';
import { xboxReport } from './xboxReport.ts';
import type { Rgb, XboxStatus } from '../shared/types.ts';

type Mode = 'xbox' | 'ds4';

export class XboxBridge {
  mode: Mode = 'xbox';
  private get neutral() {
    return this.mode === 'ds4' ? JSON.stringify(ds4Neutral) : '[0,0,0,0,0,0,0]';
  }
  status: XboxStatus = 'off';
  private write?: (value: string) => void;
  private finish?: (failed: boolean) => void;
  private closed = Promise.resolve();
  private changed: (status: XboxStatus) => void;
  private rumble: (left: number, right: number, color?: Rgb) => void;

  constructor(changed: (status: XboxStatus) => void, rumble: (left: number, right: number, color?: Rgb) => void) {
    this.changed = changed;
    this.rumble = rumble;
  }

  private update(status: XboxStatus) {
    this.status = status;
    this.changed(status);
  }

  input(bus: string, data: Buffer) {
    if (!this.write) return;
    const report = this.mode === 'ds4' ? ds4Report(bus, data) : xboxReport(bus, data);
    if (report) this.write(JSON.stringify(report));
  }

  disconnect() {
    this.write?.(this.neutral);
  }

  stop() {
    this.finish?.(false);
    return this.closed;
  }

  start(root: string, mode: Mode = 'xbox', packaged?: string) {
    if (this.finish) return;
    this.mode = mode;
    const neutral = this.neutral;
    const python = join(root, 'dist', 'xbox-env', 'Scripts', 'python.exe');
    const script = join(root, 'scripts', 'xbox.py');
    const frozen = packaged && existsSync(packaged);
    if (!frozen && (!existsSync(python) || !existsSync(script))) {
      this.update('missing');
      return;
    }
    const args = frozen ? [] : ['-u', script];
    if (mode === 'ds4') args.push('--ds4');
    const child = spawn(frozen ? packaged : python, args, {
      windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'],
    });
    let blocked = false, pending = neutral, last = '', sent = 0;
    let stopping = false, failed = false;
    const send = (line: string) => {
      pending = line;
      if (blocked || stopping || this.status !== 'active') return;
      const now = performance.now();
      if (last === line && now - sent < 150) return;
      last = line;
      sent = now;
      blocked = !child.stdin.write(line + '\n');
    };
    this.write = send;
    child.stdin.on('drain', () => { blocked = false; send(pending); });
    const timeout = setTimeout(() => finish(true), 15000);
    let kill: NodeJS.Timeout | undefined;
    const finish = (error: boolean) => {
      if (stopping) return;
      stopping = true;
      failed = error;
      clearTimeout(timeout);
      this.write = undefined;
      this.update('stopping');
      this.rumble(0, 0);
      child.stdin.end();
      kill = setTimeout(() => child.kill(), 1000);
    };
    this.finish = finish;
    child.once('error', () => finish(true));
    child.stdin.on('error', () => finish(true));
    this.closed = new Promise<void>(resolve => {
      child.once('close', code => {
        finish(true);
        clearTimeout(kill);
        this.finish = undefined;
        resolve();
        this.update(failed || code !== 0 ? 'error' : 'off');
      });
    });
    this.update('starting');
    createInterface({ input: child.stdout }).on('line', line => {
      if (stopping) return;
      if (line === 'ready' && this.status === 'starting') {
        clearTimeout(timeout);
        this.update('active');
        send(pending);
      } else {
        const feedback = parseFeedback(line);
        if (feedback) this.rumble(feedback.left, feedback.right, feedback.color);
      }
    });
  }
}

export function parseFeedback(line: string) {
  if (!/^rumble \d{1,3} \d{1,3}(?: \d{1,3} \d{1,3} \d{1,3})?$/.test(line)) return null;
  const values = line.split(' ').slice(1).map(Number);
  if (values.some(v => v > 255)) return null;
  const [left, right, r, g, b] = values;
  return { left, right, color: values.length === 5 ? { r, g, b } : undefined };
}
