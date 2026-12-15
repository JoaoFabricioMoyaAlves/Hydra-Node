/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/*
 * A pasta de um agente. Cada subpasta é uma função dele, descrita por um documento padrão:
 *   hidra.json                         quem ele é e o que ele pede
 *   skills/*.md                        o que ele sabe, em texto, para a LLM
 *   modelo3d/modelo.json + .vrm        o corpo dele
 *   habitat/habitat.json + modelos     a construção dele no mundo 3D
 *   grafico/conexao.json               de onde vêm os candles e quais gráficos ele opera
 *   carteira/conexao.json              qual carteira ele acompanha (só leitura)
 *   noticias/conexao.json              quais canais de notícia ele lê
 *   credenciais.json                   NOMES das variáveis do cofre, na raiz ou em cada função. O valor nunca fica na pasta
 * lerDocumentos() junta tudo num manifesto só: o resto da base não precisa saber se algo veio do hidra.json ou de uma pasta.
 */
const C = require('./conexoes.js'), { obj, NOME_VAR } = C, { lerHabitat } = require('./habitat.js');

const FUNCOES = ['grafico', 'carteira', 'noticias'], MAX_SKILLS = 20, TAM_SKILL = 30000;

/** arquivos: caminho → Buffer. corpos: caminhos dos .vrm da pasta. */
function lerDocumentos(arquivos, corpos = []) {
  const erros = [], e = t => erros.push(t);
  const textoDe = nome => arquivos.get(nome).toString('utf8').replace(/^﻿/, '');
  const lerJson = nome => { if (!arquivos.has(nome)) return null; try { const j = JSON.parse(textoDe(nome)); if (obj(j)) return j; } catch {} e('O arquivo ' + nome + ' não é um JSON válido.'); return null; };
  const m = lerJson('hidra.json'); if (!m) return { manifesto: null, erros: erros.length ? erros : ['Falta o arquivo hidra.json.'] };
  const p = m.permissoes = m.permissoes == null ? {} : m.permissoes; if (!obj(p)) return { manifesto: m, erros };
  const internet = new Set(Array.isArray(p.internet) ? p.internet : []), cofre = Array.isArray(p.cofre) ? p.cofre.slice() : [];
  const liberarVariavel = (nome, dominio) => { if (!cofre.some(c => obj(c) && c.nome === nome && c.dominio === dominio)) cofre.push({ nome, dominio }); };

  /* credenciais: nomes e explicações. Com "dominio", o código do agente também pode usar a variável */
  const credenciais = new Map();
  for (const nome of ['', ...FUNCOES.map(f => f + '/')].map(d => d + 'credenciais.json')) {
    const j = lerJson(nome); if (!j) continue;
    if (!Array.isArray(j.variaveis) || j.variaveis.length > 20) { e(nome + ' precisa de "variaveis": uma lista de até 20 itens.'); continue; }
    for (const v of j.variaveis) {
      if (!obj(v) || !NOME_VAR.test(v.nome || '')) { e(nome + ': cada variável precisa de "nome" em letras maiúsculas, como "MINHA_CHAVE".'); continue; }
      const extra = Object.keys(v).find(k => !['nome', 'descricao', 'comoObter', 'dominio'].includes(k));
      if (v.nome === 'OPENROUTER_API_KEY') e('A chave da LLM nunca é entregue a um agente.');
      else if (extra) e(nome + ': tire "' + extra + '" de ' + v.nome + '. O valor de uma credencial nunca fica na pasta: o Hydra Node pede ao usuário e guarda no cofre.');
      else if ([v.descricao, v.comoObter].some(x => x != null && (typeof x !== 'string' || x.length > 300))) e(nome + ': a explicação de ' + v.nome + ' precisa ser um texto de até 300 caracteres.');
      else { credenciais.set(v.nome, { nome: v.nome, descricao: v.descricao || '', comoObter: v.comoObter || '' }); if (v.dominio != null) { internet.add(v.dominio); liberarVariavel(v.nome, v.dominio); } }
    }
  }
  /* cada pedido do documento leva o seu domínio e as suas variáveis para as permissões que o usuário vê */
  function conferir(pedido, fim, onde) {
    const l = C.conferirPedido(pedido, fim, onde); if (l.length) return erros.push(...l);
    const d = C.dominioDe(pedido.url); internet.add(d);
    for (const v of C.variaveisDe(pedido)) { if (!credenciais.has(v)) e(onde + ' usa {{' + v + '}}, que não está em nenhum credenciais.json.'); liberarVariavel(v, d); }
  }
  const texto = (v, campo, max) => { if (typeof v !== 'string' || !v.trim() || v.length > max) e(campo + ' precisa ser um texto de até ' + max + ' caracteres.'); };
  function abrir(f, campos, tipos) {
    const nome = f + '/conexao.json', d = lerJson(nome);
    if (!d) { if (!arquivos.has(nome) && [...arquivos.keys()].some(k => k.startsWith(f + '/') && !/\.md$/i.test(k))) e('A pasta ' + f + '/ precisa do arquivo conexao.json.'); return null; }
    Object.keys(d).filter(k => k !== 'conexao' && !campos.includes(k)).forEach(k => e(nome + ': campo desconhecido "' + k + '".'));
    if (!tipos.includes(d.conexao)) { e(nome + ': "conexao" precisa ser ' + tipos.map(t => '"' + t + '"').join(' ou ') + '.'); return null; }
    return d;
  }
  const intervalo = (f, v, padrao, min) => { if (v == null) return padrao; if (!Number.isFinite(v) || v < min || v > 1440) e(f + '/conexao.json: "aCada" são minutos, de ' + min + ' a 1440.'); return v; };
  const conexoes = {};

  const g = abrir('grafico', ['fonte', 'tempos', 'codigos', 'candles', 'busca', 'ativos', 'graficos', 'pedidosPorMinuto'], ['api', 'codigo', 'fonte']);
  if (g) {
    ['ativos', 'graficos', 'fonte'].filter(k => m[k] != null).forEach(k => e('"' + k + '" está no hidra.json e na pasta grafico/. Deixe só na pasta.'));
    if (g.conexao === 'fonte') {
      if (['ativos', 'candles', 'fonte', 'tempos', 'busca'].some(k => g[k] != null)) e('grafico/conexao.json: com "conexao": "fonte", diga só "graficos", cada um com a "fonte" que ele usa.');
      p.mercado = true; m.graficos = g.graficos || [];
    } else {
      const f = { id: m.id, nome: m.nome, ...(obj(g.fonte) ? g.fonte : {}) };
      if (g.conexao === 'api') {
        if (!obj(g.tempos) || !Object.keys(g.tempos).length || Object.values(g.tempos).some(v => typeof v !== 'string' && typeof v !== 'number')) e('grafico/conexao.json: "tempos" liga cada tempo do Hydra Node ao nome dele na API, como {"1h": "60min"}.');
        else { f.tempos = C.temposDe(g); const errado = Object.keys(g.tempos).find(t => !f.tempos.includes(t)); if (errado) e('grafico/conexao.json: o Hydra Node não tem o tempo "' + errado + '".'); }
        conferir(g.candles, 'candles', 'grafico/conexao.json, "candles"');
      } else if (g.tempos != null) f.tempos = g.tempos;
      if (g.busca === 'codigo') f.procura = true; else if (g.busca != null) { f.procura = true; conferir(g.busca, 'busca', 'grafico/conexao.json, "busca"'); }
      if (g.codigos != null && (!obj(g.codigos) || Object.values(g.codigos).some(v => typeof v !== 'string' && typeof v !== 'number'))) e('grafico/conexao.json: "codigos" liga cada símbolo ao nome dele na API, como {"USDBRL": "1"}.');
      if (g.pedidosPorMinuto != null) f.pedidosPorMinuto = g.pedidosPorMinuto;
      m.fonte = f; m.ativos = g.ativos || []; m.graficos = Array.isArray(g.graficos) ? g.graficos.map(x => (obj(x) ? { fonte: f.id, ...x } : x)) : g.graficos;
    }
    conexoes.grafico = g;
  }

  const c = abrir('carteira', ['nome', 'moeda', 'saldos', 'movimentos', 'aCada'], ['api', 'codigo']);
  if (c) {
    texto(c.nome, 'carteira/conexao.json: "nome"', 40); texto(c.moeda, 'carteira/conexao.json: "moeda"', 12);
    if (c.conexao === 'api') {
      c.movimentos = c.movimentos == null ? [] : Array.isArray(c.movimentos) ? c.movimentos : [c.movimentos];
      if (!c.saldos && !c.movimentos.length) e('carteira/conexao.json: diga "saldos", "movimentos" ou os dois.');
      if (c.movimentos.length > 10) e('carteira/conexao.json: no máximo 10 pedidos em "movimentos".');
      if (c.saldos) conferir(c.saldos, 'saldos', 'carteira/conexao.json, "saldos"');
      c.movimentos.slice(0, 10).forEach((x, i) => conferir(x, 'movimentos', 'carteira/conexao.json, "movimentos" ' + (i + 1)));
    }
    c.aCada = intervalo('carteira', c.aCada, 5, 1); conexoes.carteira = c;
  }

  const n = abrir('noticias', ['fontes', 'aCada', 'ignorar', 'importancia', 'ativos', 'interpretar'], ['api', 'codigo']);
  if (n) {
    if (n.conexao === 'api') {
      if (!Array.isArray(n.fontes) || !n.fontes.length || n.fontes.length > 20) e('noticias/conexao.json: "fontes" precisa ser uma lista de 1 a 20 canais.');
      else n.fontes.forEach((x, i) => { const onde = 'noticias/conexao.json, fonte ' + (i + 1); conferir(x, 'noticias', onde); if (!obj(x)) return; texto(x.nome, onde + ': "nome"', 40); if (!['rss', 'json'].includes(x.tipo)) e(onde + ': "tipo" precisa ser "rss" ou "json".'); });
      for (const k of ['importancia', 'ativos']) if (n[k] != null && !obj(n[k])) e('noticias/conexao.json: "' + k + '" precisa ser um objeto de listas.');
      const regras = k => (obj(n[k]) ? n[k] : {});
      if ([n.ignorar || [], ...Object.values(regras('importancia')), ...Object.values(regras('ativos'))].some(l => !Array.isArray(l) || l.length > 80 || l.some(x => typeof x !== 'string' || !x.trim() || x.length > 40))) e('noticias/conexao.json: "ignorar", "importancia" e "ativos" usam listas de palavras.');
      if (Object.keys(regras('importancia')).some(k => k !== '2' && k !== '3')) e('noticias/conexao.json: "importancia" aceita só "2" (média) e "3" (alta).');
      if (n.interpretar != null && typeof n.interpretar !== 'boolean') e('noticias/conexao.json: "interpretar" precisa ser true ou false.');
      if (n.interpretar === true) p.ia = true; /* gasta da cota do agente: precisa aparecer na aprovação */
    }
    n.aCada = intervalo('noticias', n.aCada, 10, 5); conexoes.noticias = n;
  }

  /* modelo 3D: sem .vrm na pasta ele ainda não tem corpo próprio, e tudo bem */
  corpos = corpos.filter(k => k.startsWith('modelo3d/')); const corpo = lerJson('modelo3d/modelo.json');
  if (corpos.length) {
    const arq = corpo && corpo.arquivo ? 'modelo3d/' + corpo.arquivo : corpos.length === 1 ? corpos[0] : '';
    if (m.personagem != null) e('"personagem" está no hidra.json e na pasta modelo3d/. Deixe só na pasta.');
    else if (!corpo) e('A pasta modelo3d/ precisa do modelo.json, com "autor" e "licenca" do personagem.');
    else if (!arq) e('modelo3d/modelo.json: há mais de um .vrm na pasta. Diga qual em "arquivo".');
    else m.personagem = { ...corpo, arquivo: arq };
  }

  const habitat = lerHabitat(arquivos, lerJson('habitat/habitat.json'), e);

  /* skills/nome.md ou skills/nome/SKILL.md. O título é a primeira linha com # */
  const skills = [...arquivos.keys()].filter(k => /^skills\/(?:[^/]+\.md|[^/]+\/SKILL\.md)$/i.test(k)).sort().map(k => { const t = textoDe(k).trim(), nome = k.slice(7).replace(/(?:\/SKILL)?\.md$/i, ''); return { nome, titulo: ((/^#\s+(.+)$/m.exec(t) || [])[1] || nome).trim().slice(0, 100), texto: t.slice(0, TAM_SKILL) }; });
  if (skills.length > MAX_SKILLS) e('Há skills demais na pasta (máximo: ' + MAX_SKILLS + ').');

  if (internet.size) p.internet = [...internet]; if (cofre.length) p.cofre = cofre;
  if (m.execucao == null || m.execucao.tipo === 'base') { /* sem código: a própria base cumpre o que a pasta descreve */
    m.execucao = { tipo: 'base' };
    for (const [f, d] of Object.entries(conexoes)) if (d.conexao === 'codigo' || d.busca === 'codigo') e(f + '/conexao.json usa "codigo", mas o agente não tem código ("execucao").');
    if (!Object.keys(conexoes).length && !skills.length && !m.instrucoes) e('O agente está vazio: crie uma pasta de função, uma skill ou diga o código em "execucao".');
    if ((m.ferramentas || []).length) e('"ferramentas" precisa de código ("execucao").');
  }
  const funcoes = [];
  if (conexoes.grafico || m.fonte || (m.graficos || []).length) funcoes.push('grafico');
  if (p.mesa === 'simulada') funcoes.push('operacao');
  if (conexoes.carteira) funcoes.push('carteira');
  if (conexoes.noticias) funcoes.push('noticias');
  if (m.categoria == null) m.categoria = conexoes.carteira ? 'financeiro' : funcoes.includes('grafico') || funcoes.includes('operacao') ? 'operacao' : 'pesquisa';
  for (const x of cofre) if (obj(x) && NOME_VAR.test(x.nome || '') && !credenciais.has(x.nome)) credenciais.set(x.nome, { nome: x.nome, descricao: '', comoObter: '' });
  return { manifesto: m, erros, conexoes, skills, funcoes, habitat, credenciais: [...credenciais.values()].map(v => ({ ...v, dominios: cofre.filter(x => x.nome === v.nome).map(x => x.dominio) })) };
}
module.exports = { lerDocumentos, FUNCOES };
