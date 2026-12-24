'use strict';
/* Bridge between the system page and the desktop shell. It exposes one narrow function to the page: scanning from the
   scanner connected to this computer. The page gets no access to Node or to the file system; the main process checks
   that the request comes from the system itself before it touches the scanner. */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('bregaDesktop', {
  platform: process.platform,
  /* opts: { source: 'flatbed' | 'feeder', color: 'gray' | 'color' | 'bw', dpi: 200 | 300 }
     resolves to { ok: true, pages: [{ type: 'image/jpeg', data: <base64> }] } or { ok: false, error, detail } */
  scan: opts => ipcRenderer.invoke('scanner:scan', opts || {})
});
