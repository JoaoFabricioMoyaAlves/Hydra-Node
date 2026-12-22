/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/* Ponte entre a interface e o núcleo. A interface só consegue chamar o que está nesta lista, e nenhuma função devolve segredos. */
const { contextBridge, ipcRenderer } = require('electron');
const FUNCOES = ['janela', 'definirJanela', 'vozEstado', 'vozPreparar', 'vozFalar', 'vozCalar', 'vozOuvir', 'vozDesligar', 'estado', 'conversa', 'conversar', 'cancelar', 'opinar', 'definirChave', 'apagarChave', 'apagarSegredo', 'guardarSegredo', 'modelos', 'definirModelo', 'definirIdioma', 'ligarIa', 'desligarIa', 'procurarAgentes', 'habitats', 'escolherHabitat', 'abrirPastaAgentes', 'aprovar', 'revogar', 'pausar', 'configurar', 'candles', 'mesa', 'mudarGrafico', 'removerGrafico', 'instalarPronto', 'responder', 'instalarZip', 'removerAgente', 'carteiras', 'atualizarFuncoes', 'atualizacao', 'definirAtualizacao', 'procurarAtualizacao', 'reiniciarParaAtualizar'];
const api = { inicial: ipcRenderer.sendSync('hidra:inicial') };
for (const f of FUNCOES) api[f] = async (...a) => { const r = await ipcRenderer.invoke('hidra:' + f, ...a); if (r.erro != null) throw new Error(r.erro); return r.valor; };
api.aoEvento = fn => { ipcRenderer.on('hidra:evento', (e, d) => fn(d)); };
contextBridge.exposeInMainWorld('hidra', api);
