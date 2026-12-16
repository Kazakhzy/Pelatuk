import { app } from 'electron';
import path from 'node:path';

// Paket Windows berisi bridge mandiri. Build lokal memakai Python di dist.
export function packagedBridge() {
  return app.isPackaged ? path.join(process.resourcesPath, 'bridge', 'PelatukBridge.exe') : undefined;
}
