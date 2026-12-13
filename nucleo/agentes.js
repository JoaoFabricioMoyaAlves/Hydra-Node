'use strict';
/*
 * Gerenciador de agentes: acha as pastas, confere o hidra.json, guarda a decisão do usuário e liga ou desliga
 * cada agente. Nada do agente é executado antes da aprovação. A aprovação vale para uma "impressão" (hash de
 * todos os arquivos): se qualquer arquivo mudar, a base pede aprovação de novo.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { conferirManifesto, fatos } = require('./manifesto.js'), { lerDocumentos } = require('./pasta.js'), { arquivoDoHabitat, ehGltf } = require('./habitat.js');

const MODELO = /^[\w.:~\/@+-]{1,150}$/; /* nome de um modelo de IA */
const CORPO_DIRETOR = 'modelo3d/diretor.vrm'; /* o que vem com a Hidra; outro .vrm na mesma pasta toma o lugar dele */
const PASTA_DIRETOR = 'diretor'; /* mora junto dos outros, mas não é um plugin: quem o lê é o diretor.js */
const MAX_ARQUIVOS = 2000, MAX_BYTES = 50 * 1024 * 1024, MAX_VRM = 60 * 1024 * 1024;

function conferirVrm(arquivo, nome, tamanho) {
  const f = fs.openSync(arquivo, 'r'), b = Buffer.alloc(20); try { fs.readSync(f, b, 0, 20, 0); } finally { fs.closeSync(f); }
  if (!ehGltf(b, tamanho)) throw new Error('O arquivo ' + nome + ' não é um personagem .vrm (glTF binário).');
}
/**
 * Lê a pasta inteira para a memória e calcula a impressão. Atalhos (symlinks) são recusados. Personagens .vrm não ficam na
 * memória: com eles, "impressao" vem null e selar() a calcula lendo cada um em pedaços, sem travar o programa.
 */
function lerPasta(pasta) {
  const arquivos = new Map(), vrms = new Map(); let bytes = 0, bytesVrm = 0;
  (function andar(rel) {
    for (const d of fs.readdirSync(path.join(pasta, rel), { withFileTypes: true })) {
      const r = rel ? rel + '/' + d.name : d.name;
      if (d.isSymbolicLink()) throw new Error('A pasta do agente tem um atalho (' + r + '), e isso não é permitido.');
      if (d.isDirectory()) { if (d.name !== '.git') andar(r); continue; }
      if (!d.isFile()) continue;
      if (/\.vrm$/i.test(r)) {
        const x = fs.statSync(path.join(pasta, r)); bytesVrm += x.size; if (bytesVrm > MAX_VRM) throw new Error('O personagem .vrm é grande demais (máximo: 60 MB por agente).');
        conferirVrm(path.join(pasta, r), r, x.size); vrms.set(r, { tamanho: x.size, mudou: x.mtimeMs, hash: '' }); continue;
      }
      const b = fs.readFileSync(path.join(pasta, r)); bytes += b.length;
      if (arquivos.size >= MAX_ARQUIVOS || bytes > MAX_BYTES) throw new Error('A pasta do agente é grande demais (máximo: 2000 arquivos e 50 MB).');
      arquivos.set(r, b);
    }
  })('');
  const impressao = () => {
    const h = crypto.createHash('sha256');
    for (const nome of [...arquivos.keys(), ...vrms.keys()].sort()) { const b = arquivos.get(nome), v = vrms.get(nome); h.update(Buffer.byteLength(nome) + ':' + nome + ':' + (v ? v.tamanho : b.length) + ':'); h.update(v ? v.hash : b); }
    return h.digest('hex');
  };
  async function selar() {
    for (const [nome, v] of vrms) { const h = crypto.createHash('sha256'); for await (const b of fs.createReadStream(path.join(pasta, nome), { highWaterMark: 1024 * 1024 })) h.update(b); v.hash = h.digest('hex'); }
    return impressao();
  }
  /* muda se qualquer coisa mudar, sem precisar reler os .vrm */
  const resumo = vrms.size ? impressao() + JSON.stringify([...vrms]) : impressao();
  return { arquivos, vrms, resumo, impressao: vrms.size ? null : resumo, selar };
}

/** Confere a pasta lida e junta os documentos dela: {manifesto, conexoes, skills, funcoes, credenciais}. Lança um erro que diz o que arrumar. */
function montarAgente(arquivos, vrms) {
  const d = lerDocumentos(arquivos, [...vrms.keys()]), m = d.manifesto, erros = d.erros.length || !m ? d.erros : conferirManifesto(m).erros; if (erros.length) throw new Error(erros.join(' '));
  for (const a of [m.execucao.entrada, m.instrucoes]) if (a && !arquivos.has(a)) throw new Error('falta o arquivo ' + a + '.');
  if (m.personagem && !vrms.has(m.personagem.arquivo)) throw new Error('falta o arquivo ' + m.personagem.arquivo + '.');
  return d;
}

function criarAgentes({ pastas, ehOficial = () => false, banco, executores, aoPedir, aoMudar = () => {}, aoDiagnostico = () => {}, esperaReinicio = 5000 }) {
  const lista = new Map(); /* id → {id, manifesto, pasta, oficial, impressao, instrucoes, erro?, estado, motivo, proc, quedas} */
  const problemas = [];

  function varrer() {
    problemas.length = 0; const vistos = new Set();
    for (const { caminho, oficial } of pastas) {
      if (!fs.existsSync(caminho)) continue;
      for (const d of fs.readdirSync(caminho, { withFileTypes: true })) {
        if (!d.isDirectory() || d.name.startsWith('.') || d.name === PASTA_DIRETOR) continue;
        const pasta = path.join(caminho, d.name);
        try {
          if (!fs.existsSync(path.join(pasta, 'hidra.json'))) throw new Error('falta o arquivo hidra.json.');
          const lido = lerPasta(pasta), { arquivos, vrms, impressao, resumo } = lido;
          const { manifesto, conexoes, skills, funcoes, habitat, credenciais } = montarAgente(arquivos, vrms);
          if (vistos.has(manifesto.id)) throw new Error('já existe um agente com o id "' + manifesto.id + '".');
          if (manifesto.fonte && [...lista.values()].some(x => vistos.has(x.id) && x.manifesto.fonte && x.manifesto.fonte.id === manifesto.fonte.id)) throw new Error('já existe uma fonte de cotações "' + manifesto.fonte.id + '".');
          vistos.add(manifesto.id);
          const antes = lista.get(manifesto.id);
          if (antes && antes.resumo === resumo && antes.pasta === pasta) continue;
          if (antes) parar(antes);
          const novo = { id: manifesto.id, manifesto, conexoes, skills, funcoes, habitat, credenciais, pasta, oficial: !!oficial || ehOficial(manifesto.id, impressao), arquivos, vrms, resumo, impressao, instrucoes: manifesto.instrucoes ? arquivos.get(manifesto.instrucoes).toString('utf8').slice(0, 20000) : '', estado: 'parado', motivo: '', proc: null, quedas: 0 };
          lista.set(novo.id, novo);
          if (!impressao) novo.selando = lido.selar().then(i => { novo.impressao = i; }, e => { novo.estado = 'erro'; novo.motivo = 'Não consegui ler o personagem: ' + String(e.message || e); }).then(() => { novo.selando = null; if (lista.get(novo.id) === novo) aoMudar(); });
        } catch (e) { problemas.push({ pasta: d.name, erro: String(e.message || e) }); }
      }
    }
    for (const [id, a] of lista) if (!vistos.has(id)) { desligar(a); lista.delete(id); }
  }
  const pega = id => { const a = lista.get(id); if (!a) throw new Error('Agente "' + id + '" não encontrado.'); return a; };
  const decisao = id => banco.agente(id) || {};
  const aprovado = a => !!a.impressao && decisao(a.id).impressao === a.impressao;
  /* agente de operação: só ele tem gráfico na tela */
  const opera = a => a.manifesto.categoria === 'operacao' || (a.manifesto.permissoes || {}).mesa === 'simulada';
  const limite = id => { const d = decisao(id); if (d.limite != null) return d.limite; const a = lista.get(id); return a ? Number(a.manifesto.limiteDiario) || 0.5 : 2; };

  function desligar(a) { const p = a.proc; a.proc = null; clearTimeout(a.relogio); a.estado = 'parado'; if (p) { try { p.parar(); } catch {} } }
  async function ligar(a) {
    if (a.selando) { await a.selando; if (lista.get(a.id) !== a) return; }
    if (a.proc || a.estado === 'ligando' || !aprovado(a) || decisao(a.id).pausado) return;
    const ex = executores[a.manifesto.execucao.tipo];
    if (!ex) { a.estado = 'erro'; a.motivo = 'Este computador não consegue rodar esse tipo de agente.'; return aoMudar(); }
    a.estado = 'ligando'; a.motivo = ''; aoMudar();
    const vez = a.vez = (a.vez || 0) + 1;
    try {
      /* programas leem do disco: confere de novo se nada mudou desde a aprovação. O sandbox usa a cópia em memória */
      if (a.manifesto.execucao.tipo === 'programa' && await lerPasta(a.pasta).selar() !== a.impressao) throw new Error('Os arquivos mudaram depois da aprovação.');
      const proc = await ex.iniciar({ id: a.id, manifesto: a.manifesto, pasta: a.pasta, arquivos: a.arquivos,
        aoPedir: (metodo, params) => { if (a.vez !== vez || lista.get(a.id) !== a) throw new Error('O agente foi parado.'); return aoPedir(a, metodo, params); },
        aoDiagnostico: (tipo, texto) => { if (a.vez === vez) aoDiagnostico(a, tipo, texto); },
        aoSair: motivo => { if (a.vez !== vez) return; caiu(a, motivo); } });
      if (a.vez !== vez || a.estado !== 'ligando') { proc.parar(); return; }
      a.proc = proc;
      await proc.chamar('iniciar', { id: a.id, versaoBase: 1 }, 20e3);
      if (a.proc !== proc) return;
      a.estado = 'ativo'; a.ligadoEm = Date.now(); aoMudar();
    } catch (e) { if (a.vez === vez) caiu(a, String(e.message || e)); }
  }
  /* queda: tenta de novo até 3 vezes, esperando cada vez mais; depois fica em erro até o usuário reativar */
  function caiu(a, motivo) {
    if (a.estado === 'parado' || a.estado === 'erro') return;
    if (a.ligadoEm && Date.now() - a.ligadoEm > 10 * 60e3) a.quedas = 0;
    desligar(a); a.vez++; a.estado = 'erro'; a.motivo = motivo || 'O agente parou.'; a.quedas++; aoDiagnostico(a, 'queda', a.motivo);
    if (a.quedas <= 3) { a.relogio = setTimeout(() => { if (lista.get(a.id) === a && a.estado === 'erro') { a.estado = 'parado'; ligar(a); } }, esperaReinicio * a.quedas); if (a.relogio.unref) a.relogio.unref(); }
    aoMudar();
  }
  function parar(a) { a.vez = (a.vez || 0) + 1; desligar(a); a.motivo = ''; }

  return {
    varrer, limite, pega, problemas: () => problemas.slice(),
    todos: () => [...lista.values()],
    aprovado: id => lista.has(id) && aprovado(lista.get(id)),
    ligado: id => { const a = lista.get(id); return a && a.estado === 'ativo' ? a : null; },
    async ligarTodos() { await Promise.all([...lista.values()].map(ligar)); },
    /** O usuário aprova exatamente a impressão que viu na tela. */
    async aprovar(id, impressao) { const a = pega(id); if (!a.impressao || a.impressao !== impressao) throw new Error('O agente mudou enquanto você lia. Abra a ficha de novo.'); banco.salvarAgente(id, { impressao, pausado: 0 }); a.quedas = 0; aoMudar(); await ligar(a); },
    revogar(id) { const a = pega(id); parar(a); banco.salvarAgente(id, { impressao: null }); aoMudar(); },
    async pausar(id, sim) { const a = pega(id); banco.salvarAgente(id, { pausado: sim ? 1 : 0 }); parar(a); a.quedas = 0; aoMudar(); if (!sim) await ligar(a); },
    configurar(id, d) {
      const novo = {}; if ('limite' in d) { const v = Number(d.limite); if (!(v > 0 && v <= 50)) throw new Error('O limite precisa ficar entre 0 e 50 dólares.'); novo.limite = v; }
      if ('modelo' in d) { if (d.modelo && !MODELO.test(d.modelo)) throw new Error('Modelo inválido.'); novo.modelo = d.modelo || null; }
      banco.salvarAgente(id, novo); aoMudar();
    },
    chamar(id, metodo, params, ms) { const a = lista.get(id); if (!a || !a.proc || a.estado !== 'ativo') return Promise.reject(new Error((a ? a.manifesto.nome : id) + ' não está ativo' + (a && a.motivo ? ': ' + a.motivo : '.'))); return a.proc.chamar(metodo, params, ms); },
    /** Aviso sem resposta (nada volta, nem erro). */
    avisar(id, metodo, params) { const a = lista.get(id); if (a && a.proc && a.estado === 'ativo' && a.proc.avisar) a.proc.avisar(metodo, params); },
    parar,
    /** Bytes do personagem do pacote: só de agente aprovado, e só se forem exatamente os aprovados. */
    async personagem(id) {
      const a = pega(id), p = a.manifesto.personagem; if (!p || !aprovado(a)) throw new Error('Sem personagem aprovado.');
      const v = a.vrms.get(p.arquivo), arq = path.join(a.pasta, p.arquivo), x = await fs.promises.lstat(arq);
      if (!x.isFile() || x.size !== v.tamanho) throw new Error('O personagem mudou depois da aprovação.');
      const b = await fs.promises.readFile(arq);
      if (crypto.createHash('sha256').update(b).digest('hex') !== v.hash) throw new Error('O personagem mudou depois da aprovação.');
      return b;
    },
    /** Um modelo ou textura da construção, da cópia em memória: são os mesmos bytes que o usuário aprovou. */
    habitat(id, nome) { const a = pega(id); if (!a.habitat || !aprovado(a)) throw new Error('Sem construção aprovada.'); return arquivoDoHabitat(a.arquivos, nome); },
    opera,
    ficha: a => { const d = decisao(a.id), m = a.manifesto, ok = aprovado(a); return {
      id: a.id, nome: m.nome, versao: m.versao, autor: m.autor, oficial: a.oficial, pasta: path.basename(a.pasta), descricao: m.descricao, funcao: m.funcao || m.descricao.slice(0, 60), categoria: m.categoria, opera: opera(a), cor: m.cor || '#8fd3ff', impressao: a.impressao,
      aprovado: ok, conferindo: !!a.selando, mudou: !!d.impressao && !ok && !a.selando, pausado: !!d.pausado, estado: a.estado, motivo: a.motivo, tarefa: a.tarefa || '', fatos: fatos(m, a.conexoes, a.habitat), funcoes: a.funcoes, skills: a.skills.map(s => s.titulo), credenciais: a.credenciais, limite: limite(a.id), gasto: banco.gastoHoje(a.id), modelo: d.modelo || '',
      graficos: m.graficos || [], ativos: m.ativos || [], fonte: m.fonte || null, habitat: m.habitat || a.habitat ? { ...m.habitat, ...a.habitat } : null, personagem: m.personagem || null, isolado: m.execucao.tipo !== 'programa' }; },
    encerrar() { lista.forEach(parar); },
  };
}
module.exports = { MODELO, criarAgentes, PASTA_DIRETOR, CORPO_DIRETOR, lerPasta, montarAgente, ehGltf };
