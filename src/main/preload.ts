// Jembatan sempit antara tampilan dan proses utama. Tampilan cuma dapat fungsi-fungsi ini.
import { contextBridge, ipcRenderer } from 'electron';
import type { PelatukApi, Snapshot } from '../shared/types.ts';

const api: PelatukApi = {
  getSnapshot: () => ipcRenderer.invoke('snapshot:get'),
  onSnapshot: (listener) => {
    ipcRenderer.on('snapshot', (_event, snapshot: Snapshot) => listener(snapshot));
  },
  saveProfile: (profile) => ipcRenderer.invoke('profile:save', profile),
  createProfile: () => ipcRenderer.invoke('profile:create'),
  deleteProfile: (id) => ipcRenderer.invoke('profile:delete', id),
  selectProfile: (id) => ipcRenderer.invoke('profile:select', id),
  clearMod: () => ipcRenderer.invoke('mod:clear'),
  setRdr2: mode => ipcRenderer.invoke('rdr2:set', mode),
  setXbox: (enabled, mode) => ipcRenderer.invoke('xbox:set', enabled, mode),
  testRumble: (left, right) => ipcRenderer.invoke('rumble:test', left, right),
};

contextBridge.exposeInMainWorld('pelatuk', api);
