'use strict';
/* Arauto: lê RSS público e registra só título, horário e link. */
const FONTES = [['InfoMoney', 'https://www.infomoney.com.br/feed/'], ['Agência Brasil', 'https://agenciabrasil.ebc.com.br/rss/economia/feed.xml']];
const simples = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/* importância por palavra do título (sem acento) */
const FORTE = /\b(copom|selic|ipca|fomc|fed|banco central|inflacao|pib|payroll|ibovespa|dolar|juros)\b/;
const FORA = /\b(loteria|lotofacil|lotomania|quina|mega-sena|dia de sorte|dupla sena|timemania|loteca|\+milionaria|super sete)\b/; /* o mesmo canal traz resultado de loteria */
const MEDIO = /\b(petrobras|vale|bitcoin|acoes|bolsa|fiscal|tesouro|petroleo|bancos?)\b/;
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const limpo = s => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&#(x?)([0-9a-f]+);/gi, (m, x, n) => { const c = parseInt(n, x ? 16 : 10); return c > 31 && c < 0x110000 ? String.fromCodePoint(c) : ' '; })
  .replace(/&(\w+);/g, (m, n) => ENT[n] || m).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const campo = (x, n) => limpo((x.match(new RegExp('<' + n + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + n + '>', 'i')) || [])[1]);
let recentes = [];

async function ler([nome, url]) {
  const r = await hidra.buscar(url); if (r.status !== 200) throw new Error(nome + ' respondeu ' + r.status);
  return (r.texto.match(/<item[\s>][\s\S]*?<\/item>/gi) || []).slice(0, 30)
    .map(x => ({ fonte: nome, titulo: campo(x, 'title'), link: campo(x, 'link'), t: Date.parse(campo(x, 'pubDate')) || Date.now() }))
    .filter(n => n.titulo && n.link.startsWith('https://') && !FORA.test(simples(n.titulo)));
}
async function atualizar() {
  await hidra.estado('lendo as fontes');
  const r = await Promise.allSettled(FONTES.map(ler)), ok = r.filter(x => x.status === 'fulfilled');
  recentes = ok.flatMap(x => x.value).sort((a, b) => b.t - a.t);
  if (!recentes.length) throw new Error('nenhuma fonte respondeu');
  for (const n of recentes.filter(x => Date.now() - x.t < 36 * 36e5).slice(0, 25).reverse()) {
    const s = simples(n.titulo);
    await hidra.publicar({ tipo: 'Notícia', ativo: n.fonte, importancia: FORTE.test(s) ? 3 : MEDIO.test(s) ? 2 : 1, texto: n.titulo, link: n.link, marca: n.link, t: n.t });
  }
  await hidra.estado('acompanhando ' + ok.length + (ok.length > 1 ? ' fontes' : ' fonte'));
}
hidra.ferramenta('noticias', async ({ busca, quantas }) => {
  if (!recentes.length) await atualizar();
  const l = recentes.filter(n => !busca || simples(n.titulo).includes(simples(busca))).slice(0, quantas || 12);
  return { total: l.length, noticias: l.map(n => ({ fonte: n.fonte, titulo: n.titulo, link: n.link, quando: new Date(n.t).toLocaleString('pt-BR') })) };
});
hidra.aoIniciar(() => hidra.aCada(10 * 60000, atualizar));
