<p align="center"><img src="assets/logo.svg" width="96" alt="Logo Pelatuk"></p>

# Pelatuk

Gua bikin app ini karna tiap main di PC pake controller PS5, rasanya sering **flat banget**. Padahal DualSense punya fitur *adaptive trigger* yang menurut gua bisa bikin pengalaman main jauh lebih immersive.

Coba bayangin lu lagi main game balapan. Pas ngegas, R2 enteng. Begitu mau masuk tikungan dan mulai ngerem, L2 berasa lebih berat. Hal kecil kayak gitu aja udah bikin gua pengen pake fitur ini di lebih banyak game.

## Terus, masalahnya apa?

Di banyak game PC yang gua mainin, mau ngegas atau ngerem, ya rasanya sama aja. Akhirnya gua mulai nyari cara biar adaptive trigger-nya kepake.

Ternyata tiap mau main game yang belum support, gua mesti nyari mod dulu, download, terus ngikutin cara pasangnya. Besoknya pengen main game lain? Ya nyari lagi dari awal. Itu juga kalo ada yang bikin modnya.

Yang bikin gua makin mikir, beberapa mod yang gua temuin gratis, tapi buat jalaninnya gua masih perlu beli app tambahan kayak DSX.

Padahal gua cuma pengen bikin L2 lebih berat dikit. Kok jadi panjang banget urusannya?

## Ya udah, gua bikin Pelatuk

Namanya **Pelatuk** karna itu bahasa Indonesianya *trigger*. Sesimpel itu gua nyari nama.

Di Pelatuk, lu bisa langsung neken L2 sambil geser slider sampe beratnya pas. R2 bisa lu atur sendiri juga. Kalo udah enak, tinggal simpen jadi profil dan masukin nama file `.exe` gamenya biar profil itu kepilih otomatis tiap lu buka gamenya.

**Jadi, masih perlu download mod nggak?**

Kalo cuma mau bedain berat rem sama gas kayak tadi, nggak perlu. Tapi kalo lu mau L2 ikut berdenyut pas ABS aktif, Pelatuk perlu tau kapan mobil lu mulai selip dan ABS-nya kerja. Info itu nggak bisa didapet dari controller doang.

Makanya gua juga bikin Pelatuk bisa nerima perintah dari mod yang dibuat buat DSX. Buat efek kayak gitu, lu masih perlu pasang mod yang cocok buat masing-masing game.

Pelatuk gratis dan open source. Kalo lu juga suka ngoprek, gas aja.

> **Update v0.1.0** — Udah gua coba langsung di DualSense, termasuk lewat Bluetooth. Sejauh ini baru gua tes di controllernya. Gua belum nyobain di dalam game atau pake mod beneran.

## Bisa apa aja?

- **Efek trigger**: tujuh jenis efek buat L2 dan R2, masing-masing bisa diatur pake slider dan langsung kerasa.
- **Profil**: simpan setelan per game. Ada empat contoh buat mulai: Bawaan, Tembak-tembakan, Balapan, Panahan.
- **Ganti profil otomatis**: isi nama `.exe` game di profilnya, nanti profil itu kepilih sendiri pas game-nya jalan.
- **Dukungan protokol DSX**: nerima perintah mod lewat UDP port `6969`, sama seperti DSX.
- **Lampu**: warna lightbar, lampu pemain, dan lampu mic.
- **Tes getar**: buat ngecek motor getarnya masih sehat.
- **USB dan Bluetooth**: dua-duanya didukung, termasuk baca sisa baterai.

## Cara pakenya gimana?

Sebelum mulai, siapin dulu yang ini.

- Windows 10 atau 11
- [Node.js](https://nodejs.org) versi 24 ke atas
- DualSense, nyambung lewat USB atau Bluetooth

Kalo udah siap, tinggal ikutin langkah ini.

1. Buka terminal di folder proyek ini.
2. Install dulu dependensinya pake `npm install`
3. Buka Pelatuk pake `npm start`
4. Nyalain controller. Tulisan di pojok kanan atas bakal berubah jadi nama controller dan sisa baterainya.
5. Pilih profil di kiri, atau geser slider-nya sambil neken trigger buat ngerasain bedanya.

Kalo lu mau sekalian nyobain mod, lanjut ke sini.

1. Tutup DSX kalo lagi kebuka.
2. Pasang mod DSX-nya ke game seperti petunjuk si pembuat mod.
3. Biarin Pelatuk tetap kebuka, lalu jalanin game-nya.

Kalo mod-nya kerja, bakal muncul tulisan "Ada mod yang lagi ngatur controller" di bagian atas app.

## Hasil uji RDR2 di PC

Dalam tes Bluetooth, input DualShock 4 dan Xbox 360 berfungsi. Xbox menerima getaran dari game. Pada sesi DS4, getaran simulasi berhasil tapi getaran dari game belum terdeteksi. Saat berkuda, getaran belum terasa di kedua mode. Untuk bermain dengan getaran, coba Xbox 360 dulu. Nonaktifkan emulasi untuk kembali ke mode native.

## Feedback RDR2

Aktifkan DualShock 4 virtual saat RDR2.exe berjalan. Pilih salah satu mode di **Feedback RDR2**.

- **PS4 · Asli dari game** dipilih saat aplikasi dibuka. Pelatuk meneruskan kedua motor dan warna dari DS4 virtual. L2 dan R2 bebas, termasuk saat profil punya tahanan.
- **Game + trigger** juga menerjemahkan sinyal motor kiri dan kanan menjadi getaran L2 dan R2. Tanpa sinyal getaran, trigger bebas.
- **Tekanan adaptif** memakai dua tingkat tahanan berdasarkan kedalaman tekan dan pulsa 110 ms saat ada getaran yang cukup kuat.
- **Ikuti profil** memakai setelan trigger dan lampu dari profil.

Panel menghitung awal getaran dari perangkat virtual. Tes getar manual tidak dihitung. Pelatuk tidak mengenali aktivitas karakter, tidak bisa membedakan aplikasi pengirim, dan tidak membuat getaran untuk kejadian yang tidak mengirim sinyal. Mod DSX tetap punya prioritas untuk trigger dan lampu.

## DualShock 4 virtual (eksperimental)

Pakai setup yang sama dengan Xbox di bawah. Pilih **DualShock 4** di **Controller virtual**, lalu klik **Aktifkan**. Matikan emulasi sebelum ganti mode. Tombol Create jadi Share. Klik touchpad diteruskan terpisah dari Share. Gestur sentuh dan gyro belum diteruskan. Ikon tombol mengikuti dukungan game dan setelan Steam Input.

## Main game XInput tanpa DSX (eksperimental)

Kalo game lu cuma kenal controller Xbox, Pelatuk bisa nerusin tombol, stik dan trigger DualSense ke Xbox 360 virtual. Getaran dari game juga diterusin ke DualSense. Profil adaptive trigger tetap bisa lu atur di Pelatuk.

1. Siapin Python dan ViGEmBus di Windows. Setelah `npm install`, jalanin `npm run setup:xbox` sekali di folder Pelatuk. Ini nyiapin vgamepad di `dist/xbox-env` tanpa memasang driver.
2. Tutup DSX dan Xbox-RDR2.cmd. Buka Pelatuk lewat `npm start`, sambungin DualSense, lalu klik **Aktifkan** setelah memilih **Xbox 360** di bagian **Controller virtual**.
3. Tekan Win+R, ketik `joy.cpl`, buka properti Xbox 360 dan tes tombol. Baru buka game. Kalo input dobel, coba matiin Steam Input khusus game itu. Pelatuk belum nyembunyiin controller fisik.
4. Klik **Nonaktifkan** atau tutup Pelatuk buat melepas controller virtual. Emulasi selalu mati waktu aplikasi baru dibuka.

Buat ngetes tanpa DualSense, tutup game dan emulator lain lalu jalanin `npm run test:xbox`. Tes ini membuat controller sementara dan mengirim input simulasi ke Windows.

## Kalo ada yang nggak jalan

**controller nggak kedetect?**
Jalanin `npm run cek`. Perintah itu nyari controller, ngubah lightbar jadi hijau, dan bikin trigger berat selama 4 detik. Kalo tulisannya "Nggak ketemu", controllernya kemungkinan lagi tidur: tekan tombol PS, atau colok ulang kabelnya.

**tulisan "Mod" jadi merah?**
Port `6969` lagi dipake app lain, biasanya DSX yang masih jalan. Tutup dulu, lalu buka ulang Pelatuk.

**trigger nggak kerasa di dalam game?**
Game atau Steam Input bisa aja ikut ngirim perintah ke controller dan nimpa punya kita. Coba matiin Steam Input buat game itu, atau matiin fitur DualSense bawaan game-nya.

**mod-nya nggak ngefek sama sekali?**
Pastikan Pelatuk udah kebuka sebelum game jalan. Sebagian mod nyari nomor port di file buatan DSX. Pelatuk belum bikin file itu, jadi mod yang nggak otomatis nyoba port `6969` belum bisa kepake.

**trigger tetap berat setelah app ditutup paksa?**
Buka Pelatuk lagi lalu tutup dengan normal, atau matiin controllernya sebentar.

## Di balik layar

- **[Electron](https://www.electronjs.org) + TypeScript** buat app dan tampilannya.
- **[node-hid](https://github.com/node-hid/node-hid)** buat ngobrol langsung sama controller.
- **[esbuild](https://esbuild.github.io)** buat ngebungkus kodenya.

Cara kerjanya singkat aja: Windows nggak punya "bahasa" standar buat adaptive trigger, jadi Pelatuk ngirim perintahnya langsung ke controller dalam format aslinya. Buat mod, Pelatuk dengerin pesan di `127.0.0.1:6969` (cuma dari komputer ini sendiri), nerjemahin isinya, lalu nerusin ke controller.

Kalo mau ikut ngoprek:

- `npm test` buat jalanin tes otomatis
- `npm run typecheck` buat cek tipe
- `npm run smoke` buat buka app, ngirim paket mod pura-pura, lalu nutup sendiri

## Yang perlu lu tahu

- Kalo nemu masalah, kabarin nama game, jenis koneksi, dan setelan Steam Input yang lu pake.
- Baru bisa megang satu controller.
- Emulasi Xbox 360 masih eksperimental dan perlu satu slot XInput kosong.
- Belum bisa masang atau nyopot file mod dari dalam app. Pasang mod-nya masih manual.
- App harus tetap kebuka selama main. Belum bisa ngumpet di pojok taskbar.
- Belum ada installer `.exe`. Sementara ini dijalanin dari kode sumbernya.
- Beberapa mode lama DSX (VerySoft, Medium, Choppy, dan kawan-kawannya) masih pendekatan, jadi rasanya bisa beda dikit.
- Haptic detail ala PS5 nggak termasuk. Itu sebenernya sinyal audio, urusannya lain lagi.
- DualSense Edge dikenali, tapi belum pernah dicoba.

Riwayat perubahan ada di [CHANGELOG.md](CHANGELOG.md).

## Kedepannya mau dibawa ke mana?

Sebenernya tujuan akhir gua simpel. Gua pengen lu bisa colok controller PS5 ke PC, buka game favorit lu, dan langsung nikmatin fitur-fitur yang selama ini jarang kepake.

Tanpa harus ribet nyari mod tiap ganti game.

Masih panjang sih jalannya, tapi ini beberapa hal yang pengen gua kerjain.

- [x] Adaptive trigger lewat USB dan Bluetooth
- [x] Custom profile buat masing-masing game
- [x] Ganti profil otomatis pas game dibuka
- [x] Dukungan protokol mod DSX
- [ ] Testing langsung di berbagai game
- [ ] Database game dan profil dari komunitas
- [ ] Download dan install mod langsung dari Pelatuk
- [ ] Dynamic adaptive trigger lewat game telemetry
- [ ] Haptic feedback berdasarkan audio game
- [x] Emulasi Xbox 360 eksperimental di Windows
- [ ] Installer Windows
- [ ] Universal adaptive trigger tanpa perlu mod per game *(masih tahap riset)*

Kalo lu punya ide, nemu bug, atau pengen bantu ngembangin Pelatuk, langsung aja [buka issue](https://github.com/Kazakhzy/Pelatuk/issues) atau bikin pull request. Gua bakal seneng banget kalo project ini bisa berkembang bareng komunitas.

## Catatan

- **Pake dengan bijak.** Hati-hati di game online yang punya anti-cheat, lebih aman dipake di game single-player.
- **Bukan produk resmi.** Pelatuk nggak dibuat, didukung, atau berafiliasi dengan Sony Interactive Entertainment maupun pembuat DSX.
- **Merek dagang.** "DualSense" dan "PlayStation" itu merek dagang Sony Interactive Entertainment. "DSX" milik pembuatnya. Disebut di sini cuma buat ngejelasin kecocokan.
- **Makasih buat** Nielk1 atas dokumentasi efek trigger-nya, para penulis driver `hid-playstation` di Linux dan SDL yang jadi acuan format laporan controller, serta komunitas pembuat mod yang bikin semua ini ada gunanya.
- **Lisensi:** [MIT](LICENSE).
