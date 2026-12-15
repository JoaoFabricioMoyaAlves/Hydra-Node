/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/* Sentinela: regras fixas de risco sobre a mesa simulada. */
const DONO = p => (p.agente === 'voce' ? 'Sua posição' : 'A posição de um agente');
async function exposicao() {
  const abertas = (await hidra.posicoes()).filter(p => p.estado === 'aberta'), porMoeda = {};
  abertas.forEach(p => { const m = porMoeda[p.moeda] || (porMoeda[p.moeda] = { valor: 0, resultadoAberto: 0, riscoAteOStop: 0 }); m.valor += p.valor; m.resultadoAberto += p.resultado; m.riscoAteOStop += p.risco || 0; });
  Object.values(porMoeda).forEach(m => Object.keys(m).forEach(k => { m[k] = Math.round(m[k] * 100) / 100; }));
  return { abertas: abertas.length, porMoeda, semStop: abertas.filter(p => p.stopLoss == null).map(p => p.simbolo + ' (' + p.agente + ')'), posicoes: abertas };
}
hidra.ferramenta('exposicao', exposicao);
hidra.aoIniciar(() => hidra.aCada(30000, async () => {
  const e = await exposicao();
  for (const p of e.posicoes) {
    if (p.stopLoss == null && Date.now() - p.desde > 60000) await hidra.publicar({ tipo: 'Alerta', ativo: p.simbolo, importancia: 3, marca: 'semstop:' + p.id, texto: DONO(p) + ' em ' + p.simbolo + ' está sem stop loss' });
    if (p.valor && p.resultado < -p.valor * 0.03) await hidra.publicar({ tipo: 'Alerta', ativo: p.simbolo, importancia: 3, marca: 'perda3:' + p.id, texto: DONO(p) + ' em ' + p.simbolo + ' perde mais de 3% do valor' });
  }
  await hidra.estado(e.abertas ? 'vigiando ' + e.abertas + (e.abertas > 1 ? ' posições' : ' posição') : 'nenhuma posição aberta');
}));
