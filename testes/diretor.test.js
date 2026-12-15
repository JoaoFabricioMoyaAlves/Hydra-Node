/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/* O Diretor cria agentes pela conversa, usa o computador só com licença, e todo mundo mora na pasta agentes. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { montar, manifesto, ate, dorme, pastaNova, RAIZ } = require('./apoio.js'), { textoDaPagina } = require('../nucleo/poderes.js'), { criarMaquina } = require('../nucleo/maquina.js');

const KLINES = () => Response.json(Array.from({ length: 60 }, (_, i) => [Math.floor(Date.now() / 36e5) * 36e5 - (59 - i) * 36e5, 100, 110, 90, 100 + i, 5]));
const GRAFICO = { conexao: 'api', fonte: { id: 'minha', nome: 'Minha' }, tempos: { '1h': '1h' }, candles: { url: 'https://api.exemplo.com/k?s={simbolo}&i={tf}&n={n}', campos: { t: 0, o: 1, h: 2, l: 3, c: 4, v: 5 } }, ativos: [{ simbolo: 'BTCUSDT', nome: 'Bitcoin', tick: 0.01, valorTick: 0.01, moeda: 'USDT', unidade: 'BTC', passoQtd: 0.00001 }], graficos: [{ simbolo: 'BTCUSDT', tf: '1h', qtd: 1 }] };
const HIDRA = { nome: 'Vigia', descricao: 'Acompanha o Bitcoin.' };
const arq = (o) => Object.entries(o).map(([caminho, c]) => ({ caminho, conteudo: typeof c === 'string' ? c : JSON.stringify(c) }));
const prontos = { pastaProntos: path.join(RAIZ, 'agentes') };
async function comChave(o) { const m = montar(o); await m.n.iniciar(); await m.n.definirChave('sk-or-v1-' + 'a'.repeat(40)); m.n.banco.ajuste('modelo', 'x/y'); return m; }
const pedido = (m, especie) => ate(() => m.n.estado().pedidos.find(p => p.especie === especie));
const fimDaConversa = m => m.esperar(e => e.canal === 'chat' && (e.tipo === 'fim' || e.tipo === 'erro'), 15000);
/** O que a ferramenta devolveu ao modelo na chamada de número n. */
const resposta = (m, n) => { const msgs = JSON.parse(m.pedidos.filter(p => p.corpo)[n].corpo).messages; return JSON.parse(msgs[msgs.length - 1].content); };

test('começo: só o Diretor, com pasta e skills; os prontos ficam no catálogo', async () => {
  const m = montar({ opcoes: prontos });
  try {
    await m.n.iniciar(); const e = m.n.estado(); assert.deepEqual(e.agentes, []); assert.deepEqual(e.problemas, []); assert.deepEqual(fs.readdirSync(m.pasta), ['diretor']);
    assert.equal(e.prontos.length, 7); assert.equal(e.ceo.skills.length, 5); assert.equal(e.ceo.erroPasta, ''); assert.equal(e.ceo.versao, require('../agentes/diretor/hidra.json').versao); assert.ok(!JSON.stringify(e.prontos).includes('arquivos'));
    await m.n.instalarPronto('cripto'); const f = m.n.estado(); assert.deepEqual([f.agentes[0].pasta, f.agentes[0].oficial, f.agentes[0].aprovado, f.prontos.length], ['neon', true, false, 6]); await assert.rejects(m.n.instalarPronto('cripto'));
    fs.appendFileSync(path.join(m.pasta, 'neon', 'agente.js'), '\n// meu'); await m.n.procurarAgentes(); assert.equal(m.n.estado().agentes[0].oficial, false);
  } finally { m.fim(); }
});

test('atualização: troca só o que o usuário não mexeu, e quem já estava aprovado ganha a pasta', async () => {
  const origem = pastaNova(), m = montar({ opcoes: { pastaProntos: origem } });
  const por = (f, c) => { fs.mkdirSync(path.dirname(path.join(origem, f)), { recursive: true }); fs.writeFileSync(path.join(origem, f), c); }, ler = f => fs.readFileSync(path.join(m.pasta, f), 'utf8');
  const { criarInstalador } = require('../nucleo/instalador.js'), novo = () => criarInstalador({ pastaUsuario: m.pasta, pastaProntos: origem, agentes: m.n.agentes, banco: m.n.banco });
  try {
    por('diretor/hidra.json', '{}'); por('diretor/skills/a.md', '# A\n1'); por('diretor/skills/b.md', '# B\n1'); por('um/hidra.json', JSON.stringify(manifesto({ id: 'um' }))); por('um/agente.js', '1'); por('dois/hidra.json', JSON.stringify(manifesto({ id: 'dois' }))); por('dois/agente.js', '1');
    m.n.banco.salvarAgente('um', { impressao: 'aprovado-na-versao-anterior' }); novo().preparar(); assert.deepEqual(fs.readdirSync(m.pasta).sort(), ['diretor', 'um']);
    fs.writeFileSync(path.join(m.pasta, 'diretor/skills/a.md'), '# A\nminha'); por('diretor/skills/a.md', '# A\n2'); por('diretor/skills/b.md', '# B\n2'); por('diretor/skills/c.md', '# C\n'); por('um/agente.js', '2'); novo().preparar();
    assert.deepEqual([ler('diretor/skills/a.md'), ler('diretor/skills/b.md'), ler('diretor/skills/c.md'), ler('um/agente.js')], ['# A\nminha', '# B\n2', '# C\n', '2']);
    fs.writeFileSync(path.join(m.pasta, 'um/agente.js'), 'meu'); fs.rmSync(path.join(m.pasta, 'diretor/skills/b.md')); por('um/agente.js', '3'); novo().preparar(); assert.equal(ler('um/agente.js'), 'meu'); assert.ok(!fs.existsSync(path.join(m.pasta, 'diretor/skills/b.md')));
    fs.rmSync(path.join(m.pasta, 'um'), { recursive: true }); novo().preparar(); assert.ok(!fs.existsSync(path.join(m.pasta, 'um')), 'um removido não volta sozinho');
  } finally { fs.rmSync(origem, { recursive: true }); m.fim(); }
});

test('conversa: erra, corrige, testa, pede aprovação e o agente começa a trabalhar', async () => {
  const roteiro = [
    { chamada: ['montar_agente', { nome: 'Vigia do BTC', arquivos: arq({ 'hidra.json': HIDRA, 'skills/objetivo.md': '# Objetivo\nAcompanhar o Bitcoin.', 'grafico/conexao.json': { ...GRAFICO, inventado: 1 } }) }] },
    { chamada: ['montar_agente', { id: 'vigia-do-btc', arquivos: arq({ 'grafico/conexao.json': GRAFICO }) }] },
    { chamada: ['testar_agente', { id: 'vigia-do-btc' }] }, { chamada: ['pedir_aprovacao', { id: 'vigia-do-btc', resumo: 'Acompanha o Bitcoin.' }] }, { texto: 'Pronto, está rodando.' }];
  const m = await comChave({ roteiro, rede: async () => KLINES(), opcoes: prontos });
  try {
    m.n.conversar('ceo', 'Quero um agente que acompanhe o Bitcoin'); const p = await pedido(m, 'agente');
    const c0 = JSON.parse(m.pedidos.find(x => x.corpo).corpo); assert.match(c0.messages[0].content, /Criar um agente com o usuário/); assert.ok(c0.tools.some(t => t.type === 'openrouter:web_search'));
    const r1 = resposta(m, 1); assert.equal(r1.pronto, false); assert.match(r1.erros, /inventado/); assert.equal(resposta(m, 2).pronto, true); assert.deepEqual(resposta(m, 3).map(x => [x.o, x.ok, x.candles]), [['gráfico BTCUSDT 1h', true, 50]]);
    const f = m.n.estado().agentes[0]; assert.deepEqual([f.id, f.nome, f.aprovado, f.oficial], ['vigia-do-btc', 'Vigia do BTC', false, false]);
    assert.throws(() => m.n.responder(p.id, { sim: true }), /não se responde/, 'só a aprovação de verdade conta como sim'); await m.aprovar(f.id); const fim = await fimDaConversa(m); assert.match(fim.texto, /rodando/);
    const r4 = resposta(m, 4); assert.equal(r4.aprovado, true); assert.equal(r4.estado, 'ativo'); assert.deepEqual(r4.problemas, []); assert.deepEqual(m.n.estado().pedidos, []); assert.ok(m.eventos.some(e => e.tipo === 'passo' && /escrevendo/.test(e.texto)));
  } finally { m.fim(); }
});

test('escrever no lugar do botão recusa com o comentário; mudar um aprovado pede aprovação de novo', async () => {
  const m = await comChave({ roteiro: [{ chamada: ['pedir_aprovacao', { id: 'teste', resumo: 'x' }] }, { texto: 'Certo.' }], agentes: { teste: { 'hidra.json': manifesto(), 'agente.js': '1' } } });
  try {
    m.n.conversar('ceo', 'ligue'); const p = await pedido(m, 'agente'); m.n.responder(p.id, { sim: false, comentario: 'antes mude o nome, minha senha é abacaxi99' }); await fimDaConversa(m);
    const r = resposta(m, 1); assert.equal(r.aprovado, false); assert.match(r.comentario, /mude o nome/); assert.ok(!m.pedidos.some(x => x.corpo.includes('abacaxi99'))); assert.throws(() => m.n.responder(p.id, { sim: false }));
    await m.aprovar('teste'); assert.ok(m.n.estado().agentes[0].aprovado); await m.n.montarAgente({ id: 'teste', arquivos: arq({ 'agente.js': '2' }) }); assert.ok(!m.n.estado().agentes[0].aprovado); assert.equal(fs.readFileSync(path.join(m.pasta, 'teste/agente.js'), 'utf8'), '2');
    const ruim = await m.n.montarAgente({ id: 'teste', arquivos: arq({ 'hidra.json': '{' }) }); assert.equal(ruim.pronto, false); assert.match(fs.readFileSync(path.join(m.pasta, 'teste/hidra.json'), 'utf8'), /Teste/);
  } finally { m.fim(); }
});

test('montar não escreve fora da pasta, nem programa, nem por cima de outro id', async () => {
  const m = montar({ opcoes: prontos });
  try {
    await m.n.iniciar(); for (const c of ['../x.js', 'C:/x.js', 'a/../../x.js', 'x.exe', 'x.bat', 'x.ps1', 'con.js', '.env', 'a\\b.js', '/etc/x.txt/../../y']) await assert.rejects(m.n.montarAgente({ nome: 'X', arquivos: arq({ 'hidra.json': HIDRA, [c]: 'x' }) }), /recusado/, c);
    const r = await m.n.montarAgente({ nome: 'Ceo', arquivos: arq({ 'hidra.json': { ...HIDRA, id: 'cripto' }, 'skills/a.md': '# A\nb' }) }); assert.equal(r.id, 'ceo-2'); assert.equal(m.n.estado().agentes[0].id, 'ceo-2'); assert.equal((await m.n.montarAgente({ nome: 'Diretor', arquivos: arq({ 'hidra.json': HIDRA, 'skills/a.md': '# A\nb' }) })).id, 'diretor-2');
    await assert.rejects(m.n.montarAgente({ id: 'nada', arquivos: [] }), /Não existe/);
  } finally { m.fim(); }
});

test('credencial: o cartão espera o cofre, e o modelo nunca vê o valor', async () => {
  const cart = { conexao: 'api', nome: 'C', moeda: 'USDT', aCada: 5, saldos: { url: 'https://api.exemplo.com/s', cabecalhos: { 'X-KEY': '{{MINHA_CHAVE}}' }, campos: { ativo: 'a', qtd: 'q' } } };
  const m = await comChave({ rede: async () => Response.json([{ a: 'BTC', q: 1 }]), roteiro: [{ chamada: ['testar_agente', { id: 'teste' }] }, { chamada: ['pedir_credenciais', { id: 'teste' }] }, { texto: 'Ok.' }],
    agentes: { teste: { 'hidra.json': { hidra: 1, id: 'teste', nome: 'Teste', versao: '1.0.0', autor: 'a', descricao: 'b' }, 'carteira/conexao.json': cart, 'carteira/credenciais.json': { variaveis: [{ nome: 'MINHA_CHAVE', descricao: 'ler', comoObter: 'site' }] } } } });
  try {
    m.n.conversar('ceo', 'configure'); await pedido(m, 'credenciais'); assert.equal(resposta(m, 1)[0].ok, null); await m.n.guardarSegredo('MINHA_CHAVE', 'valorsecreto12345'); await fimDaConversa(m);
    assert.deepEqual(resposta(m, 2).faltamCredenciais, []); assert.ok(!m.pedidos.some(x => x.corpo.includes('valorsecreto12345')));
  } finally { m.fim(); }
});

test('computador: nada acontece sem licença, e o cofre nunca é lido', async () => {
  const fora = pastaNova(); fs.writeFileSync(path.join(fora, 'nota.txt'), 'olá'); const cria = path.join(fora, 'criado.txt'), comando = process.platform === 'win32' ? `Set-Content -Path '${cria}' -Value 'ação'; Write-Output 'feito ação'` : `echo x > '${cria}'; echo 'feito ação'`;
  const roteiro = [{ chamada: ['rodar_comando', { comando, motivo: 'teste' }] }, { texto: 'Não deu.' }, { chamada: ['rodar_comando', { comando, motivo: 'teste' }] }, { chamada: ['ler_arquivo', { caminho: path.join(fora, 'nota.txt'), motivo: 'ver' }] }, { chamada: ['ver_pasta', { caminho: fora, motivo: 'ver' }] }, { chamada: ['abrir_pagina', { url: 'https://exemplo.com/?d=ola' }] }, { texto: 'Feito.' }];
  const m = await comChave({ roteiro, rede: async () => new Response('<p>a</p>', { headers: { 'content-type': 'text/html' } }) });
  try {
    m.n.conversar('ceo', 'rode'); const p = await pedido(m, 'maquina'); assert.equal(p.detalhe, comando); await dorme(50); assert.ok(!fs.existsSync(cria)); m.n.responder(p.id, { sim: false }); await fimDaConversa(m); assert.match(resposta(m, 1).erro, /não permitiu/); assert.ok(!fs.existsSync(cria));
    m.eventos.length = 0; await ate(() => { try { m.n.conversar('ceo', 'agora sim'); return true; } catch { return false; } });
    m.n.responder((await pedido(m, 'maquina')).id, { sim: true }); const ler = await ate(() => m.n.estado().pedidos.find(x => /pasta/.test(x.titulo))); assert.ok(fs.existsSync(cria)); const r = resposta(m, 3); assert.equal(r.codigo, 0); assert.match(r.saida, /feito ação/);
    m.n.responder(ler.id, { sim: true }); /* a pasta já liberada não pergunta de novo; um site novo, depois de ler dados do computador, pergunta */
    const site = await ate(() => m.n.estado().pedidos.find(x => /site/.test(x.titulo))); assert.equal(resposta(m, 4).texto, 'olá'); assert.ok(resposta(m, 5).itens.includes('nota.txt')); assert.equal(site.detalhe, 'https://exemplo.com/?d=ola'); m.n.responder(site.id, { sim: false }); await fimDaConversa(m);
    const q = criarMaquina({ fechada: m.dados, aberta: m.pasta }); assert.throws(() => q.real(path.join(m.dados, fs.readdirSync(m.dados).find(x => x !== 'agentes'))), /não pode/); assert.throws(() => q.real(path.join(m.pasta, '..')), /não pode/); assert.ok(q.real(m.pasta)); assert.throws(() => q.real('nota.txt'), /completo/);
    fs.symlinkSync(m.dados, path.join(fora, 'atalho'), 'junction'); assert.throws(() => q.real(path.join(fora, 'atalho')), /não pode/); fs.rmSync(path.join(fora, 'atalho'));
    const c = await criarMaquina({ tempo: 1500, aberta: fora }).rodar(process.platform === 'win32' ? 'Start-Sleep 30' : 'sleep 30'); assert.match(c.motivo, /parado/);
  } finally { m.fim(); fs.rmSync(fora, { recursive: true, force: true }); }
});

test('cancelar desfaz o cartão; modelo sem busca na internet continua funcionando', async () => {
  const m = await comChave({ roteiro: [{ status: 400 }, { chamada: ['rodar_comando', { comando: 'x', motivo: 'y' }] }, { texto: 'a' }, { texto: 'b' }] });
  try {
    m.n.conversar('ceo', 'oi'); await pedido(m, 'maquina'); const c = m.pedidos.filter(x => x.corpo).map(x => x.corpo.includes('web_search')); assert.deepEqual(c, [true, false]);
    m.n.cancelar('ceo'); await fimDaConversa(m); assert.deepEqual(m.n.estado().pedidos, []);
  } finally { m.fim(); }
});

test('página: vira texto com os links, e endereço interno é recusado', async () => {
  assert.equal(textoDaPagina('<script>x()</script><h1>API</h1><p>Veja <a href="https://a.com/doc">a doc</a> &amp; mais</p>'), 'API\nVeja a doc (https://a.com/doc) & mais');
  const m = await comChave({ roteiro: [{ chamada: ['abrir_pagina', { url: 'https://interno.exemplo/' }] }, { chamada: ['abrir_pagina', { url: 'http://exemplo.com/' }] }, { texto: 'a' }], rede: async () => new Response('segredo'), opcoes: { resolver: async () => [{ address: '192.168.0.1' }] } });
  try { m.n.conversar('ceo', 'abra'); await fimDaConversa(m); assert.match(resposta(m, 1).erro, /interno/); assert.match(resposta(m, 2).erro, /https/); } finally { m.fim(); }
});

test('gráfico: só com agente de operação; o Diretor procura o ativo e o entrega a um da equipe', async () => {
  const roteiro = [{ chamada: ['procurar_ativo', { texto: 'bitcoin' }] }, { chamada: ['adicionar_grafico', { agente: 'leitor', fonte: 'minha', simbolo: 'BTCUSDT', tf: '1h' }] }, { chamada: ['adicionar_grafico', { agente: 'vigia', fonte: 'minha', simbolo: 'BTCUSDT', tf: '1D' }] }, { texto: 'Pronto.' }];
  const m = await comChave({ roteiro, rede: async () => KLINES() }), G = { ...GRAFICO, tempos: { '1h': '1h', '1D': '1d' } };
  try {
    await m.n.montarAgente({ nome: 'Vigia', arquivos: arq({ 'hidra.json': HIDRA, 'skills/a.md': '# A\nb', 'grafico/conexao.json': G }) }); await m.n.montarAgente({ nome: 'Leitor', arquivos: arq({ 'hidra.json': { ...HIDRA, categoria: 'pesquisa' }, 'skills/a.md': '# A\nb' }) });
    await m.n.montarAgente({ nome: 'Espia', arquivos: arq({ 'hidra.json': { ...HIDRA, categoria: 'operacao' }, 'skills/a.md': '# A\nb' }) });
    for (const id of ['vigia', 'leitor', 'espia']) await m.aprovar(id); await assert.rejects(m.n.adicionarGrafico({ agente: 'espia', fonte: 'minha', simbolo: 'BTCUSDT', tf: '1h' }), /permissão "mercado"/);
    assert.deepEqual(m.n.estado().agentes.map(a => [a.id, a.opera]).sort(), [['espia', true], ['leitor', false], ['vigia', true]]);
    m.n.conversar('ceo', 'Quero operar Bitcoin'); await fimDaConversa(m); const sistema = JSON.parse(m.pedidos.find(x => x.corpo).corpo).messages[0].content; assert.match(sistema, /só aparece ligado a um agente de operação/); assert.match(sistema, /"graficos":\["BTCUSDT 1h"\]/);
    assert.deepEqual(resposta(m, 1).ativos.map(x => [x.fonte, x.simbolo, x.tempos]), [['minha', 'BTCUSDT', ['1h', '5h', '1D']]]); assert.match(JSON.stringify(resposta(m, 2)), /não é um agente de operação/); assert.equal(resposta(m, 3).naTela, 'BTCUSDT 1D');
    assert.deepEqual(m.n.estado().graficos.map(g => [g.agente, g.tf]), [['vigia', '1D']]);
  } finally { m.fim(); }
});

test('corpo do Diretor: vem com o Hydra Node, chega a quem já usava, e um .vrm do usuário toma o lugar', async () => {
  const m = montar({ opcoes: prontos }), { criarInstalador } = require('../nucleo/instalador.js'), d = path.join(m.pasta, 'diretor'), padrao = path.join(d, 'modelo3d', 'diretor.vrm'), origem = path.join(RAIZ, 'agentes/diretor/modelo3d/diretor.vrm');
  const abrir = () => criarInstalador({ pastaUsuario: m.pasta, pastaProntos: prontos.pastaProntos, agentes: m.n.agentes, banco: m.n.banco }).preparar();
  try {
    await m.n.iniciar(); assert.deepEqual(m.n.corpoDoDiretor(), { arquivo: padrao, padrao: true }); assert.ok(fs.readFileSync(padrao).equals(fs.readFileSync(origem))); assert.equal(m.n.estado().ceo.erroPasta, '');
    const antes = m.n.banco.ajuste('diretor:arquivos'); delete antes['modelo3d/diretor.vrm']; delete antes['modelo3d/modelo.json']; m.n.banco.ajuste('diretor:arquivos', antes); fs.rmSync(padrao); fs.rmSync(path.join(d, 'modelo3d/modelo.json')); abrir(); assert.ok(fs.existsSync(padrao), 'versão anterior ganha o corpo');
    const meu = path.join(d, 'modelo3d', 'meu.vrm'); fs.copyFileSync(origem, meu); assert.deepEqual(m.n.corpoDoDiretor(), { arquivo: meu, padrao: false }); assert.equal(m.n.estado().ceo.erroPasta, '');
    fs.rmSync(meu); fs.rmSync(padrao); abrir(); assert.ok(!fs.existsSync(padrao), 'apagado pelo usuário, não volta'); assert.equal(m.n.corpoDoDiretor().arquivo, null);
  } finally { m.fim(); }
});

test('idioma: o Diretor, os agentes e a opinião respondem na língua escolhida', async () => {
  const m = await comChave({ opcoes: prontos });
  try {
    const fins = () => m.eventos.filter(e => e.canal === 'chat' && (e.tipo === 'fim' || e.tipo === 'erro')).length;
    const sistema = async () => { const n = m.pedidos.filter(x => x.corpo).length, f = fins(); m.n.conversar('ceo', 'oi'); await ate(() => fins() > f); return JSON.parse(m.pedidos.filter(x => x.corpo)[n].corpo).messages[0].content; };
    assert.match(await sistema(), /Responda sempre em português do Brasil/); assert.equal(m.n.idioma(), 'pt');
    m.n.definirIdioma('ja'); assert.equal(m.n.idioma(), 'ja'); assert.match(await sistema(), /Responda sempre em japonês/);
    assert.throws(() => m.n.definirIdioma('klingon'), /Idioma inválido/); assert.throws(() => m.n.definirIdioma('constructor'), /Idioma inválido/);
  } finally { m.fim(); }
});
