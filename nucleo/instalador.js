/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/*
 * Instalar, montar e remover agentes. Tudo acontece dentro da pasta de agentes do usuário, onde moram todos eles, inclusive o
 * Diretor; a interface nunca escolhe um caminho. Nada aqui executa ou aprova um agente: ele fica parado até a decisão do usuário.
 */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { lerPasta, montarAgente, PASTA_DIRETOR } = require('./agentes.js'), { lerZip } = require('./zip.js');

const MAX_ZIP = 120 * 1024 * 1024, LIMITES = { maxArquivos: 2000, maxBytes: 110 * 1024 * 1024 }; /* 50 MB de código + 60 MB de personagem */
const TEMP = '.instalando-', MAX_TEXTO = 200000;
/* o que o Diretor pode escrever na pasta de um agente: texto, com nomes simples */
const ESCREVIVEL = /^(?:[a-z0-9_-][\w.-]*\/){0,3}[a-z0-9_-][\w.-]*\.(?:json|md|js|mjs|py|txt|csv)$/i, DISPOSITIVO = /^(?:con|prn|aux|nul|com\d|lpt\d)$/i;

function criarInstalador({ pastaUsuario, pastaProntos, pastaModelos, agentes, banco, lixeira }) {
  const exigePasta = () => { if (!pastaUsuario) throw new Error('A pasta de agentes do usuário não está configurada.'); fs.mkdirSync(pastaUsuario, { recursive: true }); };
  const ocupado = id => agentes.todos().some(a => a.id === id) || fs.existsSync(path.join(pastaUsuario, id));
  const limparRestos = () => { try { for (const d of fs.readdirSync(pastaUsuario)) if (d.startsWith(TEMP)) fs.rmSync(path.join(pastaUsuario, d), { recursive: true, force: true }); } catch {} };
  const gravar = (pasta, arquivos) => { for (const [nome, c] of arquivos) { const f = path.join(pasta, ...nome.split('/')); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, c); } };
  const conferirFonte = (m, id) => { if (m.fonte && agentes.todos().some(a => a.id !== id && a.manifesto.fonte && a.manifesto.fonte.id === m.fonte.id)) throw new Error('Já existe uma fonte de cotações "' + m.fonte.id + '".'); };

  /** Grava numa pasta temporária, confere e só então muda o nome: ou o agente aparece inteiro, ou não aparece. */
  async function por(id, arquivos, pasta = id) {
    if (ocupado(id) || ocupado(pasta)) throw new Error('Já existe um agente com o id "' + id + '". Remova o atual antes, ou mude o id.');
    const temp = path.join(pastaUsuario, TEMP + crypto.randomBytes(6).toString('hex')), destino = path.join(pastaUsuario, pasta);
    try {
      for (const [nome, c] of arquivos) { const f = path.join(temp, ...nome.split('/')); fs.mkdirSync(path.dirname(f), { recursive: true }); await fs.promises.writeFile(f, c, { flag: 'wx' }); }
      const lido = lerPasta(temp); conferirFonte(montarAgente(lido.arquivos, lido.vrms).manifesto, id);
      if (ocupado(id) || ocupado(pasta)) throw new Error('Já existe um agente com o id "' + id + '".');
      fs.renameSync(temp, destino);
    } catch (e) { fs.rmSync(temp, { recursive: true, force: true }); throw e; }
    if (banco.agente(id)) banco.salvarAgente(id, { impressao: null }); /* um agente removido e instalado de novo também precisa de aprovação */
    agentes.varrer(); agentes.pega(id); return id;
  }

  /* ---------- agentes prontos: vêm com o Hydra Node e só entram na pasta do usuário quando ele quer ---------- */
  let lidos = null;
  function prontos() {
    if (lidos) return lidos; lidos = [];
    if (pastaProntos && fs.existsSync(pastaProntos)) for (const pasta of fs.readdirSync(pastaProntos).sort()) {
      if (pasta === PASTA_DIRETOR || pasta.startsWith('.')) continue;
      const { arquivos, vrms, impressao } = lerPasta(path.join(pastaProntos, pasta)), { manifesto: m, funcoes, habitat } = montarAgente(arquivos, vrms);
      lidos.push({ id: m.id, pasta, nome: m.nome, funcao: m.funcao || '', descricao: m.descricao, categoria: m.categoria, cor: m.cor || '#8fd3ff', funcoes, habitat, impressao, arquivos });
    }
    return lidos;
  }
  let casas = null; /* construções que vêm com o Hydra Node: as dos agentes prontos e as dos exemplos */
  const habitats = () => casas || (casas = [...prontos(), ...exemplos()].filter(x => x.habitat).map(x => ({ id: x.id, nome: x.nome, habitat: x.habitat, arquivos: x.arquivos })));
  const exemplos = () => { try { return fs.readdirSync(pastaModelos).sort().map(d => { const { arquivos, vrms } = lerPasta(path.join(pastaModelos, d)), { manifesto, habitat } = montarAgente(arquivos, vrms); return { id: d, nome: manifesto.nome, descricao: manifesto.descricao, habitat, arquivos }; }); } catch { return []; } };
  const postos = v => (v ? banco.ajuste('prontos', v) : banco.ajuste('prontos') || {}); /* id → a impressão que o Hydra Node colocou */
  /** Ao abrir: põe a pasta do Diretor e atualiza o que o Hydra Node colocou e o usuário não mexeu. O que ele mudou nunca é trocado. */
  function preparar() {
    if (!pastaUsuario) return; exigePasta(); limparRestos(); if (!pastaProntos) return;
    const origem = path.join(pastaProntos, PASTA_DIRETOR), destino = path.join(pastaUsuario, PASTA_DIRETOR);
    if (fs.existsSync(origem)) {
      const hash = b => crypto.createHash('sha256').update(b).digest('hex'), antes = banco.ajuste('diretor:arquivos') || {}, agora = {}, nova = !fs.existsSync(destino);
      const lido = lerPasta(origem);
      for (const nome of [...lido.arquivos.keys(), ...lido.vrms.keys()]) {
        const c = lido.arquivos.get(nome) || fs.readFileSync(path.join(origem, ...nome.split('/')));
        const f = path.join(destino, ...nome.split('/')), tem = fs.existsSync(f); agora[nome] = hash(c);
        if (tem ? antes[nome] !== agora[nome] && hash(fs.readFileSync(f)) === antes[nome] : nova || !antes[nome]) gravar(destino, [[nome, c]]);
      }
      banco.ajuste('diretor:arquivos', agora);
    }
    const p = postos();
    for (const x of prontos()) {
      const f = path.join(pastaUsuario, x.pasta);
      try {
        if (fs.existsSync(f)) { if (!p[x.id] || p[x.id] === x.impressao || lerPasta(f).impressao !== p[x.id]) continue; fs.rmSync(f, { recursive: true }); }
        else if (p[x.id] || !(banco.agente(x.id) || {}).impressao) continue; /* até a 0.2.0 eles rodavam de dentro do programa: quem já estava aprovado ganha a sua pasta */
        gravar(f, x.arquivos); p[x.id] = x.impressao;
      } catch { /* pasta em uso: fica para a próxima vez */ }
    }
    postos(p);
  }

  /* ---------- montar: o Diretor escreve, a base confere ---------- */
  const rascunhos = new Map(); /* id → {arquivos}. O que ainda tem erro fica só aqui, sem tocar no disco */
  function idLivre(nome) {
    nome = String(nome || '').replace(/\s+/g, ' ').trim(); if (!nome || nome.length > 24) throw new Error('Dê um nome de até 24 letras.');
    const base = (nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '').slice(0, 24) || 'agente').replace(/-+$/, '');
    const serve = id => id.length > 1 && !['ceo', 'voce', 'base', 'hidra', PASTA_DIRETOR].includes(id) && !DISPOSITIVO.test(id) && !ocupado(id) && !rascunhos.has(id) && !prontos().some(p => p.id === id || p.pasta === id) && !agentes.todos().some(a => a.manifesto.fonte && a.manifesto.fonte.id === id);
    let id = base; for (let i = 2; !serve(id); i++) id = base + '-' + i; return { id, nome };
  }
  /**
   * Cria um agente ("nome") ou muda um que existe ("id"). arquivos: [{caminho, conteudo}]; apagar: [caminho].
   * Devolve {id, pronto, erros, arquivos}. Com erros nada é gravado, e o rascunho espera a correção.
   */
  async function montar({ id, nome, arquivos = [], apagar = [] } = {}) {
    exigePasta(); if (!Array.isArray(arquivos) || !Array.isArray(apagar) || arquivos.length + apagar.length > 60) throw new Error('"arquivos" e "apagar" são listas, com até 60 itens.');
    const novos = arquivos.map(x => {
      const caminho = String(x && x.caminho || '').replace(/^\.?\//, ''), c = x && x.conteudo, texto = typeof c === 'string' ? c : c && typeof c === 'object' ? JSON.stringify(c, null, 2) + '\n' : null;
      if (!ESCREVIVEL.test(caminho) || caminho.split('/').some(s => DISPOSITIVO.test(s.split('.')[0]) || s.endsWith('.'))) throw new Error('Nome de arquivo recusado: "' + caminho + '". Use arquivos de texto (.json, .md, .js, .mjs, .py, .txt, .csv) dentro da pasta do agente.');
      if (texto == null) throw new Error('Falta o "conteudo" de ' + caminho + '.'); if (texto.length > MAX_TEXTO) throw new Error(caminho + ' é grande demais.');
      return [caminho, Buffer.from(texto)];
    });
    const existe = id ? agentes.todos().find(a => a.id === id) : null;
    if (id && !existe && !rascunhos.has(id)) throw new Error('Não existe um agente "' + id + '". Para criar um, mande "nome" no lugar de "id".');
    if (existe && path.dirname(path.resolve(existe.pasta)) !== path.resolve(pastaUsuario)) throw new Error('Este agente não está na pasta de agentes do usuário.');
    if (!id) { const r = [...rascunhos].find(([, x]) => x.nome === String(nome || '').trim()); if (r) id = r[0]; else ({ id, nome } = idLivre(nome)); } /* o mesmo nome continua o rascunho que ficou com erro */
    const lido = existe ? lerPasta(existe.pasta) : null, r = rascunhos.get(id) || { arquivos: new Map(lido ? lido.arquivos : []), nome };
    for (const [n, c] of novos) r.arquivos.set(n, c); for (const n of apagar) r.arquivos.delete(String(n)); rascunhos.set(id, r);
    const nomes = () => [...r.arquivos.keys()].sort();
    let m;
    try {
      if (!r.arquivos.has('hidra.json')) throw new Error('Falta o arquivo hidra.json.');
      let j; try { j = JSON.parse(r.arquivos.get('hidra.json').toString('utf8')); } catch (e) { throw new Error('hidra.json não é um JSON válido: ' + e.message); }
      if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('hidra.json precisa ser um objeto JSON.');
      j = { hidra: 1, nome: r.nome, versao: '1.0.0', autor: 'Você, com o Diretor', ...j, ...(nome ? { nome: r.nome } : {}), id }; r.arquivos.set('hidra.json', Buffer.from(JSON.stringify(j, null, 2) + '\n'));
      m = montarAgente(r.arquivos, lido ? lido.vrms : new Map()); conferirFonte(m.manifesto, id);
    } catch (e) { return { id, pronto: false, erros: String(e.message || e), arquivos: nomes() }; }
    if (existe) { /* só o que mudou é escrito; a impressão muda e a base pede aprovação de novo */
      agentes.parar(existe); gravar(existe.pasta, [...r.arquivos].filter(([n, c]) => !lido.arquivos.has(n) || !lido.arquivos.get(n).equals(c)));
      for (const n of lido.arquivos.keys()) if (!r.arquivos.has(n)) fs.rmSync(path.join(existe.pasta, ...n.split('/')), { force: true });
      agentes.varrer(); if (!agentes.todos().some(a => a.id === id)) throw new Error('O agente foi gravado, mas a base não conseguiu ler a pasta: ' + JSON.stringify(agentes.problemas()));
      agentes.ligarTodos().catch(() => {}); /* nada mudou de verdade: ele volta a trabalhar */
    } else await por(id, r.arquivos);
    rascunhos.delete(id); return { id, pronto: true, funcoes: m.funcoes, arquivos: nomes() };
  }

  return {
    preparar, prontos, montar,
    ehOficial: (id, impressao) => !!impressao && prontos().some(p => p.id === id && p.impressao === impressao),
    /** Copia um agente pronto para a pasta do usuário. Ele fica parado até a aprovação. */
    async instalarPronto(id) { exigePasta(); const p = prontos().find(x => x.id === id); if (!p) throw new Error('Não há um agente pronto com o id "' + id + '".'); await por(id, p.arquivos, p.pasta); postos({ ...postos(), [id]: p.impressao }); return id; },
    /** Exemplos que o Diretor consulta: {id, descricao, arquivos: Map}. */
    exemplos, habitats,
    /** caminho: escolhido pelo usuário no seletor de arquivos do sistema, aberto por quem hospeda o núcleo. */
    async instalarZip(caminho) {
      exigePasta(); if (fs.statSync(caminho).size > MAX_ZIP) throw new Error('O .zip é grande demais (máximo: 120 MB).');
      let arquivos = new Map([...await lerZip(await fs.promises.readFile(caminho), LIMITES)].filter(([n]) => !/^__MACOSX\/|(?:^|\/)\.DS_Store$/.test(n)));
      if (!arquivos.has('hidra.json')) { /* é comum o zip ter uma pasta por fora */
        const topo = [...arquivos.keys()][0]?.split('/')[0] + '/';
        if (!arquivos.has(topo + 'hidra.json') || [...arquivos.keys()].some(n => !n.startsWith(topo))) throw new Error('Este .zip não tem um agente: falta o hidra.json.');
        arquivos = new Map([...arquivos].map(([n, c]) => [n.slice(topo.length), c]));
      }
      return por(montarAgente(arquivos, new Map([...arquivos].filter(([n]) => /\.vrm$/i.test(n)))).manifesto.id, arquivos);
    },
    /** Manda a pasta para a Lixeira. Operações, registros e medições do agente ficam. */
    async remover(id) {
      const a = agentes.pega(id), raiz = fs.realpathSync(pastaUsuario);
      if (path.dirname(path.resolve(a.pasta)) !== path.resolve(pastaUsuario) || fs.lstatSync(a.pasta).isSymbolicLink() || path.dirname(fs.realpathSync(a.pasta)) !== raiz) throw new Error('A pasta deste agente não está na sua pasta de agentes.');
      if (!lixeira) throw new Error('Este sistema não tem Lixeira.');
      agentes.parar(a); let erro;
      for (let i = 0; i < 10; i++) { try { await lixeira(a.pasta); erro = null; break; } catch (e) { erro = e; await new Promise(r => setTimeout(r, 300)); } } /* um programa leva um instante para largar a pasta */
      if (!erro && fs.existsSync(a.pasta)) erro = new Error('a pasta continua no lugar');
      if (erro) { await agentes.ligarTodos(); throw new Error('Não consegui mandar a pasta para a Lixeira: ' + String(erro.message || erro)); }
      if (banco.agente(id)) banco.salvarAgente(id, { impressao: null });
      agentes.varrer(); return true;
    },
  };
}
module.exports = { criarInstalador };
