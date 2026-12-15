/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/*
 * Medidor do Gain Rank. Quem mede é a base, não o agente: no backtest o agente só manda os sinais, e a base
 * simula a entrada na ABERTURA do candle seguinte, aplica custo e calcula resultado, drawdown e acerto.
 * A conta simulada e o backtest usam a mesma régua (criarConta) e o mesmo custo por lado.
 */
const HG = require('../app/sdk/hidra-grafico.js');
const { nocional, custoDe } = HG;

const r2 = v => Math.round(v * 100) / 100;
/** Resultado da posição se saísse no preço dado, já com o custo da entrada e o da saída. */
const liquido = (p, preco, pct) => nocional((preco - p.entrada.preco) * p.dir, p.qtd, p.ativo) - custoDe(p, preco, pct); /* sem arredondar: a soma é que arredonda */

/**
 * Acompanha o saldo e a pior queda em relação ao melhor saldo. Só guarda quedas cada vez mais fundas: uma queda
 * menor, depois de um topo maior, nunca é a pior, qualquer que seja o capital.
 */
function criarCurva(d) {
  const c = { topo: d && d.topo || 0, quedas: d && d.quedas || [], mudou: false };
  c.passar = v => {
    if (v > c.topo) { c.topo = v; c.mudou = true; }
    const q = v - c.topo, u = c.quedas[c.quedas.length - 1];
    if (q < (u ? u.queda : 0)) { if (u && u.topo === c.topo) u.queda = q; else c.quedas.push({ topo: c.topo, queda: q }); c.mudou = true; }
  };
  c.pior = capital => c.quedas.reduce((m, x) => Math.min(m, x.queda / (capital + x.topo)), 0);
  return c;
}

/**
 * Uma conta (um agente numa moeda). O capital é o pico de dinheiro em uso ao mesmo tempo. Há duas curvas: a das
 * operações encerradas, que se refaz pelas mensagens da mesa, e a marcada a mercado, com os preços que a base viu
 * enquanto as posições estavam abertas. marcada: o que foi guardado dessa segunda curva.
 */
function criarConta({ marcada } = {}) {
  let saldo = 0, emUso = 0, capital = 0, ops = 0, certos = 0, custos = 0;
  const feita = criarCurva(), mercado = criarCurva(marcada);
  return {
    mercado,
    abrir(p) { emUso += nocional(p.entrada.preco, p.qtd, p.ativo); capital = Math.max(capital, emUso); },
    fechar(p, pct) {
      const v = liquido(p, p.saida.preco, pct); emUso -= nocional(p.entrada.preco, p.qtd, p.ativo);
      saldo += v; custos += custoDe(p, p.saida.preco, pct); ops++; if (v > 0) certos++; feita.passar(saldo);
    },
    /** aberto: resultado líquido das posições abertas agora */
    marcar(aberto) { mercado.passar(saldo + aberto); },
    metricas(aberto = 0) {
      return { ops, resultado: HG.dinheiro(saldo + aberto), aberto: HG.dinheiro(aberto), custo: HG.dinheiro(custos), capital: HG.dinheiro(capital), res: r2(capital ? (saldo + aberto) / capital * 100 : 0),
        dd: r2(Math.min(feita.pior(capital), mercado.pior(capital)) * 100), ac: ops ? Math.round(certos / ops * 100) : 0 };
    },
  };
}
/** O pior preço do candle para a posição. No candle da entrada só vale o fechamento: o resto pode ser de antes. */
const piorPreco = (p, c) => (c.t > p.entrada.t ? (p.dir > 0 ? c.l : c.h) : c.c);

/**
 * @param {{ativo, candles, sinais:Array<{t:number,lado:'compra'|'venda'|'sair',stopLoss?:number,stopGain?:number}>, qtd:number, custoPct?:number}} o
 * Devolve também "ignorados": [{motivo, quantos}], os sinais que não viraram operação.
 */
function backtest({ ativo, candles, sinais, qtd, custoPct = HG.CUSTO_PCT }) {
  const a = HG.definirAtivo(ativo), porT = new Map(), fora = new Map(), lista = Array.isArray(sinais) ? sinais : [];
  const ignorar = (codigo, motivo, quantos = 1) => { const x = fora.get(codigo) || { motivo, quantos: 0 }; x.quantos += quantos; fora.set(codigo, x); };
  if (lista.length > 5000) ignorar('demais', 'passou de 5000 sinais', lista.length - 5000);
  const tempos = new Set(candles.map(c => c.t)), ultimo = candles.length ? candles[candles.length - 1].t : 0;
  lista.slice(0, 5000).forEach(s => {
    if (!s || !Number.isFinite(s.t) || !['compra', 'venda', 'sair'].includes(s.lado)) return ignorar('formato', 'o sinal precisa de "t" (ms) e de "lado" (compra, venda ou sair)');
    if (!tempos.has(s.t)) return ignorar('tempo', 'o horário do sinal não é o de nenhum candle medido');
    if (s.t === ultimo && s.lado !== 'sair') return ignorar('fim', 'sinal no último candle: ainda não há o candle seguinte para entrar');
    porT.set(s.t, s);
  });
  const conta = criarConta(); let p = null;
  const fechar = () => { conta.fechar(p, custoPct); conta.marcar(0); p = null; };
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i], s = porT.get(candles[i - 1].t);
    /* o sinal nasce no fechamento do candle anterior; a execução é na abertura deste */
    if (s && p && (s.lado === 'sair' || s.lado !== p.lado)) { p.encerrar(c.o, c.t, 'sinal'); fechar(); }
    if (s && !p && (s.lado === 'compra' || s.lado === 'venda')) {
      try { p = HG.abrirPosicao({ agente: { k: 'teste' }, ativo: a, lado: s.lado, qtd, entrada: { preco: c.o, t: c.t - 1 }, stopLoss: s.stopLoss, stopGain: s.stopGain }); conta.abrir(p); }
      catch (e) { p = null; ignorar(e.codigo || 'erro', e.codigo === 'stop_lado' ? 'o preço de entrada já estava além do stop, ou o stop está do lado errado' : e.message); }
    }
    if (p) { p.atualizar(c); if (p.saida) fechar(); else { conta.marcar(liquido(p, p.dir > 0 ? c.l : c.h, custoPct)); conta.marcar(liquido(p, c.c, custoPct)); } }
  }
  if (p) { const u = candles[candles.length - 1]; p.encerrar(u.c, u.t, 'fim do teste'); fechar(); }
  return { ...conta.metricas(), moeda: a.moeda, ignorados: [...fora.values()] };
}
module.exports = { backtest, criarConta, liquido, piorPreco, nocional, custoDe };
