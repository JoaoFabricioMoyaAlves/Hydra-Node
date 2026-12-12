'use strict';
/* Neon: cotações públicas da Binance + análise calculada em código + operações simuladas. */
const A = HidraAnalise, BASE = 'https://data-api.binance.vision/api/v3/klines';
const NATIVO = { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '1D': '1d', '1S': '1w', '1M': '1M' };
/* tempos que a Binance não tem: monta juntando velas menores */
const JUNTA = { '10m': ['5m', 2], '5h': ['1h', 5], '3M': ['1M', 3], '1A': ['1M', 12] };
const GRAFICOS = [{ simbolo: 'BTCUSDT', tf: '15m', qtd: 0.02 }, { simbolo: 'SOLUSDT', tf: '1h', qtd: 10 }];

const klines = (s, i, n) => hidra.json(BASE + '?symbol=' + encodeURIComponent(s) + '&interval=' + i + '&limit=' + Math.min(1000, n))
  .then(l => l.map(k => ({ t: k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5] })));
function inicio(t, tf) {
  const d = new Date(t);
  if (tf === '3M') return Date.UTC(d.getUTCFullYear(), Math.floor(d.getUTCMonth() / 3) * 3, 1);
  if (tf === '1A') return Date.UTC(d.getUTCFullYear(), 0, 1);
  const ms = HidraGrafico.msDoTempo(tf); return Math.floor(t / ms) * ms;
}
async function candles({ simbolo, tf, n }) {
  if (NATIVO[tf]) return klines(simbolo, NATIVO[tf], n);
  const j = JUNTA[tf]; if (!j) throw new Error('tempo gráfico sem suporte: ' + tf);
  const out = [];
  for (const c of await klines(simbolo, NATIVO[j[0]], n * j[1])) {
    const t = inicio(c.t, tf), u = out[out.length - 1];
    if (u && u.t === t) { u.h = Math.max(u.h, c.h); u.l = Math.min(u.l, c.l); u.c = c.c; u.v += c.v; } else out.push({ ...c, t });
  }
  return out;
}
hidra.fonte(candles);
hidra.ferramenta('analisar', async ({ simbolo, tf }) => { tf = tf || '15m'; return { simbolo, tf, fonte: 'Binance', ...A.resumo(await candles({ simbolo, tf, n: 300 })) }; });
hidra.ferramenta('minhas_posicoes', () => hidra.posicoes());

async function acompanhar(g) {
  const cs = await candles({ simbolo: g.simbolo, tf: g.tf, n: 300 });
  await hidra.marcar({ simbolo: g.simbolo, tf: g.tf, zonas: A.zonas(cs) });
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
  hidra.aCada(60000, async () => { for (const g of GRAFICOS) { await hidra.estado('analisando ' + g.simbolo + ' ' + g.tf); await acompanhar(g); } });
});
