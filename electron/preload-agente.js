/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/* Ponte entre um agente no sandbox e a base. Só dois verbos: pedir algo à base e receber um pedido dela. */
const { contextBridge, ipcRenderer } = require('electron');
let atender = null;
contextBridge.exposeInMainWorld('hidraPonte', {
  async pedir(metodo, params) { const r = await ipcRenderer.invoke('agente:pedir', metodo, params); if (r.erro != null) throw new Error(r.erro); return r.valor; },
  aoReceber(fn) { if (!atender) atender = fn; },
  carregou(erro) { ipcRenderer.send('agente:carregou', erro == null ? null : String(erro)); },
});
ipcRenderer.on('agente:chamar', async (e, { n, metodo, params }) => {
  try { if (!atender) throw new Error('O agente não carregou.'); const valor = await atender(metodo, params); if (n) ipcRenderer.send('agente:resposta', { n, valor }); } /* n = 0: aviso, sem resposta */
  catch (x) { if (n) ipcRenderer.send('agente:resposta', { n, erro: String(x && x.message || x) }); }
});
