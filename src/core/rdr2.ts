import type { OutputState, TriggerEffect, Snapshot } from '../shared/types.ts';

// Pisahkan ambang naik dan turun supaya perubahan kecil tidak membuat motor berkedip.
function stage(value: number, previous: number) {
  if (value >= 155 || (previous === 2 && value >= 135)) return 2;
  if (value >= 36 || (previous > 0 && value >= 22)) return 1;
  return 0;
}

function effect(level: number, pulse: number, extra: number): TriggerEffect {
  if (!level) return { kind: 'off' };
  if (pulse) return { kind: 'vibration', position: 1, amplitude: pulse, frequency: 22 };
  return { kind: 'feedback', position: 1, strength: level * 2 + extra };
}

export class Rdr2Effects {
  private left = 0;
  private right = 0;
  private pulse = 0;
  private pulseRight = false;
  private expires = 0;
  private lastPulse = -Infinity;
  private armed = true;

  reset() {
    this.left = this.right = this.pulse = this.expires = 0;
    this.lastPulse = -Infinity;
    this.armed = true;
  }

  rumble(amount: number, now: number) {
    if (amount < 32) this.armed = true;
    if (!this.armed || amount < 64 || now - this.lastPulse < 200) return;
    this.armed = false;
    if (!this.left && !this.right) return;
    this.pulseRight = this.right > 0;
    this.lastPulse = now;
    this.expires = now + 110;
    this.pulse = amount >= 160 ? 4 : 2;
  }

  update(l2: number, r2: number, now: number) {
    const before = this.key;
    this.left = stage(l2, this.left);
    this.right = stage(r2, this.right);
    if (now >= this.expires || !(this.pulseRight ? this.right : this.left)) this.pulse = 0;
    return before !== this.key;
  }

  get key() { return this.left * 100 + this.right * 10 + this.pulse; }

  output(base: OutputState): OutputState {
    return { ...base, left: effect(this.left, this.pulseRight ? 0 : this.pulse, 0),
      right: effect(this.right, this.pulseRight ? this.pulse : 0, this.left ? 1 : 0) };
  }
}

function motorTrigger(value: number): TriggerEffect {
  if (value === 0) return { kind: 'off' };
  return { kind: 'vibration', position: 1, amplitude: Math.ceil(value / 64), frequency: 22 };
}

// PS4 meneruskan dua motor dan warna DS4. Hanya mode game menyalin motor ke trigger.
export function gameOutput(base: OutputState, state: Snapshot['rdr2'], effects: Rdr2Effects): OutputState {
  if (!state.active || state.mode === 'profile') return base;
  if (state.mode === 'pressure') return effects.output(base);
  const mirror = state.mode === 'game';
  return { ...base, lightbar: state.color ?? base.lightbar,
    left: motorTrigger(mirror ? state.left : 0), right: motorTrigger(mirror ? state.right : 0) };
}
