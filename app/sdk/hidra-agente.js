/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
/*
 * Hydra Node · SDK do agente em JavaScript (contrato 1). A base carrega este arquivo antes do agente, dentro do
 * sandbox, e ele cria o objeto global "hidra". O agente não tem arquivos nem internet: tudo passa pela base.
 * Guia: docs/criar-agente.md
 */
(function (raiz) {
  'use strict';
  const ponte = raiz.hidraPonte, ferramentas = new Map();
  let aoIniciar = null, fonte = null, carteira = null, noticias = null, procurar = null, aoMudarPosicao = null;
  const pedir = (metodo, params) => ponte.pedir(metodo, params || {});
  const hidra = {
    /** Roda uma vez, quando o agente liga. */
    aoIniciar(fn) { aoIniciar = fn; },
    /** Liga uma ferramenta declarada no hidra.json. fn recebe os argumentos e devolve um objeto JSON. */
    ferramenta(nome, fn) { ferramentas.set(nome, fn); },
    /** Para agentes que fornecem cotações: fn({simbolo, tf, n}) devolve os candles. */
    fonte(fn) { fonte = fn; },
    /** Com "conexao": "codigo" em carteira/conexao.json: fn({de}) devolve {saldos, movimentos} no formato do guia. */
    carteira(fn) { carteira = fn; },
    /** Com "conexao": "codigo" em noticias/conexao.json: fn() devolve [{titulo, link, t, resumo, ativo, fonte}]. A base interpreta e registra. */
    noticias(fn) { noticias = fn; },
    /** Com "busca": "codigo" em grafico/conexao.json: fn({texto, n}) devolve os ativos encontrados, cada um com a especificação completa. */
    procurarAtivos(fn) { procurar = fn; },
    /**
     * Avisa quando uma posição sua muda sem ter sido você: fn({tipo, origem, posicao}). tipo: 'stop_loss', 'stop_gain' ou
     * 'encerrar'; origem: 'usuario', ou 'base' quando um stop foi tocado. O que mudou com o agente desligado não é avisado:
     * ao ligar, leia posicoes().
     */
    aoMudarPosicao(fn) { aoMudarPosicao = fn; },
    /** Repete fn a cada ms (mínimo 5 s), sem sobrepor, começando já. Um erro não derruba o agente. */
    aCada(ms, fn) {
      let ocupado = false;
      const rodar = async () => {
        if (ocupado) return; ocupado = true;
        try { await fn(); } catch (e) { console.error(e); hidra.estado('com problema: ' + String(e && e.message || e).slice(0, 60)).catch(() => {}); } finally { ocupado = false; }
      };
      setInterval(rodar, Math.max(5000, ms)); rodar();
    },
    /** Busca uma página num domínio aprovado. Devolve {status, texto}. */
    buscar: (url, opc) => pedir('buscar', Object.assign({ url }, opc)),
    async json(url, opc) { const r = await hidra.buscar(url, opc); if (r.status !== 200) throw new Error('o site respondeu ' + r.status); return JSON.parse(r.texto); },
    candles: p => pedir('candles', p),
    pensar: (mensagens, opc) => pedir('pensar', Object.assign({ mensagens }, opc)),
    publicar: p => pedir('publicar', p),
    estado: texto => pedir('estado', { texto }),
    marcar: p => pedir('marcar', p),
    mesa: p => pedir('mesa', p),
    posicoes: () => pedir('posicoes'),
    medir: p => pedir('medir', p),
    gaveta: (nome, valor) => pedir('gaveta', { nome, valor }),
    ativos: () => pedir('ativos'),
    graficos: () => pedir('graficos'),
  };
  ponte.aoReceber(async (metodo, params) => {
    if (metodo === 'iniciar') { if (aoIniciar) await aoIniciar(params); return true; }
    if (metodo === 'ferramenta') { const f = ferramentas.get(params.nome); if (!f) throw new Error('A ferramenta ' + params.nome + ' não foi ligada pelo agente.'); return f(params.args || {}); }
    if (metodo === 'candles') { if (!fonte) throw new Error('Este agente não fornece cotações.'); return fonte(params); }
    if (metodo === 'procurar') { if (!procurar) throw new Error('Este agente não sabe procurar ativos.'); return procurar(params); }
    if (metodo === 'carteira') { if (!carteira) throw new Error('Este agente não lê carteira.'); return carteira(params); }
    if (metodo === 'noticias') { if (!noticias) throw new Error('Este agente não lê notícias.'); return noticias(params); }
    if (metodo === 'posicao') { if (aoMudarPosicao) try { await aoMudarPosicao(params); } catch (e) { console.error(e); } return true; }
    throw new Error('Pedido desconhecido: ' + metodo);
  });
  raiz.hidra = Object.freeze(hidra);
})(typeof window !== 'undefined' ? window : globalThis);
