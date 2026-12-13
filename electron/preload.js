'use strict';
/* Ponte entre a interface e o núcleo. A interface só consegue chamar o que está nesta lista, e nenhuma função devolve segredos. */
const { contextBridge, ipcRenderer } = require('electron');
const FUNCOES = ['estado', 'conversa', 'conversar', 'cancelar', 'opinar', 'definirChave', 'apagarChave', 'apagarSegredo', 'guardarSegredo', 'modelos', 'definirModelo', 'definirIdioma', 'ligarIa', 'desligarIa', 'procurarAgentes', 'habitats', 'escolherHabitat', 'abrirPastaAgentes', 'aprovar', 'revogar', 'pausar', 'configurar', 'candles', 'mesa', 'mudarGrafico', 'removerGrafico', 'instalarPronto', 'responder', 'instalarZip', 'removerAgente', 'carteiras', 'atualizarFuncoes'];
const api = { inicial: ipcRenderer.sendSync('hidra:inicial') };
for (const f of FUNCOES) api[f] = async (...a) => { const r = await ipcRenderer.invoke('hidra:' + f, ...a); if (r.erro != null) throw new Error(r.erro); return r.valor; };
api.aoEvento = fn => { ipcRenderer.on('hidra:evento', (e, d) => fn(d)); };
contextBridge.exposeInMainWorld('hidra', api);
