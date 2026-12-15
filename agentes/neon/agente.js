/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/* Neon: busca de ativos, análise calculada em código e operações simuladas. */
const A = HidraAnalise, API = 'https://data-api.binance.vision/api/v3/';
const GRAFICOS = [{ simbolo: 'BTCUSDT', tf: '15m', qtd: 0.02 }, { simbolo: 'SOLUSDT', tf: '1h', qtd: 10 }];
/* os candles vêm da base, pelo documento grafico/conexao.json */
const candles = p => hidra.candles({ fonte: 'binance', ...p });

/* busca de ativos: a lista de nomes é pequena (a de regras passa de 2 MB); as regras só dos pares que serão mostrados */
const HORA = 36e5, REGRAS = new Map(); let nomes = [], nomesEm = 0;
async function regras(pares) {
  const faltam = pares.filter(s => !(REGRAS.get(s) && Date.now() - REGRAS.get(s).em < 6 * HORA));
  if (faltam.length) {
    const r = await hidra.json(API + 'exchangeInfo?showPermissionSets=false&symbols=' + encodeURIComponent(JSON.stringify(faltam)));
    for (const x of r.symbols) {
      const f = t => (x.filters || []).find(i => i.filterType === t) || {}, tick = Number(f('PRICE_FILTER').tickSize), passo = Number(f('LOT_SIZE').stepSize);
      const serve = x.status === 'TRADING' && x.isSpotTradingAllowed !== false && tick > 0 && passo > 0;
      REGRAS.set(x.symbol, { em: Date.now(), ativo: serve ? { simbolo: x.symbol, nome: x.baseAsset + ' / ' + x.quoteAsset, tick, valorTick: tick, moeda: x.quoteAsset, unidade: x.baseAsset, passoQtd: passo } : null });
    }
  }
  return pares.map(s => (REGRAS.get(s) || {}).ativo).filter(Boolean);
}
async function procurar({ texto, n }) {
  const q = String(texto).toUpperCase().replace(/[^\p{L}\p{N}]/gu, ''); if (!q) return [];
  if (Date.now() - nomesEm > HORA) { nomes = (await hidra.json(API + 'ticker/price')).map(x => x.symbol); nomesEm = Date.now(); }
  /* primeiro o par exato, depois o que começa com o texto; em dólar antes das outras moedas */
  const nota = s => (s === q ? 0 : s === q + 'USDT' ? 1 : (s.startsWith(q) ? 2 : 4) + (s.endsWith('USDT') ? 0 : 1));
  const pares = nomes.filter(s => s.includes(q)).sort((a, b) => nota(a) - nota(b) || a.length - b.length || (a < b ? -1 : 1)).slice(0, 50);
  return pares.length ? (await regras(pares)).slice(0, n || 30) : [];
}
hidra.procurarAtivos(procurar);
hidra.ferramenta('analisar', async ({ simbolo, tf }) => { tf = tf || '15m'; return { simbolo, tf, fonte: 'Binance', ...A.resumo(await candles({ simbolo, tf, n: 300 })) }; });
hidra.ferramenta('minhas_posicoes', () => hidra.posicoes());

async function acompanhar(g, opera) {
  const cs = await candles({ simbolo: g.simbolo, tf: g.tf, n: 300 });
  await hidra.marcar({ simbolo: g.simbolo, tf: g.tf, zonas: A.zonas(cs) });
  if (!opera) return; /* nos gráficos que o usuário adicionou, só marca suporte e resistência */
  const s = A.sinaisMedias(cs).pop(), fechado = cs[cs.length - 2];
  if (!s || s.t !== fechado.t) return; /* só age em sinal novo, no candle que acabou de fechar */
  const chave = 'sinal:' + g.simbolo + ':' + g.tf; if (await hidra.gaveta(chave) === s.t) return;
  await hidra.gaveta(chave, s.t);
  await hidra.publicar({ tipo: 'Registro', ativo: g.simbolo + ' ' + g.tf, importancia: 2, marca: chave + ':' + s.t, texto: 'Médias de 9 e 21 cruzaram para ' + (s.lado === 'compra' ? 'cima' : 'baixo') + ' em ' + g.simbolo });
  const aberta = (await hidra.posicoes()).find(p => p.simbolo === g.simbolo && p.estado === 'aberta');
  if (aberta && aberta.lado === s.lado) return;
  if (aberta) await hidra.mesa({ tipo: 'encerrar', id: aberta.id, motivo: 'cruzamento contrário' });
  await hidra.mesa({ tipo: 'abrir', simbolo: g.simbolo, lado: s.lado, qtd: g.qtd, stopLoss: s.stopLoss, stopGain: s.stopGain });
}
hidra.aoIniciar(() => {
  hidra.aCada(60000, async () => { for (const g of (await hidra.graficos()).filter(x => x.fonte === 'binance')) { await hidra.estado('analisando ' + g.simbolo + ' ' + g.tf); await acompanhar(g, GRAFICOS.some(x => x.simbolo === g.simbolo && x.tf === g.tf)); } });
});
