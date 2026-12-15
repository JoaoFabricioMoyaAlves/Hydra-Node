/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/* Personagem no pacote, diagnóstico, modelos, instalação por .zip e remoção. */
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const { doModelo, montar, manifesto, pastaNova, protetor, RAIZ, dorme, ate } = require('./apoio.js');

/* ---------- L3 ---------- */
/** glTF binário mínimo com a extensão de VRM; recheio: bytes a mais no fim. */
function vrm(recheio = 0) {
  const j = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, extensions: { VRMC_vrm: { specVersion: '1.0' } } })), js = Buffer.concat([j, Buffer.alloc((4 - j.length % 4) % 4, 32)]), b = Buffer.alloc(20);
  b.write('glTF', 0, 'latin1'); b.writeUInt32LE(2, 4); b.writeUInt32LE(20 + js.length + recheio, 8); b.writeUInt32LE(js.length, 12); b.write('JSON', 16, 'latin1'); return Buffer.concat([b, js, Buffer.alloc(recheio)]);
}
const CORPO = { arquivo: 'corpo.vrm', autor: 'Maria 3D', licenca: 'CC BY 4.0' };
function comVrm(bytes) { const m = montar({ agentes: { um: { 'hidra.json': manifesto({ id: 'um', personagem: CORPO }), 'agente.js': '' } } }), f = path.join(m.pasta, 'um', 'corpo.vrm'); if (bytes) fs.writeFileSync(f, bytes); return { ...m, f }; }
test('L3: personagem do pacote entra na aprovação, só é servido aprovado e só com os bytes aprovados', async () => {
  const m = comVrm(vrm(5000));
  try {
    await m.n.iniciar(); const a = m.n.agentes.pega('um'), f = () => m.n.estado().agentes[0]; assert.ok(![...a.arquivos.values()].some(b => b.length > 4000), 'o .vrm não fica na memória'); await ate(() => a.impressao);
    assert.deepEqual(f().personagem, CORPO); assert.ok(f().fatos.some(x => /Maria 3D.*CC BY 4.0/.test(x[1]))); await assert.rejects(m.n.personagem('um'), /aprovado/);
    await m.aprovar('um'); assert.deepEqual(await m.n.personagem('um'), vrm(5000)); assert.equal(f().estado, 'ativo');
    const outro = vrm(5000); outro[outro.length - 1] = 1; fs.writeFileSync(m.f, outro); await assert.rejects(m.n.personagem('um'), /mudou/);
    m.n.procurarAgentes(); await ate(() => !f().conferindo); assert.equal(f().aprovado, false); assert.equal(f().mudou, true);
    await assert.rejects(m.n.personagem('ninguem')); await assert.rejects(m.n.personagem('../um'));
  } finally { m.fim(); }
});
test('L3: ao reabrir, a conferência do .vrm não trava o início e a aprovação continua valendo', async () => {
  const m = comVrm(vrm(40 * 1024 * 1024)), { criarNucleo } = require('../nucleo/index.js');
  try {
    await m.n.iniciar(); await ate(() => m.n.agentes.pega('um').impressao, 20000); await m.aprovar('um'); m.n.encerrar();
    const js = { async iniciar() { return { chamar: async () => true, parar() {} }; } }, n = criarNucleo({ pastaDados: m.dados, protetor, buscar: async () => { throw new Error('x'); }, intervaloMesa: 1e9, executores: { js }, pastasAgentes: [{ caminho: m.pasta }], emitir() {} });
    const t = performance.now(), pronto = n.iniciar(), sinc = performance.now() - t; assert.ok(sinc < 500, 'parte síncrona: ' + sinc); let voltas = 0; const r = setInterval(() => voltas++, 1);
    assert.deepEqual([n.estado().agentes[0].conferindo, n.estado().agentes[0].mudou], [true, false]); await pronto; clearInterval(r); assert.ok(voltas > 0, 'o programa continua respondendo enquanto confere'); assert.equal(n.estado().agentes[0].estado, 'ativo'); n.encerrar();
  } finally { fs.rmSync(m.dados, { recursive: true, force: true }); }
});
test('L3: .vrm falso, grande demais, faltando ou sem licença é recusado', async () => {
  const { conferirManifesto } = require('../nucleo/manifesto.js'), erro = p => conferirManifesto(manifesto({ personagem: p })).erros.join(' ');
  assert.equal(erro({ ...CORPO, link: 'https://exemplo.com/maria' }), ''); assert.match(erro({ arquivo: 'x.vrm', autor: 'a' }), /licenca/); assert.match(erro({ ...CORPO, autor: '' }), /autor/); assert.match(erro({ ...CORPO, arquivo: '../x.vrm' }), /arquivo/); assert.match(erro({ ...CORPO, arquivo: 'x.exe' }), /\.vrm/); assert.match(erro({ ...CORPO, link: 'javascript:alert(1)' }), /https/);
  for (const [b, q] of [[Buffer.from('MZ isto nao e um modelo 3d, de jeito nenhum'), /glTF/], [vrm(10).subarray(0, -1), /glTF/], [vrm(60 * 1024 * 1024), /60 MB/], [null, /falta o arquivo/]]) {
    const m = comVrm(b); try { await m.n.iniciar(); const e = m.n.estado(); assert.equal(e.agentes.length, 0); assert.match(JSON.stringify(e.problemas), q); } finally { m.fim(); }
  }
});

/* ---------- L13 ---------- */
test('L13: erros, avisos e falhas do agente viram uma lista curta, com limite e sem segredos', async () => {
  const m = montar({ agentes: { um: { 'hidra.json': manifesto({ id: 'um' }), 'agente.js': "console.warn('valor segredo-muito-longo-123'); for (let i = 0; i < 200; i++) console.error('erro ' + i);" }, dois: { 'hidra.json': manifesto({ id: 'dois' }), 'agente.js': "hidra.aoIniciar(() => hidra.aCada(5000, () => { throw new Error('quebrou aqui'); }));" } } });
  try {
    await m.n.iniciar(); await m.n.guardarSegredo('MINHA', 'segredo-muito-longo-123'); await m.aprovar('um'); await m.aprovar('dois'); await ate(() => m.eventos.some(e => e.canal === 'diagnostico' && e.agente === 'dois'));
    const d = m.n.estado().diagnostico, l = d.um; assert.ok(l.length <= 40 && l.length > 5); assert.ok(!JSON.stringify([m.eventos, l]).includes('segredo-muito')); assert.match(l[0].texto, /^valor /); assert.equal(l[l.length - 1].tipo, 'limite'); assert.match(d.dois[0].texto, /quebrou aqui/);
  } finally { m.fim(); }
});
test('L13: stderr e saída errada de um programa aparecem no diagnóstico, e avisos não esperam resposta', async () => {
  const { criarExecutorPrograma } = require('../nucleo/executor-programa.js'), pasta = pastaNova(), d = [], pedidos = [];
  fs.writeFileSync(path.join(pasta, 'a.js'), "require('readline').createInterface({input:process.stdin}).on('line',l=>{const m=JSON.parse(l);if(m.method==='posicao'){process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:9,method:'recebi',params:{id:m.id===undefined?'sem id':m.id,...m.params}})+'\\n');return;}console.error('deu ruim\\noutra linha');console.log('nao sou json');process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:m.id,result:1})+'\\n');});");
  const p = await criarExecutorPrograma({ comandos: { node: { arquivo: process.execPath, env: {} } } }).iniciar({ id: 'x', pasta, manifesto: manifesto({ execucao: { tipo: 'programa', comando: 'node', entrada: 'a.js' } }), arquivos: new Map(), aoPedir: async (m, q) => { pedidos.push([m, q]); }, aoSair() {}, aoDiagnostico: (t, x) => d.push([t, x]) });
  try { await p.chamar('oi', {}); await ate(() => d.length >= 3); assert.ok(d.some(x => x[0] === 'stderr' && x[1] === 'outra linha')); assert.ok(d.some(x => /não é JSON.*nao sou json/.test(x[1]))); p.avisar('posicao', { tipo: 'encerrar' }); await ate(() => pedidos.length); assert.deepEqual(pedidos[0], ['recebi', { id: 'sem id', tipo: 'encerrar' }]); }
  finally { p.parar(); await dorme(200); fs.rmSync(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); }
});

/* ---------- L12 ---------- */
test('L12: do zero ao ranking com os dois exemplos', async () => {
  const DIA = 864e5, hoje = Math.floor(Date.now() / DIA) * DIA, N = 400;
  /* ondas lentas, uma queda e um salto no último dia fechado: as médias cruzam exatamente ali */
  const preco = i => (i >= N - 2 ? 5.6 : 5 + 0.1 * Math.sin(i / 15) - (i > N - 40 ? (i - N + 40) * 0.005 : 0));
  const rede = async u => { assert.ok(u.startsWith('https://api.bcb.gov.br/')); return new Response(JSON.stringify(Array.from({ length: N }, (_, i) => ({ data: new Date(hoje - (N - 1 - i) * DIA).toISOString().slice(0, 10).split('-').reverse().join('/'), valor: preco(i).toFixed(4) })))); };
  const m = montar({ rede });
  try {
    await m.n.iniciar(); 
    const f = (await m.n.montarAgente({ nome: 'Câmbio do Zé', arquivos: doModelo('fonte-js') })).id, e = (await m.n.montarAgente({ nome: 'Câmbio do Zé', arquivos: doModelo('agente-estrategia') })).id; assert.deepEqual([f, e], ['cambio-do-ze', 'cambio-do-ze-2']);
    assert.ok(m.n.estado().agentes.every(a => !a.aprovado && a.estado === 'parado')); assert.ok(fs.existsSync(path.join(m.pasta, e, 'agente.js')));
    await m.aprovar(f); await m.aprovar(e); assert.equal((await m.n.procurarAtivos({ texto: 'euro' })).itens[0].ativo.simbolo, 'EURBRL'); await m.n.adicionarGrafico({ fonte: f, simbolo: 'USDBRL', tf: '1D', agente: e });
    await m.n.pausar(e, true); await m.n.pausar(e, false); const r = await ate(() => { const l = m.n.estado().ranking.filter(x => x.agente === e); return l.length === 2 && l; });
    assert.deepEqual(r.map(x => x.fonte).sort(), ['backtest', 'conta simulada']); assert.ok(r.find(x => x.fonte === 'backtest').ops > 3); const p = m.n.estado().posicoes[0]; assert.equal(p.agente, e); assert.ok(p.stopLoss && p.stopGain); assert.equal(p.lado, 'compra'); assert.ok(m.n.estado().marcas.some(x => x.agente === e && x.fonte === f));
    assert.deepEqual(m.n.estado().diagnostico, {});
  } finally { m.fim(); }
});
test('L12: criar nunca sobrescreve, e nomes estranhos viram ids válidos', async () => {
  const m = montar({ agentes: { ocupada: { 'nota.txt': 'minha' } } });
  try {
    await m.n.iniciar(); assert.equal((await m.n.montarAgente({ nome: 'Ocupada', arquivos: doModelo('agente-js') })).id, 'ocupada-2'); assert.equal(fs.readFileSync(path.join(m.pasta, 'ocupada', 'nota.txt'), 'utf8'), 'minha');
    assert.equal((await m.n.montarAgente({ nome: '日本 ../..', arquivos: doModelo('agente-js') })).id, 'agente'); assert.notEqual((await m.n.montarAgente({ nome: 'CEO', arquivos: doModelo('agente-js') })).id, 'ceo'); assert.notEqual((await m.n.montarAgente({ nome: 'Con', arquivos: doModelo('agente-js') })).id, 'con');
    await assert.rejects(m.n.montarAgente({ nome: '', arquivos: doModelo('agente-js') }));
  } finally { m.fim(); }
});

/* ---------- L16 ---------- */
/** .zip escrito à mão para poder mentir. itens: [nome, conteúdo, {metodo, modo, declarado, crc, marcas, nomeLocal}] */
function zip(itens) {
  const partes = [], central = []; let pos = 0;
  for (const [nome, c0, o = {}] of itens) {
    const c = Buffer.from(c0 || ''), n = Buffer.from(nome), nl = Buffer.from(o.nomeLocal || nome), metodo = o.metodo == null ? 8 : o.metodo, d = metodo === 8 ? zlib.deflateRawSync(c) : c, crc = o.crc == null ? zlib.crc32(c) : o.crc, tam = o.declarado == null ? c.length : o.declarado, l = Buffer.alloc(30), h = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50); l.writeUInt16LE(o.marcas || 0, 6); l.writeUInt16LE(metodo, 8); l.writeUInt32LE(crc, 14); l.writeUInt32LE(d.length, 18); l.writeUInt32LE(tam, 22); l.writeUInt16LE(nl.length, 26);
    h.writeUInt32LE(0x02014b50); h.writeUInt16LE(o.marcas || 0, 8); h.writeUInt16LE(metodo, 10); h.writeUInt32LE(crc, 16); h.writeUInt32LE(d.length, 20); h.writeUInt32LE(tam, 24); h.writeUInt16LE(n.length, 28); h.writeUInt32LE((o.modo || 0) * 65536, 38); h.writeUInt32LE(pos, 42);
    partes.push(l, nl, d); central.push(h, n); pos += 30 + nl.length + d.length;
  }
  const c = Buffer.concat(central), f = Buffer.alloc(22); f.writeUInt32LE(0x06054b50); f.writeUInt16LE(itens.length, 8); f.writeUInt16LE(itens.length, 10); f.writeUInt32LE(c.length, 12); f.writeUInt32LE(pos, 16); return Buffer.concat([...partes, c, f]);
}
const PACOTE = (extra = {}) => [['hidra.json', JSON.stringify(manifesto({ id: 'novo', ...extra }))], ['agente.js', 'hidra.aoIniciar(()=>{})'], ['lib/a.js', '1', { metodo: 0 }]];
const lixo = [], comLixeira = { opcoes: { lixeira: async p => { lixo.push(p); fs.rmSync(p, { recursive: true }); } } };
test('L16: instala parado, precisa de aprovação, remove para a Lixeira e guarda o histórico', async () => {
  const m = montar(comLixeira), arq = path.join(m.dados, 'a.zip');
  try {
    await m.n.iniciar(); fs.writeFileSync(arq, zip(PACOTE().map(([n, c, o]) => ['pasta-de-fora/' + n, c, o]))); assert.equal(await m.n.instalarZip(arq), 'novo');
    let f = m.n.estado().agentes[0]; assert.deepEqual([f.id, f.aprovado, f.estado], ['novo', false, 'parado']); assert.deepEqual(fs.readdirSync(m.pasta), ['novo']); await assert.rejects(m.n.instalarZip(arq), /Já existe/);
    await m.aprovar('novo'); m.n.banco.registrar({ agente: 'novo', tipo: 'Registro', ativo: null, imp: 1, texto: 'fica', link: null, marca: null, t: Date.now() }); assert.equal(await m.n.removerAgente('novo'), true); assert.deepEqual(lixo, [path.join(m.pasta, 'novo')]); assert.equal(m.n.estado().agentes.length, 0); assert.ok(m.n.estado().registros.some(r => r.texto === 'fica'));
    await m.n.instalarZip(arq); f = m.n.estado().agentes[0]; assert.equal(f.aprovado, false, 'o mesmo conteúdo, instalado de novo, também precisa de aprovação'); await assert.rejects(m.n.removerAgente('../novo'));
  } finally { m.fim(); }
});
test('L16: zip malicioso ou estragado é recusado e não deixa restos', async () => {
  const m = montar(comLixeira), arq = path.join(m.dados, 'a.zip'), grande = Buffer.alloc(115 * 1024 * 1024);
  const ruins = { '..': [['../fora.js', 'x']], 'sai no meio': [['a/../../fora.js', 'x']], absoluto: [['/etc/x', 'x']], unidade: [['C:/x', 'x']], invertida: [['a\\b.js', 'x']], ADS: [['a.js:oculto', 'x']], reservado: [['lib/NUL.txt', 'x']], com1: [['com1', 'x']], ponto: [['a.js.', 'x']], espaco: [['b /a.js', 'x']], controle: [['a\u0001.js', 'x']], git: [['.git/config', 'x']], link: [['atalho', '/etc/passwd', { modo: 0xa1ff }]], repetido: [['AGENTE.js', 'x']], 'arquivo e pasta': [['agente.js/x', 'x']], senha: [['s', 'x', { marcas: 1 }]], metodo: [['s', 'x', { metodo: 12 }]], crc: [['s', 'x', { crc: 1 }]], 'nome diferente': [['s', 'x', { nomeLocal: 't' }]], bomba: [['b.bin', grande, { declarado: 10 }]] };
  try {
    await m.n.iniciar(); const tenta = async (b, re) => { fs.writeFileSync(arq, b); await assert.rejects(m.n.instalarZip(arq), re); assert.deepEqual(fs.readdirSync(m.pasta), [], 'não deixa restos'); assert.equal(fs.existsSync(path.join(m.dados, 'fora.js')), false); };
    for (const [nome, l] of Object.entries(ruins)) await tenta(zip([...PACOTE(), ...l]), nome === 'bomba' ? /passa do limite/ : /Não dá para instalar/);
    await tenta(Buffer.from('nada disso e um zip, nem de longe'), /não é um \.zip/); await tenta(zip(PACOTE()).subarray(0, -5), /zip/); await tenta(zip([['leia.txt', 'x']]), /falta o hidra\.json/); await tenta(zip([['hidra.json', '{'], ['agente.js', '']]), /JSON/); await tenta(zip(PACOTE({ permissoes: { internet: ['*'] } })), /internet|domínio/); await tenta(zip(PACOTE().slice(0, 1)), /falta o arquivo agente\.js/); await tenta(zip(PACOTE({ id: '../x' })), /id/);
  } finally { m.fim(); }
});
test('L16: um oficial ou uma pasta ligada para fora nunca é removido', async () => {
  const m = montar({ oficiais: true, ...comLixeira }), fora = pastaNova(); lixo.length = 0;
  try {
    fs.writeFileSync(path.join(fora, 'hidra.json'), JSON.stringify(manifesto({ id: 'fora' }))); fs.writeFileSync(path.join(fora, 'agente.js'), ''); fs.symlinkSync(fora, path.join(m.pasta, 'fora'), 'junction');
    await m.n.iniciar(); await assert.rejects(m.n.removerAgente('cripto'), /sua pasta/); await assert.rejects(m.n.removerAgente('fora')); assert.deepEqual(lixo, []); assert.ok(fs.existsSync(path.join(fora, 'hidra.json')) && fs.existsSync(path.join(RAIZ, 'agentes/neon/hidra.json')));
  } finally { fs.unlinkSync(path.join(m.pasta, 'fora')); assert.ok(fs.existsSync(path.join(fora, 'hidra.json'))); fs.rmSync(fora, { recursive: true }); m.fim(); }
});
