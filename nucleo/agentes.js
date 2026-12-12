'use strict';
/*
 * Gerenciador de agentes: acha as pastas, confere o hidra.json, guarda a decisão do usuário e liga ou desliga
 * cada agente. Nada do agente é executado antes da aprovação. A aprovação vale para uma "impressão" (hash de
 * todos os arquivos): se qualquer arquivo mudar, a base pede aprovação de novo.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { conferirManifesto, fatos } = require('./manifesto.js');

const MAX_ARQUIVOS = 2000, MAX_BYTES = 50 * 1024 * 1024;

/** Lê a pasta inteira para a memória e calcula a impressão. Atalhos (symlinks) são recusados. */
function lerPasta(pasta) {
  const arquivos = new Map(); let bytes = 0;
  (function andar(rel) {
    for (const d of fs.readdirSync(path.join(pasta, rel), { withFileTypes: true })) {
      const r = rel ? rel + '/' + d.name : d.name;
      if (d.isSymbolicLink()) throw new Error('A pasta do agente tem um atalho (' + r + '), e isso não é permitido.');
      if (d.isDirectory()) { if (d.name !== '.git') andar(r); continue; }
      if (!d.isFile()) continue;
      const b = fs.readFileSync(path.join(pasta, r)); bytes += b.length;
      if (arquivos.size >= MAX_ARQUIVOS || bytes > MAX_BYTES) throw new Error('A pasta do agente é grande demais (máximo: 2000 arquivos e 50 MB).');
      arquivos.set(r, b);
    }
  })('');
  const h = crypto.createHash('sha256');
  for (const nome of [...arquivos.keys()].sort()) { const b = arquivos.get(nome); h.update(Buffer.byteLength(nome) + ':' + nome + ':' + b.length + ':'); h.update(b); }
  return { arquivos, impressao: h.digest('hex') };
}

function criarAgentes({ pastas, banco, executores, aoPedir, aoMudar = () => {}, esperaReinicio = 5000 }) {
  const lista = new Map(); /* id → {id, manifesto, pasta, oficial, impressao, instrucoes, erro?, estado, motivo, proc, quedas} */
  const problemas = [];

  function varrer() {
    problemas.length = 0; const vistos = new Set();
    for (const { caminho, oficial } of pastas) {
      if (!fs.existsSync(caminho)) continue;
      for (const d of fs.readdirSync(caminho, { withFileTypes: true })) {
        if (!d.isDirectory() || d.name.startsWith('.')) continue;
        const pasta = path.join(caminho, d.name);
        try {
          if (!fs.existsSync(path.join(pasta, 'hidra.json'))) throw new Error('falta o arquivo hidra.json.');
          const { arquivos, impressao } = lerPasta(pasta);
          let manifesto; try { manifesto = JSON.parse(arquivos.get('hidra.json').toString('utf8')); } catch { throw new Error('o hidra.json não é um JSON válido.'); }
          const { erros } = conferirManifesto(manifesto); if (erros.length) throw new Error(erros.join(' '));
          for (const a of [manifesto.execucao.entrada, manifesto.instrucoes]) if (a && !arquivos.has(a)) throw new Error('falta o arquivo ' + a + '.');
          if (vistos.has(manifesto.id)) throw new Error('já existe um agente com o id "' + manifesto.id + '".');
          if (manifesto.fonte && [...lista.values()].some(x => vistos.has(x.id) && x.manifesto.fonte && x.manifesto.fonte.id === manifesto.fonte.id)) throw new Error('já existe uma fonte de cotações "' + manifesto.fonte.id + '".');
          vistos.add(manifesto.id);
          const antes = lista.get(manifesto.id);
          if (antes && antes.impressao === impressao) continue;
          if (antes && antes.proc) desligar(antes);
          lista.set(manifesto.id, { id: manifesto.id, manifesto, pasta, oficial: !!oficial, arquivos, impressao, instrucoes: manifesto.instrucoes ? arquivos.get(manifesto.instrucoes).toString('utf8').slice(0, 20000) : '', estado: 'parado', motivo: '', proc: null, quedas: 0 });
        } catch (e) { problemas.push({ pasta: d.name, erro: String(e.message || e) }); }
      }
    }
    for (const [id, a] of lista) if (!vistos.has(id)) { desligar(a); lista.delete(id); }
  }
  const pega = id => { const a = lista.get(id); if (!a) throw new Error('Agente "' + id + '" não encontrado.'); return a; };
  const decisao = id => banco.agente(id) || {};
  const aprovado = a => decisao(a.id).impressao === a.impressao;
  const limite = id => { const d = decisao(id); if (d.limite != null) return d.limite; const a = lista.get(id); return a ? Number(a.manifesto.limiteDiario) || 0.5 : 2; };

  function desligar(a) { const p = a.proc; a.proc = null; clearTimeout(a.relogio); a.estado = 'parado'; if (p) { try { p.parar(); } catch {} } }
  async function ligar(a) {
    if (a.proc || a.estado === 'ligando' || !aprovado(a) || decisao(a.id).pausado) return;
    const ex = executores[a.manifesto.execucao.tipo];
    if (!ex) { a.estado = 'erro'; a.motivo = 'Este computador não consegue rodar esse tipo de agente.'; return aoMudar(); }
    a.estado = 'ligando'; a.motivo = ''; aoMudar();
    const vez = a.vez = (a.vez || 0) + 1;
    try {
      /* programas leem do disco: confere de novo se nada mudou desde a aprovação. O sandbox usa a cópia em memória */
      if (a.manifesto.execucao.tipo === 'programa' && lerPasta(a.pasta).impressao !== a.impressao) throw new Error('Os arquivos mudaram depois da aprovação.');
      const proc = await ex.iniciar({ id: a.id, manifesto: a.manifesto, pasta: a.pasta, arquivos: a.arquivos,
        aoPedir: (metodo, params) => { if (a.vez !== vez || lista.get(a.id) !== a) throw new Error('O agente foi parado.'); return aoPedir(a, metodo, params); },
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
    desligar(a); a.vez++; a.estado = 'erro'; a.motivo = motivo || 'O agente parou.'; a.quedas++;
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
    async aprovar(id, impressao) { const a = pega(id); if (a.impressao !== impressao) throw new Error('O agente mudou enquanto você lia. Abra a ficha de novo.'); banco.salvarAgente(id, { impressao, pausado: 0 }); a.quedas = 0; aoMudar(); await ligar(a); },
    revogar(id) { const a = pega(id); parar(a); banco.salvarAgente(id, { impressao: null }); aoMudar(); },
    async pausar(id, sim) { const a = pega(id); banco.salvarAgente(id, { pausado: sim ? 1 : 0 }); parar(a); a.quedas = 0; aoMudar(); if (!sim) await ligar(a); },
    configurar(id, d) {
      const novo = {}; if ('limite' in d) { const v = Number(d.limite); if (!(v > 0 && v <= 50)) throw new Error('O limite precisa ficar entre 0 e 50 dólares.'); novo.limite = v; }
      if ('modelo' in d) { if (d.modelo && !/^[\w.:~\/-]{1,100}$/.test(d.modelo)) throw new Error('Modelo inválido.'); novo.modelo = d.modelo || null; }
      banco.salvarAgente(id, novo); aoMudar();
    },
    chamar(id, metodo, params, ms) { const a = lista.get(id); if (!a || !a.proc || a.estado !== 'ativo') return Promise.reject(new Error((a ? a.manifesto.nome : id) + ' não está ativo' + (a && a.motivo ? ': ' + a.motivo : '.'))); return a.proc.chamar(metodo, params, ms); },
    ficha: a => { const d = decisao(a.id), m = a.manifesto, ok = aprovado(a); return {
      id: a.id, nome: m.nome, versao: m.versao, autor: m.autor, oficial: a.oficial, descricao: m.descricao, funcao: m.funcao || m.descricao.slice(0, 60), categoria: m.categoria, cor: m.cor || '#8fd3ff', impressao: a.impressao,
      aprovado: ok, mudou: !!d.impressao && !ok, pausado: !!d.pausado, estado: a.estado, motivo: a.motivo, tarefa: a.tarefa || '', fatos: fatos(m), limite: limite(a.id), gasto: banco.gastoHoje(a.id), modelo: d.modelo || '',
      graficos: m.graficos || [], ativos: m.ativos || [], fonte: m.fonte || null, habitat: m.habitat || null, isolado: m.execucao.tipo === 'js' }; },
    encerrar() { lista.forEach(parar); },
  };
}
module.exports = { criarAgentes, lerPasta };
