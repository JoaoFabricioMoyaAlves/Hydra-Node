/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/* Lupa: calcula os sinais; a base simula e mede. */
const A = HidraAnalise;
const EST = { medias: ['Médias 9/21', cs => A.sinaisMedias(cs)], rompimento: ['Rompimento 20', cs => A.sinaisRompimento(cs)] };

async function testar({ simbolo, tf, estrategia }) {
  tf = tf || '1h'; const e = EST[estrategia]; if (!e) throw new Error('estratégia desconhecida');
  const at = (await hidra.ativos()).find(a => a.simbolo === simbolo && a.fonte);
  if (!at) throw new Error('não há cotações de ' + simbolo + ': confira se o agente que fornece esse ativo foi aprovado');
  const cs = await hidra.candles({ fonte: at.fonte, simbolo, tf, n: 1000 }); if (cs.length < 100) throw new Error('poucos candles para testar');
  const r = await hidra.medir({ nome: e[0] + ' · ' + simbolo + ' ' + tf, fonte: at.fonte, simbolo, tf, n: 1000, sinais: e[1](cs), qtd: 1 });
  return { estrategia: e[0], simbolo, tf, periodo: r.periodo, operacoes: r.ops, resultado_pct: r.res, drawdown_pct: r.dd, acerto_pct: r.ac, custo: '0,05% por lado' };
}
hidra.ferramenta('ativos', async () => (await hidra.ativos()).map(a => ({ simbolo: a.simbolo, nome: a.nome })));
hidra.ferramenta('backtest', testar);
hidra.aoIniciar(() => hidra.aCada(5 * 60000, async () => {
  const at = (await hidra.ativos()).find(a => a.fonte); if (!at) return hidra.estado('esperando um agente que forneça cotações');
  const hoje = new Date().toDateString(); if (await hidra.gaveta('dia') === hoje) return hidra.estado('testes do dia prontos');
  await hidra.estado('rodando backtests em ' + at.simbolo);
  for (const estrategia of Object.keys(EST)) {
    const r = await testar({ simbolo: at.simbolo, tf: '1h', estrategia });
    await hidra.publicar({ tipo: 'Registro', ativo: at.simbolo + ' 1h', importancia: 1, marca: hoje + estrategia, texto: 'Backtest de ' + r.estrategia + ' (' + r.periodo + '): ' + String(r.resultado_pct).replace('.', ',') + '% em ' + r.operacoes + ' operações' });
  }
  await hidra.gaveta('dia', hoje); await hidra.estado('testes do dia prontos');
}));
