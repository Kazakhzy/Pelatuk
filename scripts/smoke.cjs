// Tes asap: buka app beneran, kirim paket mod lewat UDP, simpan tangkapan layar, lalu tutup.
// Pakai folder data sementara, jadi profil aslimu nggak kesentuh.
// Jalanin: npm run build, lalu  npx electron scripts/smoke.cjs
const { app, BrowserWindow } = require('electron');
const dgram = require('node:dgram');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const outDir = process.env.SMOKE_OUT || os.tmpdir();
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'pelatuk-smoke-')));

const problems = [];
app.on('web-contents-created', (_event, contents) => {
  contents.on('console-message', (details) => {
    if (details.level === 'error' || details.level === 'warning') {
      problems.push(`[${details.level}] ${details.message}`);
    }
  });
  contents.on('preload-error', (_e, file, error) => problems.push(`preload ${file}: ${error}`));
  contents.on('did-fail-load', (_e, code, desc) => problems.push(`gagal muat: ${code} ${desc}`));
});

// Jangan kirim efek simulasi ke controller fisik saat tes.
require('node-hid').devicesAsync = async () => [];
require('../dist/main.cjs');

function sendPacket(packet) {
  return new Promise((resolve) => {
    const socket = dgram.createSocket('udp4');
    const timer = setTimeout(() => {
      socket.close();
      resolve('TIMEOUT');
    }, 2000);
    socket.once('message', (message) => {
      clearTimeout(timer);
      socket.close();
      resolve(message.toString());
    });
    socket.send(JSON.stringify(packet), 6969, '127.0.0.1');
  });
}

async function capture(win, name) {
  const image = await win.webContents.capturePage();
  const file = path.join(outDir, name);
  fs.writeFileSync(file, image.toPNG());
  console.log('Tangkapan layar:', file);
}

const text = (win, selector) =>
  win.webContents.executeJavaScript(
    `(document.querySelector(${JSON.stringify(selector)})?.innerText ?? '(nggak ada)')`,
  );

app.whenReady().then(async () => {
  await wait(2500);
  const win = BrowserWindow.getAllWindows()[0];
  if (!win) {
    console.log('GAGAL: jendela nggak kebuka');
    app.exit(1);
    return;
  }

  console.log('Chip controller:', await text(win, '#chip-controller'));
  console.log('Chip mod       :', await text(win, '#chip-udp'));
  console.log('Daftar profil  :', (await text(win, '#profile-list')).replace(/\n+/g, ' | '));
  const xbox = await win.webContents.executeJavaScript(
    `document.querySelector('#xbox-toggle')?.getAttribute('aria-pressed')`,
  );
  if (xbox !== 'false') problems.push('Xbox harus nonaktif saat aplikasi dibuka');
  await capture(win, 'pelatuk-awal.png');

  // Pilih profil kedua lewat klik, kayak pengguna.
  await win.webContents.executeJavaScript(
    `document.querySelectorAll('.profile-item')[1].click()`,
  );
  await wait(400);
  console.log('Profil dibuka  :', await win.webContents.executeJavaScript(
    `document.querySelector('.editor-head input').value`,
  ));
  await capture(win, 'pelatuk-profil.png');

  // Pura-pura jadi mod game.
  const reply = await sendPacket({
    instructions: [
      { type: 1, parameters: [0, 2, 13, 4, 8] },
      { type: 2, parameters: [0, 255, 0, 0] },
    ],
  });
  console.log('Balasan UDP    :', reply);
  await wait(300);
  console.log('Spanduk        :', await text(win, '#banner'));
  await capture(win, 'pelatuk-mod.png');
  await win.webContents.executeJavaScript("document.querySelector('#show-diag').click()");
  const diag = await text(win, '#diag-data');
  console.log(diag);
  if (!diag.includes('2 diterima') || !diag.includes('1 paket JSON') || !diag.includes('feedback')) {
    problems.push('Diagnostik paket mod nggak sesuai');
  }
  await capture(win, 'pelatuk-diagnostik.png');
  await win.webContents.executeJavaScript("document.querySelector('#diag').close()");

  await sendPacket({ instructions: [{ type: 7, parameters: [0] }] });
  await wait(300);
  console.log(
    'Spanduk setelah reset tersembunyi:',
    await win.webContents.executeJavaScript(`document.getElementById('banner').hidden`),
  );

  console.log(problems.length ? `Masalah di konsol:\n${problems.join('\n')}` : 'Konsol bersih.');
  if (problems.length) app.exit(1);
  else app.quit();
});
