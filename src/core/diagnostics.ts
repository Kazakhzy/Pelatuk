export class Diagnostics {
  private started = Date.now();
  private writes = 0;
  private failures = 0;
  private applied = 0;
  private skipped = 0;
  private events: { at: number; message: string }[] = [];
  private previous = new Map<string, string>();

  change(key: string, message: string) {
    if (this.previous.get(key) === message) return;
    this.previous.set(key, message);
    this.log(message);
  }

  private log(message: string) {
    this.events.unshift({ at: Date.now(), message });
    if (this.events.length > 40) this.events.pop();
  }

  write(ok: boolean) {
    if (ok) this.writes++;
    else this.failures++;
    this.change('hid', ok ? 'Kirim HID berhasil' : 'Kirim HID gagal');
  }

  packet(result: { applied: number; skipped: number }) {
    this.applied += result.applied;
    this.skipped += result.skipped;
    if (result.skipped) this.change('dsx', 'Ada instruksi yang dilewati');
    else if (result.applied) this.change('dsx', 'Instruksi diterima');
  }

  read() {
    return { started: this.started, writes: this.writes, failures: this.failures,
      applied: this.applied, skipped: this.skipped, events: this.events.slice() };
  }
}
