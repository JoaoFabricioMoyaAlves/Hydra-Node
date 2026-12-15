/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/* Stops no candle da entrada, texto da LLM aos pedaços, selo de mesmo autor, ativos procurados e avisos de posição. */
const test = require('node:test'), assert = require('node:assert');
const { montar, montarDireto, plano, relogio, manifesto, ate } = require('./apoio.js');
const HG = require('../app/sdk/hidra-grafico.js'), { criarFiltro } = require('../nucleo/filtro.js');

const ATIVO = { simbolo: 'AAA', tick: 0.01, valorTick: 0.01, moeda: 'BRL' }, MESA = { permissoes: { mesa: 'simulada', mercado: true } };
const T0 = Date.UTC(2026, 5, 10, 12, 0, 30), MIN = 60e3;
const fonte = (preco, extra = {}, man = {}) => ({ man: { autor: 'Fulana', fonte: { id: 'f-um', nome: 'Fonte Um', ...extra }, ativos: [ATIVO], ...man }, candles: plano(preco) });
const comRelogio = f => async () => { relogio.fixar(T0); try { await f(); } finally { relogio.soltar(); } };

/* ---------- pontas soltas da primeira rodada ---------- */
test('candle da entrada: só o preço atual dispara stop, nunca a máxima ou a mínima de antes', () => {
  relogio.fixar(T0); try {
    const abre = lado => HG.abrirPosicao({ agente: { k: 'a', nome: 'A' }, ativo: ATIVO, lado, qtd: 1, entrada: { preco: 10, t: T0 }, stopLoss: lado === 'compra' ? 9 : 11, stopGain: lado === 'compra' ? 12 : 8 });
    const t = Date.UTC(2026, 5, 10), DIA = 864e5; let p = abre('compra');
    p.atualizar({ t, o: 10, h: 13, l: 8, c: 10 }, DIA); assert.equal(p.estado, 'aberta', 'o dia já tinha passado pelos dois stops antes da entrada');
    relogio.andar(MIN); p.atualizar({ t, o: 10, h: 13, l: 8, c: 8.9 }, DIA); assert.equal(p.estado, 'encerrada'); assert.equal(p.saida.preco, 8.9); assert.equal(p.saida.t, T0 + MIN, 'a saída é agora, e não na hora da entrada');
    p = abre('venda'); p.atualizar({ t, o: 10, h: 13, l: 8, c: 7.5 }, DIA); assert.equal(p.saida.preco, 7.5);
    p = abre('compra'); p.atualizar({ t, o: 10, h: 13, l: 8, c: 8.9 }); assert.equal(p.estado, 'aberta', 'sem o tempo do candle (demonstração e backtest) nada muda');
  } finally { relogio.soltar(); }
});
test('fonte só diária: o stop dispara no próprio dia da entrada', comRelogio(async () => {
  let preco = 10; const m = montarDireto({ fo: fonte(() => preco, { tempos: ['1D'] }), op: { man: MESA } });
  try {
    await m.n.iniciar(); await m.aprovar('fo', 'op'); await m.pedir.op('mesa', { tipo: 'abrir', simbolo: 'AAA', lado: 'compra', qtd: 1, stopLoss: 9 });
    preco = 8.5; relogio.andar(40 * MIN); await m.n.conferirMesa(); assert.equal(m.n.estado().posicoes.length, 0);
    assert.equal((await m.pedir.op('posicoes'))[0].saida.preco, 8.5);
  } finally { m.fim(); }
}));
test('texto da LLM aos pedaços: um segredo nunca sai, nem partido em qualquer ponto', () => {
  const V = { CHAVE: 'sk-or-v1-abcdef0123456789', FRASE: 'cavalo "bateria" grampo', PIN: '482913' }, f = criarFiltro({ valores: () => Object.entries(V) });
  const textos = ['a chave é ' + V.CHAVE + ', guarde', 'veja: ' + V.FRASE + ' fim', 'x=' + encodeURIComponent(V.FRASE) + '&y=1', JSON.stringify({ s: V.FRASE }), 'fim com ' + V.CHAVE, 'senha ' + V.PIN + ' ok', 'sk-or sem segredo, cavalo manso e 48 horas'];
  for (const t of textos) for (let a = 0; a <= t.length; a++) for (const passo of [1, 3, 1000]) {
    let saiu = ''; const fl = f.criarFluxo(x => { saiu += x; for (const v of Object.values(V)) assert.ok(!saiu.includes(v), saiu); });
    fl.mandar(t.slice(0, a)); for (let i = a; i < t.length; i += passo) fl.mandar(t.slice(i, i + passo)); fl.fim();
    assert.equal(saiu, f.limpar(t));
  }
  let n = 0; const fl = f.criarFluxo(() => n++); for (const p of 'uma resposta comum de várias palavras'.split(/(?<= )/)) fl.mandar(p); assert.ok(n > 3, 'o texto comum continua saindo aos poucos');
});
test('conversa: o segredo não aparece em nenhum pedaço que vai à tela', async () => {
  const m = montar({ roteiro: [{ texto: 'aqui: segredo-muito-longo-123 pronto' }] });
  try {
    await m.n.iniciar(); await m.n.definirChave('sk-or-v1-' + 'x'.repeat(30)); await m.n.guardarSegredo('MINHA', 'segredo-muito-longo-123'); await m.n.conversar('ceo', 'oi'); await m.esperar(e => e.canal === 'chat' && e.tipo === 'fim');
    const visto = m.eventos.filter(e => e.canal === 'chat' && e.tipo === 'texto').map(e => e.texto).join(''); assert.ok(!visto.includes('segredo-muito')); assert.match(visto, /^aqui: .*pronto$/);
  } finally { m.fim(); }
});
test('selo: preço de agente do mesmo autor fica fora do pódio; o de um agente oficial não', comRelogio(async () => {
  const conta = async (autor, oficial) => {
    const f = fonte(10), op = { man: { ...MESA, autor } }, m = montarDireto(oficial ? { op } : { fo: f, op }, { oficiais: oficial ? { fo: f } : {} });
    try { await m.n.iniciar(); await m.aprovar('fo', 'op'); await m.pedir.op('mesa', { tipo: 'abrir', simbolo: 'AAA', lado: 'compra', qtd: 1 }); const r = m.n.estado().ranking.find(x => x.agente === 'op'); return [r.podio, r.selo]; } finally { m.fim(); }
  };
  assert.deepEqual(await conta('  FULANA ', false), [false, 'preço de agente do mesmo autor']);
  assert.deepEqual(await conta('Beltrano', false), [true, null]); assert.deepEqual(await conta('Fulana', true), [true, null]);
}));

/* ---------- L2 ---------- */
const BBB = { simbolo: 'BBB', nome: 'Ação B', tick: 0.5, valorTick: 1, moeda: 'BRL', unidade: 'ações', passoQtd: 0.1 };
test('L2: procurar, adicionar, operar com stop, usar por outro agente, reabrir e remover', comRelogio(async () => {
  let preco = 100; const f = { ...fonte(s => (s === 'BBB' ? preco : 10), { procura: true, tempos: ['1m', '1h'] }), procurar: ({ texto }) => ('bbb acao'.includes(texto.toLowerCase()) ? [BBB, { ...BBB, simbolo: 'RUIM', tick: 0 }, { ...BBB, simbolo: 'X\u202eY' }, null] : []) };
  f.man.categoria = 'pesquisa'; const ags = { fo: f, op: { man: { ...MESA, autor: 'outro' } }, muda: { man: { fonte: { id: 'f-muda', nome: 'Com erro', procura: true }, ativos: [{ ...ATIVO, simbolo: 'CCC' }] }, procurar: () => { throw new Error('terminal fechado'); } } };
  let m = montarDireto(ags);
  try {
    await m.n.iniciar(); assert.deepEqual((await m.n.procurarAtivos({ texto: 'bbb' })).itens, [], 'fonte sem aprovação não é consultada'); await m.aprovar('fo', 'op', 'muda');
    const r = await m.n.procurarAtivos({ texto: 'BBB' }); assert.deepEqual(r.itens.map(i => [i.fonte, i.ativo.simbolo, i.ativo.tick, i.tempos]), [['f-um', 'BBB', 0.5, ['1m', '1h']]]); assert.equal(r.erros[0].erro, 'terminal fechado');
    assert.deepEqual((await m.n.procurarAtivos({ texto: 'aaa' })).itens.map(i => i.ativo.simbolo), ['AAA'], 'os declarados também aparecem');
    await assert.rejects(m.n.adicionarGrafico({ fonte: 'f-um', simbolo: 'BBB', tf: '1D' }), /não fornece o tempo/); await assert.rejects(m.n.adicionarGrafico({ fonte: 'f-um', simbolo: 'RUIM', tf: '1h', agente: 'op' }), /não tem o ativo/); await assert.rejects(m.n.adicionarGrafico({ fonte: 'f-um', simbolo: 'BBB', tf: '1h', agente: 'ninguem' }), /agente aprovado/);
    const g = await m.n.adicionarGrafico({ fonte: 'f-um', simbolo: 'BBB', tf: '1h', agente: 'op', espec: { tick: 99 } }); assert.equal(g.espec.tick, 0.5); assert.equal(g.qtd, 1); await assert.rejects(m.n.adicionarGrafico({ fonte: 'f-um', simbolo: 'BBB', tf: '1h', agente: 'op' }), /já está/);
    assert.deepEqual(await m.pedir.op('graficos'), [{ fonte: 'f-um', simbolo: 'BBB', tf: '1h', qtd: 1 }]); assert.ok((await m.pedir.op('ativos')).some(a => a.simbolo === 'BBB' && a.fonte === 'f-um'));
    assert.equal((await m.pedir.op('candles', { fonte: 'f-um', simbolo: 'BBB', tf: '1h', n: 5 })).length, 5);
    await m.pedir.op('mesa', { tipo: 'abrir', fonte: 'f-um', simbolo: 'BBB', lado: 'compra', qtd: 1, stopLoss: 90 }); await m.n.mesa({ tipo: 'abrir', fonte: 'f-um', simbolo: 'BBB', lado: 'venda', qtd: 2 });
    m.n.encerrar(); m = montarDireto(ags, { dados: m.dados }); await m.n.iniciar(); assert.equal(m.n.estado().graficos[0].id, g.id, 'volta ao reiniciar');
    await m.n.conferirMesa(); preco = 80; relogio.andar(5 * MIN); await m.n.conferirMesa(); const ps = m.n.estado().posicoes; assert.deepEqual(ps.map(p => [p.agente, p.preco]), [['voce', 80]], 'o stop do ativo adicionado é conferido');
    assert.throws(() => m.n.mudarGrafico(g.id, { agente: 'fo' }), /não é um agente de operação/); await assert.rejects(m.n.adicionarGrafico({ fonte: 'f-um', simbolo: 'BBB', tf: '1m' }), /não é um agente de operação/); assert.equal(m.n.estado().graficos[0].agente, 'op');
    m.n.removerGrafico(g.id); assert.deepEqual(m.n.estado().graficos, []); relogio.andar(5 * MIN); await m.n.conferirMesa(); assert.deepEqual(m.n.estado().avisos, [], 'a posição aberta continua acompanhada sem o gráfico'); assert.throws(() => m.n.removerGrafico('x'), /não encontrado/);
  } finally { m.fim(); }
}));
test('L2: o Neon procura pares na Binance sem baixar a lista inteira, só em negociação, e guarda a resposta', async () => {
  const urls = [], regra = (s, status) => ({ symbol: s, status, baseAsset: s.replace(/USDT$|BTC$/, ''), quoteAsset: s.endsWith('USDT') ? 'USDT' : 'BTC', filters: [{ filterType: 'PRICE_FILTER', tickSize: '0.00100000' }, { filterType: 'LOT_SIZE', stepSize: '0.01000000' }] });
  const rede = async u => {
    urls.push(u); const x = new URL(u);
    if (x.pathname.endsWith('/ticker/price')) return new Response(JSON.stringify(['LINKBTC', 'LINKUSDT', 'VELHOLINKUSDT', 'BTCUSDT'].map(symbol => ({ symbol, price: '1' }))));
    if (x.pathname.endsWith('/exchangeInfo')) return new Response(JSON.stringify({ symbols: JSON.parse(x.searchParams.get('symbols')).map(s => regra(s, s.startsWith('VELHO') ? 'BREAK' : 'TRADING')) }));
    return new Response('[]');
  };
  const m = montar({ oficiais: true, rede });
  try {
    await m.n.iniciar(); await m.aprovar('cripto'); const r = await m.n.procurarAtivos({ texto: 'link' });
    assert.deepEqual(r.itens.map(i => i.ativo.simbolo), ['LINKUSDT', 'LINKBTC']); const a = r.itens[0].ativo; assert.deepEqual([a.tick, a.valorTick, a.passoQtd, a.moeda, a.unidade], [0.001, 0.001, 0.01, 'USDT', 'LINK']);
    const info = urls.filter(u => u.includes('exchangeInfo')); assert.equal(info.length, 1); assert.ok(info[0].includes('symbols=')); await m.n.procurarAtivos({ texto: 'link' }); assert.equal(urls.filter(u => u.includes('exchangeInfo') || u.includes('ticker')).length, 2);
  } finally { m.fim(); }
});

/* ---------- L18 ---------- */
test('L18: o agente é avisado do stop tocado e do que o usuário mudou, e não do que ele mesmo fez', comRelogio(async () => {
  let preco = 10; const m = montarDireto({ fo: fonte(() => preco), op: { man: MESA } });
  try {
    await m.n.iniciar(); await m.aprovar('fo', 'op'); const abre = () => m.pedir.op('mesa', { tipo: 'abrir', simbolo: 'AAA', lado: 'compra', qtd: 1, stopLoss: 9 }), vistos = () => m.avisos.splice(0).map(a => [a.id, a.m, a.p.tipo, a.p.origem, a.p.posicao.estado, a.p.posicao.stopLoss]);
    const p = await abre(); await m.pedir.op('mesa', { tipo: 'stop_loss', id: p.id, preco: 9.1 }); assert.deepEqual(vistos(), []);
    await m.n.mesa({ tipo: 'stop_loss', id: p.id, preco: 9.5 }); assert.deepEqual(vistos(), [['op', 'posicao', 'stop_loss', 'usuario', 'aberta', 9.5]]);
    await m.n.mesa({ tipo: 'encerrar', id: p.id }); assert.deepEqual(vistos(), [['op', 'posicao', 'encerrar', 'usuario', 'encerrada', 9.5]]);
    await abre(); relogio.andar(2 * MIN); preco = 8; await m.n.conferirMesa(); assert.equal(m.avisos[0].p.posicao.saida.motivo, 'stop_loss'); assert.deepEqual(vistos(), [['op', 'posicao', 'encerrar', 'base', 'encerrada', 9]]);
    await m.n.mesa({ tipo: 'abrir', simbolo: 'AAA', fonte: 'f-um', lado: 'compra', qtd: 1 }); await m.n.mesa({ tipo: 'encerrar', id: m.n.estado().posicoes[0].id }); assert.deepEqual(vistos(), [], 'posição do usuário não avisa agente nenhum');
  } finally { m.fim(); }
}));
test('L18: hidra.aoMudarPosicao no SDK', async () => {
  const m = montar({ agentes: { um: { 'hidra.json': manifesto({ id: 'um' }), 'agente.js': "hidra.aoMudarPosicao(async x => { await hidra.estado(x.tipo + ' ' + x.origem); throw new Error('meu erro'); });" } } });
  try { await m.n.iniciar(); await m.aprovar('um'); m.n.agentes.avisar('um', 'posicao', { tipo: 'stop_gain', origem: 'usuario' }); await m.esperar(e => e.canal === 'tarefa' && e.texto === 'stop_gain usuario'); await ate(() => (m.n.estado().diagnostico.um || []).some(x => /meu erro/.test(x.texto))); } finally { m.fim(); }
});
