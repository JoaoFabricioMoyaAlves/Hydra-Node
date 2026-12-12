'use strict';
/*
 * Criar, instalar e remover agentes da comunidade. Tudo acontece dentro da pasta de agentes do usuário; a interface nunca
 * escolhe um caminho. Nada aqui executa ou aprova um agente: ele continua parado até a decisão do usuário.
 */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { lerPasta, montarAgente } = require('./agentes.js'), { lerZip } = require('./zip.js');

const MAX_ZIP = 120 * 1024 * 1024, LIMITES = { maxArquivos: 2000, maxBytes: 110 * 1024 * 1024 }; /* 50 MB de código + 60 MB de personagem */
const TEMP = '.instalando-';

function criarInstalador({ pastaUsuario, pastaModelos, agentes, banco, lixeira }) {
  const exigePasta = () => { if (!pastaUsuario) throw new Error('A pasta de agentes do usuário não está configurada.'); fs.mkdirSync(pastaUsuario, { recursive: true }); };
  const ocupado = id => agentes.todos().some(a => a.id === id) || fs.existsSync(path.join(pastaUsuario, id));
  const limparRestos = () => { try { for (const d of fs.readdirSync(pastaUsuario)) if (d.startsWith(TEMP)) fs.rmSync(path.join(pastaUsuario, d), { recursive: true, force: true }); } catch {} };

  /** Grava numa pasta temporária, confere e só então muda o nome: ou o agente aparece inteiro, ou não aparece. */
  async function por(id, arquivos) {
    if (ocupado(id)) throw new Error('Já existe um agente com o id "' + id + '". Remova o atual antes, ou mude o id.');
    const temp = path.join(pastaUsuario, TEMP + crypto.randomBytes(6).toString('hex')), destino = path.join(pastaUsuario, id);
    try {
      for (const [nome, c] of arquivos) { const f = path.join(temp, ...nome.split('/')); fs.mkdirSync(path.dirname(f), { recursive: true }); await fs.promises.writeFile(f, c, { flag: 'wx' }); }
      const lido = lerPasta(temp), m = montarAgente(lido.arquivos, lido.vrms).manifesto;
      if (m.fonte && agentes.todos().some(a => a.manifesto.fonte && a.manifesto.fonte.id === m.fonte.id)) throw new Error('Já existe uma fonte de cotações "' + m.fonte.id + '".');
      if (ocupado(id)) throw new Error('Já existe um agente com o id "' + id + '".');
      fs.renameSync(temp, destino);
    } catch (e) { fs.rmSync(temp, { recursive: true, force: true }); throw e; }
    if (banco.agente(id)) banco.salvarAgente(id, { impressao: null }); /* um agente removido e instalado de novo também precisa de aprovação */
    agentes.varrer(); agentes.pega(id); return id;
  }

  return {
    limparRestos,
    modelos() {
      const l = []; try { for (const d of fs.readdirSync(pastaModelos).sort()) { const { arquivos, vrms } = lerPasta(path.join(pastaModelos, d)), { manifesto: m, funcoes } = montarAgente(arquivos, vrms); l.push({ id: d, nome: m.nome, descricao: m.descricao, tipo: m.execucao.tipo, funcoes }); } } catch {}
      return l;
    },
    /** Copia um modelo com o nome escolhido e um id novo. Devolve o id, que também é o nome da pasta. */
    async criar({ nome, modelo }) {
      exigePasta(); nome = String(nome || '').replace(/\s+/g, ' ').trim(); if (!nome || nome.length > 24) throw new Error('Dê um nome de até 24 letras.');
      if (!this.modelos().some(m => m.id === modelo)) throw new Error('Modelo desconhecido.');
      const base = (nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '').slice(0, 24) || 'agente').replace(/-+$/, '');
      const serve = id => id.length > 1 && !['ceo', 'voce', 'base', 'hidra'].includes(id) && !/^(?:con|prn|aux|nul|com\d|lpt\d)$/.test(id) && !ocupado(id) && !agentes.todos().some(a => a.manifesto.fonte && a.manifesto.fonte.id === id);
      let id = base; for (let i = 2; !serve(id); i++) id = base + '-' + i;
      const { arquivos } = lerPasta(path.join(pastaModelos, modelo)), m = JSON.parse(arquivos.get('hidra.json').toString('utf8'));
      Object.assign(m, { id, nome, versao: '1.0.0' });
      arquivos.set('hidra.json', Buffer.from(JSON.stringify(m, null, 2) + '\n'));
      return por(id, arquivos);
    },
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
      const a = agentes.pega(id); if (a.oficial) throw new Error('Um agente oficial não pode ser removido. Você pode pausar ou retirar a aprovação.');
      const raiz = fs.realpathSync(pastaUsuario);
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
