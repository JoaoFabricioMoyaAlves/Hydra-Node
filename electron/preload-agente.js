'use strict';
/* Ponte entre um agente no sandbox e a base. Só dois verbos: pedir algo à base e receber um pedido dela. */
const { contextBridge, ipcRenderer } = require('electron');
let atender = null;
window.addEventListener('error', e => ipcRenderer.send('agente:falha', e.message || 'erro ao carregar o código'), true);
contextBridge.exposeInMainWorld('hidraPonte', {
  async pedir(metodo, params) { const r = await ipcRenderer.invoke('agente:pedir', metodo, params); if (r.erro != null) throw new Error(r.erro); return r.valor; },
  aoReceber(fn) { if (!atender) atender = fn; },
});
ipcRenderer.on('agente:chamar', async (e, { n, metodo, params }) => {
  try { if (!atender) throw new Error('O agente não carregou.'); ipcRenderer.send('agente:resposta', { n, valor: await atender(metodo, params) }); }
  catch (x) { ipcRenderer.send('agente:resposta', { n, erro: String(x && x.message || x) }); }
});
