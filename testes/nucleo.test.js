/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { montar, manifesto, protetor, pastaNova } = require('./apoio.js');
const { criarCofre } = require('../nucleo/cofre.js');
const { conferirManifesto } = require('../nucleo/manifesto.js');
const { enderecoPrivado } = require('../nucleo/rede.js');
const { backtest } = require('../nucleo/medidor.js');
const { criarExecutorPrograma } = require('../nucleo/executor-programa.js');

const CHAVE = 'sk-or-v1-0123456789abcdef0123456789abcdef';
const bytesDoDisco = d => fs.readdirSync(d, { recursive: true, withFileTypes: true }).filter(x => x.isFile()).map(x => fs.readFileSync(path.join(x.parentPath, x.name)).toString('latin1')).join('\n');

test('cofre: guarda cifrado, abre de novo e percebe adulteração', () => {
  const arquivo = path.join(pastaNova(), 'cofre.json'), c = criarCofre({ arquivo, protetor });
  c.guardar('SENHA_1', 'abacaxi-azul-77'); c.guardar('SENHA_2', 'outra');
  assert.ok(!fs.readFileSync(arquivo, 'utf8').includes('abacaxi'));
  assert.equal(criarCofre({ arquivo, protetor }).usar('SENHA_1'), 'abacaxi-azul-77');
  const d = JSON.parse(fs.readFileSync(arquivo, 'utf8')); d.itens.SENHA_1 = d.itens.SENHA_2; fs.writeFileSync(arquivo, JSON.stringify(d));
  assert.throws(() => criarCofre({ arquivo, protetor }).usar('SENHA_1'));
  assert.throws(() => c.guardar('nome ruim', 'x'));
});

test('filtro: acha segredos e deixa texto comum em paz', () => {
  const m = montar(); try {
    const f = t => m.n.filtro.extrair(t);
    for (const [t, v] of [['minha senha é hidra123', 'hidra123'], ['senha do MT5: Xy7!pqrs, ok?', 'Xy7!pqrs'], ['password=abcDEF99', 'abcDEF99'], ['a senha é "duas palavras aqui"', 'duas palavras aqui'], ['usa ' + CHAVE + ' aí', CHAVE], ['cartão 4111 1111 1111 1111 vence hoje', '4111 1111 1111 1111'], ['minha senha hidra456', 'hidra456']]) {
      const r = f(t); assert.ok(!r.texto.includes(v), t + ' → ' + r.texto); assert.ok(r.nomes.length >= 1, t);
    }
    for (const t of ['esqueci minha senha, e agora?', 'como está o WIN hoje?', 'o preço foi a 127525 às 22:20', 'qual token está subindo?']) assert.deepEqual(f(t), { texto: t, nomes: [] });
    assert.ok(!f('de novo: hidra123').texto.includes('hidra123'), 'valor já conhecido é trocado em qualquer frase');
  } finally { m.fim(); }
});

test('senha colada no chat não aparece em envio, evento, banco ou disco', async () => {
  const m = montar({ roteiro: [{ texto: 'Guardei, pode deixar.' }, { texto: 'Certo.' }] }); try {
    await m.n.iniciar(); await m.n.definirChave(CHAVE);
    const r = m.n.conversar('ceo', 'minha senha do banco é Tubarao#9981 e a chave ' + CHAVE);
    assert.equal(r.nomes.length, 1); assert.ok(!r.texto.includes('Tubarao'));
    await m.esperar(e => e.canal === 'chat' && e.tipo === 'fim');
    m.eventos.length = 0; m.n.conversar('ceo', 'lembra da Tubarao#9981?'); await m.esperar(e => e.canal === 'chat' && e.tipo === 'fim');
    const envios = m.pedidos.filter(p => p.url.includes('chat')); assert.equal(envios.length, 2);
    envios.forEach(p => { assert.ok(!p.corpo.includes('Tubarao')); assert.ok(!p.corpo.includes(CHAVE)); assert.equal(p.cabecalhos.authorization, 'Bearer ' + CHAVE); });
    assert.ok(!JSON.stringify([m.eventos, m.n.estado(), m.n.conversa('ceo')]).match(/Tubarao|sk-or-v1/));
    assert.ok(!bytesDoDisco(m.dados).match(/Tubarao|sk-or-v1/));
  } finally { m.fim(); }
});

test('gateway: sem chave avisa, limite do dia bloqueia, chave recusada não fica', async () => {
  const m = montar({ roteiro: [{ texto: 'oi', custo: 0.5 }] }); try {
    await m.n.iniciar(); m.n.conversar('ceo', 'oi');
    assert.equal((await m.esperar(e => e.tipo === 'erro')).codigo, 'sem_chave');
    await m.n.definirChave(CHAVE); m.n.configurar('ceo', { limite: 0.4 }); m.eventos.length = 0;
    m.n.conversar('ceo', 'oi'); await m.esperar(e => e.tipo === 'fim'); assert.equal(m.n.estado().ceo.gasto, 0.5);
    m.eventos.length = 0; m.n.conversar('ceo', 'de novo'); assert.equal((await m.esperar(e => e.tipo === 'erro')).codigo, 'limite');
    assert.equal(m.pedidos.filter(p => p.url.includes('chat')).length, 1);
  } finally { m.fim(); }
});

test('manifesto: recusa o que a tela de aprovação não sabe mostrar', () => {
  assert.deepEqual(conferirManifesto(manifesto()).erros, []);
  for (const x of [{ id: 'ceo' }, { hidra: 2 }, { extra: 1 }, { permissoes: { arquivos: true } }, { permissoes: { operarAoVivo: true } }, { permissoes: { internet: ['*'] } }, { permissoes: { internet: ['127.0.0.1'] } }, { permissoes: { internet: ['localhost'] } },
    { permissoes: { internet: ['a.com'], cofre: [{ nome: 'OPENROUTER_API_KEY', dominio: 'a.com' }] } }, { permissoes: { cofre: [{ nome: 'X_KEY', dominio: 'b.com' }] } }, { execucao: { tipo: 'js', entrada: '../fora.js' } }, { execucao: { tipo: 'programa', comando: 'cmd', entrada: 'a.py' } }, { nome: 'Dire\u202ector' }])
    assert.ok(conferirManifesto(manifesto(x)).erros.length, JSON.stringify(x));
});

test('agente: só roda aprovado, e qualquer mudança pede nova aprovação', async () => {
  const m = montar({ agentes: { a: { 'hidra.json': manifesto(), 'agente.js': "hidra.aoIniciar(() => hidra.publicar({texto:'liguei'}));" } } }); try {
    await m.n.iniciar(); const ficha = () => m.n.estado().agentes[0];
    assert.equal(ficha().aprovado, false); assert.equal(m.n.estado().registros.length, 0);
    await assert.rejects(m.n.aprovar('teste', 'impressao-errada')); await m.aprovar('teste');
    assert.equal(ficha().estado, 'ativo'); assert.equal(m.n.estado().registros[0].texto, 'liguei');
    await m.n.pausar('teste', true); assert.equal(ficha().estado, 'parado'); await m.n.pausar('teste', false); assert.equal(ficha().estado, 'ativo');
    fs.appendFileSync(path.join(m.pasta, 'a', 'agente.js'), '\n// mudou'); await m.n.procurarAgentes();
    assert.equal(ficha().aprovado, false); assert.equal(ficha().mudou, true); assert.equal(ficha().estado, 'parado');
  } finally { m.fim(); }
});

test('rede do agente: só https nos domínios aprovados, e variável do cofre só para o domínio dela', async () => {
  const vistos = [], rede = async (u, o) => { vistos.push([u, o]); if (u.includes('/sai')) return new Response('', { status: 302, headers: { location: 'https://mau.com/' } }); return new Response('recebi ' + (o.headers['X-K'] || '')); };
  const perm = { internet: ['api.bom.com', 'outro.com'], cofre: [{ nome: 'MINHA_KEY', dominio: 'api.bom.com' }] };
  const m = montar({ rede, agentes: { a: { 'hidra.json': manifesto({ permissoes: perm, ferramentas: [{ nome: 'ir', descricao: 'x' }] }), 'agente.js': "hidra.ferramenta('ir', a => hidra.buscar(a.url, {cabecalhos:{'X-K': a.k || ''}}));" } } }); try {
    await m.n.iniciar(); await m.aprovar('teste'); m.n.guardarSegredo('MINHA_KEY', 'valor-super-secreto');
    const ir = (url, k) => m.n.agentes.chamar('teste', 'ferramenta', { nome: 'ir', args: { url, k } });
    const r = await ir('https://api.bom.com/x', '{{MINHA_KEY}}');
    assert.equal(vistos[0][1].headers['X-K'], 'valor-super-secreto'); assert.equal(r.texto, 'recebi {{MINHA_KEY}}', 'o agente nunca vê o valor, nem se o site devolver');
    for (const u of ['https://mau.com/', 'http://api.bom.com/', 'https://api.bom.com:8443/', 'https://api.bom.com/sai', 'https://x@api.bom.com/']) await assert.rejects(ir(u), u);
    await assert.rejects(ir('https://outro.com/', '{{MINHA_KEY}}'), /não está liberada/);
  } finally { m.fim(); }
  ['127.0.0.1', '10.1.1.1', '192.168.0.1', '169.254.169.254', '172.20.0.1', '::1', 'fd00::1', '::ffff:10.0.0.1'].forEach(i => assert.ok(enderecoPrivado(i), i));
  ['8.8.8.8', '2606:4700::1111'].forEach(i => assert.ok(!enderecoPrivado(i), i));
});

const ATIVO = { simbolo: 'XYZ', tick: 1, valorTick: 1, moeda: 'BRL' };
test('mesa: o preço é o da base, o agente só mexe no que é dele, e o stop encerra', async () => {
  const src = `let preco = 100; hidra.fonte(({n, tf}) => { const ms = HidraGrafico.msDoTempo(tf), f = Math.floor(Date.now()/ms)*ms; return Array.from({length:n}, (_, i) => ({t: f-(n-1-i)*ms + (preco<100 && i===n-1 ? ms : 0), o:preco, h:preco, l:preco, c:preco})); });
    hidra.ferramenta('preco', a => { preco = a.v; }); hidra.ferramenta('mesa', a => hidra.mesa(a));`;
  const m = montar({ agentes: { a: { 'hidra.json': manifesto({ permissoes: { mesa: 'simulada' }, ativos: [ATIVO], fonte: { id: 'fonte-teste', nome: 'F' }, ferramentas: [{ nome: 'preco', descricao: 'x' }, { nome: 'mesa', descricao: 'x' }] }), 'agente.js': src } } }); try {
    await m.n.iniciar(); await m.aprovar('teste'); const f = (nome, args) => m.n.agentes.chamar('teste', 'ferramenta', { nome, args });
    const p = await f('mesa', { tipo: 'abrir', simbolo: 'XYZ', lado: 'compra', qtd: 2, preco: 1, stopLoss: 90, stopGain: 130 });
    assert.equal(p.entrada, 100, 'o agente tentou dizer que comprou a 1'); await assert.rejects(f('mesa', { tipo: 'abrir', simbolo: 'XYZ', lado: 'compra', qtd: 2 }), /Já existe/);
    const meu = await m.n.mesa({ tipo: 'abrir', simbolo: 'XYZ', lado: 'compra', qtd: 1 }); await assert.rejects(f('mesa', { tipo: 'encerrar', id: meu.id }), /próprias/);
    await f('preco', { v: 85 }); await new Promise(r => setTimeout(r, 2100)); await m.n.conferirMesa();
    const r = m.n.estado().ranking.find(x => x.agente === 'teste'); assert.equal(r.ops, 1); assert.equal(r.resultado, -30.18, '-30 de preço e 0,18 de custo (0,05% de 200 na entrada e de 170 na saída)'); assert.equal(r.ac, 0);
    assert.ok(m.eventos.some(e => e.canal === 'mesa' && e.msg.tipo === 'encerrar' && e.msg.id === p.id));
  } finally { m.fim(); }
});

test('medidor: entra na abertura seguinte, desconta custo e calcula o resultado', () => {
  const c = (t, o, x) => ({ t, o, h: Math.max(o, x), l: Math.min(o, x), c: x }), cs = [c(1, 100, 100), c(2, 100, 110), c(3, 110, 120), c(4, 120, 120)];
  const r = backtest({ ativo: ATIVO, candles: cs, sinais: [{ t: 1, lado: 'compra' }, { t: 3, lado: 'sair' }], qtd: 10, custoPct: 0 });
  assert.deepEqual({ ops: r.ops, resultado: r.resultado, res: r.res, dd: r.dd, ac: r.ac }, { ops: 1, resultado: 200, res: 20, dd: 0, ac: 100 });
  assert.equal(backtest({ ativo: ATIVO, candles: cs, sinais: [{ t: 1, lado: 'compra' }, { t: 3, lado: 'sair' }], qtd: 10, custoPct: 1 }).resultado, 178);
});

test('diretor: delega ao agente, que usa a própria ferramenta, e junta a resposta', async () => {
  const roteiro = [{ chamada: ['delegar', { agente: 'teste', pedido: 'some 2 e 3' }] }, { chamada: ['somar', { a: 2, b: 3 }] }, { texto: 'Deu 5.' }, { texto: 'O Teste respondeu: 5.' }];
  const m = montar({ roteiro, agentes: { a: { 'hidra.json': manifesto({ ferramentas: [{ nome: 'somar', descricao: 'soma' }] }), 'agente.js': "hidra.ferramenta('somar', a => ({total: a.a + a.b}));" } } }); try {
    await m.n.iniciar(); await m.aprovar('teste'); await m.n.definirChave(CHAVE); m.n.conversar('ceo', 'peça ao Teste 2+3');
    assert.equal((await m.esperar(e => e.tipo === 'fim')).texto, 'O Teste respondeu: 5.');
    const c = m.pedidos.filter(p => p.url.includes('chat')).map(p => JSON.parse(p.corpo)); assert.match(c[2].messages.at(-1).content, /"total":5/); assert.match(c[3].messages.at(-1).content, /Deu 5/);
    assert.deepEqual(c[1].tools.map(t => t.function.name), ['somar'], 'o agente não recebe as ferramentas do Diretor');
    assert.ok(m.n.agentes.ficha(m.n.agentes.pega('teste')).gasto > 0);
  } finally { m.fim(); }
});

test('programa: conversa por JSON-RPC, avisa quando cai e não herda variáveis do ambiente', async () => {
  const pasta = pastaNova(); process.env.SEGREDO_DO_AMBIENTE = 'nao-pode';
  fs.writeFileSync(path.join(pasta, 'a.js'), "require('readline').createInterface({input:process.stdin}).on('line',l=>{const m=JSON.parse(l);if(m.method==='cair')process.exit(3);if(m.method)console.log(JSON.stringify({jsonrpc:'2.0',id:m.id,result:{eco:m.params,env:process.env.SEGREDO_DO_AMBIENTE||null}}));});");
  let saiu; const fim = new Promise(r => { saiu = r; });
  const p = await criarExecutorPrograma({ comandos: { node: { arquivo: process.execPath, env: {} } } }).iniciar({ id: 'x', manifesto: { execucao: { comando: 'node', entrada: 'a.js' } }, pasta, aoPedir: async () => {}, aoSair: saiu });
  assert.deepEqual(await p.chamar('oi', { a: 'ção' }), { eco: { a: 'ção' }, env: null }); await assert.rejects(p.chamar('cair', {})); assert.match(await fim, /código 3/);
});

test('agentes oficiais: todos os hidra.json são válidos', async () => {
  const m = montar({ oficiais: true }); try { await m.n.iniciar(); const e = m.n.estado(); assert.deepEqual(e.problemas, []); assert.equal(e.agentes.length, 7); assert.ok(e.agentes.every(a => a.oficial && !a.aprovado)); } finally { m.fim(); }
});

test('modelos: as pastas para copiar são agentes válidos', async () => {
  const { RAIZ } = require('./apoio.js'), { lerPasta, montarAgente } = require('../nucleo/agentes.js');
  for (const d of fs.readdirSync(path.join(RAIZ, 'modelos'))) {
    const { arquivos, vrms } = lerPasta(path.join(RAIZ, 'modelos', d)); assert.doesNotThrow(() => montarAgente(arquivos, vrms), d);
  }
});

test('agentes prontos têm fim de linha fixo: a impressão é a mesma em qualquer máquina, e a atualização não derruba aprovações', () => {
  const fs = require('node:fs'), path = require('node:path'), { RAIZ } = require('./apoio.js');
  for (const f of fs.readdirSync(path.join(RAIZ, 'agentes'), { recursive: true }).map(String).filter(f => /\.(json|md|js|py)$/.test(f))) assert.ok(!fs.readFileSync(path.join(RAIZ, 'agentes', f)).includes(13), f);
});

test('interface: fontes dentro do programa, com licença, e nada do Google', () => {
  const fs = require('node:fs'), path = require('node:path'), r = path.join(__dirname, '..'), ler = p => fs.readFileSync(path.join(r, p), 'utf8');
  for (const p of ['app/index.html', 'app/mundo.html', 'electron/main.js']) assert.ok(!/fonts\.(googleapis|gstatic)/.test(ler(p)), p);
  const usados = [...ler('app/fontes/fontes.css').matchAll(/url\(([^)]+)\)/g)].map(m => m[1]); assert.equal(usados.length, 2);
  for (const n of [...usados, 'OFL-Manrope.txt', 'OFL-Cinzel.txt']) assert.ok(fs.statSync(path.join(r, 'app/fontes', n)).size > 1000, n);
});
