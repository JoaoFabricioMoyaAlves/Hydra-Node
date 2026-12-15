/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/* Identidade do ativo, posições que sobrevivem, stops e Gain Rank (lacunas L1, L5, L7, L8, L9, L14 e L17 da auditoria). */
const { test, after } = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const { montarDireto, plano, relogio } = require('./apoio.js');
const { backtest } = require('../nucleo/medidor.js');
const HG = require('../app/sdk/hidra-grafico.js');

const T0 = Date.UTC(2026, 10, 10, 15, 0, 5), MIN = 60e3;
const XYZ = { simbolo: 'XYZ', tick: 1, valorTick: 1, moeda: 'BRL' }, fonte = (id, x) => ({ fonte: { id, nome: 'Fonte ' + id, ...x } }), MESA = { permissoes: { mesa: 'simulada' } };
const abertas = async (m, id) => (await m.pedir[id]('posicoes')).filter(p => p.estado === 'aberta');
const rank = (m, id) => m.n.estado().ranking.find(r => r.agente === id);
after(() => relogio.soltar());

test('L8: a posição aberta antiga continua visível ao dono depois de 100 operações de outros', async () => {
  relogio.fixar(T0);
  const m = montarDireto({ ff: { man: { ...fonte('ff'), ativos: [XYZ, { ...XYZ, simbolo: 'ABC' }] }, candles: plano(100) }, lento: { man: MESA }, rapido: { man: MESA } }); try {
    await m.n.iniciar(); await m.aprovar('ff', 'lento', 'rapido');
    const minha = await m.pedir.lento('mesa', { tipo: 'abrir', simbolo: 'XYZ', lado: 'compra', qtd: 1 });
    for (let i = 0; i < 105; i++) { relogio.andar(11e3); const p = await m.pedir.rapido('mesa', { tipo: 'abrir', simbolo: 'ABC', lado: 'compra', qtd: 1 }); await m.pedir.rapido('mesa', { tipo: 'encerrar', id: p.id }); }
    assert.deepEqual((await m.pedir.lento('posicoes')).map(p => p.id), [minha.id]);
    assert.equal((await m.pedir.rapido('posicoes')).length, 100);
  } finally { m.fim(); }
});

test('L17: doze pedidos ao mesmo tempo param em cinco posições', async () => {
  relogio.fixar(T0); const ats = Array.from({ length: 12 }, (_, i) => ({ ...XYZ, simbolo: 'S' + i }));
  const m = montarDireto({ ff: { man: { ...fonte('ff'), ativos: ats, ...MESA }, candles: async p => plano(100)(p) } }); try {
    await m.n.iniciar(); await m.aprovar('ff');
    const r = await Promise.allSettled(ats.map(a => m.pedir.ff('mesa', { tipo: 'abrir', simbolo: a.simbolo, lado: 'compra', qtd: 1 })));
    assert.equal((await abertas(m, 'ff')).length, 5); assert.equal(r.filter(x => x.status === 'fulfilled').length, 5); assert.match(r.find(x => x.reason).reason.message, /Limite de 5/);
  } finally { m.fim(); }
});

test('L1: fonte que mudou ou foi retirada não apaga posição, stop nem ranking', async () => {
  relogio.fixar(T0); let preco = 100;
  const ags = { ff: { man: { ...fonte('ff'), ativos: [XYZ] }, candles: p => plano(preco)(p) }, op: { nome: 'Operador', man: { ...MESA, cor: '#112233' } } };
  let m = montarDireto(ags); try {
    await m.n.iniciar(); await m.aprovar('ff', 'op');
    await m.pedir.op('mesa', { tipo: 'abrir', simbolo: 'XYZ', lado: 'compra', qtd: 1, stopLoss: 90 });
    const eu = await m.n.mesa({ tipo: 'abrir', simbolo: 'XYZ', lado: 'compra', qtd: 3 }); await m.n.mesa({ tipo: 'encerrar', id: eu.id }); await m.n.conferirMesa();
    const { dados } = m; m.fim(false);

    ags.ff.versao = '2'; m = montarDireto(ags, { dados }); await m.n.iniciar(); /* a fonte foi atualizada e espera aprovação */
    assert.equal((await abertas(m, 'op')).length, 1); assert.equal((await abertas(m, 'op'))[0].stopLoss, 90); assert.equal(rank(m, 'voce').ops, 1); assert.equal(m.n.estado().mesa.filter(x => x.tipo === 'abrir').length, 2);
    assert.equal(m.n.estado().avisos.length, 1); assert.match(m.n.estado().avisos[0].texto, /XYZ.*precisa da sua aprovação/);
    assert.ok(m.n.estado().registros.some(r => r.tipo === 'Alerta' && r.texto.includes('sem conferência')));
    await assert.rejects(m.pedir.op('mesa', { tipo: 'abrir', simbolo: 'XYZ', lado: 'compra', qtd: 1 }), /aprove/);
    await m.aprovar('ff'); await assert.rejects(m.pedir.op('mesa', { tipo: 'abrir', simbolo: 'XYZ', lado: 'compra', qtd: 1 }), /Já existe/);
    preco = 85; relogio.andar(2 * MIN); await m.n.conferirMesa(); /* aprovada de novo: volta a conferir sem reiniciar */
    assert.equal((await abertas(m, 'op')).length, 0); assert.equal(rank(m, 'op').ops, 1); assert.deepEqual(m.n.estado().avisos, []);
  } finally { m.fim(); }
});

test('L1: sem cotação, só o usuário encerra, no último preço conhecido e com isso registrado; agente removido mantém o histórico', async () => {
  relogio.fixar(T0); let preco = 100;
  const ags = { ff: { man: { ...fonte('ff'), ativos: [XYZ] }, candles: p => plano(preco)(p) }, op: { nome: 'Operador', man: { ...MESA, cor: '#112233' } } };
  let m = montarDireto(ags); try {
    await m.n.iniciar(); await m.aprovar('ff', 'op'); const p = await m.pedir.op('mesa', { tipo: 'abrir', simbolo: 'XYZ', lado: 'compra', qtd: 1, stopLoss: 90 });
    preco = 107; relogio.andar(2 * MIN); await m.n.conferirMesa(); m.n.revogar('ff'); relogio.andar(60 * MIN);
    await assert.rejects(m.pedir.op('mesa', { tipo: 'encerrar', id: p.id })); await assert.rejects(m.n.mesa({ tipo: 'stop_loss', id: p.id, preco: 95 }));
    const { dados } = m; m.fim(false); m = montarDireto({}, { dados }); await m.n.iniciar(); /* os dois agentes foram removidos */
    const a = m.n.estado().posicoes; assert.equal(a.length, 1); assert.equal(a[0].nome, 'Operador'); assert.equal(a[0].preco, 107); assert.equal(a[0].stopLoss, 90);
    const f = await m.n.mesa({ tipo: 'encerrar', id: p.id }); assert.equal(f.saida.preco, 107); assert.match(f.saida.motivo, /sem cotação agora: usado o último preço conhecido, de 10\/11/);
    assert.match(m.n.estado().registros[0].texto, /último preço conhecido/); assert.equal(rank(m, 'op').nomeAgente, 'Operador'); assert.equal(rank(m, 'op').ops, 1);
  } finally { m.fim(); }
});

test('L1: banco da versão 0.2.0, sem fonte nem especificação nas mensagens, abre inteiro', async () => {
  relogio.fixar(T0);
  const ags = { ff: { man: { ...fonte('ff'), ativos: [XYZ] }, candles: plano(100) }, op: { nome: 'Operador', man: MESA } }, t = T0 - 90 * MIN;
  const antigas = [['op', { v: 1, tipo: 'abrir', id: 'a1', agente: 'op', simbolo: 'XYZ', lado: 'compra', qtd: 1, preco: 100, t, stopLoss: 90, simulada: true }], ['op', { v: 1, tipo: 'stop_loss', id: 'a1', preco: 95 }],
    ['voce', { v: 1, tipo: 'abrir', id: 'v1', agente: 'voce', simbolo: 'XYZ', lado: 'venda', qtd: 2, preco: 100, t, simulada: true }], ['voce', { v: 1, tipo: 'encerrar', id: 'v1', preco: 90, t: t + MIN, motivo: 'manual (você)', origem: 'usuario' }], ['x', { v: 1, tipo: 'abrir', id: 'z1', agente: 'x', simbolo: 'SUMIU', lado: 'compra', qtd: 1, preco: 5, t, simulada: true }]];
  const antes = dados => { /* esquema copiado da 0.2.0: sem o índice novo */
    const db = new (require('node:sqlite').DatabaseSync)(path.join(dados, 'hidra.db'));
    db.exec(`CREATE TABLE registros(id INTEGER PRIMARY KEY, agente TEXT NOT NULL, tipo TEXT NOT NULL, ativo TEXT, imp INTEGER NOT NULL, texto TEXT NOT NULL, link TEXT, marca TEXT, t INTEGER NOT NULL, UNIQUE(agente, marca));
      CREATE TABLE mesa(id INTEGER PRIMARY KEY, dono TEXT NOT NULL, msg TEXT NOT NULL, t INTEGER NOT NULL); CREATE TABLE medicoes(agente TEXT NOT NULL, nome TEXT NOT NULL, dados TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY(agente, nome)); CREATE TABLE ajustes(nome TEXT PRIMARY KEY, valor TEXT NOT NULL);`);
    antigas.forEach(([d, msg]) => db.prepare('INSERT INTO mesa(dono,msg,t) VALUES(?,?,?)').run(d, JSON.stringify(msg), t));
    db.prepare('INSERT INTO registros(agente,tipo,imp,texto,t) VALUES(?,?,?,?,?)').run('op', 'Registro', 1, 'registro antigo', t);
    db.prepare('INSERT INTO medicoes VALUES(?,?,?,?)').run('op', 'velha', JSON.stringify({ ops: 3, resultado: 10, capital: 100, res: 10, dd: -2, ac: 66, moeda: 'BRL', periodo: '5 dias', simbolo: 'XYZ', tf: '1h' }), t);
    db.prepare('INSERT INTO ajustes VALUES(?,?)').run('visto:XYZ', String(t + 5 * MIN)); db.close();
  };
  let m = montarDireto(ags, { antes }); try { /* nenhum agente aprovado */
    await m.n.iniciar(); let e = m.n.estado();
    assert.deepEqual(e.posicoes.map(p => [p.id, p.fonte, p.stopLoss, p.nome]), [['a1', 'ff', 95, 'Operador']]); assert.equal(rank(m, 'voce').resultado, 19.81, '20 do preço menos 0,19 de custo');
    assert.equal(e.ranking.find(r => r.nome === 'velha').res, 10); assert.ok(e.registros.some(r => r.texto === 'registro antigo')); assert.equal(e.posicoesSemAtivo, 1);
    const { dados } = m; m.fim(false); m = montarDireto({}, { dados }); await m.n.iniciar(); e = m.n.estado(); /* completada na primeira abertura: vale até sem o agente */
    assert.deepEqual(e.posicoes.map(p => [p.id, p.fonte, p.nome]), [['a1', 'ff', 'Operador']]); assert.equal(m.n.banco.mesa().length, 5, 'nenhuma mensagem foi apagada');
  } finally { m.fim(); }
});

test('L7: o mesmo símbolo em duas fontes são dois ativos, com preço e stop próprios', async () => {
  relogio.fixar(T0);
  const m = montarDireto({ corretora: { man: { ...fonte('um'), ativos: [XYZ] }, candles: plano(100) }, minha: { man: { ...fonte('dois'), ativos: [{ ...XYZ, moeda: 'USD' }], ...MESA }, candles: plano(250) }, outro: { man: { permissoes: { mesa: 'simulada', mercado: true } } } }); try {
    await m.n.iniciar(); await m.aprovar('corretora', 'minha', 'outro');
    const p = await m.pedir.minha('mesa', { tipo: 'abrir', simbolo: 'XYZ', lado: 'compra', qtd: 1, stopLoss: 240 }); assert.deepEqual([p.entrada, p.fonte, p.moeda], [250, 'dois', 'USD'], 'sem "fonte", vale a do próprio agente');
    await assert.rejects(m.pedir.outro('mesa', { tipo: 'abrir', simbolo: 'XYZ', lado: 'compra', qtd: 1 }), /mais de uma fonte \(um, dois\)/); await assert.rejects(m.pedir.outro('medir', { simbolo: 'XYZ', tf: '1h', sinais: [] }), /mais de uma fonte/);
    const a = await m.n.mesa({ tipo: 'abrir', simbolo: 'XYZ', fonte: 'um', lado: 'compra', qtd: 1, stopLoss: 90 }), b = await m.n.mesa({ tipo: 'abrir', simbolo: 'XYZ', fonte: 'dois', lado: 'compra', qtd: 1, stopLoss: 240 });
    assert.deepEqual([a.entrada, b.entrada], [100, 250]); await assert.rejects(m.n.mesa({ tipo: 'abrir', simbolo: 'XYZ', fonte: 'tres', lado: 'compra', qtd: 1 }), /não tem o ativo/);
    relogio.andar(2 * MIN); await m.n.conferirMesa(); assert.deepEqual(m.n.estado().posicoes.map(x => x.preco).sort(), [100, 250, 250], 'ninguém foi estopado pelo preço da outra fonte');
    m.n.revogar('minha'); assert.equal((await m.n.mesa({ tipo: 'encerrar', id: a.id })).saida.preco, 100);
    assert.equal((await m.pedir.outro('mesa', { tipo: 'abrir', simbolo: 'XYZ', lado: 'compra', qtd: 1 })).fonte, 'um', 'só uma aprovada tem o símbolo');
  } finally { m.fim(); }
});

test('L5: mover o stop não olha o preço de antes da mudança, nem depois de reiniciar', async () => {
  relogio.fixar(T0); const t1 = T0 - 5000 + MIN, esp = {}, ags = { ff: { man: { ...fonte('ff'), ativos: [XYZ] }, candles: p => plano(100, esp)(p) } };
  let m = montarDireto(ags); try {
    await m.n.iniciar(); await m.aprovar('ff'); const p = await m.n.mesa({ tipo: 'abrir', simbolo: 'XYZ', lado: 'compra', qtd: 1, stopLoss: 80 });
    relogio.fixar(t1 + 20e3); esp[t1] = { o: 100, h: 105, l: 95, c: 105 }; await m.n.conferirMesa();
    relogio.andar(3000); await m.n.mesa({ tipo: 'stop_loss', id: p.id, preco: 102 }); relogio.andar(5000); await m.n.conferirMesa();
    assert.equal(m.n.estado().posicoes.length, 1, 'a mínima de 95 é de antes da mudança');
    const { dados } = m; m.fim(false); m = montarDireto(ags, { dados }); await m.n.iniciar(); relogio.andar(3000); await m.n.conferirMesa(); assert.equal(m.n.estado().posicoes.length, 1, 'depois de reiniciar, também');
    esp[t1] = { o: 100, h: 105, l: 95, c: 101 }; relogio.andar(5000); await m.n.conferirMesa();
    const s = m.n.estado(); assert.equal(s.posicoes.length, 0); assert.equal(s.mesa.at(-1).preco, 101, 'sai no preço atual');
  } finally { m.fim(); }
});

test('L5: no SDK, o candle da mudança conta só pelo fechamento, e os seguintes inteiros', () => {
  const nova = () => HG.abrirPosicao({ agente: { k: 'x' }, ativo: XYZ, lado: 'compra', qtd: 1, entrada: { preco: 100, t: 1 }, stopLoss: 80 }), c = (t, o, h, l, f) => ({ t, o, h, l, c: f });
  const a = nova(); a.atualizar(c(10 * MIN, 100, 110, 90, 108), MIN); a.definirStopLoss(105, 'usuario', 10 * MIN + 30e3); a.atualizar(c(10 * MIN, 100, 110, 90, 107), MIN); assert.equal(a.estado, 'aberta');
  a.atualizar(c(11 * MIN, 107, 108, 104, 106), MIN); assert.deepEqual([a.saida.preco, a.saida.motivo], [105, 'stop_loss']);
  const b = nova(); b.definirStopLoss(99, 'agente', 20 * MIN); b.atualizar(c(15 * MIN, 100, 100, 85, 90), MIN); assert.equal(b.estado, 'aberta', 'candle que terminou antes da mudança');
  const d = nova(); d.atualizar(c(20 * MIN, 100, 103, 79, 101), MIN); assert.equal(d.saida.preco, 80, 'o stop da abertura vale pelo candle inteiro');
});

test('L9: custo, capital simultâneo, resultado aberto e drawdown da conta simulada', async () => {
  relogio.fixar(T0); const pr = { S0: 100, S1: 100, S2: 100, S3: 100 }, ats = Object.keys(pr).map(s => ({ ...XYZ, simbolo: s }));
  const ags = { ff: { man: { ...fonte('ff'), ativos: ats, permissoes: { mesa: 'simulada' } }, candles: p => plano(pr[p.simbolo])(p) }, op: { man: { ...MESA, autor: 'outra pessoa' } } };
  let m = montarDireto(ags); try {
    await m.n.iniciar(); await m.aprovar('ff', 'op'); const ps = [];
    for (const a of ats) ps.push(await m.pedir.op('mesa', { tipo: 'abrir', simbolo: a.simbolo, lado: 'compra', qtd: 1 }));
    Object.assign(pr, { S0: 110, S1: 110, S2: 110, S3: 20 }); relogio.andar(MIN + 1000); await m.n.conferirMesa(); for (const p of ps.slice(0, 3)) await m.pedir.op('mesa', { tipo: 'encerrar', id: p.id });
    const r = rank(m, 'op'); assert.deepEqual([r.ops, r.abertas, r.capital, r.ac], [3, 1, 400, 100]);
    assert.equal(r.resultado, -50.37, '-50 de preço; custo de 0,05% sobre 3×(100+110) e 100+20'); assert.equal(r.aberto, -80.06); assert.equal(r.res, -12.59); assert.ok(r.dd <= -12.5); assert.ok(r.podio); assert.equal(r.custo, 0.315);
    const aberta = (await abertas(m, 'op'))[0]; assert.deepEqual([aberta.resultado, aberta.custo, aberta.liquido], [-80, 0.06, -80.06]);
    pr.S3 = 100; relogio.andar(MIN); await m.n.conferirMesa(); const dd = rank(m, 'op').dd; assert.ok(dd <= -12.5, 'a queda vista pela base não some quando o preço volta');
    const { dados } = m; m.fim(false); m = montarDireto(ags, { dados }); await m.n.iniciar(); await m.n.conferirMesa(); assert.equal(rank(m, 'op').dd, dd, 'nem quando o programa reinicia'); assert.equal(rank(m, 'op').resultado, 29.58);
  } finally { m.fim(); }
});

test('L9: preço próprio e backtest têm selo e ficam fora do pódio; moedas em linhas separadas; até 20 medições', async () => {
  relogio.fixar(T0); const USD = { ...XYZ, simbolo: 'USA', moeda: 'USD' };
  const m = montarDireto({ ff: { man: { ...fonte('ff'), ativos: [XYZ, USD], permissoes: { mesa: 'simulada', mercado: true } }, candles: plano(100) } }); try {
    await m.n.iniciar(); await m.aprovar('ff');
    for (const simbolo of ['XYZ', 'USA']) { await m.pedir.ff('mesa', { tipo: 'abrir', simbolo, lado: 'compra', qtd: 1 }); await m.n.mesa({ tipo: 'abrir', simbolo, lado: 'compra', qtd: 1 }); }
    for (let i = 0; i < 25; i++) { relogio.andar(1000); await m.pedir.ff('medir', { nome: 't' + i, simbolo: 'XYZ', tf: '1h', sinais: [] }); }
    const l = m.n.estado().ranking, conta = l.filter(r => r.fonte === 'conta simulada'), bt = l.filter(r => r.fonte === 'backtest');
    assert.deepEqual(conta.map(r => r.agente + r.moeda).sort(), ['ffBRL', 'ffUSD', 'voceBRL', 'voceUSD']);
    conta.forEach(r => { assert.equal(r.podio, r.agente === 'voce'); assert.equal(r.selo, r.agente === 'ff' ? 'preço do próprio agente' : null); });
    assert.equal(bt.length, 20); assert.ok(bt.some(r => r.nome === 't24') && !bt.some(r => r.nome === 't4')); assert.ok(bt.every(r => !r.podio && r.selo));
  } finally { m.fim(); }
});

test('L9: backtest e conta simulada dão o mesmo número, e a queda dentro da operação aparece', () => {
  const cs = Array.from({ length: 50 }, (_, i) => ({ t: (i + 1) * MIN, o: 100, h: 100, l: i >= 10 && i < 20 ? 20 : 100, c: 100 })), r = backtest({ ativo: XYZ, candles: cs, sinais: [{ t: MIN, lado: 'compra' }, { t: 40 * MIN, lado: 'sair' }], qtd: 1 });
  assert.equal(r.resultado, -0.1); assert.equal(r.custo, 0.1); assert.ok(r.dd <= -80, String(r.dd));
});

test('L14: fonte só com candle diário abre, confere o stop e diz os tempos que tem', async () => {
  relogio.fixar(T0); let preco = 100;
  const m = montarDireto({ ff: { man: { ...fonte('ff', { tempos: ['1D'] }), ativos: [XYZ] }, candles: p => { assert.equal(p.tf, '1D'); return plano(preco)(p); } } }); try {
    await m.n.iniciar(); await m.aprovar('ff'); await assert.rejects(m.n.candles({ fonte: 'ff', simbolo: 'XYZ', tf: '1m' }), /não fornece o tempo 1m/);
    const p = await m.n.mesa({ tipo: 'abrir', simbolo: 'XYZ', lado: 'compra', qtd: 1, stopLoss: 90 }); assert.equal(p.entrada, 100);
    preco = 95; relogio.andar(3 * 36e5); await m.n.conferirMesa(); assert.equal(m.n.estado().posicoes[0].preco, 95, 'o preço anda já no dia da entrada');
    preco = 85; relogio.andar(24 * 36e5); await m.n.conferirMesa(); assert.equal(m.n.estado().posicoes.length, 0); assert.equal(m.n.estado().mesa.at(-1).preco, 85);
  } finally { m.fim(); }
  const parada = montarDireto({ ff: { man: { ...fonte('ff', { tempos: ['1D'] }), ativos: [XYZ] }, candles: p => plano(100)(p).map(c => ({ ...c, t: c.t - 2 * 864e5 })) } }); try {
    await parada.n.iniciar(); await parada.aprovar('ff'); await assert.rejects(parada.n.mesa({ tipo: 'abrir', simbolo: 'XYZ', lado: 'compra', qtd: 1 }), /parece fechado/);
  } finally { parada.fim(); }
});
