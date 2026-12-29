import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('byteforgeAPI', {
  getAlwaysOnTop: (): Promise<boolean> => ipcRenderer.invoke('window:get-always-on-top'),
  setAlwaysOnTop: (value: boolean): Promise<boolean> =>
    ipcRenderer.invoke('window:set-always-on-top', value),
  writeClipboard: (text: string): Promise<boolean> =>
    ipcRenderer.invoke('clipboard:write-text', text),
  readClipboard: (): Promise<string> => ipcRenderer.invoke('clipboard:read-text'),
  getPlatform: (): Promise<string> => ipcRenderer.invoke('app:get-platform'),
});
