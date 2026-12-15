@echo off
setlocal
echo Pelatuk - Xbox 360 eksperimental
echo Tutup DSX, Pelatuk lain, dan Tes-RDR2 dulu. Ctrl+C buat berhenti.
cd /d "%~dp0"
sc.exe query ViGEmBus >nul 2>&1
if errorlevel 1 (
  echo ViGEmBus belum terdeteksi. Tidak ada driver yang dipasang.
  goto end
)
if not exist "node_modules\node-hid" (
  echo Jalankan npm install dulu di folder Pelatuk.
  goto end
)
if not exist "dist\xbox-env\Scripts\python.exe" (
  python -m venv dist\xbox-env || goto end
)
set "VGAMEPAD_SKIP_VIGEMBUS_INSTALL=true"
"dist\xbox-env\Scripts\python.exe" -m pip show vgamepad >nul 2>&1
if errorlevel 1 (
  echo Menyiapkan vgamepad di lingkungan lokal Pelatuk...
  "dist\xbox-env\Scripts\python.exe" -m pip install vgamepad==0.2.0 || goto end
)
node scripts\xbox.ts --rdr2
:end
pause
