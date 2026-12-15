/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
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
const CAMPOS = ['hidra', 'id', 'nome', 'versao', 'autor', 'descricao', 'funcao', 'categoria', 'cor', 'execucao', 'permissoes', 'modelo', 'limiteDiario', 'instrucoes', 'ferramentas', 'graficos', 'ativos', 'fonte', 'habitat', 'personagem'];
const PERMISSOES = ['internet', 'cofre', 'mercado', 'posicoes', 'mesa', 'ia'];
const COMANDOS = ['python', 'node'], ESTRANHO = /[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/; /* controle e troca de direção do texto */

/** Especificação de ativo: a mesma régua para o hidra.json e para o que uma fonte devolve na busca. Devolve os erros. */
function conferirAtivo(a) {
  const erros = []; try { HG.definirAtivo(a); } catch (x) { return [x.message]; }
  const texto = (v, campo, max, obrig) => { if (v == null && !obrig) return; if (typeof v !== 'string' || !v.trim() || v.length > max || ESTRANHO.test(v)) erros.push('"ativos.' + campo + '" precisa ser um texto de até ' + max + ' caracteres.'); };
  texto(a.simbolo, 'simbolo', 40, true); texto(a.nome, 'nome', 60); texto(a.moeda, 'moeda', 12); texto(a.unidade, 'unidade', 24);
  return erros;
}
function conferirManifesto(m) {
  const erros = [], e = t => erros.push(t);
  const texto = (v, campo, max, obrig = true) => { if (v == null && !obrig) return; if (typeof v !== 'string' || !v.trim() || v.length > max || ESTRANHO.test(v)) e('"' + campo + '" precisa ser um texto de até ' + max + ' caracteres.'); };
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
  else if (x.tipo === 'base') { if (x.entrada != null || x.comando != null) e('Um agente sem código não tem "entrada" nem "comando" em "execucao".'); }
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
    if (!Array.isArray(cf) || cf.length > 20) e('"permissoes.cofre" precisa ser uma lista.');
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
  else at.forEach(a => conferirAtivo(a).forEach(e));
  const tempos = m.fonte && m.fonte.tempos, ritmo = m.fonte && m.fonte.pedidosPorMinuto;
  if (m.fonte != null && (!obj(m.fonte) || !/^[a-z][a-z0-9-]{1,31}$/.test(m.fonte.id || '') || typeof m.fonte.nome !== 'string')) e('"fonte" precisa de "id" e "nome".');
  else if (m.fonte != null) texto(m.fonte.nome, 'fonte.nome', 60);
  if (tempos != null && (!Array.isArray(tempos) || !tempos.length || tempos.some(t => !Object.hasOwn(HG.TEMPOS, t)))) e('"fonte.tempos" precisa ser uma lista com um ou mais destes: ' + Object.keys(HG.TEMPOS).join(', ') + '.');
  if (ritmo != null && !(Number.isInteger(ritmo) && ritmo >= 5 && ritmo <= 600)) e('"fonte.pedidosPorMinuto" precisa ser um número inteiro de 5 a 600.');
  if (m.fonte && m.fonte.procura != null && typeof m.fonte.procura !== 'boolean') e('"fonte.procura" precisa ser true ou false.');
  const gs = m.graficos == null ? [] : m.graficos;
  if (!Array.isArray(gs) || gs.length > 12) e('"graficos" precisa ser uma lista.');
  else gs.forEach(g => { if (!obj(g) || typeof g.simbolo !== 'string' || typeof g.fonte !== 'string' || !(g.tf in HG.TEMPOS) || !(Number(g.qtd) > 0)) return e('Cada gráfico precisa de "simbolo", "fonte", "tf" e "qtd".');
    texto(g.simbolo, 'graficos.simbolo', 40);
    if (obj(m.fonte) && g.fonte === m.fonte.id && Array.isArray(tempos) && !tempos.includes(g.tf)) e('O gráfico de ' + g.simbolo + ' usa ' + g.tf + ', que a sua fonte não declara em "tempos".');
  });
  if (m.habitat != null) { if (!obj(m.habitat)) e('"habitat" precisa de "nome" (até 30 caracteres).'); else texto(m.habitat.nome, 'habitat.nome', 30); }
  const pe = m.personagem;
  if (pe != null) {
    if (!obj(pe)) e('"personagem" precisa de "arquivo", "autor" e "licenca".');
    else {
      Object.keys(pe).filter(k => !['arquivo', 'autor', 'licenca', 'link'].includes(k)).forEach(k => e('Campo desconhecido em "personagem": "' + k + '".'));
      arquivo(pe.arquivo, 'personagem.arquivo'); if (!/\.vrm$/i.test(pe.arquivo || '')) e('"personagem.arquivo" precisa terminar em .vrm.');
      texto(pe.autor, 'personagem.autor', 60); texto(pe.licenca, 'personagem.licenca', 80);
      if (pe.link != null && (typeof pe.link !== 'string' || !/^https:\/\/[^\s"'<>]{4,300}$/.test(pe.link))) e('"personagem.link" precisa ser um endereço https.');
    }
  }
  return { erros };
}

/** Fatos para a tela de aprovação: [rótulo, valor, precisa de atenção?]. Saem do manifesto e dos documentos da pasta, nunca da opinião de uma IA. */
function fatos(m, conexoes = {}, habitat = null) {
  const p = m.permissoes || {}, net = p.internet || [], cofre = p.cofre || [];
  const livre = m.execucao.tipo === 'programa', { carteira, noticias } = conexoes, minutos = d => 'a cada ' + d.aCada + ' min';
  return [
    ['Isolamento', livre ? 'nenhum: roda como um programa comum do seu computador' : m.execucao.tipo === 'base' ? 'não tem código: o próprio Hydra Node faz o que a pasta descreve' : 'sandbox: sem acesso a arquivos nem à internet direta', livre ? 1 : 0],
    ['Internet', livre ? 'sem controle da base' + (net.length ? ' (declara: ' + net.join(', ') + ')' : '') : net.length ? net.join(', ') : 'não', livre ? 1 : 0],
    ['Cofre', cofre.length ? cofre.map(c => c.nome + ' → ' + c.dominio).join(', ') : 'não', cofre.length ? 1 : 0],
    ['Cotações', m.fonte ? 'fornece: ' + m.fonte.nome + (m.fonte.procura ? ' (e procura ativos)' : '') : p.mercado ? 'lê' : 'não', 0],
    ...(carteira ? [['Carteira', 'lê saldos e movimentos de ' + carteira.nome + ', ' + minutos(carteira) + '. Só leitura. Se você perguntar a ele, esses números vão para o modelo de IA', 1]] : []),
    ...(noticias ? [['Notícias', (noticias.fontes ? noticias.fontes.map(f => f.nome).join(', ') : 'pelo código do agente') + ', ' + minutos(noticias) + (noticias.interpretar ? ', com leitura pela IA' : ''), 0]] : []),
    ['Posições', p.posicoes ? 'lê todas' : 'não', 0],
    ['Mesa', p.mesa === 'simulada' ? 'operações simuladas' : 'não', 0],
    ['Usar a IA', p.ia ? 'sim, com limite de gasto' : 'só quando você conversa com ele', 0],
    ['Operar ao vivo', 'não', 0],
    ...(m.personagem ? [['Personagem 3D', 'de ' + m.personagem.autor + ' · licença: ' + m.personagem.licenca, 0]] : []),
    ...(habitat && habitat.credito ? [['Construção 3D', 'de ' + habitat.credito.autor + ' · licença: ' + habitat.credito.licenca, 0]] : []),
  ];
}
module.exports = { conferirManifesto, conferirAtivo, fatos, CATEGORIAS };
