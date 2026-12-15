/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/* Mobdick: analisa os candles da B3 que a Ponte MT5 entrega à base. */
const A = HidraAnalise;
const GRAFICOS = [{ simbolo: 'WIN$N', tf: '5m', qtd: 5 }, { simbolo: 'PETR4', tf: '1D', qtd: 100 }];
const candles = (simbolo, tf) => hidra.candles({ fonte: 'mt5', simbolo, tf, n: 300 });

hidra.ferramenta('analisar', async ({ simbolo, tf }) => {
  tf = tf || '5m'; const cs = await candles(simbolo, tf);
  if (cs.length < 30) throw new Error('O MetaTrader 5 devolveu poucos candles.');
  return { simbolo, tf, fonte: 'MetaTrader 5', ...A.resumo(cs) };
});
hidra.ferramenta('minhas_posicoes', () => hidra.posicoes());

async function acompanhar(g) {
  const cs = await candles(g.simbolo, g.tf); if (cs.length < 60) return;
  await hidra.marcar({ simbolo: g.simbolo, tf: g.tf, zonas: A.zonas(cs) });
  const s = A.sinaisMedias(cs).pop(), fechado = cs[cs.length - 2];
  if (!s || s.t !== fechado.t) return; /* só age em sinal novo */
  const chave = 'sinal:' + g.simbolo + ':' + g.tf; if (await hidra.gaveta(chave) === s.t) return;
  await hidra.gaveta(chave, s.t);
  await hidra.publicar({ tipo: 'Registro', ativo: g.simbolo + ' ' + g.tf, importancia: 2, marca: chave + ':' + s.t, texto: 'Médias de 9 e 21 cruzaram para ' + (s.lado === 'compra' ? 'cima' : 'baixo') + ' em ' + g.simbolo });
  const aberta = (await hidra.posicoes()).find(p => p.simbolo === g.simbolo && p.estado === 'aberta');
  if (aberta && aberta.lado === s.lado) return;
  if (aberta) await hidra.mesa({ tipo: 'encerrar', id: aberta.id, motivo: 'cruzamento contrário' });
  await hidra.mesa({ tipo: 'abrir', fonte: 'mt5', simbolo: g.simbolo, lado: s.lado, qtd: g.qtd, stopLoss: s.stopLoss, stopGain: s.stopGain });
}
hidra.aoIniciar(() => {
  hidra.aCada(60000, async () => {
    let falha = false;
    for (const g of GRAFICOS) { try { await acompanhar(g); } catch { falha = true; } }
    await hidra.estado(falha ? 'esperando o MetaTrader 5' : 'analisando ' + GRAFICOS.map(g => g.simbolo + ' ' + g.tf).join(' e '));
  });
});
