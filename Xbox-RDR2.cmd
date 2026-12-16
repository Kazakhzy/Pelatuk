@echo off
setlocal
echo Pelatuk - Xbox 360 eksperimental
echo Tutup DSX, Pelatuk lain, dan Tes-RDR2 dulu. Ctrl+C buat berhenti.
cd /d "%~dp0"
call scripts\setup-xbox.cmd || goto end
node scripts\xbox.ts --rdr2
:end
pause
