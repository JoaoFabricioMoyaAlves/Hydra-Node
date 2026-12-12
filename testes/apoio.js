'use strict';
/* Peças de teste: núcleo numa pasta temporária, OpenRouter de mentira e um executor de agentes em memória. */
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm');
const { criarNucleo } = require('../nucleo/index.js');
const RAIZ = path.join(__dirname, '..');
const SDK = ['hidra-grafico.js', 'hidra-indicadores.js', 'hidra-analise.js', 'hidra-agente.js'].map(f => fs.readFileSync(path.join(RAIZ, 'app/sdk', f), 'utf8'));

const pastaNova = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hidra-teste-'));
const protetor = { proteger: b => Buffer.from(b.map(x => x ^ 90)), abrir: b => Buffer.from(b.map(x => x ^ 90)) };

/** Roda o agente JS num contexto vazio. NÃO é o sandbox de verdade (esse é o do Electron): serve para testar a lógica. */
function executorVm() {
  return { async iniciar({ manifesto, arquivos, aoPedir, aoSair }) {
    let atender = null; const relogios = [], copia = v => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
    const g = { console, URL, setInterval: (f, ms) => { const r = setInterval(f, ms); r.unref(); relogios.push(r); return r; }, hidraPonte: { pedir: async (m, p) => copia(await aoPedir(m, copia(p))), aoReceber: f => { atender = f; } } };
    vm.createContext(g); SDK.forEach(s => vm.runInContext(s, g)); vm.runInContext(arquivos.get(manifesto.execucao.entrada).toString('utf8'), g);
    return { chamar: async (m, p) => copia(await atender(m, copia(p))), parar() { relogios.forEach(clearInterval); }, cair: aoSair };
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

function montar({ roteiro = [], agentes = {}, oficiais = false, rede } = {}) {
  const dados = pastaNova(), pasta = path.join(dados, 'agentes'), eventos = [], or = openRouterFalsa(roteiro); fs.mkdirSync(pasta);
  for (const [nome, arqs] of Object.entries(agentes)) { fs.mkdirSync(path.join(pasta, nome)); for (const [a, c] of Object.entries(arqs)) fs.writeFileSync(path.join(pasta, nome, a), typeof c === 'string' ? c : JSON.stringify(c)); }
  const buscar = (u, o) => (String(u).startsWith('https://openrouter.ai/') ? or.buscar(u, o) : rede ? rede(String(u), o) : Promise.reject(new Error('sem rede')));
  const ouvintes = new Set();
  const n = criarNucleo({ pastaDados: dados, protetor, buscar, resolver: async () => [{ address: '93.184.216.34' }], intervaloMesa: 1e9, executores: { js: executorVm() },
    pastasAgentes: [...(oficiais ? [{ caminho: path.join(RAIZ, 'agentes'), oficial: true }] : []), { caminho: pasta, oficial: false }], emitir: e => { eventos.push(e); ouvintes.forEach(f => f(e)); } });
  const esperar = (f, ms = 5000) => { const ja = eventos.find(f); if (ja) return Promise.resolve(ja); return new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('evento não chegou')), ms), o = e => { if (f(e)) { clearTimeout(t); ouvintes.delete(o); res(e); } }; ouvintes.add(o); }); };
  const aprovar = async id => { await n.aprovar(id, n.agentes.pega(id).impressao); };
  return { n, dados, pasta, eventos, pedidos: or.pedidos, esperar, aprovar, fim: () => { n.encerrar(); fs.rmSync(dados, { recursive: true, force: true }); } };
}
const manifesto = extra => ({ hidra: 1, id: 'teste', nome: 'Teste', versao: '1.0.0', autor: 'alguém', descricao: 'Agente de teste.', categoria: 'pesquisa', execucao: { tipo: 'js', entrada: 'agente.js' }, ...extra });
module.exports = { montar, manifesto, protetor, pastaNova, RAIZ };
