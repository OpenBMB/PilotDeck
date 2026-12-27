import { contextBridge, ipcRenderer } from 'electron';
import type { CompanionPanel, CompanionRead } from '../../../ui/shared/companion';

// Sandboxed, local-only page. No application preload, URLs, files or generic IPC.
contextBridge.exposeInMainWorld('pico', {
  observe: (listener: (state: unknown) => void) => {
    ipcRenderer.on('pico:state', (_event, state) => listener(state));
    ipcRenderer.send('pico:ready');
  },
  panel: (panel: CompanionPanel) => ipcRenderer.send('pico:panel', panel),
  mini: () => ipcRenderer.send('pico:mini'),
  pin: (id: string) => ipcRenderer.send('pico:pin', id),
  markRead: (results: CompanionRead[]) => ipcRenderer.send('pico:read', results),
  togglePrivacy: () => ipcRenderer.send('pico:privacy'),
  ignore: (ignore: boolean) => ipcRenderer.send('pico:ignore', ignore),
  drag: (phase: string, x: number, y: number) => ipcRenderer.send('pico:drag', phase, x, y),
  open: (id?: string) => ipcRenderer.send('pico:open', id),
  submit: (text: string) => ipcRenderer.invoke('pico:submit', text),
});
