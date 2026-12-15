/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/*
 * conexao.json: o documento que diz à base como ler um gráfico, uma carteira ou notícias, sem código. Aqui ficam a
 * conferência de cada pedido do documento e a leitura da resposta (JSON ou RSS) no formato padrão do Hydra Node.
 * Nada aqui usa a rede: quem busca é rede.js, só nos domínios do documento, que o usuário vê antes de aprovar.
 *   {simbolo}  chaves simples: parâmetro que a base preenche       {{NOME}}  chaves duplas: variável do cofre
 */
const HG = require('../app/sdk/hidra-grafico.js');

const VARIAVEL = /\{\{([A-Z][A-Z0-9_]{1,63})\}\}/g, NOME_VAR = /^[A-Z][A-Z0-9_]{1,63}$/;
const obj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const PARAMETROS = { candles: ['simbolo', 'tf', 'n', 'de', 'ate'], busca: ['texto', 'n'], saldos: ['agora'], movimentos: ['agora', 'de'], noticias: ['agora', 'de'] };
const CAMPOS = {
  candles: { obrig: ['t', 'c'], livres: ['o', 'h', 'l', 'v'] },
  busca: { obrig: ['simbolo', 'tick', 'valorTick'], livres: ['nome', 'moeda', 'unidade', 'passoQtd'] },
  saldos: { obrig: ['ativo', 'qtd'], livres: ['preco', 'valor', 'resultado'] },
  movimentos: { obrig: ['t'], livres: ['id', 'tipo', 'ativo', 'qtd', 'preco', 'valor', 'resultado', 'custo', 'detalhe'] },
  noticias: { obrig: ['titulo', 'link'], livres: ['t', 'ativo', 'resumo'] },
};
const DATAS = ['ms', 's', 'aaaa-mm-dd', 'dd/mm/aaaa'];
const CHAVES = ['url', 'cabecalhos', 'lista', 'colunas', 'campos', 'padrao', 'datas', 'fuso', 'assinatura', 'maximo', 'folga', 'tipos', 'nome', 'tipo'];

/** Domínio escrito no endereço, ou ''. Um parâmetro nunca escolhe o site. */
const dominioDe = url => { const m = /^https:\/\/([a-z0-9.-]+)(?:[/?]|$)/.exec(String(url)); return m ? m[1] : ''; };
/** Nomes das variáveis do cofre que um pedido usa. */
function variaveisDe(p) {
  const l = new Set(), ver = t => { for (const m of String(t).matchAll(VARIAVEL)) l.add(m[1]); };
  ver(p.url); Object.values(p.cabecalhos || {}).forEach(ver); if (p.assinatura) l.add(p.assinatura.segredo);
  return [...l];
}

/** Confere um pedido do documento e devolve os erros. fim: candles, busca, saldos, movimentos ou noticias. onde: nome do item na mensagem. */
function conferirPedido(p, fim, onde) {
  if (!obj(p)) return [onde + ' precisa ser um objeto.'];
  const erros = [], e = t => erros.push(onde + ': ' + t);
  Object.keys(p).filter(k => !CHAVES.includes(k)).forEach(k => e('campo desconhecido "' + k + '".'));
  if (typeof p.url !== 'string' || p.url.length > 600 || !dominioDe(p.url)) e('"url" precisa começar com https:// e um domínio escrito por extenso.');
  else {
    const vale = PARAMETROS[fim];
    for (const m of p.url.replace(VARIAVEL, '').matchAll(/\{([^{}]*)\}/g)) if (!vale.includes(m[1])) e('parâmetro desconhecido {' + m[1] + '}. Aqui valem: ' + vale.map(x => '{' + x + '}').join(', ') + '.');
    if (p.url.split('?')[0].includes('{{')) e('uma variável do cofre só pode ficar depois do "?" ou em "cabecalhos".');
  }
  const cab = p.cabecalhos;
  if (cab != null && (!obj(cab) || Object.keys(cab).length > 10 || Object.entries(cab).some(([k, v]) => !/^[\w-]{1,60}$/.test(k) || typeof v !== 'string' || v.length > 300))) e('"cabecalhos" precisa ser um objeto de textos.');
  if (p.datas != null && !DATAS.includes(p.datas)) e('"datas" precisa ser uma de: ' + DATAS.join(', ') + '.');
  if (p.fuso != null && !/^[+-]\d\d:\d\d$/.test(p.fuso)) e('"fuso" precisa ser como "-03:00".');
  if (p.maximo != null && !(Number.isInteger(p.maximo) && p.maximo >= 2 && p.maximo <= 5000)) e('"maximo" precisa ser um número inteiro de 2 a 5000.');
  if (p.folga != null && !(p.folga >= 1 && p.folga <= 10)) e('"folga" precisa ser um número de 1 a 10.');
  const as = p.assinatura;
  if (as != null && (!obj(as) || as.tipo !== 'hmac-sha256' || !NOME_VAR.test(as.segredo || '') || [as.hora, as.campo].some(x => x != null && !/^\w{1,40}$/.test(x)))) e('"assinatura" precisa de "tipo": "hmac-sha256" e "segredo" (o nome da variável).');
  if (!erros.length && variaveisDe(p).includes('OPENROUTER_API_KEY')) e('a chave da LLM nunca é entregue a um agente.');
  if (fim === 'noticias' && p.tipo === 'rss') return erros;
  if (p.lista != null && typeof p.lista !== 'string') e('"lista" precisa ser um caminho, como "dados.itens".');
  if (p.tipos != null && !obj(p.tipos)) e('"tipos" precisa ligar cada tipo da API a "entrada" ou "saida".');
  const { obrig, livres } = CAMPOS[fim], pad = obj(p.padrao) ? p.padrao : {}, c = p.campos;
  if (!obj(c)) e('falta "campos": onde está cada informação na resposta.');
  else {
    for (const [k, v] of Object.entries(c)) if (!obrig.includes(k) && !livres.includes(k)) e('campo desconhecido "campos.' + k + '".'); else if (typeof v !== 'string' && !Number.isInteger(v)) e('"campos.' + k + '" precisa ser um caminho.');
    obrig.filter(k => c[k] == null && pad[k] == null).forEach(k => e('falta "campos.' + k + '".'));
  }
  return erros;
}

/* ---------- ler a resposta ---------- */
const numero = v => { if (v == null || v === '' || typeof v === 'boolean' || typeof v === 'object') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
/** "a.b.0" entra em objetos e listas. */
function pegar(o, caminho) { if (caminho == null || caminho === '') return o; let v = o; for (const k of String(caminho).split('.')) { if (v == null || typeof v !== 'object' || !Object.hasOwn(v, k)) return undefined; v = v[k]; } return v; }
/** "free+locked" soma campos. */
const valorEm = (o, caminho) => { const l = String(caminho).split('+'); return l.length === 1 ? pegar(o, caminho) : l.reduce((s, k) => s + (numero(pegar(o, k)) || 0), 0); };
/** Horário em ms a partir do que as APIs mandam: ms, segundos, ISO, "aaaa-mm-dd hh:mm" ou "dd/mm/aaaa hh:mm". Sem hora, é o dia em UTC. */
function lerHora(v, fuso = 'Z') {
  const n = numero(v); if (n != null) return n > 1e14 ? Math.round(n / 1000) : n > 1e11 ? n : Math.round(n * 1000);
  let s = String(v == null ? '' : v).trim(); const br = /^(\d\d)\/(\d\d)\/(\d{4})(.*)$/.exec(s); if (br) s = br[3] + '-' + br[2] + '-' + br[1] + br[4];
  const m = /^(\d{4}-\d\d-\d\d)(?:[T ](\d\d:\d\d)(:\d\d)?(?:\.\d+)?)?$/.exec(s), t = m ? Date.parse(m[1] + 'T' + (m[2] || '00:00') + (m[3] || ':00') + (m[2] ? fuso : 'Z')) : Date.parse(s);
  return Number.isFinite(t) ? t : null;
}
/** Resposta → lista de objetos com os nomes padrão. colunas: a API manda uma lista por campo, em vez de uma lista de itens. */
function linhas(p, dados) {
  const base = pegar(dados, p.lista), c = Object.entries(p.campos);
  if (p.colunas) {
    const cols = c.map(([k, cam]) => [k, pegar(base, cam)]).filter(([, l]) => Array.isArray(l)), n = Math.max(0, ...cols.map(([, l]) => l.length));
    return Array.from({ length: n }, (_, i) => { const o = { ...p.padrao }; for (const [k, l] of cols) if (l[i] != null) o[k] = l[i]; return o; });
  }
  if (!Array.isArray(base)) throw new Error('a resposta não tem uma lista em "' + (p.lista || 'raiz') + '".');
  return base.map(x => { const o = { ...p.padrao }; for (const [k, cam] of c) { const v = valorEm(x, cam); if (v != null) o[k] = v; } return o; });
}
function lerCandles(p, dados) {
  const l = linhas(p, dados).map(x => ({ t: lerHora(x.t, p.fuso), o: numero(x.o), h: numero(x.h), l: numero(x.l), c: numero(x.c), v: numero(x.v) || 0 })).filter(x => x.t != null && x.c != null).sort((a, b) => a.t - b.t);
  /* fonte que só dá o fechamento: cada candle abre no fechamento do anterior */
  l.forEach((x, i) => { if (x.o == null) x.o = i ? l[i - 1].c : x.c; if (x.h == null) x.h = Math.max(x.o, x.c); if (x.l == null) x.l = Math.min(x.o, x.c); });
  return l;
}

/* tempos que a API não tem, montados com velas menores. Só combinações que não dependem do horário do pregão */
const JUNTA = { '5m': ['1m'], '10m': ['5m', '1m'], '15m': ['5m', '1m'], '30m': ['15m', '5m'], '1h': ['30m', '15m'], '5h': ['1h', '30m'], '3M': ['1M'], '1A': ['1M', '3M'] };
const temposDe = g => Object.keys(HG.TEMPOS).filter(t => [t, ...(JUNTA[t] || [])].some(m => Object.hasOwn(g.tempos || {}, m)));
/** Como pedir um tempo: {tf, vezes}. Com vezes > 1, pede velas menores e junta. */
function comoPedir(g, tf) {
  const m = [tf, ...(JUNTA[tf] || [])].find(t => Object.hasOwn(g.tempos, t)); if (!m) throw new Error('A fonte não tem o tempo ' + tf + '.');
  return { tf: m, vezes: Math.round(HG.msDoTempo(tf) / HG.msDoTempo(m)) };
}
function juntar(cs, tf) {
  const ms = HG.msDoTempo(tf), out = [];
  const inicio = t => { const d = new Date(t); return tf === '3M' ? Date.UTC(d.getUTCFullYear(), Math.floor(d.getUTCMonth() / 3) * 3, 1) : tf === '1A' ? Date.UTC(d.getUTCFullYear(), 0, 1) : Math.floor(t / ms) * ms; };
  for (const c of cs) { const t = inicio(c.t), u = out[out.length - 1]; if (u && u.t === t) { u.h = Math.max(u.h, c.h); u.l = Math.min(u.l, c.l); u.c = c.c; u.v += c.v; } else out.push({ ...c, t }); }
  return out;
}

/* ---------- montar o pedido ---------- */
function escreverData(t, como) { if (!como || como === 'ms') return String(t); if (como === 's') return String(Math.floor(t / 1000)); const d = new Date(t).toISOString().slice(0, 10); return como === 'aaaa-mm-dd' ? d : d.split('-').reverse().join('/'); }
/** Endereço com os parâmetros no lugar. As variáveis do cofre continuam como {{NOME}}: só rede.js conhece os valores. */
function montarUrl(p, params) {
  return p.url.split(/(\{\{[A-Z0-9_]+\}\})/).map((parte, i) => (i % 2 ? parte : parte.replace(/\{(\w+)\}/g, (m, k) => (params[k] == null ? '' : encodeURIComponent(['de', 'ate', 'agora'].includes(k) ? escreverData(params[k], p.datas) : String(params[k])))))).join('');
}

/* ---------- notícias: RSS, Atom ou JSON ---------- */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const semMarcas = s => String(s == null ? '' : s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&#(x?)([0-9a-f]+);/gi, (m, x, n) => { const c = parseInt(n, x ? 16 : 10); return c > 31 && c < 0x110000 ? String.fromCodePoint(c) : ' '; })
  .replace(/&(\w+);/g, (m, n) => ENT[n] || m).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
function lerRss(xml) {
  const tag = (x, n) => semMarcas((new RegExp('<' + n + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + n + '>', 'i').exec(x) || [])[1]);
  return (String(xml).match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) || []).slice(0, 60).map(x => ({
    titulo: tag(x, 'title'), link: tag(x, 'link') || semMarcas((/<link[^>]*href="([^"]+)"/i.exec(x) || [])[1]),
    t: Date.parse(tag(x, 'pubDate') || tag(x, 'published') || tag(x, 'updated') || tag(x, 'dc:date')) || null, resumo: (tag(x, 'description') || tag(x, 'summary')).slice(0, 600), ativo: null }));
}
const lerNoticias = (p, texto) => (p.tipo === 'rss' ? lerRss(texto) : linhas(p, JSON.parse(texto)).slice(0, 60).map(x => ({ titulo: semMarcas(x.titulo), link: String(x.link || ''), t: lerHora(x.t, p.fuso), resumo: semMarcas(x.resumo).slice(0, 600), ativo: x.ativo == null ? null : String(x.ativo).slice(0, 30) })))
  .filter(n => n.titulo && n.link.startsWith('https://'));

/* ---------- carteira ---------- */
const ENTRA = /^(?:entrada|compra|buy|b|bid|deposit|dep[oó]sito|in|credit|cr[eé]dito|receive|received|true)$/i, SAI = /^(?:sa[ií]da|venda|sell|s|ask|withdraw|withdrawal|saque|out|debit|d[eé]bito|send|sent|false)$/i;
const ativoDe = v => String(v == null ? '' : v).trim().slice(0, 40);
const lerSaldos = (p, dados) => linhas(p, dados).map(x => ({ ativo: ativoDe(x.ativo), qtd: numero(x.qtd), preco: numero(x.preco), valor: numero(x.valor), resultado: numero(x.resultado) })).filter(x => x.ativo && x.qtd);
/** Todo movimento vira "entrada" (depósito, compra) ou "saida" (saque, venda). */
function lerMovimentos(p, dados) {
  return linhas(p, dados).map(x => {
    const bruto = x.tipo == null ? '' : String(x.tipo), dito = p.tipos && Object.hasOwn(p.tipos, bruto) ? String(p.tipos[bruto]) : bruto, qtd = numero(x.qtd), preco = numero(x.preco), t = lerHora(x.t, p.fuso), ativo = ativoDe(x.ativo);
    const valor = numero(x.valor) != null ? numero(x.valor) : qtd != null && preco != null ? qtd * preco : null;
    const tipo = ENTRA.test(dito) ? 'entrada' : SAI.test(dito) ? 'saida' : (valor == null ? qtd : valor) < 0 ? 'saida' : 'entrada';
    return { id: String(x.id == null ? [t, ativo, qtd, valor, tipo].join(':') : x.id).slice(0, 120), t, tipo, detalhe: String(x.detalhe || (/^(?:entrada|saida|true|false)$/.test(dito) ? '' : dito)).slice(0, 40), ativo, qtd: qtd == null ? null : Math.abs(qtd), preco, valor: valor == null ? null : Math.abs(valor), resultado: numero(x.resultado), custo: numero(x.custo) };
  }).filter(x => x.t != null);
}
/**
 * Totais, com os movimentos do mais antigo para o mais novo. Se a API não diz o resultado de uma venda, ele sai do preço médio
 * das compras conhecidas. Sem compra conhecida a venda fica sem resultado, e a tela avisa: nada é inventado.
 */
function resumirMovimentos(l) {
  const pos = new Map(), tot = { entradas: 0, saidas: 0, gain: 0, loss: 0, semResultado: 0 };
  const movimentos = l.map(m => {
    let r = m.resultado, calculado = false;
    if (m.ativo && m.qtd > 0 && m.preco > 0) {
      const p = pos.get(m.ativo) || { qtd: 0, custo: 0 }; pos.set(m.ativo, p);
      if (m.tipo === 'entrada') { p.qtd += m.qtd; p.custo += m.qtd * m.preco; }
      else {
        const q = Math.min(m.qtd, p.qtd), medio = p.qtd ? p.custo / p.qtd : 0;
        if (r == null && q >= m.qtd * 0.999) { r = (m.preco - medio) * m.qtd - (m.custo || 0); calculado = true; }
        p.qtd -= q; p.custo -= q * medio; if (r == null) tot.semResultado++;
      }
    }
    if (m.valor != null) tot[m.tipo === 'entrada' ? 'entradas' : 'saidas'] += m.valor;
    if (r > 0) tot.gain += r; else if (r < 0) tot.loss += r;
    return { ...m, resultado: r == null ? null : HG.dinheiro(r), calculado };
  });
  for (const k of ['entradas', 'saidas', 'gain', 'loss']) tot[k] = HG.dinheiro(tot[k]);
  return { movimentos, totais: tot };
}

module.exports = { obj, NOME_VAR, conferirPedido, dominioDe, variaveisDe, lerHora, lerCandles, lerNoticias, lerSaldos, lerMovimentos, linhas, resumirMovimentos, temposDe, comoPedir, juntar, montarUrl };
