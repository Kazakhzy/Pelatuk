// Tampilan app. Tanpa framework: cukup DOM biasa, karena layarnya cuma satu.
import {
  EFFECT_DEFS,
  PLAYER_LED_PATTERNS,
  defaultEffect,
  normalizeEffect,
} from '../shared/effects.ts';
import type { MicLed, PelatukApi, Profile, Rgb, Snapshot, TriggerKind } from '../shared/types.ts';

declare global {
  interface Window {
    pelatuk: PelatukApi;
  }
}

type Side = 'left' | 'right';

const api = window.pelatuk;
const SELECTABLE_KINDS: TriggerKind[] = [
  'off',
  'feedback',
  'weapon',
  'vibration',
  'bow',
  'galloping',
  'machine',
];

let snap: Snapshot | null = null;
/** Salinan lokal profil yang lagi dibuka, biar slider nggak "loncat" pas ada kabar dari proses utama. */
let editing: Profile | null = null;
let listSignature = '';
const meterFills: Partial<Record<Side, HTMLElement>> = {};

// ---------- Pembantu kecil ----------

function byId<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

function field(label: string, control: HTMLElement): HTMLElement {
  return el('label', 'field', el('span', '', label), control);
}

function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

function rgbToHex({ r, g, b }: Rgb): string {
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

function hexToRgb(hex: string): Rgb {
  const value = parseInt(hex.slice(1), 16);
  return { r: (value >> 16) & 0xff, g: (value >> 8) & 0xff, b: value & 0xff };
}

function commit(): void {
  if (editing) void api.saveProfile(editing);
}

// ---------- Bilah status dan spanduk ----------

const dynamic = document.querySelector<HTMLSelectElement>('#rdr2-toggle')!;
dynamic.onchange = async () => {
  dynamic.disabled = true;
  try {
    await api.setRdr2(dynamic.value as Snapshot['rdr2']['mode']);
    onSnapshot(await api.getSnapshot());
  } finally {
    dynamic.disabled = false;
  }
};
const modePicker = document.querySelector<HTMLSelectElement>('#virtual-mode')!;
const xboxToggle = document.querySelector<HTMLButtonElement>('#xbox-toggle')!;
const xboxStatus = document.getElementById('xbox-status')!;
xboxToggle.onclick = async () => {
  if (!snap) return;
  xboxToggle.disabled = true;
  try {
    await api.setXbox(snap.xbox !== 'active', modePicker.value === 'ds4' ? 'ds4' : 'xbox');
    onSnapshot(await api.getSnapshot());
  } catch {
    xboxToggle.disabled = false;
    xboxStatus.textContent = 'Gagal mengubah emulasi. Coba lagi.';
  }
};

function renderStatus(s: Snapshot): void {
  const active = s.xbox === 'active';
  dynamic.disabled = false;
  if (dynamic.value !== s.rdr2.mode) dynamic.value = s.rdr2.mode;
  const state = byId('rdr2-state');
  state.dataset.active = String(s.rdr2.active);
  setText(state, s.rdr2.mode === 'profile' ? 'Pakai setelan profil.' :
    !s.rdr2.running ? 'Menunggu RDR2.exe' : s.mod.active ? 'Kontrol diambil alih mod' :
    !s.controller.connected ? 'Menunggu DualSense' : !active ? 'Aktifkan controller virtual' :
    s.rdr2.left || s.rdr2.right ? `Motor kiri ${s.rdr2.left} · kanan ${s.rdr2.right}` :
    s.rdr2.bursts ? `Diam · ${s.rdr2.bursts} getaran diterima` : 'Menunggu getaran game');
  modePicker.disabled = active || ['starting', 'stopping'].includes(s.xbox);
  if (modePicker.disabled && modePicker.value !== s.virtualMode) modePicker.value = s.virtualMode;
  const messages = {
    off: 'Native aktif. Tutup DSX sebelum mengaktifkan emulasi.',
    starting: 'Menyiapkan controller virtual…',
    active: s.controller.connected ? 'Aktif · Cek tombol di joy.cpl.' : 'Aktif · Menunggu DualSense.',
    stopping: 'Melepas controller virtual…',
    missing: 'Ekstrak seluruh ZIP atau jalankan Siapkan-Emulasi.cmd di proyek lokal.',
    error: 'Cek ViGEmBus dan kelengkapan paket emulasi.',
  };
  if (xboxStatus.textContent !== messages[s.xbox]) xboxStatus.textContent = messages[s.xbox];
  xboxStatus.dataset.error = String(['missing', 'error'].includes(s.xbox));
  xboxToggle.disabled = ['starting', 'stopping'].includes(s.xbox);
  xboxToggle.setAttribute('aria-pressed', String(active));
  xboxToggle.textContent = active ? 'Nonaktifkan' : 'Aktifkan';
  setText(byId('version'), `v${s.version}`);

  const controller = byId('chip-controller');
  const c = s.controller;
  if (c.connected) {
    const parts = [c.model ?? 'Controller', c.bus === 'usb' ? 'USB' : 'Bluetooth'];
    if (c.battery !== null) parts.push(`baterai ${c.battery}%${c.charging ? ' (ngecas)' : ''}`);
    setText(controller, parts.join(' · '));
    controller.className = 'chip good';
  } else {
    setText(controller, 'Controller belum kedetect');
    controller.className = 'chip warn';
  }

  const udp = byId('chip-udp');
  if (s.udp.listening) {
    setText(udp, `Mod: siap di port ${s.udp.port}`);
    udp.className = 'chip good';
  } else if (s.udp.error) {
    setText(udp, `Mod: ${s.udp.error}`);
    udp.className = 'chip bad';
  } else {
    setText(udp, 'Mod: nyiapin…');
    udp.className = 'chip';
  }

  const banner = byId('banner');
  const action = byId('banner-action');
  if (s.mod.active) {
    setText(
      byId('banner-text'),
      `Ada mod yang lagi ngatur controller (${s.mod.packets} paket masuk). Setelan profil ditahan dulu.`,
    );
    action.hidden = false;
    banner.hidden = false;
  } else if (s.rdr2.active) {
    const descriptions = {
      ps4: 'RDR2 · Getaran mengikuti game. L2 dan R2 bebas tanpa tahanan tambahan.',
      game: 'RDR2 · Getaran game juga diteruskan ke L2 dan R2.',
      pressure: 'RDR2 · Tahanan mengikuti kedalaman tekan. Getaran game memicu pulsa.',
      profile: '',
    };
    setText(byId('banner-text'), descriptions[s.rdr2.mode]);
    action.hidden = true;
    banner.hidden = false;
  } else if (s.autoExe) {
    setText(byId('banner-text'), `Profil ini kepilih otomatis karena ${s.autoExe} lagi jalan.`);
    action.hidden = true;
    banner.hidden = false;
  } else {
    banner.hidden = true;
  }
}

function updateMeters(s: Snapshot): void {
  const left = meterFills.left;
  const right = meterFills.right;
  if (left) left.style.width = `${(s.controller.l2 / 255) * 100}%`;
  if (right) right.style.width = `${(s.controller.r2 / 255) * 100}%`;
}

// ---------- Daftar profil ----------

function renderList(s: Snapshot): void {
  const list = byId('profile-list');
  list.replaceChildren(
    ...s.profiles.map((profile) => {
      const swatch = el('span', 'swatch');
      swatch.style.background = rgbToHex(profile.lightbar);
      const button = el('button', 'profile-item', swatch, el('span', 'name', profile.name));
      button.type = 'button';
      if (profile.exe) {
        const tag = el('span', 'tag', 'otomatis');
        tag.title = `Kepilih sendiri kalau ${profile.exe} jalan`;
        button.append(tag);
      }
      if (profile.id === s.selectedProfileId) {
        button.classList.add('selected');
        button.setAttribute('aria-current', 'true');
      }
      button.addEventListener('click', () => void api.selectProfile(profile.id));
      return el('li', '', button);
    }),
  );
}

// ---------- Editor profil ----------

function triggerCard(side: Side): HTMLElement {
  const profile = editing!;
  const fill = el('div');
  meterFills[side] = fill;
  const meter = el('div', 'meter', fill);
  meter.title = 'Seberapa dalam trigger lagi ditekan';

  const select = el('select');
  const kinds = [...SELECTABLE_KINDS];
  if (profile[side].kind === 'raw') kinds.push('raw');
  for (const kind of kinds) {
    const option = el('option', '', EFFECT_DEFS[kind].label);
    option.value = kind;
    select.append(option);
  }
  select.value = profile[side].kind;

  const hint = el('p', 'hint');
  const params = el('div', 'field');

  const renderParams = (): void => {
    const effect = profile[side];
    const def = EFFECT_DEFS[effect.kind];
    hint.textContent = def.hint;

    const rows: { key: string; input: HTMLInputElement; output: HTMLOutputElement }[] = [];
    const sync = (): void => {
      const values = profile[side] as unknown as Record<string, number>;
      for (const row of rows) {
        row.input.value = String(values[row.key]);
        row.output.textContent = String(values[row.key]);
      }
    };

    params.replaceChildren(
      ...def.params.map((param) => {
        const id = `${side}-${param.key}`;
        const label = el('label', '', param.label);
        label.htmlFor = id;
        const input = el('input');
        input.type = 'range';
        input.id = id;
        input.min = String(param.min);
        input.max = String(param.max);
        const output = el('output');
        output.htmlFor.add(id);
        rows.push({ key: param.key, input, output });

        input.addEventListener('input', () => {
          // Nilai yang saling terkait (misal "selesai" harus di atas "mulai") dirapikan bareng.
          profile[side] = normalizeEffect({ ...profile[side], [param.key]: Number(input.value) });
          sync();
          commit();
        });
        return el('div', 'slider-row', label, input, output);
      }),
    );
    sync();
  };

  select.addEventListener('change', () => {
    profile[side] = defaultEffect(select.value as TriggerKind);
    renderParams();
    commit();
  });

  renderParams();
  const title = side === 'left' ? 'Trigger kiri (L2)' : 'Trigger kanan (R2)';
  return el(
    'section',
    'card',
    el('div', 'card-head', el('h3', '', title), meter),
    field('Efek', select),
    hint,
    params,
  );
}

function lightsCard(): HTMLElement {
  const profile = editing!;

  const color = el('input');
  color.type = 'color';
  color.value = rgbToHex(profile.lightbar);
  color.addEventListener('input', () => {
    profile.lightbar = hexToRgb(color.value);
    commit();
  });

  const player = el('select');
  PLAYER_LED_PATTERNS.forEach((pattern, index) => {
    const option = el('option', '', index === 0 ? 'Mati' : `Pemain ${index}`);
    option.value = String(pattern);
    player.append(option);
  });
  if (!PLAYER_LED_PATTERNS.includes(profile.playerLeds)) {
    const option = el('option', '', 'Khusus');
    option.value = String(profile.playerLeds);
    player.append(option);
  }
  player.value = String(profile.playerLeds);
  player.addEventListener('change', () => {
    profile.playerLeds = Number(player.value);
    commit();
  });

  const mic = el('select');
  const micLabels: [MicLed, string][] = [
    ['off', 'Mati'],
    ['on', 'Nyala'],
    ['pulse', 'Kedip'],
  ];
  for (const [value, label] of micLabels) {
    const option = el('option', '', label);
    option.value = value;
    mic.append(option);
  }
  mic.value = profile.micLed;
  mic.addEventListener('change', () => {
    profile.micLed = mic.value as MicLed;
    commit();
  });

  return el(
    'section',
    'card',
    el('div', 'card-head', el('h3', '', 'Lampu')),
    el(
      'div',
      'row',
      field('Lightbar', color),
      field('Lampu pemain', player),
      field('Lampu mic', mic),
    ),
  );
}

function rumbleCard(): HTMLElement {
  const slider = (id: string, label: string): { row: HTMLElement; input: HTMLInputElement } => {
    const input = el('input');
    input.type = 'range';
    input.id = id;
    input.min = '0';
    input.max = '255';
    input.value = '160';
    const output = el('output', '', input.value);
    input.addEventListener('input', () => {
      output.textContent = input.value;
    });
    const text = el('label', '', label);
    text.htmlFor = id;
    return { row: el('div', 'slider-row', text, input, output), input };
  };

  const left = slider('rumble-left', 'Motor kiri (kasar)');
  const right = slider('rumble-right', 'Motor kanan (halus)');
  const button = el('button', 'btn', 'Coba getar');
  button.type = 'button';
  button.addEventListener(
    'click',
    () => void api.testRumble(Number(left.input.value), Number(right.input.value)),
  );

  return el(
    'section',
    'card',
    el('div', 'card-head', el('h3', '', 'Tes getar'), button),
    el('p', 'hint', 'Cuma buat ngecek motor getarnya hidup. Nggak ikut disimpen di profil.'),
    el('div', 'field', left.row, right.row),
  );
}

function renderEditor(): void {
  const editor = byId('editor');
  const profile = editing;
  if (!profile || !snap) {
    editor.replaceChildren(el('p', 'empty', 'Belum ada profil.'));
    return;
  }

  const name = el('input');
  name.type = 'text';
  name.maxLength = 60;
  name.value = profile.name;
  name.addEventListener('input', () => {
    profile.name = name.value;
    commit();
  });

  const exe = el('input');
  exe.type = 'text';
  exe.maxLength = 120;
  exe.spellcheck = false;
  exe.placeholder = 'contoh: Cyberpunk2077.exe';
  exe.value = profile.exe;
  exe.addEventListener('input', () => {
    profile.exe = exe.value;
    commit();
  });

  // Hapus butuh dua klik, biar nggak kepencet.
  const remove = el('button', 'btn danger', 'Hapus profil');
  remove.type = 'button';
  remove.disabled = snap.profiles.length <= 1;
  let armed: number | undefined;
  remove.addEventListener('click', () => {
    if (armed === undefined) {
      remove.textContent = 'Yakin hapus?';
      armed = window.setTimeout(() => {
        armed = undefined;
        remove.textContent = 'Hapus profil';
      }, 3000);
      return;
    }
    window.clearTimeout(armed);
    void api.deleteProfile(profile.id);
  });

  editor.replaceChildren(
    el(
      'div',
      'editor-head',
      field('Nama profil', name),
      field('Game (.exe) buat ganti otomatis, boleh kosong', exe),
      remove,
    ),
    el('div', 'grid', triggerCard('left'), triggerCard('right'), lightsCard(), rumbleCard()),
  );
}

// ---------- Kabar dari proses utama ----------

function onSnapshot(s: Snapshot): void {
  snap = s;
  renderStatus(s);

  const signature =
    s.selectedProfileId +
    '|' +
    s.profiles.map((p) => `${p.id}:${p.name}:${p.exe}:${rgbToHex(p.lightbar)}`).join('|');
  if (signature !== listSignature) {
    listSignature = signature;
    renderList(s);
  }

  if (!editing || editing.id !== s.selectedProfileId) {
    const selected = s.profiles.find((p) => p.id === s.selectedProfileId);
    editing = selected ? structuredClone(selected) : null;
    renderEditor();
  }

  updateMeters(s);
}

byId('new-profile').addEventListener('click', () => void api.createProfile());
byId('banner-action').addEventListener('click', () => void api.clearMod());
api.onSnapshot(onSnapshot);
void api.getSnapshot().then(onSnapshot);

const diag = document.querySelector<HTMLDialogElement>('#diag')!;
function report(s: Snapshot) {
  const { model, bus, connected, battery } = s.controller;
  return {
    version: s.version, captured: Date.now(), model, bus, connected, battery,
    profile: s.profiles.find(p => p.id === s.selectedProfileId)?.name,
    rdr2: s.rdr2, virtualMode: s.virtualMode, xbox: s.xbox, autoExe: s.autoExe, triggers: s.triggers, mod: s.mod,
    port: s.udp.port, listening: s.udp.listening, ...s.diagnostics,
  };
}

function refreshDiagnostics() {
  if (!snap || !diag.open) return;
  const d = report(snap);
  const time = (at: number) => new Date(at).toLocaleTimeString('id-ID');
  const line = (label: string, value: string) => label.padEnd(17) + value;
  document.getElementById('diag-data')!.textContent = [
    line('Controller', d.connected ? [d.model, d.bus, d.battery == null ? '' : d.battery + '%'].join(' · ') : 'Terputus'),
    line(d.virtualMode === 'ds4' ? 'DualShock 4' : 'Xbox 360', d.xbox),
    line('RDR2', d.rdr2.active ? d.rdr2.mode : 'Nonaktif'),
    line('Getaran virtual', `${d.rdr2.bursts} kali · kiri ${d.rdr2.left} · kanan ${d.rdr2.right}`),
    line('Lightbar DS4', d.rdr2.color ? Object.values(d.rdr2.color).join(', ') : 'Belum ada sinyal'),
    line('Profil', d.profile ?? '—'),
    line('Game otomatis', d.autoExe ?? 'Tidak aktif'),
    line('Sumber setelan', d.mod.active ? 'Mod' : d.rdr2.active ? 'RDR2' : 'Profil'),
    line('Target L2 / R2', d.triggers.left + ' / ' + d.triggers.right),
    line('UDP ' + d.port, (d.listening ? 'Aktif' : 'Mati') + ' · ' + d.mod.packets + ' paket JSON'),
    line('Paket terakhir', d.mod.lastPacketAt ? time(d.mod.lastPacketAt) : 'Belum ada'),
    line('Instruksi DSX', d.applied + ' diterima · ' + d.skipped + ' dilewati'),
    line('Kirim HID', d.writes + ' berhasil · ' + d.failures + ' gagal'),
  ].join('\n');
  document.getElementById('diag-events')!.textContent =
    d.events.map(e => time(e.at) + '   ' + e.message).join('\n');
}

let refreshTimer: number | undefined;
document.getElementById('show-diag')!.onclick = () => {
  diag.showModal();
  refreshDiagnostics();
  refreshTimer = window.setInterval(refreshDiagnostics, 400);
};
diag.onclose = () => window.clearInterval(refreshTimer);
document.getElementById('export-diag')!.onclick = () => {
  if (!snap) return;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(report(snap), null, 2)], { type: 'application/json' }));
  link.download = 'Pelatuk-' + Date.now() + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
};
