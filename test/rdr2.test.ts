import test from 'node:test';
import assert from 'node:assert/strict';
import { Rdr2Effects } from '../src/core/rdr2.ts';
import { starterProfiles } from '../src/core/profiles.ts';
const base = starterProfiles()[1];

test('RDR2: input bertahap dan ambang turun terpisah', () => {
  const e = new Rdr2Effects();
  assert.equal(e.update(0,0,0), false);
  assert.equal(e.update(36,0,1), true);
  assert.equal(e.update(34,0,2), false);
  assert.equal(e.update(155,155,3), true);
  assert.equal(e.update(140,140,4), false);
  assert.deepEqual(e.output(base).right, { kind: 'feedback', position: 1, strength: 5 });
  assert.equal(e.update(0,0,5), true);
  assert.equal(e.output(base).right.kind, 'off');
  assert.equal(e.output(base).left.kind, 'off');
  assert.equal(e.output(base).lightbar, base.lightbar);
  assert.equal(base.left.kind, 'feedback');
});

test('RDR2: pulsa berhenti meskipun posisi tidak berubah dan rumble terus masuk', () => {
  const e = new Rdr2Effects();
  e.update(0,120,0);
  e.rumble(255,1);
  assert.equal(e.output(base).right.kind, 'vibration');
  assert.equal(e.update(0,120,110), false);
  assert.equal(e.update(0,120,111), true);
  e.rumble(255,400);
  assert.equal(e.output(base).right.kind, 'feedback');
  e.rumble(0,410);
  e.rumble(170,430);
  assert.equal(e.output(base).right.kind, 'vibration');
  e.update(120,0,445);
  assert.equal(e.output(base).left.kind, 'feedback');
  e.update(0,0,450);
  assert.equal(e.output(base).right.kind, 'off');
});

test('RDR2: pulsa kiri, reset, dan getaran saat idle', () => {
  const e = new Rdr2Effects();
  e.rumble(255,0);
  assert.equal(e.key, 0);
  e.rumble(0,2);
  e.update(200,0,3);
  e.rumble(90,4);
  assert.equal(e.output(base).left.kind, 'vibration');
  e.reset();
  assert.equal(e.key, 0);
  assert.equal(e.output(base).left.kind, 'off');
});

import { gameOutput } from '../src/core/rdr2.ts';
import { parseFeedback } from '../src/core/xboxBridge.ts';
import { buildCommon } from '../src/core/outputReport.ts';
import type { Snapshot } from '../src/shared/types.ts';

const state: Snapshot['rdr2'] = { active: true, running: true, mode: 'ps4',
  pulses: 0, changes: 0, left: 94, right: 21, bursts: 1, color: {r: 9,g: 30,b: 150} };

test('PS4: tekanan dan profil tidak menambah efek, kedua motor dan RGB terpisah', () => {
  const e = new Rdr2Effects();
  e.update(255,255,0);
  const out = gameOutput(base, state, e);
  assert.equal(out.left.kind, 'off');
  assert.equal(out.right.kind, 'off');
  const data = buildCommon(out, { leds: true, triggers: true, rumble: state });
  assert.deepEqual([...data.slice(2,4)], [21,94]);
  assert.deepEqual([...data.slice(44,47)], [9,30,150]);
  assert.equal(gameOutput(base, {...state, active:false}, e),base);
  assert.equal(gameOutput(base, {...state, mode:'profile'}, e),base);
});

test('Game + trigger: hanya motor yang aktif memicu trigger dan sinyal nol berhenti', () => {
  const e = new Rdr2Effects();
  const on = gameOutput(base,{...state,mode:'game',right:0},e);
  assert.equal(on.left.kind,'vibration');
  assert.equal(on.right.kind,'off');
  const off = gameOutput(base,{...state,mode:'game',right:0,left:0},e);
  assert.equal(off.left.kind,'off');
  assert.equal(off.right.kind,'off');
});

test('DS4 dan Xbox: validasi pesan motor dan warna', () => {
  assert.deepEqual(parseFeedback('rumble 94 21 9 30 150'),{left:94,right:21,color:state.color});
  assert.deepEqual(parseFeedback('rumble 0 0'),{left:0,right:0,color:undefined});
  assert.equal(parseFeedback('rumble 94 21 9 30 300'),null);
  assert.equal(parseFeedback('rumble 94 21 9'),null);
});
