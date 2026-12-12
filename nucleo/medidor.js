'use strict';
/*
 * Medidor do Gain Rank. Quem mede é a base, não o agente: no backtest o agente só manda os sinais, e a base
 * simula a entrada na ABERTURA do candle seguinte, aplica custo e calcula resultado, drawdown e acerto.
 */
const HG = require('../app/sdk/hidra-grafico.js');

const nocional = (preco, qtd, a) => preco / a.tick * a.valorTick * qtd;

/** ops: [{valor, t}] já em ordem. capital: dinheiro de referência. */
function metricas(ops, capital) {
  let saldo = 0, topo = 0, queda = 0, certos = 0;
  ops.forEach(o => { saldo += o.valor; topo = Math.max(topo, saldo); queda = Math.min(queda, (saldo - topo) / (capital + topo)); if (o.valor > 0) certos++; });
  const r = v => Math.round(v * 100) / 100;
  return { ops: ops.length, resultado: r(saldo), capital: r(capital), res: r(capital ? saldo / capital * 100 : 0), dd: r(queda * 100), ac: ops.length ? Math.round(certos / ops.length * 100) : 0 };
}

/**
 * @param {{ativo, candles, sinais:Array<{t:number,lado:'compra'|'venda'|'sair',stopLoss?:number,stopGain?:number}>, qtd:number, custoPct?:number}} o
 */
function backtest({ ativo, candles, sinais, qtd, custoPct = 0.05 }) {
  const a = HG.definirAtivo(ativo), porT = new Map();
  (Array.isArray(sinais) ? sinais.slice(0, 5000) : []).forEach(s => { if (s && Number.isFinite(s.t)) porT.set(s.t, s); });
  const ops = []; let p = null, capital = 0;
  const fechar = () => { const ent = nocional(p.entrada.preco, qtd, a), sai = nocional(p.saida.preco, qtd, a); ops.push({ valor: p.saida.resultado.valor - (ent + sai) * custoPct / 100, t: p.saida.t }); p = null; };
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i], s = porT.get(candles[i - 1].t);
    /* o sinal nasce no fechamento do candle anterior; a execução é na abertura deste */
    if (s && p && (s.lado === 'sair' || s.lado !== p.lado)) { p.encerrar(c.o, c.t, 'sinal'); fechar(); }
    if (s && !p && (s.lado === 'compra' || s.lado === 'venda')) {
      try { p = HG.abrirPosicao({ agente: { k: 'teste' }, ativo: a, lado: s.lado, qtd, entrada: { preco: c.o, t: c.t - 1 }, stopLoss: s.stopLoss, stopGain: s.stopGain }); capital = Math.max(capital, nocional(p.entrada.preco, qtd, a)); }
      catch { p = null; } /* o preço já abriu além do stop: a entrada não acontece */
    }
    if (p) { p.atualizar(c); if (p.saida) fechar(); }
  }
  if (p) { const u = candles[candles.length - 1]; p.encerrar(u.c, u.t, 'fim do teste'); fechar(); }
  return { ...metricas(ops, capital), moeda: a.moeda };
}
module.exports = { backtest, metricas, nocional };
