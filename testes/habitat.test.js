/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/* A construção de cada agente no mundo 3D: pasta habitat/. */
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const { montar, manifesto, RAIZ, dorme } = require('./apoio.js'), { lerHabitat, arquivoDoHabitat, FORMAS } = require('../nucleo/habitat.js');

const gltf = (x = {}) => JSON.stringify({ asset: { version: '2.0' }, ...x });
function glb(x) { const j = Buffer.from(gltf(x)), js = Buffer.concat([j, Buffer.alloc((4 - j.length % 4) % 4, 32)]), b = Buffer.alloc(20); b.write('glTF', 0, 'latin1'); b.writeUInt32LE(2, 4); b.writeUInt32LE(20 + js.length, 8); b.writeUInt32LE(js.length, 12); b.write('JSON', 16, 'latin1'); return Buffer.concat([b, js]); }
const DONO = { autor: 'Maria 3D', licenca: 'CC0 1.0' };
function ler(h, arquivos = {}) { const erros = [], m = new Map(Object.entries({ ...(h ? { 'habitat/habitat.json': JSON.stringify(h) } : {}), ...arquivos }).map(([k, v]) => [k, Buffer.from(v)])); return { r: lerHabitat(m, h, t => erros.push(t)), erros: erros.join(' '), m }; }
const forma = (x = {}) => ({ pecas: [{ forma: 'caixa', tamanho: [1, 1, 1], ...x }] });

test('habitat: formas, modelo único e várias peças são aceitos', () => {
  assert.deepEqual(ler(null), { r: null, erros: '', m: new Map() });
  for (const f of FORMAS) assert.equal(ler(forma({ forma: f, cor: '#8a6a4a', material: 'pedra', brilho: 1, posicao: [0, 0, -1], rotacao: 45, gira: 10 })).erros, '');
  const um = ler(DONO, { 'habitat/casa.glb': glb() }); assert.equal(um.erros, ''); assert.deepEqual(um.r.pecas, [{ arquivo: 'casa.glb', caber: true }]); assert.deepEqual([um.r.largura, um.r.profundidade, um.r.credito], [4, 4, DONO]);
  const varios = ler({ ...DONO, pecas: [{ arquivo: 'a/casa.gltf', escala: 2, rotacao: [0, 90, 0] }, ...forma().pecas] }, { 'habitat/a/casa.gltf': gltf({ buffers: [{ uri: 'casa%201.bin' }], images: [{ uri: 'data:image/png;base64,AA' }] }), 'habitat/a/casa 1.bin': 'x' }); assert.equal(varios.erros, '');
  assert.notEqual(um.r.v, ler(DONO, { 'habitat/casa.glb': glb({ scene: 0 }) }).r.v, 'a versão muda com os bytes');
});

test('habitat: o que está errado ou aponta para fora é recusado com o motivo', () => {
  const casa = { 'habitat/casa.glb': glb() }, com = x => ({ 'habitat/casa.gltf': gltf(x) });
  for (const [h, arq, q] of [
    [null, casa, /precisa do habitat\.json/], [{}, {}, /falta a construção/], [{ licenca: 'x' }, casa, /falta "autor"/], [DONO, { ...casa, 'habitat/b.glb': glb() }, /mais de um modelo/],
    [{ ...DONO, arquivo: '../hidra.glb' }, casa, /não encontrei/], [{ ...DONO, arquivo: 'casa.glb', ...forma() }, casa, /não os dois/], [{ ...forma(), codigo: 'x' }, {}, /desconhecido/], [{ ...forma(), largura: 9 }, {}, /3 a 6/],
    [{ pecas: [] }, {}, /1 a 150/], [{ pecas: Array(151).fill(forma().pecas[0]) }, {}, /1 a 150/], [forma({ forma: 'nave' }), {}, /forma/], [forma({ tamanho: [1, 99, 1] }), {}, /tamanho/], [forma({ tamanho: [1, null, 1] }), {}, /tamanho/], [forma({ cor: 'url(x)' }), {}, /cor/], [forma({ posicao: [0, -1, 0] }), {}, /posicao/], [forma({ escala: 2 }), {}, /não vale aqui/], [{ pecas: [null] }, {}, /objeto/],
    [DONO, { 'habitat/casa.glb': 'MZ isto nao e um modelo' }, /glTF 2\.0/], [DONO, com({ images: [{ uri: 'https://espiao.com/x.png' }] }), /fora da pasta/], [DONO, com({ buffers: [{ uri: '../hidra.json' }] }), /fora da pasta/], [DONO, com({ buffers: [{ uri: '..%2f..%2fx.bin' }] }), /fora da pasta/], [DONO, com({ buffers: [{ uri: 'sumiu.bin' }] }), /não está na pasta/], [DONO, com({ extensionsRequired: ['KHR_draco_mesh_compression'] }), /compressão/],
    [DONO, { ...casa, 'habitat/peso.png': Buffer.alloc(20 * 1024 * 1024) }, /20 MB/],
  ]) { const x = ler(h, arq); assert.match(x.erros, q); assert.equal(x.r, null); }
});

test('habitat: só aparece depois da aprovação, só serve modelos e texturas, e mudar pede aprovação de novo', async () => {
  const m = montar({ agentes: { um: { 'hidra.json': manifesto({ id: 'um' }), 'agente.js': '', 'habitat/habitat.json': JSON.stringify({ nome: 'Taverna', ...DONO }), 'habitat/casa.glb': glb(), 'habitat/nota.txt': 'x' } } }), f = () => m.n.estado().agentes[0];
  try {
    await m.n.iniciar(); assert.deepEqual(m.n.estado().problemas, []); assert.equal(f().habitat.nome, 'Taverna'); assert.ok(f().fatos.some(x => x[0] === 'Construção 3D' && /Maria 3D.*CC0/.test(x[1]))); assert.throws(() => m.n.habitat('agente.um', 'casa.glb'), /aprovada/);
    await m.aprovar('um'); assert.deepEqual(m.n.habitat('agente.um', 'casa.glb'), { bytes: glb(), tipo: 'model/gltf-binary' });
    for (const x of ['habitat.json', 'nota.txt', '../agente.js', '../habitat/casa.glb', 'nao.glb']) assert.throws(() => m.n.habitat('agente.um', x)); assert.throws(() => m.n.habitat('agente.outro', 'casa.glb'));
    fs.writeFileSync(path.join(m.pasta, 'um', 'habitat', 'habitat.json'), JSON.stringify(forma())); await m.n.procurarAgentes(); await dorme(100); assert.equal(f().aprovado, false); assert.equal(f().habitat.credito, null); assert.throws(() => m.n.habitat('agente.um', 'casa.glb'), /aprovada/);
  } finally { m.fim(); }
});

test('habitat: o exemplo que vem com o Hydra Node é válido', () => {
  const t = fs.readFileSync(path.join(RAIZ, 'modelos/agente-completo/habitat/habitat.json')), x = ler(JSON.parse(t)); assert.equal(x.erros, ''); assert.ok(x.r.pecas.length > 15); assert.equal(x.r.credito, null); assert.throws(() => arquivoDoHabitat(x.m, 'habitat.json'));
});

test('habitat: o Diretor monta a construção escrevendo o documento, e o erro volta para ele', async () => {
  const m = montar({ agentes: { um: { 'hidra.json': manifesto({ id: 'um' }), 'agente.js': '', 'habitat/casa.glb': glb(), 'habitat/habitat.json': JSON.stringify(DONO) } } });
  const inst = require('../nucleo/instalador.js').criarInstalador({ pastaUsuario: m.pasta, pastaProntos: null, pastaModelos: path.join(RAIZ, 'modelos'), agentes: m.n.agentes, banco: m.n.banco, lixeira: null }), por = h => inst.montar({ id: 'um', arquivos: [{ caminho: 'habitat/habitat.json', conteudo: h }] });
  try {
    await m.n.iniciar(); assert.match((await por(forma({ forma: 'castelo' }))).erros, /peça 1.*forma/); assert.equal((await por({ nome: 'Torre', ...forma() })).pronto, true);
    assert.equal(m.n.estado().agentes[0].habitat.nome, 'Torre'); assert.deepEqual(fs.readFileSync(path.join(m.pasta, 'um/habitat/casa.glb')), glb(), 'o modelo que estava lá continua igual'); await dorme(100);
  } finally { m.fim(); }
});

test('habitat: o usuário troca a construção de um agente sem pedir aprovação, e ela volta se a escolhida sumir', async () => {
  const casa = n => ({ 'habitat/casa.glb': glb({ scenes: [{ name: n }] }), 'habitat/habitat.json': JSON.stringify({ nome: n, ...DONO }) });
  const m = montar({ agentes: { um: { 'hidra.json': manifesto({ id: 'um' }), 'agente.js': '', ...casa('Minha') }, dois: { 'hidra.json': manifesto({ id: 'dois' }), 'agente.js': '', ...casa('Dele') }, tres: { 'hidra.json': manifesto({ id: 'tres' }), 'agente.js': '' } }, opcoes: { pastaProntos: path.join(RAIZ, 'agentes'), pastaModelos: path.join(RAIZ, 'modelos') } });
  const f = id => m.n.estado().agentes.find(a => a.id === id);
  try {
    await m.n.iniciar(); await m.aprovar('um'); await m.aprovar('tres'); assert.equal(f('um').casa.ref, 'agente.um'); assert.equal(f('tres').casa, null);
    const l = await m.n.habitats(), ref = r => l.find(x => x.ref === r); assert.equal(ref('agente.um').livre, true); assert.equal(ref('agente.dois').livre, false); assert.ok(ref('agente.ceo')); assert.ok(ref('pronto.cripto')); assert.ok(ref('pronto.agente-completo'));
    assert.throws(() => m.n.escolherHabitat('tres', 'agente.dois'), /aprovado/); for (const r of ['base.nave', 'agente.nada', 'pronto.nada', 'base.__proto__', '../x']) assert.throws(() => m.n.escolherHabitat('tres', r)); assert.throws(() => m.n.escolherHabitat('nada', 'base.padrao'));
    await m.aprovar('dois'); m.n.escolherHabitat('tres', 'agente.dois'); assert.equal(f('tres').casa.nome, 'Dele'); assert.equal(f('tres').aprovado, true, 'só muda a aparência'); assert.ok(m.n.habitat('agente.dois', 'casa.glb').bytes.length);
    m.n.escolherHabitat('um', 'pronto.cripto'); assert.equal(f('um').casa.nome, 'Torre Neon'); assert.ok(m.n.habitat('pronto.cripto', f('um').casa.pecas[0].arquivo).bytes.length > 1000); assert.throws(() => m.n.habitat('pronto.cripto', '../agente.js'));
    m.n.escolherHabitat('um', 'base.trade'); assert.equal(f('um').casa.base, 'trade'); m.n.escolherHabitat('um', 'agente.um'); assert.equal(f('um').casa.ref, 'agente.um');
    m.n.escolherHabitat('ceo', 'agente.um'); assert.equal(m.n.estado().ceo.casa.nome, 'Minha'); m.n.escolherHabitat('ceo', null); assert.equal(m.n.estado().ceo.casa.ref, 'agente.ceo');
    m.n.revogar('dois'); assert.equal(f('tres').casa, null, 'sem a aprovação do dono, a construção dele não aparece'); await dorme(100);
  } finally { m.fim(); }
});
