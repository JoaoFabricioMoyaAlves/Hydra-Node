'use strict';
/*
 * hidra.json (versão 1): o contrato entre um agente e a base. Aqui ele é conferido campo a campo; o que não é
 * conhecido é recusado, para um agente não pedir uma permissão que a tela de aprovação não saiba mostrar.
 */
const HG = require('../app/sdk/hidra-grafico.js');
const { NOME: NOME_COFRE } = require('./cofre.js');

const CATEGORIAS = ['pesquisa', 'operacao', 'financeiro', 'risco'];
const RESERVADOS = ['ceo', 'voce', 'base', 'hidra'];
const DOMINIO = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const CAMPOS = ['hidra', 'id', 'nome', 'versao', 'autor', 'descricao', 'funcao', 'categoria', 'cor', 'execucao', 'permissoes', 'modelo', 'limiteDiario', 'instrucoes', 'ferramentas', 'graficos', 'ativos', 'fonte', 'habitat'];
const PERMISSOES = ['internet', 'cofre', 'mercado', 'posicoes', 'mesa', 'ia'];
const COMANDOS = ['python', 'node'];

function conferirManifesto(m) {
  const erros = [], e = t => erros.push(t);
  const texto = (v, campo, max, obrig = true) => { if (v == null && !obrig) return; if (typeof v !== 'string' || !v.trim() || v.length > max || /[\u0000-\u001f‪-‮⁦-⁩]/.test(v)) e('"' + campo + '" precisa ser um texto de até ' + max + ' caracteres.'); };
  const obj = v => v && typeof v === 'object' && !Array.isArray(v);
  if (!obj(m)) return { erros: ['hidra.json precisa ser um objeto JSON.'] };
  Object.keys(m).filter(k => !CAMPOS.includes(k)).forEach(k => e('Campo desconhecido: "' + k + '".'));
  if (m.hidra !== 1) e('"hidra" precisa ser 1 (versão do contrato).');
  if (typeof m.id !== 'string' || !/^[a-z][a-z0-9-]{1,31}$/.test(m.id) || RESERVADOS.includes(m.id)) e('"id" precisa ter de 2 a 32 letras minúsculas, números ou hífens, e não pode ser um nome reservado.');
  texto(m.nome, 'nome', 24); texto(m.versao, 'versao', 20); texto(m.autor, 'autor', 60); texto(m.descricao, 'descricao', 400); texto(m.funcao, 'funcao', 60, false); texto(m.modelo, 'modelo', 100, false);
  if (!CATEGORIAS.includes(m.categoria)) e('"categoria" precisa ser uma de: ' + CATEGORIAS.join(', ') + '.');
  if (m.cor != null && !/^#[0-9a-f]{6}$/i.test(m.cor)) e('"cor" precisa ser como "#12b97d".');
  if (m.limiteDiario != null && !(Number(m.limiteDiario) > 0 && Number(m.limiteDiario) <= 50)) e('"limiteDiario" precisa ficar entre 0 e 50 (dólares).');
  const arquivo = (v, campo) => { if (typeof v !== 'string' || !/^[\w.-]+(?:\/[\w.-]+)*$/.test(v) || v.split('/').includes('..')) e('"' + campo + '" precisa ser um arquivo dentro da pasta do agente.'); };
  if (m.instrucoes != null) arquivo(m.instrucoes, 'instrucoes');

  const x = m.execucao;
  if (!obj(x)) e('Falta "execucao".');
  else if (x.tipo === 'js') arquivo(x.entrada, 'execucao.entrada');
  else if (x.tipo === 'programa') {
    if (!COMANDOS.includes(x.comando)) e('"execucao.comando" precisa ser um de: ' + COMANDOS.join(', ') + '.');
    arquivo(x.entrada, 'execucao.entrada');
  } else e('"execucao.tipo" precisa ser "js" ou "programa".');

  const p = m.permissoes == null ? {} : m.permissoes;
  if (!obj(p)) e('"permissoes" precisa ser um objeto.');
  else {
    Object.keys(p).filter(k => !PERMISSOES.includes(k)).forEach(k => e(k === 'operarAoVivo' ? 'Operar ao vivo ainda não existe nesta versão da base.' : 'Permissão desconhecida: "' + k + '".'));
    const net = p.internet == null ? [] : p.internet;
    if (!Array.isArray(net) || net.length > 20 || net.some(d => typeof d !== 'string' || !DOMINIO.test(d))) e('"permissoes.internet" precisa ser uma lista de domínios completos, como "api.exemplo.com" (sem * e sem endereço IP).');
    const cf = p.cofre == null ? [] : p.cofre;
    if (!Array.isArray(cf) || cf.length > 10) e('"permissoes.cofre" precisa ser uma lista.');
    else cf.forEach(c => {
      if (!obj(c) || !NOME_COFRE.test(c.nome || '') || !Array.isArray(net) || !net.includes(c.dominio)) e('Cada item de "permissoes.cofre" precisa de "nome" e de "dominio" (um dos domínios de internet).');
      else if (c.nome === 'OPENROUTER_API_KEY') e('A chave da LLM nunca é entregue a um agente.');
    });
    ['mercado', 'posicoes', 'ia'].forEach(k => { if (p[k] != null && typeof p[k] !== 'boolean') e('"permissoes.' + k + '" precisa ser true ou false.'); });
    if (p.mesa != null && p.mesa !== false && p.mesa !== 'simulada') e('"permissoes.mesa" só aceita "simulada" nesta versão.');
  }

  const fs = m.ferramentas == null ? [] : m.ferramentas;
  if (!Array.isArray(fs) || fs.length > 12) e('"ferramentas" precisa ser uma lista de até 12 itens.');
  else fs.forEach(f => {
    if (!obj(f) || !/^[a-z][a-z0-9_]{1,40}$/.test(f.nome || '')) return e('Cada ferramenta precisa de "nome" com letras minúsculas, números e _.');
    texto(f.descricao, 'ferramentas.' + f.nome + '.descricao', 400);
    if (f.parametros != null && (!obj(f.parametros) || f.parametros.type !== 'object')) e('"parametros" de ' + f.nome + ' precisa ser um JSON Schema do tipo "object".');
  });
  const at = m.ativos == null ? [] : m.ativos;
  if (!Array.isArray(at) || at.length > 50) e('"ativos" precisa ser uma lista.');
  else at.forEach(a => { try { HG.definirAtivo(a); } catch (x2) { e(x2.message); } });
  if (m.fonte != null && (!obj(m.fonte) || !/^[a-z][a-z0-9-]{1,31}$/.test(m.fonte.id || '') || typeof m.fonte.nome !== 'string')) e('"fonte" precisa de "id" e "nome".');
  const gs = m.graficos == null ? [] : m.graficos;
  if (!Array.isArray(gs) || gs.length > 12) e('"graficos" precisa ser uma lista.');
  else gs.forEach(g => { if (!obj(g) || typeof g.simbolo !== 'string' || typeof g.fonte !== 'string' || !(g.tf in HG.TEMPOS) || !(Number(g.qtd) > 0)) e('Cada gráfico precisa de "simbolo", "fonte", "tf" e "qtd".'); });
  if (m.habitat != null && (!obj(m.habitat) || typeof m.habitat.nome !== 'string' || m.habitat.nome.length > 30)) e('"habitat" precisa de "nome" (até 30 caracteres).');
  return { erros };
}

/** Fatos para a tela de aprovação: [rótulo, valor, precisa de atenção?]. Saem do manifesto, nunca da opinião de uma IA. */
function fatos(m) {
  const p = m.permissoes || {}, net = p.internet || [], cofre = p.cofre || [];
  const livre = m.execucao.tipo === 'programa';
  return [
    ['Isolamento', livre ? 'nenhum: roda como um programa comum do seu computador' : 'sandbox: sem acesso a arquivos nem à internet direta', livre ? 1 : 0],
    ['Internet', livre ? 'sem controle da base' + (net.length ? ' (declara: ' + net.join(', ') + ')' : '') : net.length ? net.join(', ') : 'não', livre ? 1 : 0],
    ['Cofre', cofre.length ? cofre.map(c => c.nome + ' → ' + c.dominio).join(', ') : 'não', cofre.length ? 1 : 0],
    ['Cotações', m.fonte ? 'fornece: ' + m.fonte.nome : p.mercado ? 'lê' : 'não', 0],
    ['Posições', p.posicoes ? 'lê todas' : 'não', 0],
    ['Mesa', p.mesa === 'simulada' ? 'operações simuladas' : 'não', 0],
    ['Usar a IA', p.ia ? 'sim, com limite de gasto' : 'só quando você conversa com ele', 0],
    ['Operar ao vivo', 'não', 0],
  ];
}
module.exports = { conferirManifesto, fatos, CATEGORIAS };
