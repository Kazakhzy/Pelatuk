@echo off
cd /d "%~dp0"
if not exist dist mkdir dist
echo Buka RDR2 dari Steam. Menunggu maksimal 15 menit. Ctrl+C untuk batal.
powershell.exe -NoProfile -Command "$end=(Get-Date).AddMinutes(15); do { $game=Get-Process -Name RDR2 -ErrorAction SilentlyContinue | Select-Object -First 1; if ($game) { node scripts/tes-rdr2.ts $game.Id; exit $LASTEXITCODE }; Start-Sleep -Seconds 2 } while ((Get-Date) -lt $end)"
pause
