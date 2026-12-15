/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/* Peças de teste: núcleo numa pasta temporária, OpenRouter de mentira e um executor de agentes em memória. */
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm');
const { criarNucleo } = require('../nucleo/index.js'), HG = require('../app/sdk/hidra-grafico.js');
const RAIZ = path.join(__dirname, '..');
const SDK = ['hidra-grafico.js', 'hidra-indicadores.js', 'hidra-analise.js', 'hidra-agente.js'].map(f => fs.readFileSync(path.join(RAIZ, 'app/sdk', f), 'utf8'));

const pastaNova = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hidra-teste-'));
const protetor = { proteger: b => Buffer.from(b.map(x => x ^ 90)), abrir: b => Buffer.from(b.map(x => x ^ 90)) };

/** Roda o agente JS num contexto vazio. NÃO é o sandbox de verdade (esse é o do Electron): serve para testar a lógica. */
function executorVm() {
  return { async iniciar({ manifesto, arquivos, aoPedir, aoSair, aoDiagnostico = () => {} }) {
    let atender = null; const relogios = [], copia = v => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
    const diz = tipo => (...x) => aoDiagnostico(tipo, x.map(v => (v && v.message) || String(v)).join(' '));
    const g = { console: { log() {}, warn: diz('aviso'), error: diz('erro') }, URL, setInterval: (f, ms) => { const r = setInterval(f, ms); r.unref(); relogios.push(r); return r; }, hidraPonte: { pedir: async (m, p) => copia(await aoPedir(m, copia(p))), aoReceber: f => { atender = f; } } };
    vm.createContext(g); SDK.forEach(s => vm.runInContext(s, g)); vm.runInContext(arquivos.get(manifesto.execucao.entrada).toString('utf8'), g);
    return { chamar: async (m, p) => copia(await atender(m, copia(p))), avisar: (m, p) => { atender(m, copia(p)); }, parar() { relogios.forEach(clearInterval); }, cair: aoSair };
  } };
}

/** Resposta em pedaços, como a da OpenRouter. roteiro: lista de {texto} ou {chamada:[nome,args]} */
function openRouterFalsa(roteiro) {
  const pedidos = [];
  const buscar = async (url, o = {}) => {
    pedidos.push({ url: String(url), cabecalhos: o.headers || {}, corpo: o.body || '' });
    if (String(url).endsWith('/key')) return new Response(JSON.stringify({ data: { limit: 5, limit_remaining: 4 } }));
    const r = roteiro.length ? roteiro.shift() : { texto: 'ok' }, linhas = [];
    if (r.status) return new Response(JSON.stringify({ error: { message: 'x' } }), { status: r.status });
    if (r.texto) for (const p of r.texto.match(/[\s\S]{1,7}/g)) linhas.push({ choices: [{ delta: { content: p } }] });
    if (r.chamada) { const a = JSON.stringify(r.chamada[1]); linhas.push({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: r.chamada[0], arguments: a.slice(0, 5) } }] } }] }, { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: a.slice(5) } }] } }] }); }
    linhas.push({ choices: [], usage: { cost: r.custo == null ? 0.001 : r.custo, total_tokens: 10 } });
    return new Response(': comentário\n\n' + linhas.map(l => 'data: ' + JSON.stringify(l) + '\n\n').join('') + 'data: [DONE]\n\n');
  };
  return { buscar, pedidos };
}

function montar({ roteiro = [], agentes = {}, oficiais = false, rede, opcoes = {} } = {}) {
  const dados = pastaNova(), pasta = path.join(dados, 'agentes'), eventos = [], or = openRouterFalsa(roteiro); fs.mkdirSync(pasta);
  for (const [nome, arqs] of Object.entries(agentes)) { fs.mkdirSync(path.join(pasta, nome)); for (const [a, c] of Object.entries(arqs)) fs.mkdirSync(path.dirname(path.join(pasta, nome, a)), { recursive: true }), fs.writeFileSync(path.join(pasta, nome, a), typeof c === 'string' || Buffer.isBuffer(c) ? c : JSON.stringify(c)); }
  const buscar = (u, o) => (String(u).startsWith('https://openrouter.ai/') ? or.buscar(u, o) : rede ? rede(String(u), o) : Promise.reject(new Error('sem rede')));
  const ouvintes = new Set();
  const n = criarNucleo({ pastaDados: dados, protetor, buscar, resolver: async () => [{ address: '93.184.216.34' }], intervaloMesa: 1e9, executores: { js: executorVm() }, pastaModelos: path.join(RAIZ, 'modelos'), ...opcoes,
    pastasAgentes: [...(oficiais ? [{ caminho: path.join(RAIZ, 'agentes'), oficial: true }] : []), { caminho: pasta, oficial: false }], emitir: e => { eventos.push(e); ouvintes.forEach(f => f(e)); } });
  const esperar = (f, ms = 5000) => { const ja = eventos.find(f); if (ja) return Promise.resolve(ja); return new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('evento não chegou')), ms), o = e => { if (f(e)) { clearTimeout(t); ouvintes.delete(o); res(e); } }; ouvintes.add(o); }); };
  const aprovar = async id => { await n.aprovar(id, n.agentes.pega(id).impressao); };
  return { n, dados, pasta, eventos, pedidos: or.pedidos, esperar, aprovar, fim: () => { n.encerrar(); fs.rmSync(dados, { recursive: true, force: true }); } };
}
const manifesto = extra => ({ hidra: 1, id: 'teste', nome: 'Teste', versao: '1.0.0', autor: 'alguém', descricao: 'Agente de teste.', categoria: 'pesquisa', execucao: { tipo: 'js', entrada: 'agente.js' }, ...extra });

/* relógio de mentira: todo Date.now() do núcleo passa a andar só quando o teste manda */
const agoraReal = Date.now;
const relogio = { t: 0, fixar(t) { this.t = t; Date.now = () => relogio.t; }, andar(ms) { this.t += ms; }, soltar() { Date.now = agoraReal; } };

/**
 * Núcleo com agentes escritos como funções no próprio teste. ags: {id: {man, candles?(p, pedir), versao?}}. Com "dados", reabre a
 * mesma pasta, como um programa que reiniciou. pedir[id](metodo, params) é o agente falando com a base.
 */
function montarDireto(ags, { dados = pastaNova(), rede, antes, oficiais = {} } = {}) {
  const pasta = path.join(dados, 'agentes'), eventos = [], pedir = {}, chamadas = [];
  const oficial = path.join(dados, 'oficiais'); [pasta, oficial].forEach(x => fs.rmSync(x, { recursive: true, force: true })); fs.mkdirSync(pasta); if (Object.keys(oficiais).length) fs.mkdirSync(oficial); if (antes) antes(dados);
  const por = (pasta, lista) => { for (const [id, a] of Object.entries(lista)) { fs.mkdirSync(path.join(pasta, id)); fs.writeFileSync(path.join(pasta, id, 'hidra.json'), JSON.stringify(manifesto({ id, nome: a.nome || id, versao: a.versao || '1', categoria: 'operacao', execucao: { tipo: 'js', entrada: 'a.js' }, ...a.man }))); fs.writeFileSync(path.join(pasta, id, 'a.js'), '//'); } }; por(pasta, ags); por(oficial, oficiais); ags = { ...ags, ...oficiais };
  const avisos = [], js = { async iniciar({ id, aoPedir }) { pedir[id] = async (m, p) => aoPedir(m, p || {}); return { avisar: (m, p) => avisos.push({ id, m, p }), chamar: async (m, p) => { if (m !== 'candles') return ags[id][m] ? ags[id][m](p) : true; chamadas.push({ id, t: Date.now(), ...p }); return ags[id].candles(p, pedir[id]); }, parar() {} }; } };
  const n = criarNucleo({ pastaDados: dados, protetor, buscar: rede || (async () => { throw new Error('sem rede'); }), resolver: async () => [{ address: '93.184.216.34' }], intervaloMesa: 1e9, executores: { js }, pastasAgentes: [...(fs.existsSync(oficial) ? [{ caminho: oficial, oficial: true }] : []), { caminho: pasta }], emitir: e => eventos.push(e) });
  return { n, dados, pasta, eventos, pedir, chamadas, avisos, aprovar: async (...ids) => { for (const id of ids) await n.aprovar(id, n.agentes.pega(id).impressao); }, fim: (apagar = true) => { n.encerrar(); if (apagar) fs.rmSync(dados, { recursive: true, force: true }); } };
}
/** Candles parados num preço. preco: número ou função(simbolo); especiais: {[t]: {o,h,l,c}} no tempo de 1 minuto. */
const plano = (preco, especiais = {}) => ({ simbolo, tf, n }) => {
  const ms = HG.msDoTempo(tf), f = Math.floor(Date.now() / ms) * ms, v = typeof preco === 'function' ? preco(simbolo) : preco;
  return Array.from({ length: n }, (_, i) => { const t = f - (n - 1 - i) * ms; return { t, o: v, h: v, l: v, c: v, ...(tf === '1m' ? especiais[t] : {}) }; });
};
const dorme = ms => new Promise(r => setTimeout(r, ms));
/** Espera f() devolver algo verdadeiro. Conta o tempo real, mesmo com o relógio de mentira. */
async function ate(f, ms = 5000) { const fim = performance.now() + ms; for (;;) { const v = await f(); if (v) return v; if (performance.now() > fim) throw new Error('não aconteceu a tempo: ' + f); await dorme(20); } }
/** Os arquivos de uma pasta de exemplo, do jeito que o Diretor manda para a base. */
function doModelo(nome) { const p = path.join(RAIZ, 'modelos', nome); return fs.readdirSync(p, { recursive: true }).map(String).filter(f => /\.(json|md|js|mjs|py|txt|csv)$/.test(f)).map(f => ({ caminho: f.replace(/\\/g, '/'), conteudo: fs.readFileSync(path.join(p, f), 'utf8') })); }
module.exports = { doModelo, dorme, ate, montar, montarDireto, plano, relogio, manifesto, protetor, pastaNova, RAIZ };
