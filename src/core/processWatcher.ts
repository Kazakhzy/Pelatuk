// Ngintip daftar proses Windows buat tahu game mana yang lagi jalan,
// supaya profilnya bisa kepilih sendiri.
import { execFile } from 'node:child_process';

const POLL_INTERVAL_MS = 4000;

/** Ambil nama-nama .exe (huruf kecil) dari keluaran `tasklist /fo csv /nh`. */
export function parseTasklistCsv(output: string): Set<string> {
  const names = new Set<string>();
  for (const line of output.split(/\r?\n/)) {
    const match = /^"([^"]+)"/.exec(line);
    if (match) names.add(match[1]!.toLowerCase());
  }
  return names;
}

function listProcesses(): Promise<Set<string>> {
  return new Promise((resolve) => {
    execFile(
      'tasklist',
      ['/fo', 'csv', '/nh'],
      { windowsHide: true, timeout: 3000, maxBuffer: 8 * 1024 * 1024 },
      (err, stdout) => {
        if (!err) return resolve(parseTasklistCsv(stdout));
        // Beberapa akun Windows tidak bisa memakai tasklist.
        execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
          'Get-Process | Select-Object -ExpandProperty ProcessName'],
          { windowsHide: true, timeout: 3000 }, (error, names) => {
            if (error) return resolve(new Set());
            resolve(new Set(names.split(/\r?\n/).filter(Boolean).map(name => name.toLowerCase() + '.exe')));
          });
      },
    );
  });
}

export class ProcessWatcher {
  private timer: NodeJS.Timeout | null = null;
  private busy = false;
  private readonly wanted: () => string[];
  private readonly onRunning: (running: Set<string>) => void;

  /**
   * @param wanted    nama-nama .exe yang lagi dipantau (dari profil)
   * @param onRunning dipanggil tiap putaran dengan nama yang lagi jalan (huruf kecil)
   */
  constructor(wanted: () => string[], onRunning: (running: Set<string>) => void) {
    this.wanted = wanted;
    this.onRunning = onRunning;
  }

  start(): void {
    if (process.platform !== 'win32' || this.timer) return;
    this.timer = setInterval(() => void this.poll(), POLL_INTERVAL_MS);
    void this.poll();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private async poll(): Promise<void> {
    if (this.busy) return;
    const wanted = this.wanted().map((name) => name.toLowerCase());
    if (wanted.length === 0) {
      // Nggak ada profil yang nyebut game, jadi nggak usah repot manggil tasklist.
      this.onRunning(new Set());
      return;
    }
    this.busy = true;
    try {
      const all = await listProcesses();
      this.onRunning(new Set(wanted.filter((name) => all.has(name))));
    } finally {
      this.busy = false;
    }
  }
}
