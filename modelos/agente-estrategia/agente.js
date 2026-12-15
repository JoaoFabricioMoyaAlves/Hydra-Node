/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/*
 * Modelo de agente que opera: cruzamento de duas médias, com stop e alvo pelo ATR (a oscilação média dos candles).
 * Para usar: aprove o agente e, em Gráficos > Adicionar gráfico, peça ao Diretor um gráfico para ele. Guia: docs/criar-agente.md
 */
const CURTA = 9, LONGA = 21, STOP = 2, ALVO = 3; /* períodos das médias; distância do stop e do alvo, em ATRs */

/* A sua estratégia é esta função: recebe candles e devolve sinais {t, lado, stopLoss, stopGain}. t é o candle FECHADO que
   deu o sinal. O último candle da lista ainda está se formando, e por isso não entra na conta. */
const sinais = cs => HidraAnalise.sinaisMedias(cs, CURTA, LONGA, STOP, ALVO);

async function cuidar(g) {
  const cs = await hidra.candles({ fonte: g.fonte, simbolo: g.simbolo, tf: g.tf, n: 300 });
  if (cs.length < LONGA * 2) return;
  await hidra.marcar({ ...g, zonas: HidraAnalise.zonas(cs) });

  const s = sinais(cs).pop(), fechado = cs[cs.length - 2];
  if (!s || s.t !== fechado.t) return; /* só age no candle que acabou de fechar */
  const marca = ['sinal', g.fonte, g.simbolo, g.tf].join(':');
  if (await hidra.gaveta(marca) === s.t) return; /* já tratou este sinal, mesmo que o programa tenha reiniciado */
  await hidra.gaveta(marca, s.t);

  const aberta = (await hidra.posicoes()).find(p => p.estado === 'aberta' && p.fonte === g.fonte && p.simbolo === g.simbolo);
  if (aberta && aberta.lado === s.lado) return;
  if (aberta) await hidra.mesa({ tipo: 'encerrar', id: aberta.id, motivo: 'cruzamento contrário' });
  /* a base usa o preço e a hora dela; o agente só diz o lado, a quantidade e os stops */
  await hidra.mesa({ tipo: 'abrir', fonte: g.fonte, simbolo: g.simbolo, lado: s.lado, qtd: g.qtd, stopLoss: s.stopLoss, stopGain: s.stopGain });
}

/* a mesma regra no histórico: quem simula, desconta o custo e calcula é a base */
async function medir(g) {
  const cs = await hidra.candles({ fonte: g.fonte, simbolo: g.simbolo, tf: g.tf, n: 1000 });
  const r = await hidra.medir({ nome: 'Médias ' + CURTA + '/' + LONGA + ' · ' + g.simbolo + ' ' + g.tf, fonte: g.fonte, simbolo: g.simbolo, tf: g.tf, n: 1000, qtd: g.qtd, sinais: sinais(cs) });
  return { simbolo: g.simbolo, tf: g.tf, periodo: r.periodo, operacoes: r.ops, resultado_pct: r.res, drawdown_pct: r.dd, acerto_pct: r.ac, ignorados: r.ignorados };
}

hidra.ferramenta('minhas_posicoes', () => hidra.posicoes());
hidra.ferramenta('backtest', async () => { const l = []; for (const g of await hidra.graficos()) l.push(await medir(g)); return l; });

/* um stop foi tocado, ou você mexeu na posição dele pela tela */
hidra.aoMudarPosicao(async ({ tipo, origem, posicao }) => {
  await hidra.estado(tipo === 'encerrar' ? posicao.simbolo + ' encerrada: ' + posicao.saida.motivo.replace('_', ' ') : (origem === 'usuario' ? 'você' : 'a base') + ' mudou o stop de ' + posicao.simbolo);
});

hidra.aoIniciar(() => {
  hidra.aCada(60000, async () => {
    const gs = await hidra.graficos(), hoje = new Date().toDateString();
    if (!gs.length) return hidra.estado('esperando um gráfico: Gráficos > Adicionar gráfico');
    for (const g of gs) {
      await hidra.estado('acompanhando ' + g.simbolo + ' ' + g.tf);
      await cuidar(g);
      const marca = ['medido', g.fonte, g.simbolo, g.tf].join(':');
      if (await hidra.gaveta(marca) !== hoje) { await medir(g); await hidra.gaveta(marca, hoje); }
    }
  });
});
