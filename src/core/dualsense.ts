// Nyari DualSense, nyambung, ngirim setelan, dan baca statusnya.
// Versi ini megang satu controller aja (yang pertama ketemu).
import { EventEmitter } from 'node:events';
import HID from 'node-hid';
import type { Bus, ControllerInfo, OutputState } from '../shared/types.ts';
import { parseInputReport } from './inputReport.ts';
import { buildOutputReport, type ReportParts } from './outputReport.ts';

const SONY_VENDOR_ID = 0x054c;
const MODELS: Record<number, string> = {
  0x0ce6: 'DualSense',
  0x0df2: 'DualSense Edge',
};

const SCAN_INTERVAL_MS = 1500;
/** Minta laporan kalibrasi bikin controller Bluetooth pindah dari mode sederhana ke mode lengkap. */
const CALIBRATION_FEATURE_REPORT = 0x05;
const CALIBRATION_FEATURE_SIZE = 41;

type HidDevice = Awaited<ReturnType<typeof HID.HIDAsync.open>>;

const OFF_STATE: OutputState = {
  left: { kind: 'off' },
  right: { kind: 'off' },
  lightbar: { r: 0, g: 0, b: 64 },
  playerLeds: 0,
  micLed: 'off',
};

function emptyInfo(error: string | null = null): ControllerInfo {
  return {
    connected: false,
    model: null,
    bus: null,
    battery: null,
    charging: false,
    l2: 0,
    r2: 0,
    error,
  };
}

/** Di Windows, perangkat HID Bluetooth punya UUID layanan HID di path-nya. */
function busFromPath(path: string): Bus {
  const p = path.toLowerCase();
  return p.includes('00001124-0000-1000-8000-00805f9b34fb') || p.includes('bthenum')
    ? 'bluetooth'
    : 'usb';
}

function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Event:
 *  - 'info'  (ControllerInfo) tiap ada perubahan status (nyambung, putus, baterai, posisi trigger)
 */
export class DualSenseManager extends EventEmitter {
  private device: HidDevice | null = null;
  private bus: Bus = 'usb';
  private info: ControllerInfo = emptyInfo();
  private output: OutputState = OFF_STATE;
  private rumble = { left: 0, right: 0 };
  private pending = { triggers: false, leds: false, rumble: false };
  private flushing = false;
  private scanning = false;
  private scanTimer: NodeJS.Timeout | null = null;
  private stopped = false;

  getInfo(): ControllerInfo {
    return this.info;
  }

  /** Mulai nyari controller, dan terus nyari lagi tiap kali putus. */
  start(): void {
    this.stopped = false;
    void this.scan();
    this.scanTimer = setInterval(() => void this.scan(), SCAN_INTERVAL_MS);
  }

  /** Setelan yang dipengenin. Langsung dikirim kalau controller nyambung, atau nanti pas nyambung. */
  setOutput(state: OutputState): void {
    this.output = state;
    this.pending.triggers = true;
    this.pending.leds = true;
    void this.flush();
  }

  /** Nyalain motor getar (0-255). Kirim 0,0 buat berhenti. */
  setRumble(left: number, right: number): void {
    this.rumble = { left, right };
    this.pending.rumble = true;
    void this.flush();
  }

  /** Lepasin trigger dan tutup koneksi. Dipanggil sebelum app keluar. */
  async shutdown(): Promise<void> {
    this.stopped = true;
    if (this.scanTimer) clearInterval(this.scanTimer);
    this.scanTimer = null;
    const device = this.device;
    if (!device) return;
    try {
      // Tanpa ini, tahanan trigger bakal nempel terus sampai controller dimatiin.
      const off = { ...this.output, left: { kind: 'off' }, right: { kind: 'off' } } as OutputState;
      await this.write(device, off, { triggers: true, rumble: { left: 0, right: 0 } });
    } catch {
      // Controller udah keburu putus, ya udah.
    }
    await this.drop(null);
  }

  private async scan(): Promise<void> {
    if (this.device || this.scanning || this.stopped) return;
    this.scanning = true;
    try {
      const found = (await HID.devicesAsync()).filter(
        (d) => d.vendorId === SONY_VENDOR_ID && d.productId in MODELS && d.path,
      );
      // Kalau ada beberapa koleksi HID, ambil yang gamepad (usage page 1, usage 5).
      const target = found.find((d) => d.usagePage === 1 && d.usage === 5) ?? found[0];
      if (target?.path) await this.connect(target.path, MODELS[target.productId]!);
    } catch (err) {
      this.setInfo(emptyInfo(message(err)));
    } finally {
      this.scanning = false;
    }
  }

  private async connect(path: string, model: string): Promise<void> {
    const device = await HID.HIDAsync.open(path);
    if (this.stopped) {
      await device.close().catch(() => {});
      return;
    }
    this.device = device;
    this.bus = busFromPath(path);

    device.on('data', (data: Buffer) => this.onData(data));
    device.on('error', (err: unknown) => void this.drop(message(err)));

    this.setInfo({ ...emptyInfo(), connected: true, model, bus: this.bus });

    try {
      if (this.bus === 'bluetooth') {
        await device.getFeatureReport(CALIBRATION_FEATURE_REPORT, CALIBRATION_FEATURE_SIZE);
      }
      await this.write(device, this.output, { lightbarSetup: true });
      this.pending.triggers = true;
      this.pending.leds = true;
      await this.flush();
    } catch (err) {
      await this.drop(message(err));
    }
  }

  private onData(data: Buffer): void {
    const reading = parseInputReport(this.bus, data);
    if (!reading) return;
    // Tombol dan stik bisa berubah meski baterai dan trigger tetap sama.
    this.emit('inputReport', this.bus, data);
    const prev = this.info;
    if (
      prev.l2 === reading.l2 &&
      prev.r2 === reading.r2 &&
      prev.battery === reading.battery &&
      prev.charging === reading.charging
    ) {
      return;
    }
    this.setInfo({ ...prev, ...reading });
  }

  private async write(device: HidDevice, state: OutputState, parts: ReportParts): Promise<void> {
    try {
      await device.write(Buffer.from(buildOutputReport(this.bus, state, parts)));
    } catch (error) {
      this.emit('hidWrite', false);
      throw error;
    }
    this.emit('hidWrite', true);
  }

  /** Kirim semua perubahan yang ngantri. Perubahan yang numpuk digabung jadi satu laporan. */
  private async flush(): Promise<void> {
    if (this.flushing) return;
    this.flushing = true;
    try {
      while (this.device && (this.pending.triggers || this.pending.leds || this.pending.rumble)) {
        const parts: ReportParts = {
          triggers: this.pending.triggers,
          leds: this.pending.leds,
          rumble: this.pending.rumble ? this.rumble : null,
        };
        this.pending = { triggers: false, leds: false, rumble: false };
        await this.write(this.device, this.output, parts);
      }
    } catch (err) {
      await this.drop(message(err));
    } finally {
      this.flushing = false;
    }
  }

  /** Lepasin perangkat (putus atau error). Pemindaian berkala bakal nyambungin lagi. */
  private async drop(error: string | null): Promise<void> {
    const device = this.device;
    this.device = null;
    if (device) {
      device.removeAllListeners();
      // Error susulan dari perangkat yang lagi ditutup nggak boleh bikin app jatuh.
      device.on('error', () => {});
      await device.close().catch(() => {});
    }
    this.setInfo(emptyInfo(error));
  }

  private setInfo(info: ControllerInfo): void {
    this.info = info;
    this.emit('info', info);
  }
}
