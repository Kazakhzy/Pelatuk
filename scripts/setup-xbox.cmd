@echo off
setlocal
cd /d "%~dp0.."
sc.exe query ViGEmBus >nul 2>&1
if errorlevel 1 (
  echo ViGEmBus belum terdeteksi. Tidak ada driver yang dipasang.
  exit /b 1
)
if not exist "node_modules\node-hid" (
  echo Jalankan npm install dulu di folder Pelatuk.
  exit /b 1
)
if not exist "dist\xbox-env\Scripts\python.exe" (
  python -m venv dist\xbox-env || exit /b 1
)
set "VGAMEPAD_SKIP_VIGEMBUS_INSTALL=true"
"dist\xbox-env\Scripts\python.exe" -m pip show vgamepad >nul 2>&1
if errorlevel 1 (
  echo Menyiapkan vgamepad di lingkungan lokal Pelatuk...
  "dist\xbox-env\Scripts\python.exe" -m pip install vgamepad==0.2.0 || exit /b 1
)
"dist\xbox-env\Scripts\python.exe" -c "import vgamepad"
exit /b %errorlevel%
