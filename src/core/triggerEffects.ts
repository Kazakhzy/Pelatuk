// Ubah efek trigger jadi 11 byte yang dimengerti DualSense (1 byte mode + 10 parameter).
// Susunan byte-nya ngikutin dokumentasi komunitas "DualSense Trigger Effect Generators"
// karya Nielk1, yang juga jadi acuan banyak proyek lain.
import { normalizeEffect } from '../shared/effects.ts';
import type { TriggerEffect } from '../shared/types.ts';

export const TRIGGER_BLOCK_SIZE = 11;

const MODE_OFF = 0x05;
const MODE_FEEDBACK = 0x21;
const MODE_BOW = 0x22;
const MODE_GALLOPING = 0x23;
const MODE_WEAPON = 0x25;
const MODE_VIBRATION = 0x26;
const MODE_MACHINE = 0x27;

/** Isi zona `from` sampai 9 dengan nilai 3-bit yang sama, plus bitmask zona aktifnya. */
function fillZones(from: number, value3bit: number): { active: number; packed: number } {
  let active = 0;
  let packed = 0;
  for (let zone = from; zone < 10; zone++) {
    active |= 1 << zone;
    packed |= (value3bit & 0x07) << (3 * zone);
  }
  return { active, packed: packed >>> 0 };
}

export function encodeTriggerEffect(input: TriggerEffect): Uint8Array {
  const e = normalizeEffect(input);
  const out = new Uint8Array(TRIGGER_BLOCK_SIZE);

  switch (e.kind) {
    case 'off':
      out[0] = MODE_OFF;
      break;

    case 'feedback': {
      const { active, packed } = fillZones(e.position, e.strength - 1);
      out[0] = MODE_FEEDBACK;
      out[1] = active & 0xff;
      out[2] = (active >> 8) & 0xff;
      out[3] = packed & 0xff;
      out[4] = (packed >>> 8) & 0xff;
      out[5] = (packed >>> 16) & 0xff;
      out[6] = (packed >>> 24) & 0xff;
      break;
    }

    case 'weapon': {
      const zones = (1 << e.start) | (1 << e.end);
      out[0] = MODE_WEAPON;
      out[1] = zones & 0xff;
      out[2] = (zones >> 8) & 0xff;
      out[3] = e.strength - 1;
      break;
    }

    case 'vibration': {
      const { active, packed } = fillZones(e.position, e.amplitude - 1);
      out[0] = MODE_VIBRATION;
      out[1] = active & 0xff;
      out[2] = (active >> 8) & 0xff;
      out[3] = packed & 0xff;
      out[4] = (packed >>> 8) & 0xff;
      out[5] = (packed >>> 16) & 0xff;
      out[6] = (packed >>> 24) & 0xff;
      out[9] = e.frequency;
      break;
    }

    case 'bow': {
      const zones = (1 << e.start) | (1 << e.end);
      const forcePair = ((e.strength - 1) & 0x07) | (((e.snapForce - 1) & 0x07) << 3);
      out[0] = MODE_BOW;
      out[1] = zones & 0xff;
      out[2] = (zones >> 8) & 0xff;
      out[3] = forcePair & 0xff;
      out[4] = (forcePair >> 8) & 0xff;
      break;
    }

    case 'galloping': {
      const zones = (1 << e.start) | (1 << e.end);
      out[0] = MODE_GALLOPING;
      out[1] = zones & 0xff;
      out[2] = (zones >> 8) & 0xff;
      out[3] = (e.secondFoot & 0x07) | ((e.firstFoot & 0x07) << 3);
      out[4] = e.frequency;
      break;
    }

    case 'machine': {
      const zones = (1 << e.start) | (1 << e.end);
      out[0] = MODE_MACHINE;
      out[1] = zones & 0xff;
      out[2] = (zones >> 8) & 0xff;
      out[3] = (e.amplitudeA & 0x07) | ((e.amplitudeB & 0x07) << 3);
      out[4] = e.frequency;
      out[5] = e.period;
      break;
    }

    case 'raw':
      out[0] = e.mode;
      e.params.forEach((value, i) => {
        out[1 + i] = value;
      });
      break;
  }

  return out;
}
