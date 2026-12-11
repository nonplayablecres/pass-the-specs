// The only bridge between the screens and the computer.
// Screens call window.pts.systemInfo() etc. Nothing else from Node is exposed.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('pts', {
  systemInfo: () => ipcRenderer.invoke('pts:system-info'),
  appInfo: () => ipcRenderer.invoke('pts:app-info'),
  copy: (text) => ipcRenderer.invoke('pts:copy', text),
  reload: () => ipcRenderer.invoke('pts:reload'),
  openRelease: (url) => ipcRenderer.invoke('pts:open', url),
  openUrl: (url) => ipcRenderer.invoke('pts:open', url),
  ports: () => ipcRenderer.invoke('pts:ports'),
  cexSearch: (query) => ipcRenderer.invoke('pts:cex-search', query),
  mediaAccess: (kind) => ipcRenderer.invoke('pts:media-access', kind),
  touchId: (action) => ipcRenderer.invoke('pts:touch-id', action),
  batteryReport: (name) => ipcRenderer.invoke('pts:battery-report', name),
  saveReport: (name, text, replaces) => ipcRenderer.invoke('pts:save-report', { name, text, replaces }),
  macProfiles: () => ipcRenderer.invoke('pts:mac-profiles'),
  savePdf: (name, html) => ipcRenderer.invoke('pts:save-pdf', { name, html }),
  saveFinal: (opts) => ipcRenderer.invoke('pts:save-final', opts),
  openReport: (file) => ipcRenderer.invoke('pts:open-report', file),
  batteryNow: () => ipcRenderer.invoke('pts:battery-now'),
  refocus: () => ipcRenderer.invoke('pts:refocus'),
  factoryReset: () => ipcRenderer.invoke('pts:factory-reset'),
  drives: () => ipcRenderer.invoke('pts:drives'),
  driveScan: (opts) => ipcRenderer.invoke('pts:drive-scan', opts),
  driveSpeed: (opts) => ipcRenderer.invoke('pts:drive-speed', opts),
  driveStop: () => ipcRenderer.invoke('pts:drive-stop'),
  driveFormat: (opts) => ipcRenderer.invoke('pts:drive-format', opts),
  driveCapacity: (opts) => ipcRenderer.invoke('pts:drive-capacity', opts),
  hubBench: () => ipcRenderer.invoke('pts:hub-bench'),
  benchOnline: (opts) => ipcRenderer.invoke('pts:bench-online', opts),
  onDriveProgress: (fn) => {
    const handler = (_e, p) => fn(p);
    ipcRenderer.on('pts:drive-progress', handler);
    return () => ipcRenderer.removeListener('pts:drive-progress', handler);
  },
  linkStatus: () => ipcRenderer.invoke('pts:link-status'),
  linkCode: (code) => ipcRenderer.invoke('pts:link-code', code),
  linkSend: (kind, payload) => ipcRenderer.invoke('pts:link-send', { kind, payload }),
  linked: () => ipcRenderer.invoke('pts:linked'),
  hubInfo: () => ipcRenderer.invoke('pts:hub-info'),
  hubNewCode: () => ipcRenderer.invoke('pts:hub-new-code'),
  onHubInfo: (fn) => { const h = (_e, d) => fn(d); ipcRenderer.on('pts:hub-info', h); return () => ipcRenderer.removeListener('pts:hub-info', h); },
  results: () => ipcRenderer.invoke('pts:results'),
  openFolder: () => ipcRenderer.invoke('pts:open-folder'),
  onLink: (fn) => { const h = (_e, d) => fn(d); ipcRenderer.on('pts:link', h); return () => ipcRenderer.removeListener('pts:link', h); },
  onLinked: (fn) => { const h = (_e, d) => fn(d); ipcRenderer.on('pts:linked', h); return () => ipcRenderer.removeListener('pts:linked', h); },
  onResultAdded: (fn) => { const h = (_e, d) => fn(d); ipcRenderer.on('pts:result-added', h); return () => ipcRenderer.removeListener('pts:result-added', h); },
  phones: () => ipcRenderer.invoke('pts:phones'),
  phoneAction: (serial, what, arg) => ipcRenderer.invoke('pts:phone-action', { serial, what, arg }),
  onPhones: (fn) => { const h = (_e, d) => fn(d); ipcRenderer.on('pts:phones', h); return () => ipcRenderer.removeListener('pts:phones', h); },
  onPhoneEvent: (fn) => { const h = (_e, d) => fn(d); ipcRenderer.on('pts:phone-event', h); return () => ipcRenderer.removeListener('pts:phone-event', h); },
  onPhoneGone: (fn) => { const h = (_e, d) => fn(d); ipcRenderer.on('pts:phone-gone', h); return () => ipcRenderer.removeListener('pts:phone-gone', h); },
  onPhonesError: (fn) => { const h = (_e, d) => fn(d); ipcRenderer.on('pts:phones-error', h); return () => ipcRenderer.removeListener('pts:phones-error', h); },
  onUpdate: (fn) => {
    const handler = (_e, info) => fn(info);
    ipcRenderer.on('pts:update', handler);
    return () => ipcRenderer.removeListener('pts:update', handler);
  }
});
