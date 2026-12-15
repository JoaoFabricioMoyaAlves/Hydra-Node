/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/* Filtro de segredos, cotações compartilhadas, dados que crescem, manifesto e textos da tela (L4, L6, L10, L11, L14, L15, L20 e L21). */
const { test, after } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { montar, montarDireto, plano, relogio, manifesto, RAIZ } = require('./apoio.js');
const { conferirManifesto } = require('../nucleo/manifesto.js'), { backtest } = require('../nucleo/medidor.js');
const HG = require('../app/sdk/hidra-grafico.js');
const T0 = Date.UTC(2026, 10, 10, 15, 0, 5), MIN = 60e3, XYZ = { simbolo: 'XYZ', tick: 1, valorTick: 1, moeda: 'BRL' };
after(() => relogio.soltar());

test('L10: tick menor que 0,000001 mantém as casas do preço', () => {
  for (const [tick, casas] of [[1e-8, 8], [1e-7, 7], [2.5e-9, 10], [0.00001, 5], [0.01, 2], [5, 0], ['1e-8', 8]]) assert.equal(HG.definirAtivo({ simbolo: 'P', tick, valorTick: 1 }).casas, casas, String(tick));
  const a = HG.definirAtivo({ simbolo: 'PEPE', tick: 1e-8, valorTick: 1e-8 }); assert.equal(HG.noTick(0.0000123, a), 0.0000123); assert.equal(HG.formatarPreco(0.0000123, a), '0,00001230');
  const abrir = preco => HG.abrirPosicao({ agente: { k: 'x' }, ativo: a, lado: 'compra', qtd: 1e6, entrada: { preco, t: 1 } });
  assert.equal(abrir(0.0000123).resultadoEm(0.0000246).valor, 12.3); assert.throws(() => abrir(1e-10), /fica em zero/);
});

test('L15: textos do manifesto que vão para a tela são conferidos', () => {
  for (const x of [{ habitat: { nome: 'Torre\u0007' } }, { habitat: { nome: 'x'.repeat(31) } }, { habitat: { nome: ' ' } }, { fonte: { id: 'ff', nome: 'A\u202eB' } }, { ativos: [{ ...XYZ, simbolo: 'X\u0000Z' }] }, { ativos: [{ ...XYZ, moeda: 'R\n$' }] }, { ativos: [{ ...XYZ, unidade: 5 }] }, { graficos: [{ simbolo: 'X\u0001', fonte: 'ff', tf: '1h', qtd: 1 }] }])
    assert.ok(conferirManifesto(manifesto(x)).erros.length, JSON.stringify(x));
  assert.deepEqual(conferirManifesto(manifesto({ habitat: { nome: 'Sala <1>' }, ativos: [XYZ] })).erros, [], 'o sinal de menor é texto comum: a tela é que não pode tratá-lo como HTML');
});

test('L15: nenhuma tela monta HTML com nome vindo de um agente', () => {
  for (const arq of ['mundo.html', 'index.html']) for (const l of fs.readFileSync(path.join(RAIZ, 'app', arq), 'utf8').split('\n')) for (const m of l.matchAll(/innerHTML\s*=\s*([^;]+);/g)) assert.ok(!/\.(nome|agente|habitat|simbolo|texto|motivo|descricao)\b/.test(m[1]), arq + ': ' + m[0]);
});

test('L14 e L6: o manifesto confere os tempos e o limite de pedidos da fonte', () => {
  const f = (x, y) => conferirManifesto(manifesto({ fonte: { id: 'ff', nome: 'F', ...x }, ...y })).erros.length;
  assert.equal(f({}), 0); assert.equal(f({ tempos: ['1h', '1D'], pedidosPorMinuto: 10 }), 0);
  for (const x of [{ tempos: [] }, { tempos: '1D' }, { tempos: ['2h'] }, { tempos: ['toString'] }, { pedidosPorMinuto: 0 }, { pedidosPorMinuto: 'x' }]) assert.ok(f(x), JSON.stringify(x));
  assert.ok(f({ tempos: ['1D'] }, { ativos: [XYZ], graficos: [{ simbolo: 'XYZ', fonte: 'ff', tf: '1h', qtd: 1 }] }));
});

test('L11: data de vela de dia, mês e ano sai em UTC, também no fuso do Brasil', () => {
  const antes = process.env.TZ; process.env.TZ = 'America/Sao_Paulo'; try {
    const src = fs.readFileSync(path.join(RAIZ, 'app/index.html'), 'utf8').replace(/\r/g, ''), i = src.indexOf('function rotTempo('), rot = new Function('HG', src.slice(i, src.indexOf('\nfunction ', i)) + ';return rotTempo;')(HG);
    const dez = { t: Date.UTC(2026, 11, 1) }; assert.equal(new Date(dez.t).getDate(), 30, 'o fuso do teste é o de Brasília');
    assert.deepEqual([rot(dez, '1D'), rot(dez, '1S'), rot(dez, '1M'), rot({ t: Date.UTC(2026, 0, 1) }, '1A')], ['01/12', '01/12', '12/26', '2026']); assert.equal(rot({ t: Date.UTC(2026, 11, 1, 15, 5) }, '5m'), '12:05');
  } finally { if (antes === undefined) delete process.env.TZ; else process.env.TZ = antes; }
});

test('L4: PIN e palavra curta não estragam cotações, gaveta nem registros', async () => {
  const corpo = '[[1797123400000,"91234.10","1234.5","0.1234","91250.12","1234",1234]]', html = '<p>seu pin: 1234. ok</p>', pagina = { corpo };
  const m = montar({ rede: async () => new Response(pagina.corpo), agentes: { a: { 'hidra.json': manifesto({ permissoes: { internet: ['x.com'] }, ferramentas: [{ nome: 'ir', descricao: 'x' }, { nome: 'guardar', descricao: 'x' }, { nome: 'publicar', descricao: 'x' }] }), 'agente.js': "hidra.ferramenta('ir', () => hidra.buscar('https://x.com/')); hidra.ferramenta('guardar', async a => { await hidra.gaveta('s', a); return hidra.gaveta('s'); }); hidra.ferramenta('publicar', a => hidra.publicar(a));" } } }); try {
    await m.n.iniciar(); await m.aprovar('teste'); const f = (nome, args) => m.n.agentes.chamar('teste', 'ferramenta', { nome, args });
    assert.equal(m.n.filtro.extrair('meu pin é 1234').texto, 'meu pin é {{PIN_1}}');
    assert.equal((await f('ir')).texto, corpo); assert.deepEqual(await f('guardar', { t: 1797123400000, v: 1234, p: '91234.10' }), { t: 1797123400000, v: 1234, p: '91234.10' });
    await f('publicar', { texto: 'Preço em 91234.10 às 12:34' }); assert.equal(m.n.estado().registros[0].texto, 'Preço em 91234.10 às 12:34');
    pagina.corpo = html; assert.ok(!(await f('ir')).texto.includes('1234'), 'num texto, o PIN ecoado pelo site continua escondido');
    pagina.corpo = '{"usuario":"joao da silva","codigo":"1234"}'; assert.deepEqual(JSON.parse((await f('ir')).texto).codigo, '{{PIN_1}}');
  } finally { m.fim(); }
});

test('L4: frase comum não vira segredo, e senha digitada continua protegida', async () => {
  const m = montar({ roteiro: [{ texto: 'ok' }, { texto: 'ok' }] }); try {
    const f = t => m.n.filtro.extrair(t);
    for (const t of ['o token é SOLUSDT, como está?', 'a senha é muito fraca', 'a chave é paciência', 'o segredo é disciplina', 'token: SOLUSDT', 'qual token $PEPE sobe mais?', 'minha senha é fraca', 'o token é ethereum']) assert.deepEqual(f(t), { texto: t, nomes: [] });
    for (const [t, v] of [['minha senha é abacaxi', 'abacaxi'], ['senha: girassol', 'girassol'], ['a senha é "muito"', 'muito'], ['meu token é qwertyz', 'qwertyz'], ['token: abcdefgh', 'abcdefgh'], ['o token é a1b2c3d4e5', 'a1b2c3d4e5'], ['api key = zxcvbnmasdf', 'zxcvbnmasdf'], ['minha chave secreta é Zebra', 'Zebra'], ['minha senha é Segura', 'Segura']]) { const r = f(t); assert.ok(!r.texto.includes(v), t + ' → ' + r.texto); assert.equal(r.nomes.length, 1, t); }
    const l = m.n.filtro.limpar; for (const t of ['abacaxi', 'x abacaxi, y', '"abacaxi"', 'a=abacaxi&b', 'linha\\nabacaxi', '%20abacaxi']) assert.ok(!l(t).includes('abacaxi'), t); assert.equal(l('abacaxizeiro'), 'abacaxizeiro', 'só o valor isolado');
    m.n.cofre.guardar('FORTE', 'sk-ab12CD34ef56'); for (const t of ['xsk-ab12CD34ef56y', '\\u0041sk-ab12CD34ef561']) assert.ok(!l(t).includes('ab12CD34ef56'), 'segredo com cara de chave some em qualquer ponto: ' + t);
    /* o que vai ao modelo: texto de pessoa é limpo por inteiro; resultado de ferramenta não perde números */
    await m.n.iniciar(); await m.n.definirChave('sk-or-v1-0123456789abcdef0123456789abcdef'); m.n.guardarSegredo('PIN_X', '7788');
    m.n.conversar('ceo', 'usa 7788 e abacaxi'); await m.esperar(e => e.tipo === 'fim'); const c = m.pedidos.find(p => p.url.includes('chat')).corpo; assert.ok(!c.includes('7788') && !c.includes('abacaxi'));
    assert.equal(m.n.filtro.limparDados('{"preco":7788,"maxima":"97788.5"}'), '{"preco":7788,"maxima":"97788.5"}');
  } finally { m.fim(); }
});

test('L6: 30 gráficos e 5 posições por 10 minutos, sem conferência perdida e dentro do limite do site', async () => {
  relogio.fixar(T0); const ats = Array.from({ length: 30 }, (_, i) => ({ ...XYZ, simbolo: 'S' + i })); let buscas = [];
  const m = montarDireto({ ff: { man: { fonte: { id: 'ff', nome: 'F' }, ativos: ats, permissoes: { internet: ['x.com'] } }, candles: async (p, pedir) => { await pedir('buscar', { url: 'https://x.com/k' }); buscas.push(Date.now()); return plano(100)(p); } } }, { rede: async () => new Response('[]') }); try {
    await m.n.iniciar(); await m.aprovar('ff'); for (const a of ats.slice(0, 5)) await m.n.mesa({ tipo: 'abrir', simbolo: a.simbolo, lado: 'compra', qtd: 1, stopLoss: 90 });
    let falhas = 0, ok = 0;
    for (let s = 1; s <= 600; s++) {
      relogio.andar(1000); /* o pior caso da versão anterior: cada gráfico pergunta a cada 8 s */
      await Promise.all(ats.map((a, i) => (s + i) % 8 ? null : m.n.candles({ fonte: 'ff', simbolo: a.simbolo, tf: '15m', n: 3 }).then(() => ok++, () => falhas++)));
      if (s % 10 === 0) { await m.n.conferirMesa(); const c = m.n.banco.ajuste('cotacao:ff|S4'); assert.ok(relogio.t - c.t < 1000, 'conferência perdida aos ' + s + ' s'); assert.deepEqual(m.n.estado().avisos, []); }
    }
    assert.equal(falhas, 0); assert.ok(ok > 2000); for (const t of buscas) assert.ok(buscas.filter(x => x >= t && x < t + MIN).length <= 100);
  } finally { m.fim(); }
});

test('L6: a série é uma só para todos, o limite declarado vale, e stop sem conferência vira aviso', async () => {
  relogio.fixar(T0); let fora = false; const ats = Array.from({ length: 20 }, (_, i) => ({ ...XYZ, simbolo: 'S' + i }));
  const m = montarDireto({ ff: { man: { fonte: { id: 'ff', nome: 'F', pedidosPorMinuto: 10 }, ativos: ats }, candles: p => { if (fora) throw new Error('site fora do ar'); return plano(100)(p); } } }); try {
    await m.n.iniciar(); await m.aprovar('ff');
    const [a, b] = await Promise.all([320, 100].map(n => m.n.candles({ fonte: 'ff', simbolo: 'S0', tf: '15m', n }))); assert.deepEqual([a.length, b.length, m.chamadas.length], [320, 100, 1]);
    relogio.andar(16 * MIN); const c = await m.n.candles({ fonte: 'ff', simbolo: 'S0', tf: '15m', n: 320 }); assert.equal(c.length, 320); assert.equal(c.at(-1).t - c[0].t, 319 * 15 * MIN); assert.equal(m.chamadas.at(-1).n, 4, 'só pede o que falta');
    const r = await Promise.allSettled(ats.map(x => m.n.candles({ fonte: 'ff', simbolo: x.simbolo, tf: '1h', n: 50 }))); assert.equal(r.filter(x => x.status === 'fulfilled').length, 5, '60% de 10, menos o que já foi usado'); assert.match(r.at(-1).reason.message, /Muitos pedidos/);
    await m.n.mesa({ tipo: 'abrir', simbolo: 'S0', lado: 'compra', qtd: 1, stopLoss: 90 }); /* a ordem ainda tem cota */
    fora = true; for (let i = 0; i < 8; i++) { relogio.andar(10e3); await m.n.conferirMesa(); if (i === 3) assert.equal(m.n.estado().avisos.length, 0, 'uma falha passageira não assusta'); }
    assert.match(m.n.estado().avisos[0].texto, /Stops de S0 sem conferência.*site fora do ar/); assert.equal(m.n.estado().registros.filter(x => x.tipo === 'Alerta').length, 1); assert.ok(m.eventos.some(e => e.canal === 'avisos' && e.avisos.length));
    fora = false; relogio.andar(MIN); await m.n.conferirMesa(); assert.deepEqual(m.n.estado().avisos, []);
  } finally { m.fim(); }
});

test('L20: 1 milhão de registros e 60 mil mensagens: estado() leve, registros por 90 dias, operações para sempre', { timeout: 180e3 }, async () => {
  relogio.soltar(); const agora = Date.now(), REGS = Number(process.env.HIDRA_REGISTROS) || 1e6, OPS = 30000;
  const antes = dados => {
    const b = require('../nucleo/banco.js').criarBanco({ arquivo: path.join(dados, 'hidra.db') }); b.fechar();
    const db = new (require('node:sqlite').DatabaseSync)(path.join(dados, 'hidra.db')); db.exec('BEGIN');
    const r = db.prepare("INSERT INTO registros(agente,tipo,ativo,imp,texto,marca,t) VALUES('ff','Registro','XYZ',1,'Um registro de tamanho comum para medir a consulta',?,?)"); for (let i = 0; i < REGS; i++) r.run('m' + i, agora - 100 * 864e5 + Math.floor(i * 100 * 864e5 / REGS));
    const g = db.prepare("INSERT INTO mesa(dono,msg,t) VALUES('ff',?,1)"); for (let i = 0; i < OPS; i++) { const t = agora - (OPS - i) * 2e5; g.run(JSON.stringify({ v: 1, tipo: 'abrir', id: 'p' + i, agente: 'ff', simbolo: 'XYZ', lado: 'compra', qtd: 1, preco: 100, t, simulada: true })); g.run(JSON.stringify({ v: 1, tipo: 'encerrar', id: 'p' + i, preco: 100 + i % 7 - 3, t: t + 1e5, motivo: 'x' })); }
    db.exec('COMMIT'); db.close();
  };
  const m = montarDireto({ ff: { man: { fonte: { id: 'ff', nome: 'F' }, ativos: [XYZ] }, candles: plano(100) } }, { antes }); try {
    const t0 = performance.now(); await m.n.iniciar(); const inicio = performance.now() - t0; m.n.estado();
    const t1 = performance.now(), e = m.n.estado(), ms = performance.now() - t1; assert.ok(ms < 100, 'estado() levou ' + ms.toFixed(0) + ' ms'); assert.ok(JSON.stringify(e).length < 3e5);
    assert.equal(e.ranking[0].ops, OPS, 'o ranking usa o histórico inteiro'); assert.equal(e.mesa.length, 400);
    while (m.n.banco.apagarAntigos()); const db = new (require('node:sqlite').DatabaseSync)(path.join(m.dados, 'hidra.db'), { readOnly: true });
    const q = db.prepare('SELECT COUNT(*) n, MIN(t) t FROM registros').get(); db.close(); assert.ok(Math.abs(q.n - REGS * 0.9) < REGS * 0.001); assert.ok(q.t >= agora - 90 * 864e5 - 1000); assert.equal(m.n.banco.mesa().length, OPS * 2);
    console.log('  estado(): ' + ms.toFixed(1) + ' ms · primeira abertura: ' + inicio.toFixed(0) + ' ms');
  } finally { m.fim(); }
});

test('L21: o backtest diz por que ignorou um sinal', () => {
  const cs = Array.from({ length: 50 }, (_, i) => ({ t: T0 + i * MIN, o: 100, h: 101, l: 99, c: 100 })), b = (sinais, qtd = 1) => backtest({ ativo: XYZ, candles: cs, sinais, qtd });
  assert.match(b([{ t: T0, lado: 'compra' }], 0.5).ignorados[0].motivo, /não é múltipla/); assert.match(b([{ t: T0, lado: 'compra', stopLoss: 150 }]).ignorados[0].motivo, /lado errado/);
  assert.deepEqual(b([{ t: 5, lado: 'compra' }, { t: 6, lado: 'compra' }, { t: T0, lado: 'x' }, { t: T0 + 49 * MIN, lado: 'compra' }]).ignorados.map(x => x.quantos), [2, 1, 1]); assert.deepEqual(b([{ t: T0, lado: 'compra' }, { t: T0 + MIN, lado: 'sair' }]).ignorados, []);
});

test('dinheiro: ativo de preço minúsculo ou cotado em BTC não perde o resultado no arredondamento', () => {
  const { backtest } = require('../nucleo/medidor.js'), HG = require('../app/sdk/hidra-grafico.js');
  const ativo = { simbolo: 'PEPEUSDT', tick: 1e-8, valorTick: 1e-8, moeda: 'USDT', passoQtd: 1 }, h = 36e5;
  const cs = [0, 1, 2, 3].map(i => { const p = (300 + i * 30) * 1e-8; return { t: h * (i + 1), o: p, h: p, l: p, c: p, v: 1 }; });
  const r = backtest({ ativo, candles: cs, sinais: [{ t: h, lado: 'compra' }, { t: h * 2, lado: 'sair' }], qtd: 1000 });
  assert.equal(r.ops, 1); assert.equal(r.ac, 100); assert.ok(r.res > 8.9 && r.res < 9.1, 'res ' + r.res); assert.ok(r.resultado > 0 && r.custo > 0);
  assert.equal(HG.dinheiro(0.00012345), 0.00012345); assert.equal(HG.dinheiro(12.345678), 12.35);
  assert.match(HG.formatarValor(-0.00012345, 'BTC'), /0,00012345/);
});
