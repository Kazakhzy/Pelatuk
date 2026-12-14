<p align="center"><img src="assets/logo.svg" width="96" alt="Logo Pelatuk"></p>

# Pelatuk

*Pelatuk* itu bahasa Indonesianya *trigger*. Kalau di DualSense, ya dua tombol di belakang yang tulisannya L2 sama R2.

Pelatuk aku bikin supaya bisa ngatur sendiri seberapa berat L2 dan R2 waktu main di PC. Tinggal sambungin DualSense lewat USB atau Bluetooth, geser slider sambil nekan trigger, terus simpan setelannya.

## Awalnya gara-gara apa?

Punya stik PS5, tapi tiap pindah game di PC rasanya kayak punya stik yang beda-beda. Di satu game, pas narik busur, L2 atau R2 bisa makin berat. Pindah ke game lain, tombolnya enteng lagi dari awal sampai mentok.

Yang bikin aku capek itu tiap mau main game baru, urusannya mulai dari nol lagi.

- **Cek dulu gamenya.** Bisa dipakai buat main belum tentu berarti adaptive trigger-nya ikut jalan.
- **Cari mod lagi.** Kalau gamenya nggak mendukung, aku harus cari mod khusus buat game itu, download, terus ikutin cara pasangnya. Besok ganti game, ngulang lagi. Itu pun kalau ada yang bikin modnya.
- **Kadang masih perlu beli app tambahan.** Beberapa mod yang aku temuin dibagiin gratis, tapi dibuat buat jalan lewat DSX yang berbayar.

Padahal kalau lagi main balapan, kadang aku cuma pengin pedal rem di L2 terasa lebih berat dari gas di R2. Masa buat itu aja aku harus nunggu orang bikin mod?

## Jadi solusinya apa?

Aku mulai dari yang bisa aku atur sendiri, yaitu stiknya.

- **Buat beda rasa antara rem sama gas, cukup bikin profil.** Aku bisa ngatur L2 dan R2 secara terpisah tanpa perlu download mod. Masukin nama file .exe gamenya, nanti Pelatuk yang milihin profilnya pas game dibuka.
- **Buat efek yang berubah sesuai kejadian di game, Pelatuk bisa nerima pesan dari mod DSX.** Misalnya, supaya L2 berdenyut pas ABS aktif, harus ada yang ngasih tahu Pelatuk kapan ABS-nya aktif. Kalau game itu perlu mod buat ngirim info tadi, modnya tetap harus dipasang per game.

Pelatuk gratis dan kode sumbernya terbuka. Kalau kamu juga suka ngoprek DualSense, silakan ikut nyobain.

> **Status v0.1.0** — Aku udah nyoba langsung di DualSense, termasuk lewat Bluetooth. Pengujian di dalam game dan dengan mod sungguhan masih jadi langkah berikutnya.

## Bisa apa aja?

- **Efek trigger**: tujuh jenis efek buat L2 dan R2, masing-masing bisa diatur pakai slider dan langsung kerasa.
- **Profil**: simpan setelan per game. Ada empat contoh buat mulai: Bawaan, Tembak-tembakan, Balapan, Panahan.
- **Ganti profil otomatis**: isi nama `.exe` game di profilnya, nanti profil itu kepilih sendiri pas game-nya jalan.
- **Dukungan protokol DSX**: nerima perintah mod lewat UDP port `6969`, sama seperti DSX.
- **Lampu**: warna lightbar, lampu pemain, dan lampu mic.
- **Tes getar**: buat ngecek motor getarnya masih sehat.
- **USB dan Bluetooth**: dua-duanya didukung, termasuk baca sisa baterai.

## Cara pakai

Yang perlu disiapin:

- Windows 10 atau 11
- [Node.js](https://nodejs.org) versi 24 ke atas
- DualSense, nyambung lewat USB atau Bluetooth

Langkahnya:

1. Buka terminal di folder proyek ini.
2. Pasang kebutuhannya: `npm install`
3. Jalanin app-nya: `npm start`
4. Nyalain controller. Tulisan di pojok kanan atas bakal berubah jadi nama controller dan sisa baterainya.
5. Pilih profil di kiri, atau geser slider-nya sambil neken trigger buat ngerasain bedanya.

Buat pakai mod game:

1. Tutup DSX kalau lagi kebuka.
2. Pasang mod DSX-nya ke game seperti petunjuk si pembuat mod.
3. Biarin Pelatuk tetap kebuka, lalu jalanin game-nya.

Kalau mod-nya kerja, bakal muncul tulisan "Ada mod yang lagi ngatur controller" di bagian atas app.

## Kalau...

**...controller nggak kedetect?**
Jalanin `npm run cek`. Perintah itu nyari controller, ngubah lightbar jadi hijau, dan bikin trigger berat selama 4 detik. Kalau tulisannya "Nggak ketemu", controllernya kemungkinan lagi tidur: tekan tombol PS, atau colok ulang kabelnya.

**...tulisan "Mod" jadi merah?**
Port `6969` lagi dipakai app lain, biasanya DSX yang masih jalan. Tutup dulu, lalu buka ulang Pelatuk.

**...trigger nggak kerasa di dalam game?**
Game atau Steam Input bisa aja ikut ngirim perintah ke controller dan nimpa punya kita. Coba matiin Steam Input buat game itu, atau matiin fitur DualSense bawaan game-nya.

**...mod-nya nggak ngefek sama sekali?**
Pastikan Pelatuk udah kebuka sebelum game jalan. Sebagian mod nyari nomor port di file buatan DSX. Pelatuk belum bikin file itu, jadi mod yang nggak otomatis nyoba port `6969` belum bisa kepakai.

**...trigger tetap berat setelah app ditutup paksa?**
Buka Pelatuk lagi lalu tutup dengan normal, atau matiin controllernya sebentar.

## Di balik layar

- **[Electron](https://www.electronjs.org) + TypeScript** buat app dan tampilannya.
- **[node-hid](https://github.com/node-hid/node-hid)** buat ngobrol langsung sama controller.
- **[esbuild](https://esbuild.github.io)** buat ngebungkus kodenya.

Cara kerjanya singkat aja: Windows nggak punya "bahasa" standar buat adaptive trigger, jadi Pelatuk ngirim perintahnya langsung ke controller dalam format aslinya. Buat mod, Pelatuk dengerin pesan di `127.0.0.1:6969` (cuma dari komputer ini sendiri), nerjemahin isinya, lalu nerusin ke controller.

Kalau mau ikut ngoprek:

- `npm test` buat jalanin tes otomatis
- `npm run typecheck` buat cek tipe
- `npm run smoke` buat buka app, ngirim paket mod pura-pura, lalu nutup sendiri

## Yang perlu kamu tahu

- Kalau nemu masalah, kabarin nama game, jenis koneksi, dan setelan Steam Input yang kamu pakai.
- Baru bisa megang satu controller.
- Belum ada emulasi controller Xbox, jadi game yang cuma kenal controller Xbox tetap butuh Steam Input atau sejenisnya buat tombolnya.
- Belum bisa masang atau nyopot file mod dari dalam app. Pasang mod-nya masih manual.
- App harus tetap kebuka selama main. Belum bisa ngumpet di pojok taskbar.
- Belum ada installer `.exe`. Sementara ini dijalanin dari kode sumbernya.
- Beberapa mode lama DSX (VerySoft, Medium, Choppy, dan kawan-kawannya) masih pendekatan, jadi rasanya bisa beda dikit.
- Haptic detail ala PS5 nggak termasuk. Itu sebenernya sinyal audio, urusannya lain lagi.
- DualSense Edge dikenali, tapi belum pernah dicoba.

Riwayat perubahan ada di [CHANGELOG.md](CHANGELOG.md).

## Catatan

- **Pakai dengan bijak.** Mod game itu urusan kamu sama game-nya. Hati-hati di game online yang punya anti-cheat, lebih aman dipakai di game single-player.
- **Bukan produk resmi.** Pelatuk nggak dibuat, didukung, atau berafiliasi dengan Sony Interactive Entertainment maupun pembuat DSX.
- **Merek dagang.** "DualSense" dan "PlayStation" itu merek dagang Sony Interactive Entertainment. "DSX" milik pembuatnya. Disebut di sini cuma buat ngejelasin kecocokan.
- **Makasih buat** Nielk1 atas dokumentasi efek trigger-nya, para penulis driver `hid-playstation` di Linux dan SDL yang jadi acuan format laporan controller, serta komunitas pembuat mod yang bikin semua ini ada gunanya.
- **Lisensi:** [MIT](LICENSE).
