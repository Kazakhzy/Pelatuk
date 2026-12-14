import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyDsxPacket, triggerEffectFromDsx } from '../src/core/dsxProtocol.ts';
import type { OutputState } from '../src/shared/types.ts';

const BASE: OutputState = {
  left: { kind: 'off' },
  right: { kind: 'off' },
  lightbar: { r: 0, g: 0, b: 255 },
  playerLeds: 0b00100,
  micLed: 'off',
};

const packet = (...instructions: { type: unknown; parameters: unknown[] }[]) => ({ instructions });

test('TriggerUpdate Resistance ke trigger kanan', () => {
  const result = applyDsxPacket(
    packet({ type: 1, parameters: [0, 2, 13, 4, 8] }),
    BASE,
    BASE,
    false,
  );
  assert.deepEqual(result.state.right, { kind: 'feedback', position: 4, strength: 8 });
  assert.deepEqual(result.state.left, { kind: 'off' });
  assert.equal(result.override, true);
  assert.equal(result.applied, 1);
  // Setelan asal nggak boleh ikut berubah.
  assert.deepEqual(BASE.right, { kind: 'off' });
});

test('mode senjata, getar otomatis, busur, dan mesin', () => {
  assert.deepEqual(triggerEffectFromDsx(16, [2, 5, 8]), {
    kind: 'weapon',
    start: 2,
    end: 5,
    strength: 8,
  });
  assert.deepEqual(triggerEffectFromDsx(17, [0, 8, 30]), {
    kind: 'vibration',
    position: 0,
    amplitude: 8,
    frequency: 30,
  });
  assert.deepEqual(triggerEffectFromDsx(14, [1, 4, 6, 7]), {
    kind: 'bow',
    start: 1,
    end: 4,
    strength: 6,
    snapForce: 7,
  });
  assert.deepEqual(triggerEffectFromDsx(18, [1, 9, 7, 7, 40, 2]), {
    kind: 'machine',
    start: 1,
    end: 9,
    amplitudeA: 7,
    amplitudeB: 7,
    frequency: 40,
    period: 2,
  });
});

test('kekuatan nol berarti trigger dilepas', () => {
  assert.deepEqual(triggerEffectFromDsx(13, [0, 0]), { kind: 'off' });
  assert.deepEqual(triggerEffectFromDsx(17, [0, 0, 30]), { kind: 'off' });
  assert.deepEqual(triggerEffectFromDsx(0, []), { kind: 'off' });
});

test('mode lama dan CustomTriggerValue jadi byte mentah', () => {
  assert.deepEqual(triggerEffectFromDsx(7, []), {
    kind: 'raw',
    mode: 0x01,
    params: [0, 255, 0, 0, 0, 0, 0, 0, 0, 0],
  });
  // PulseAB (8) dengan 7 force: yang ketujuh pindah ke parameter ke-9.
  assert.deepEqual(triggerEffectFromDsx(12, [8, 1, 2, 3, 4, 5, 6, 7]), {
    kind: 'raw',
    mode: 0x26,
    params: [1, 2, 3, 4, 5, 6, 0, 0, 7, 0],
  });
});

test('enum boleh dikirim sebagai nama', () => {
  const result = applyDsxPacket(
    packet({ type: 'TriggerUpdate', parameters: [0, 'Left', 'Resistance', 2, 6] }),
    BASE,
    BASE,
    false,
  );
  assert.deepEqual(result.state.left, { kind: 'feedback', position: 2, strength: 6 });
});

test('lampu: RGB, lampu pemain, dan mic', () => {
  const result = applyDsxPacket(
    packet(
      { type: 2, parameters: [0, 255, 128, 0] },
      { type: 3, parameters: [0, true, false, true, false, true] },
      { type: 5, parameters: [0, 1] },
    ),
    BASE,
    BASE,
    false,
  );
  assert.deepEqual(result.state.lightbar, { r: 255, g: 128, b: 0 });
  assert.equal(result.state.playerLeds, 0b10101);
  assert.equal(result.state.micLed, 'pulse');
  assert.equal(result.applied, 3);

  const revision = applyDsxPacket(packet({ type: 6, parameters: [0, 1] }), BASE, BASE, false);
  assert.equal(revision.state.playerLeds, 0b01010);
  const allOff = applyDsxPacket(packet({ type: 6, parameters: [0, 5] }), BASE, BASE, false);
  assert.equal(allOff.state.playerLeds, 0);
});

test('ResetToUserSettings balik ke profil', () => {
  const modded: OutputState = { ...BASE, right: { kind: 'feedback', position: 0, strength: 8 } };
  const result = applyDsxPacket(packet({ type: 7, parameters: [0] }), modded, BASE, true);
  assert.deepEqual(result.state, BASE);
  assert.equal(result.override, false);
});

test('reset lalu instruksi baru di paket yang sama tetap dihitung menimpa', () => {
  const modded: OutputState = { ...BASE, left: { kind: 'feedback', position: 0, strength: 8 } };
  const result = applyDsxPacket(
    packet({ type: 7, parameters: [0] }, { type: 2, parameters: [0, 1, 2, 3] }),
    modded,
    BASE,
    true,
  );
  assert.deepEqual(result.state.left, { kind: 'off' });
  assert.deepEqual(result.state.lightbar, { r: 1, g: 2, b: 3 });
  assert.equal(result.override, true);
});

test('paket rusak nggak ngubah apa-apa', () => {
  for (const bad of [null, 42, 'halo', {}, { instructions: 'x' }, { instructions: [null, {}] }]) {
    const result = applyDsxPacket(bad, BASE, BASE, false);
    assert.deepEqual(result.state, BASE);
    assert.equal(result.override, false);
    assert.equal(result.applied, 0);
  }
  const unknown = applyDsxPacket(
    packet({ type: 99, parameters: [] }, { type: 1, parameters: [0, 9, 13, 1, 1] }),
    BASE,
    BASE,
    false,
  );
  assert.equal(unknown.skipped, 2);
  assert.equal(unknown.override, false);
});
