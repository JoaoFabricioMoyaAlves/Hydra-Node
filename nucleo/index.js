/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/*
 * Núcleo do Hydra Node: junta cofre, filtro, banco, gateway, agentes, mesa simulada e Diretor.
 * Não depende do Electron: quem o hospeda entrega a pasta de dados, o "protetor" do cofre e os executores.
 */
const path = require('node:path');
const HG = require('../app/sdk/hidra-grafico.js');
const { criarCofre } = require('./cofre.js');
const { criarFiltro } = require('./filtro.js');
const { criarBanco } = require('./banco.js');
const { criarGateway, CHAVE } = require('./gateway.js');
const { criarIas } = require('./ias.js');
const { criarRede } = require('./rede.js');
const { MODELO, criarAgentes } = require('./agentes.js'), { criarHabitats } = require('./habitat.js');
const { criarDiretor, LINGUAS } = require('./diretor.js');
const { criarFuncoes } = require('./funcoes.js'), { resumirMovimentos } = require('./conexoes.js');
require('../app/sdk/hidra-indicadores.js'); require('../app/sdk/hidra-analise.js'); /* os dois se apresentam como globais, como no navegador */
const A = globalThis.HidraAnalise;
const { criarInstalador } = require('./instalador.js'), { criarMaquina } = require('./maquina.js');
const { conferirAtivo: conferirEspec } = require('./manifesto.js');
const { backtest, criarConta, liquido, piorPreco, nocional, custoDe } = require('./medidor.js');

const MAX_GRAFICOS = 40, MAX_DIAG = 40, MAX_ABERTAS = 5, TIPOS_REG = ['Notícia', 'Registro', 'Alerta'];
/* pedidos de candles por minuto a cada fonte. O agente-fonte pode fazer 120 buscas por minuto: sobra uma folga para as dele.
   Cada fim só usa a cota até a sua fatia, então os gráficos nunca deixam a conferência de stops sem pedidos. */
/* repetido: gráfico que já foi atualizado há menos de um minuto; o que sobra fica para os mais atrasados */
const PEDIDOS_POR_MINUTO = 100, FATIA = { repetido: 0.45, grafico: 0.6, mesa: 0.9, ordem: 1 }, SIMULTANEOS = 6;
const doisDig = n => String(n).padStart(2, '0');
const quando = t => { const d = new Date(t); return doisDig(d.getDate()) + '/' + doisDig(d.getMonth() + 1) + ' às ' + doisDig(d.getHours()) + ':' + doisDig(d.getMinutes()); };
const curto = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, n);

function criarNucleo({ pastaDados, pastasAgentes, pastaProntos, pastaModelos, lixeira, protetor, executores, emitir = () => {}, buscar, pecasIa, endereco, resolver, intervaloMesa = 10e3 }) {
  const cofre = criarCofre({ arquivo: path.join(pastaDados, 'cofre.json'), protetor });
  const filtro = criarFiltro(cofre);
  const banco = criarBanco({ arquivo: path.join(pastaDados, 'hidra.db'), limpar: filtro.limpar, limparItem: v => filtro.limparTudo(v, filtro.limparDados) });
  const rede = criarRede({ cofre, filtro, buscar, resolver });
  const marcas = new Map(), series = new Map(), usoFonte = new Map(), filas = new Map(), ritmo = new Map();
  let avisoAgentes = null, fechado = false, pronto = false;
  /* agente sem código: quem trabalha é a base, pelos documentos da pasta */
  executores = { ...executores, base: { iniciar: async () => ({ chamar: async m => { if (m === 'iniciar') return true; throw new Error('Este agente não tem código para isso.'); }, avisar() {}, parar() {} }) } };
  const pastaUsuario = (pastasAgentes.find(p => !p.oficial) || {}).caminho;
  const agentes = criarAgentes({ pastas: pastasAgentes, ehOficial: (id, imp) => instalador.ehOficial(id, imp), banco, executores, aoPedir: atender, aoDiagnostico: (a, tipo, texto) => diagnosticar(a.id, tipo, texto), aoMudar: () => { if (!avisoAgentes) avisoAgentes = setImmediate(() => { avisoAgentes = null; if (!fechado) { emitir({ canal: 'agentes', agentes: fichas(), ceo: fichaCeo() }); if (pronto) funcoes.volta(); } }); } });
  const ias = criarIas({ banco, buscar, ...pecasIa });
  const gateway = criarGateway({ cofre, filtro, banco, ias, limiteDe: id => agentes.limite(id), buscar, endereco });
  const fichas = () => agentes.todos().map(a => { const f = agentes.ficha(a); f.credenciais = f.credenciais.map(c => ({ ...c, tem: cofre.tem(c.nome) })); f.casa = habitats.emUso(a.id, f.aprovado ? a.habitat : null); return f; });
  const mudouCofre = () => { emitir({ canal: 'agentes', agentes: fichas(), ceo: fichaCeo() }); };
  const fichaCeo = () => ({ limite: agentes.limite('ceo'), gasto: banco.gastoHoje('ceo'), modelo: (banco.agente('ceo') || {}).modelo || '', ...(d => ({ versao: d.versao || '', skills: d.skills.map(s => s.titulo), habitat: d.habitat || null, casa: habitats.emUso('ceo', d.habitat), erroPasta: d.erro }))(diretor.daPasta()) });

  const instalador = criarInstalador({ pastaUsuario, pastaProntos, pastaModelos, agentes, banco, lixeira });
  const habitats = criarHabitats({ agentes, banco, instalador, doDiretor: () => diretor.daPasta() });

  /* ---------- diagnóstico: o que deu errado em cada agente. Só em memória, e sempre sem segredos ---------- */
  const diag = new Map(); /* id → {lista: [{t, tipo, texto, vezes}], horas: [], aviso} */
  function diagnosticar(id, tipo, texto) {
    const d = diag.get(id) || { lista: [], horas: [], aviso: null }, agora = Date.now(); diag.set(id, d);
    texto = curto(filtro.limpar(String(texto).slice(0, 4000)), 400); if (!texto || fechado) return;
    const u = d.lista[d.lista.length - 1]; d.horas = d.horas.filter(t => agora - t < 10e3);
    if (u && u.texto === texto && u.tipo === tipo) { u.vezes++; u.t = agora; }
    else if (tipo !== 'queda' && d.horas.length >= 20) { if (u.tipo !== 'limite') d.lista.push({ t: agora, tipo: 'limite', texto: 'Mensagens demais em pouco tempo: parte não foi guardada.', vezes: 1 }); else u.t = agora; }
    else { d.horas.push(agora); d.lista.push({ t: agora, tipo, texto, vezes: 1 }); }
    if (d.lista.length > MAX_DIAG) d.lista.splice(0, d.lista.length - MAX_DIAG);
    if (!d.aviso) { d.aviso = setTimeout(() => { d.aviso = null; if (!fechado) emitir({ canal: 'diagnostico', agente: id, lista: d.lista }); }, 300); if (d.aviso.unref) d.aviso.unref(); }
  }

  /* ---------- cotações ---------- */
  /* a identidade de um ativo é fonte + símbolo: o mesmo símbolo em duas fontes são dois ativos, cada um com o seu preço */
  const chaveAtivo = (fonte, simbolo) => fonte + '|' + simbolo;
  const donoDaFonte = id => agentes.todos().find(a => a.manifesto.fonte && a.manifesto.fonte.id === id);
  const temposDe = f => Object.keys(HG.TEMPOS).filter(t => !f.tempos || f.tempos.includes(t)); /* do menor para o maior */
  const ofertas = simbolo => agentes.todos().flatMap(a => { const x = (a.manifesto.ativos || []).find(i => i.simbolo.trim() === simbolo); return x ? [{ a, ativo: HG.definirAtivo(x), fonte: a.manifesto.fonte ? a.manifesto.fonte.id : null }] : adicionados(a).filter(g => g.simbolo === simbolo).slice(0, 1).map(g => ({ a, ativo: HG.definirAtivo(g.espec), fonte: g.fonte })); });

  /* ---------- gráficos que o usuário adicionou: {id, fonte, simbolo, tf, qtd, agente, espec} ---------- */
  let graficos = banco.ajuste('graficos') || [];
  const achados = new Map(); /* fonte|símbolo → especificação que a fonte devolveu na busca */
  const adicionados = a => (a.manifesto.fonte ? graficos.filter(g => g.fonte === a.manifesto.fonte.id) : []);
  function guardarGraficos(l) { graficos = l; banco.ajuste('graficos', l); emitir({ canal: 'graficos', graficos: l }); }
  const semAcento = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  async function procurarNaFonte(a, texto) {
    const l = await funcoes.procurar(a, { texto, n: 30 }), fora = [];
    const bons = (Array.isArray(l) ? l : []).slice(0, 30).filter(x => { const e = x && typeof x === 'object' ? conferirEspec(x) : ['item inválido']; if (e.length) fora.push(curto(x && x.simbolo, 40) + ': ' + e[0]); return !e.length; });
    if (fora.length) diagnosticar(a.id, 'aviso', 'A busca devolveu ' + fora.length + ' ativo(s) com especificação inválida. ' + fora[0]);
    return bons.map(x => HG.definirAtivo({ simbolo: x.simbolo.trim(), nome: x.nome, tick: x.tick, valorTick: x.valorTick, moeda: x.moeda, unidade: x.unidade, passoQtd: x.passoQtd, casas: x.casas }));
  }
  /** Procura por texto nos ativos declarados e nas fontes que sabem procurar ("fonte.procura"). Só fontes aprovadas. */
  async function procurarAtivos({ texto, fonte } = {}) {
    texto = curto(texto, 40); if (!texto) throw new Error('Escreva o nome ou o código do ativo.');
    const q = semAcento(texto), itens = new Map(), erros = [];
    const por = (a, x) => { const f = a.manifesto.fonte, k = chaveAtivo(f.id, x.simbolo); if (!itens.has(k)) itens.set(k, { fonte: f.id, fonteNome: f.nome, tempos: temposDe(f), ativo: { ...x } }); };
    await Promise.all(agentes.todos().filter(a => a.manifesto.fonte && agentes.aprovado(a.id) && (!fonte || a.manifesto.fonte.id === fonte)).map(async a => {
      (a.manifesto.ativos || []).filter(x => semAcento(x.simbolo + ' ' + (x.nome || '')).includes(q)).forEach(x => por(a, HG.definirAtivo(x)));
      if (!a.manifesto.fonte.procura) return;
      try { for (const x of await procurarNaFonte(a, texto)) { achados.set(chaveAtivo(a.manifesto.fonte.id, x.simbolo), x); por(a, x); } if (achados.size > 2000) [...achados.keys()].slice(0, 500).forEach(k => achados.delete(k)); }
      catch (e) { erros.push({ fonte: a.manifesto.fonte.id, fonteNome: a.manifesto.fonte.nome, erro: filtro.limpar(String(e.message || e)) }); }
    }));
    const nota = i => { const s = semAcento(i.ativo.simbolo); return s === q ? 0 : s.startsWith(q) ? 1 : 2; };
    return { itens: [...itens.values()].sort((a, b) => nota(a) - nota(b)).slice(0, 60) /* empate: vale a ordem da fonte, que conhece os próprios ativos */, erros };
  }
  const exigeTempo = (dono, tf) => { if (!Object.hasOwn(HG.TEMPOS, String(tf)) || !temposDe(dono.manifesto.fonte).includes(tf)) throw new Error(dono.manifesto.fonte.nome + ' não fornece o tempo ' + curto(tf, 10) + '.'); };
  /* um gráfico só existe ligado a um agente de operação que possa ler aquela fonte */
  const exigeAgente = (id, fonte) => {
    if (!agentes.aprovado(id)) throw new Error('Escolha um agente aprovado.');
    const a = agentes.pega(id), m = a.manifesto; if (!agentes.opera(a)) throw new Error(m.nome + ' não é um agente de operação. Um gráfico precisa de um.');
    if (!(m.permissoes || {}).mercado && !(m.fonte && m.fonte.id === fonte)) throw new Error(m.nome + ' não tem a permissão "mercado", para ler cotações de outra fonte.');
    return id;
  };
  /** A especificação vem sempre da fonte, nunca da tela. agente: o de operação que cuida do gráfico (sem ele, o dono da fonte). */
  async function adicionarGrafico({ fonte, simbolo, tf, agente } = {}) {
    simbolo = curto(simbolo, 40); const dono = donoDaFonte(String(fonte)); if (!dono || !agentes.aprovado(dono.id)) throw new Error('A fonte deste ativo não está aprovada.');
    if (graficos.length >= MAX_GRAFICOS) throw new Error('Limite de ' + MAX_GRAFICOS + ' gráficos adicionados. Remova algum antes.');
    exigeTempo(dono, tf); const quem = exigeAgente(agente ? String(agente) : dono.id, dono.manifesto.fonte.id);
    const decl = (dono.manifesto.ativos || []).find(x => x.simbolo.trim() === simbolo);
    let espec = decl ? HG.definirAtivo(decl) : achados.get(chaveAtivo(dono.manifesto.fonte.id, simbolo));
    if (!espec && dono.manifesto.fonte.procura) espec = (await procurarNaFonte(dono, simbolo)).find(x => x.simbolo === simbolo);
    if (!espec) throw new Error('A fonte "' + dono.manifesto.fonte.nome + '" não tem o ativo ' + simbolo + '.');
    if (graficos.some(g => g.fonte === dono.manifesto.fonte.id && g.simbolo === simbolo && g.tf === tf && g.agente === quem)) throw new Error('Este gráfico já está na tela.');
    const passos = 1 / espec.passoQtd; let qtd = Math.abs(passos - Math.round(passos)) < 1e-6 ? 1 : espec.passoQtd;
    /* 1 unidade de um ativo de preço minúsculo não é nada: começa por uma potência de 10 que valha de 100 a 1.000 */
    if (['BRL', 'USD', 'USDT', 'USDC', 'EUR'].includes(espec.moeda)) try { const v = HG.nocional((await precoAgora(dono.manifesto.fonte.id, simbolo)).preco, 1, espec); if (v > 0 && v < 1) qtd = Math.max(qtd, 10 ** Math.ceil(Math.log10(100 / v))); } catch { /* sem preço agora: fica 1, e o usuário muda na boleta */ }
    if (graficos.length >= MAX_GRAFICOS || graficos.some(g => g.fonte === dono.manifesto.fonte.id && g.simbolo === simbolo && g.tf === tf && g.agente === quem)) throw new Error('Este gráfico já está na tela.');
    const g = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), fonte: dono.manifesto.fonte.id, simbolo, tf, qtd, agente: quem, espec: { ...espec } };
    guardarGraficos([...graficos, g]); return g;
  }
  function mudarGrafico(id, { agente } = {}) { const x = graficos.find(g => g.id === id); if (!x) throw new Error('Gráfico não encontrado.'); exigeAgente(String(agente), x.fonte); guardarGraficos(graficos.map(g => (g.id === id ? { ...g, agente: String(agente) } : g))); return true; }
  function removerGrafico(id) { if (!graficos.some(g => g.id === id)) throw new Error('Gráfico não encontrado.'); guardarGraficos(graficos.filter(g => g.id !== id)); return true; }

  /** Sem "fonte", vale a do próprio agente; senão, a única aprovada que tem o símbolo. */
  function acharAtivo(simbolo, fonte, dono) {
    simbolo = curto(simbolo, 40); const l = ofertas(simbolo).filter(x => x.fonte && (!fonte || x.fonte === fonte)), ok = l.filter(x => agentes.aprovado(x.a.id));
    if (!l.length) throw new Error(fonte ? 'A fonte "' + curto(fonte, 40) + '" não tem o ativo ' + simbolo + '.' : 'Não conheço o ativo ' + simbolo + '.');
    if (!ok.length) throw new Error('Para usar ' + simbolo + ', aprove o agente ' + l[0].a.manifesto.nome + ' na tela de Agentes.');
    const x = ok.find(i => i.a.id === dono) || (ok.length === 1 && ok[0]);
    if (!x) throw new Error(simbolo + ' existe em mais de uma fonte (' + ok.map(i => i.fonte).join(', ') + '): informe "fonte".');
    return x;
  }
  function temCota(f, fim) {
    const agora = Date.now(), l = (usoFonte.get(f.id) || []).filter(t => agora - t < 60e3); usoFonte.set(f.id, l);
    if (l.length >= Math.floor((f.pedidosPorMinuto || PEDIDOS_POR_MINUTO) * FATIA[fim])) return false;
    l.push(agora); return true;
  }
  /* poucos pedidos de gráfico ao mesmo tempo em cada fonte; os da mesa não esperam na fila */
  function naVez(id, fim, f) {
    if (fim !== 'grafico') return f();
    const x = filas.get(id) || { n: 0, espera: [] }; filas.set(id, x);
    return new Promise((res, rej) => {
      const ir = () => { x.n++; f().then(res, rej).finally(() => { x.n--; if (x.espera.length) x.espera.shift()(); }); };
      if (x.n < SIMULTANEOS) ir(); else x.espera.push(ir);
    });
  }
  /**
   * Candles de uma fonte. A série fica guardada e é a mesma para gráficos, agentes e mesa: depois da primeira vez, só se
   * pede o que falta. fim: 'grafico' (telas e agentes), 'mesa' (conferência de stops) ou 'ordem' (preço de uma operação).
   */
  async function candles({ fonte, simbolo, tf, n = 300 }, fim = 'grafico') {
    const ms = HG.msDoTempo(tf); n = Math.max(2, Math.min(1000, Math.round(Number(n) || 300))); simbolo = String(simbolo).slice(0, 40);
    const dono = donoDaFonte(fonte);
    if (!dono) throw new Error('Nenhum agente fornece a fonte "' + fonte + '".');
    if (!agentes.aprovado(dono.id)) throw new Error('Para ver este gráfico, aprove o agente ' + dono.manifesto.nome + ' na tela de Agentes.');
    const f = dono.manifesto.fonte; if (!temposDe(f).includes(tf)) throw new Error(f.nome + ' não fornece o tempo ' + tf + '.');
    const k = [dono.id, dono.impressao, simbolo, tf].join('|'); let s = series.get(k);
    if (!s) { series.set(k, s = { cs: [], n: 0, em: 0, cheia: 0, indo: null }); if (series.size > 300) series.delete(series.keys().next().value); }
    const idade = Date.now() - s.em;
    if (s.n >= n && idade < 2000) return s.cs.slice(-n);
    if (s.indo && s.indo.n >= n && (fim === 'grafico' || s.indo.fim !== 'grafico')) { await s.indo.p; return candles({ fonte, simbolo, tf, n }, fim); }
    if (!temCota(f, fim === 'grafico' && s.n >= n && idade < 60e3 ? 'repetido' : fim)) {
      if (fim === 'grafico' && s.n >= n && idade < 5 * 60e3) return s.cs.slice(-n); /* um pouco atrasado é melhor que nada */
      throw Object.assign(new Error('Muitos pedidos de cotação a ' + f.nome + ' no último minuto. Tente de novo em instantes.'), { cota: true });
    }
    /* de hora em hora pede tudo de novo: algumas fontes reajustam o histórico (contrato contínuo) */
    const ult = s.cs[s.cs.length - 1], parte = s.n >= n && ult && Date.now() - s.cheia < 36e5;
    const pede = parte ? Math.min(n, Math.max(2, Math.ceil((Date.now() - ult.t) / ms) + 2)) : n;
    const p = naVez(dono.id, fim, () => funcoes.candles(dono, { simbolo, tf, n: pede })).then(b => {
      const novo = HG.normalizarCandles(Array.isArray(b) ? b.slice(-pede) : [], { tf }).candles, u = s.cs[s.cs.length - 1];
      const emenda = novo.length && u && novo[0].t <= u.t && Date.now() - s.cheia < 36e5;
      if (pede >= s.n || !emenda) s.cheia = Date.now();
      s.cs = emenda ? [...s.cs.filter(c => c.t < novo[0].t), ...novo].slice(-1000) : novo;
      s.n = emenda ? Math.max(s.n, pede) : pede; s.em = Date.now();
    });
    const meu = s.indo = { p, n, fim };
    try { await p; } finally { if (s.indo === meu) s.indo = null; }
    return s.n < n ? candles({ fonte, simbolo, tf, n }, fim) : s.cs.slice(-n); /* sobrou um buraco: pede a série inteira */
  }
  async function precoAgora(fonte, simbolo) {
    const dono = donoDaFonte(fonte); if (!dono) throw new Error('A fonte de ' + simbolo + ' não está instalada.');
    const tf = temposDe(dono.manifesto.fonte)[0], ms = HG.msDoTempo(tf);
    const cs = await candles({ fonte, simbolo, tf, n: 2 }, 'ordem'), u = cs[cs.length - 1];
    if (!u) throw new Error('Sem cotação de ' + simbolo + ' agora.');
    return { preco: u.c, t: Math.min(Date.now(), u.t + ms), velha: Date.now() - u.t > ms + Math.max(9 * 60e3, ms * 0.05) };
  }

  /* ---------- mesa simulada: o preço e a hora são SEMPRE os da base ---------- */
  let refazendo = false, vindoDaMensagem = false, semAtivo = 0;
  const abertas = new Set(), fechadas = [], contas = new Map(); /* fechadas: na ordem em que encerraram */
  const agenteDaMesa = k => { if (k === 'voce') return { k, nome: 'Você' }; const a = agentes.todos().find(x => x.id === k); return a ? { k, nome: a.manifesto.nome, cor: a.manifesto.cor } : null; };
  /* a mensagem "abrir" leva a especificação, a fonte e o dono: a posição existe mesmo sem aprovação, sem a fonte ou sem o agente */
  const mesa = HG.criarMesa({ ativo: (s, m) => m.espec && HG.definirAtivo(m.espec), agente: (k, m) => agenteDaMesa(k) || { ...m.dono, k } });
  const precoDe = p => (p.ultimo != null ? p.ultimo : p.entrada.preco);
  function contaDe(p) {
    const k = p.agente.k + '|' + p.ativo.moeda; let c = contas.get(k);
    if (!c) contas.set(k, c = { k, agente: p.agente, moeda: p.ativo.moeda, desde: Infinity, selo: null, conta: criarConta({ marcada: banco.ajuste('marcada:' + k) }) });
    return c;
  }
  /* o autor é um texto que cada um escreve no próprio hidra.json: comparar serve de aviso a quem lê o ranking, não prova nada */
  const autorIgual = (a, b) => { const n = x => String(x.manifesto.autor).normalize('NFKC').toLowerCase().replace(/\s+/g, ''); return n(a) === n(b); };
  function mesmoAutor(idAgente, idFonte) { const a = agentes.todos().find(x => x.id === idAgente), f = agentes.todos().find(x => x.id === idFonte); return !!a && !!f && a !== f && !f.oficial && autorIgual(a, f); }
  function entrou(p, m) {
    abertas.add(p); const c = contaDe(p); c.conta.abrir(p); c.desde = Math.min(c.desde, p.entrada.t);
    if (m.fonteDe === p.agente.k) c.selo = 'preço do próprio agente'; else if (!c.selo && (m.mesmoAutor || mesmoAutor(p.agente.k, m.fonteDe))) c.selo = 'preço de agente do mesmo autor';
  }
  /**
   * Marca as contas a mercado, com o último preço de cada posição. piores: posição → o pior preço que ela teve desde a
   * volta anterior; entra só na queda, com as outras posições no preço de agora (um mínimo não é ao mesmo tempo dos outros).
   */
  function marcarContas(piores = new Map()) {
    const soma = new Map(); for (const p of abertas) { const c = contaDe(p); soma.set(c, (soma.get(c) || 0) + liquido(p, precoDe(p))); }
    for (const c of contas.values()) c.conta.marcar(soma.get(c) || 0);
    for (const [p, preco] of piores) if (abertas.has(p)) { const c = contaDe(p); c.conta.marcar(soma.get(c) - liquido(p, precoDe(p)) + Math.min(liquido(p, preco), liquido(p, precoDe(p)))); }
  }
  function guardarContas() { for (const c of contas.values()) if (c.conta.mercado.mudou) { const { topo, quedas } = c.conta.mercado; banco.ajuste('marcada:' + c.k, { topo, quedas }); c.conta.mercado.mudou = false; } }
  const valorFinal = p => HG.formatarValor(HG.dinheiro(liquido(p, p.saida.preco)), p.ativo.moeda) + ' já com ' + HG.formatarValor(HG.dinheiro(custoDe(p, p.saida.preco)), p.ativo.moeda, { semSinal: true }) + ' de custo, simulado';
  mesa.aoMudar((p, tipo) => {
    if (tipo !== 'saida') return;
    abertas.delete(p); fechadas.push(p); contaDe(p).conta.fechar(p);
    if (refazendo) return;
    if (!conferindo) { marcarContas(); guardarContas(); } /* durante a conferência, marca no fim, com todos os preços novos */
    if (vindoDaMensagem) return;
    const m = { v: 1, tipo: 'encerrar', id: p.id, preco: p.saida.preco, t: p.saida.t, motivo: p.saida.motivo }; /* stop tocado */
    banco.guardarMesa(p.agente.k, m); emitir({ canal: 'mesa', msg: m });
    registrar(p.agente.k, { tipo: 'Registro', ativo: p.ativo.simbolo, importancia: 2, texto: (p.saida.motivo.startsWith('stop_gain') ? 'Stop gain' : 'Stop loss') + ' atingido em ' + HG.formatarPreco(p.saida.preco, p.ativo) + ' (' + valorFinal(p) + ')' });
    avisarDono(p, { tipo: 'encerrar', origem: 'base' }); emitir({ canal: 'ranking', ranking: ranking() });
  });
  /* o agente dono fica sabendo do que ele não fez: stop tocado, ou mudança e encerramento feitos pelo usuário */
  const avisarDono = (p, o) => { if (p.agente.k !== 'voce') agentes.avisar(p.agente.k, 'posicao', { ...o, posicao: resumo(p) }); };
  async function operar(dono, bruto) {
    const m = { v: 1, tipo: bruto && bruto.tipo }, num = v => (v == null || v === '' ? undefined : Number(v));
    if (m.tipo === 'abrir') {
      const e = acharAtivo(bruto.simbolo, bruto.fonte, dono), simbolo = e.ativo.simbolo;
      const conferirLimites = () => {
        const minhas = [...abertas].filter(p => p.agente.k === dono);
        if (minhas.length >= MAX_ABERTAS) throw new Error('Limite de ' + MAX_ABERTAS + ' posições abertas atingido.');
        if (minhas.some(p => p.fonte === e.fonte && p.ativo.simbolo === simbolo)) throw new Error('Já existe uma posição aberta em ' + simbolo + '.');
      };
      conferirLimites();
      const { preco, velha } = await precoAgora(e.fonte, simbolo);
      if (velha) throw new Error('O mercado de ' + simbolo + ' parece fechado: a última cotação é antiga.');
      conferirLimites(); /* de novo: outro pedido pode ter entrado enquanto o preço vinha */
      const d = agenteDaMesa(dono);
      Object.assign(m, { id: dono + ':' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), agente: dono, simbolo, lado: bruto.lado, qtd: num(bruto.qtd), preco, t: Date.now(), stopLoss: num(bruto.stopLoss), stopGain: num(bruto.stopGain), simulada: true,
        fonte: e.fonte, fonteDe: e.a.id, espec: { ...e.ativo }, dono: { nome: d.nome, cor: d.cor }, ...(mesmoAutor(dono, e.a.id) ? { mesmoAutor: true } : {}) });
    } else if (['stop_loss', 'stop_gain', 'encerrar'].includes(m.tipo)) {
      const p = mesa.posicao(bruto.id); if (!p) throw new Error('Posição não encontrada.');
      if (dono !== 'voce' && p.agente.k !== dono) throw new Error('Um agente só mexe nas próprias posições.');
      m.id = p.id; if (dono === 'voce') m.origem = 'usuario';
      /* conferência atrasada: antes de mudar, vale o que já aconteceu com o stop de agora */
      if (p.estado === 'aberta' && Date.now() - vistoDe(p) > 2 * 60e3) await conferirMesa();
      let q, aviso = '';
      try { q = await precoAgora(p.fonte, p.ativo.simbolo); if (q.velha) aviso = ' · mercado parado: preço de ' + quando(q.t); }
      catch (e) {
        if (m.tipo !== 'encerrar' || dono !== 'voce') throw e;
        q = { preco: precoDe(p), t: p.ultimoEm || p.entrada.t, velha: true }; aviso = ' · sem cotação agora: usado o último preço conhecido, de ' + quando(q.t);
      }
      if (p.estado === 'aberta') { p.ultimo = q.preco; p.ultimoEm = q.t; }
      m.t = Date.now();
      if (m.tipo === 'encerrar') Object.assign(m, { preco: q.preco, motivo: (dono === 'voce' ? 'manual (você)' : curto(bruto.motivo, 80) || 'decisão do agente') + aviso, ...(q.velha ? { precoDe: q.t } : {}) });
      else m.preco = bruto.preco == null ? null : num(bruto.preco);
    } else throw new Error('Tipo de mensagem desconhecido.');
    vindoDaMensagem = true; let p; try { p = mesa.processar(m); } finally { vindoDaMensagem = false; }
    if (m.tipo === 'abrir') { entrou(p, m); p.ultimo = m.preco; p.ultimoEm = m.t; }
    banco.guardarMesa(dono, m); emitir({ canal: 'mesa', msg: m });
    if (m.tipo === 'encerrar') emitir({ canal: 'ranking', ranking: ranking() });
    if (dono === 'voce' && m.tipo !== 'abrir') avisarDono(p, { tipo: m.tipo, origem: 'usuario' });
    anotar(dono, p, m); return resumo(p);
  }
  /* toda mudança na mesa vira um registro em NEWs / REG */
  function anotar(dono, p, m) {
    const a = p.ativo, pr = v => HG.formatarPreco(v, a), nome = { stop_loss: 'Stop loss', stop_gain: 'Stop gain' };
    const texto = m.tipo === 'abrir' ? (p.lado === 'compra' ? 'Compra' : 'Venda') + ' simulada de ' + p.qtd.toLocaleString('pt-BR', { maximumFractionDigits: 8 }) + ' ' + a.unidade + ' a ' + pr(p.entrada.preco) + (p.stopLoss != null ? ' · stop loss ' + pr(p.stopLoss) : '') + (p.stopGain != null ? ' · stop gain ' + pr(p.stopGain) : '')
      : m.tipo === 'encerrar' ? 'Posição encerrada a ' + pr(p.saida.preco) + ' (' + valorFinal(p) + ') · ' + p.saida.motivo
        : nome[m.tipo] + (p.agente.k === dono ? '' : ' da posição de ' + p.agente.nome) + (m.preco == null ? ' removido' : ' em ' + pr(m.preco));
    registrar(dono, { tipo: 'Registro', ativo: a.simbolo, importancia: 2, texto });
  }
  /* resultado é o bruto (pontos x quantidade); liquido desconta o custo simulado da entrada e o da saída nesse preço */
  function resumo(p) {
    const pr = p.saida ? p.saida.preco : precoDe(p);
    return { id: p.id, agente: p.agente.k, nome: p.agente.nome, simbolo: p.ativo.simbolo, fonte: p.fonte, lado: p.lado, qtd: p.qtd, entrada: p.entrada.preco, desde: p.entrada.t, stopLoss: p.stopLoss, stopGain: p.stopGain, preco: p.ultimo, precoDe: p.ultimoEm || null, estado: p.estado,
      resultado: p.resultadoAtual().valor, custo: HG.dinheiro(custoDe(p, pr)), liquido: HG.dinheiro(liquido(p, pr)), risco: p.risco().perda, moeda: p.ativo.moeda, valor: HG.dinheiro(nocional(p.entrada.preco, p.qtd, p.ativo)), saida: p.saida ? { preco: p.saida.preco, t: p.saida.t, motivo: p.saida.motivo } : null, simulada: true };
  }
  /** Todas as abertas e as últimas "max" encerradas. k: só as deste agente. */
  function recentes(max, k) {
    const enc = []; for (let i = fechadas.length - 1; i >= 0 && enc.length < max; i--) if (!k || fechadas[i].agente.k === k) enc.push(fechadas[i]);
    return [...[...abertas].filter(p => !k || p.agente.k === k), ...enc.reverse()];
  }
  const posicoes = k => recentes(100, k).map(resumo);
  /* para a tela: as mensagens que refazem uma posição no estado de agora */
  const mensagensDe = p => [{ v: 1, tipo: 'abrir', id: p.id, agente: p.agente.k, simbolo: p.ativo.simbolo, lado: p.lado, qtd: p.qtd, preco: p.entrada.preco, t: p.entrada.t, simulada: true, fonte: p.fonte, espec: { ...p.ativo }, dono: { nome: p.agente.nome, cor: p.agente.cor } },
    ...[['stop_loss', p.stopLoss], ['stop_gain', p.stopGain]].filter(x => x[1] != null).map(([tipo, preco]) => ({ v: 1, tipo, id: p.id, preco })), ...(p.saida ? [{ v: 1, tipo: 'encerrar', id: p.id, preco: p.saida.preco, t: p.saida.t, motivo: p.saida.motivo, origem: p.saida.origem }] : [])];

  /* ---------- conferência de stops ---------- */
  const vigia = new Map(); /* por ativo: {em: última tentativa, falha: desde quando falha, erro} */
  let conferindo = null, avisos = [];
  const chaveDe = p => chaveAtivo(p.fonte, p.ativo.simbolo);
  /* último candle conferido e último preço visto. A versão 0.2.0 guardava só o horário, e só pelo símbolo */
  const cotacao = p => banco.ajuste('cotacao:' + chaveDe(p)) || { visto: Number(banco.ajuste('visto:' + p.ativo.simbolo)) || 0 };
  const vistoDe = p => Math.max(p.entrada.t, cotacao(p).visto);
  function conferirMesa() { return conferindo || (conferindo = conferirTudo().finally(() => { conferindo = null; })); }
  async function conferirTudo() {
    const porAtivo = new Map(), tinha = abertas.size, piores = new Map();
    abertas.forEach(p => porAtivo.set(chaveDe(p), [...(porAtivo.get(chaveDe(p)) || []), p]));
    for (const k of vigia.keys()) if (!porAtivo.has(k)) vigia.delete(k);
    for (const k of porAtivo.keys()) if (!vigia.has(k)) vigia.set(k, { em: 0, falha: 0, erro: '' });
    /* quem espera há mais tempo vai primeiro: se a cota da fonte acabar, os outros ficam para a próxima volta */
    await Promise.all([...porAtivo].sort((a, b) => vigia.get(a[0]).em - vigia.get(b[0]).em).map(([k, ps]) => conferirAtivo(k, ps, piores)));
    if (fechado) return;
    marcarContas(piores); guardarContas(); atualizarAvisos(porAtivo);
    if (tinha) { emitir({ canal: 'posicoes', posicoes: [...abertas].map(resumo) }); emitir({ canal: 'ranking', ranking: ranking() }); }
  }
  async function conferirAtivo(k, ps, piores) {
    const v = vigia.get(k), p0 = ps[0], simbolo = p0.ativo.simbolo;
    try {
      const dono = donoDaFonte(p0.fonte); if (!dono) throw new Error('a fonte "' + p0.fonte + '" não está instalada');
      /* retoma de onde parou: se o programa ficou fechado, pega candles suficientes para cobrir o intervalo */
      const desde = Math.max(Math.min(...ps.map(p => p.entrada.t)), cotacao(p0).visto), falta = Date.now() - desde;
      const tem = temposDe(dono.manifesto.fonte), bons = ['1m', '5m', '15m', '1h', '1D'].filter(t => tem.includes(t)), l = bons.length ? bons : tem;
      const tf = l.find(t => falta / HG.msDoTempo(t) < 900) || l[l.length - 1], ms = HG.msDoTempo(tf);
      const cs = await candles({ fonte: p0.fonte, simbolo, tf, n: Math.ceil(falta / ms) + 2 }, 'mesa');
      if (fechado) return; if (!cs.length) throw new Error('a fonte não devolveu candles');
      const u = cs[cs.length - 1], t = Math.min(Date.now(), u.t + ms);
      cs.filter(c => c.t + ms > desde).forEach(c => ps.forEach(p => {
        if (p.estado !== 'aberta') return; p.atualizar(c, ms); p.ultimoEm = t;
        /* no candle da entrada não se sabe o que veio antes dela: ali conta só o último preço */
        if (p.estado === 'aberta' && c.t >= p.entrada.t) { const x = piorPreco(p, c), y = piores.get(p); if (y == null || (x - y) * p.dir < 0) piores.set(p, x); }
      }));
      banco.ajuste('cotacao:' + k, { visto: u.t, preco: u.c, t });
      Object.assign(v, { em: Date.now(), falha: 0, erro: '' });
    } catch (e) { if (!v.falha) v.falha = Date.now(); if (!e.cota) v.em = Date.now(); v.erro = String(e.message || e); } /* tenta na próxima volta, sem perder o ponto */
  }
  /* stop que não está sendo conferido precisa aparecer: na tela e, uma vez por ocorrência, em NEWs / REG */
  function atualizarAvisos(porAtivo) {
    const antes = JSON.stringify(avisos); avisos = [];
    for (const [k, ps] of porAtivo) {
      const v = vigia.get(k), p = ps[0], dono = donoDaFonte(p.fonte), parada = !dono || (!dono.selando && !agentes.aprovado(dono.id));
      if (!v || !v.falha || !ps.some(x => x.estado === 'aberta') || (!parada && Date.now() - v.falha < 60e3)) continue;
      const desde = cotacao(p).t || p.entrada.t, texto = 'Stops de ' + p.ativo.simbolo + ' sem conferência desde ' + quando(desde) + ': ' + (!dono ? 'a fonte "' + p.fonte + '" não está instalada.' : parada ? 'o agente ' + dono.manifesto.nome + ' precisa da sua aprovação.' : filtro.limpar(v.erro));
      avisos.push({ fonte: p.fonte, simbolo: p.ativo.simbolo, desde, texto });
      if (ps.some(x => x.estado === 'aberta' && (x.stopLoss != null || x.stopGain != null))) registrar('ceo', { tipo: 'Alerta', ativo: p.ativo.simbolo, importancia: 3, texto, marca: 'stops:' + k + ':' + desde });
    }
    if (JSON.stringify(avisos) !== antes) emitir({ canal: 'avisos', avisos });
  }

  /* mensagem de antes desta versão: acrescenta o que faltava, pela especificação de qualquer agente instalado */
  function completar(m) {
    const l = ofertas(String(m.simbolo).trim()).sort((a, b) => !!b.fonte - !!a.fonte || agentes.aprovado(b.a.id) - agentes.aprovado(a.a.id)), x = l[0], d = agenteDaMesa(m.agente);
    if (!x) return false;
    Object.assign(m, { fonte: x.fonte, fonteDe: x.a.id, espec: { ...x.ativo } }); if (d) m.dono = { nome: d.nome, cor: d.cor };
    return true;
  }
  function refazerMesa() {
    const completadas = []; refazendo = true;
    try {
      for (const { id, msg, t } of banco.mesa()) {
        try {
          if (msg.tipo === 'abrir') {
            if (!msg.espec) { if (!completar(msg)) { semAtivo++; continue; } completadas.push({ id, msg }); }
            entrou(mesa.processar(msg), msg);
          } else if (msg.tipo === 'encerrar') mesa.processar(msg);
          else { /* o preço da época já foi conferido; aqui só reaplica o valor e a hora da mudança */
            const p = mesa.posicao(msg.id); if (p) { p[msg.tipo === 'stop_loss' ? 'stopLoss' : 'stopGain'] = msg.preco; p.stopDesde[msg.tipo] = msg.t || t; }
          }
        } catch (e) { if (msg.tipo === 'abrir') semAtivo++; }
      }
    } finally { refazendo = false; }
    if (completadas.length) banco.completarMesa(completadas); /* assim elas continuam valendo se o agente for removido depois */
    abertas.forEach(p => { const c = cotacao(p); if (c.t > p.entrada.t) { p.ultimo = c.preco; p.ultimoEm = c.t; } });
  }

  /* ---------- Gain Rank ---------- */
  /* uma linha por agente e moeda: moedas não se somam nem se convertem. selo: opera preço que ele mesmo, ou outro agente do mesmo autor, fornece */
  function ranking() {
    const l = [...contas.values()].map(c => {
      const ab = [...abertas].filter(p => contaDe(p) === c), dias = Math.max(1, Math.ceil((Date.now() - c.desde) / 864e5));
      return { agente: c.agente.k, nomeAgente: c.agente.nome, cor: c.agente.cor, moeda: c.moeda, nome: 'Conta simulada', fonte: 'conta simulada', periodo: dias + (dias > 1 ? ' dias' : ' dia'), abertas: ab.length, ...c.conta.metricas(ab.reduce((s, p) => s + liquido(p, precoDe(p)), 0)),
        podio: !c.selo, selo: c.selo };
    });
    banco.medicoes().forEach(m => l.push({ ...m, fonte: 'backtest', podio: false, selo: 'sinais enviados pelo agente' }));
    return l;
  }

  function registrar(agente, p) {
    const texto = curto(p.texto, 300); if (!texto) throw new Error('O registro está sem texto.');
    const link = typeof p.link === 'string' && /^https:\/\/[^\s"'<>]{4,500}$/.test(p.link) ? p.link : null;
    const t = Number(p.t) > 0 ? Math.min(Number(p.t), Date.now()) : Date.now();
    const r = banco.registrar({ agente, tipo: TIPOS_REG.includes(p.tipo) ? p.tipo : 'Registro', ativo: curto(p.ativo, 30) || null, imp: Math.max(1, Math.min(3, Math.round(Number(p.importancia) || 1))), texto, link, fonte: curto(p.fonte, 40) || null, impacto: ['alta', 'baixa', 'neutro'].includes(p.impacto) ? p.impacto : null, marca: p.marca ? curto(p.marca, 200) : null, t });
    if (r) emitir({ canal: 'registro', registro: r });
    return !!r;
  }

  /* ---------- o que um agente pode pedir à base ---------- */
  async function atender(a, metodo, p) {
    const perm = a.manifesto.permissoes || {}, exige = (ok, nome) => { if (!ok) throw new Error('Este agente não tem a permissão "' + nome + '".'); };
    const agora = Date.now(), r = (ritmo.get(a.id) || []).filter(t => agora - t < 10e3); if (r.length > 300) throw new Error('Pedidos demais à base.'); r.push(agora); ritmo.set(a.id, r);
    switch (metodo) {
      case 'buscar': return rede.pedir(a.id, a.manifesto, p);
      case 'candles': exige(perm.mercado || (a.manifesto.fonte && a.manifesto.fonte.id === p.fonte), 'mercado'); return candles(p);
      case 'pensar': { exige(perm.ia, 'ia');
        const ms = (Array.isArray(p.mensagens) ? p.mensagens : []).slice(-20).map(m => ({ role: ['system', 'assistant'].includes(m.papel) ? m.papel : 'user', content: String(m.texto || '').slice(0, 20000) }));
        return (await gateway.completar({ agente: a.id, modelo: gateway.escolher(a.id, a.manifesto.modelo), mensagens: ms, maximo: Math.min(1500, Number(p.maximo) || 600) })).texto; }
      case 'publicar': return registrar(a.id, p);
      case 'estado': a.tarefa = curto(p.texto, 80); emitir({ canal: 'tarefa', agente: a.id, texto: a.tarefa }); return true;
      case 'marcar': {
        if (!Object.hasOwn(HG.TEMPOS, String(p.tf))) throw new Error('Tempo gráfico inválido.');
        const zonas = (Array.isArray(p.zonas) ? p.zonas : []).slice(0, 12).map(z => ({ de: Math.min(+z.de, +z.ate), ate: Math.max(+z.de, +z.ate), rotulo: curto(z.rotulo, 30), tom: ['alta', 'baixa', 'neutro'].includes(z.tom) ? z.tom : 'neutro' })).filter(z => Number.isFinite(z.de) && Number.isFinite(z.ate));
        const m = { agente: a.id, fonte: curto(p.fonte, 40) || null, simbolo: curto(p.simbolo, 40), tf: p.tf, zonas }; marcas.set([a.id, m.fonte, m.simbolo, m.tf].join('|'), m); emitir({ canal: 'marcas', marca: m }); return true; }
      case 'mesa': exige(perm.mesa === 'simulada', 'mesa'); return operar(a.id, p);
      case 'posicoes': return posicoes(perm.posicoes ? null : a.id);
      case 'medir': { exige(perm.mercado, 'mercado');
        const e = acharAtivo(p.simbolo, p.fonte, a.id), cs = await candles({ fonte: e.fonte, simbolo: e.ativo.simbolo, tf: p.tf, n: p.n });
        if (cs.length < 2) throw new Error('Não há candles suficientes de ' + e.ativo.simbolo + ' para medir.');
        const nome = curto(p.nome, 40) || 'teste', d = { ...backtest({ ativo: e.ativo, candles: cs, sinais: p.sinais, qtd: Number(p.qtd) || 1 }), periodo: Math.max(1, Math.round((cs[cs.length - 1].t - cs[0].t) / 864e5)) + ' dias', simbolo: e.ativo.simbolo, fonte: e.fonte, tf: p.tf };
        banco.guardarMedicao(a.id, nome, d); emitir({ canal: 'ranking', ranking: ranking() }); return d; }
      case 'gaveta': return banco.gaveta(a.id, curto(p.nome, 60), p.valor);
      /* declarados por cada fonte e os que o usuário adicionou na tela */
      case 'ativos': { const de = x => { const vistos = new Set((x.manifesto.ativos || []).map(i => i.simbolo)); return [...(x.manifesto.ativos || []).map(i => ({ ...i, fonte: x.manifesto.fonte && x.manifesto.fonte.id })), ...adicionados(x).filter(g => !vistos.has(g.simbolo) && vistos.add(g.simbolo)).map(g => ({ ...g.espec, fonte: g.fonte }))]; };
        return de(a).concat(perm.mercado ? agentes.todos().filter(x => x.id !== a.id && agentes.aprovado(x.id)).flatMap(de) : []); }
      /* os que ele declara e os que o usuário entregou a ele */
      case 'graficos': { const l = [...(a.manifesto.graficos || []), ...graficos.filter(g => g.agente === a.id)].map(g => ({ fonte: g.fonte, simbolo: g.simbolo, tf: g.tf, qtd: g.qtd })); return l.filter((g, i) => l.findIndex(x => x.fonte === g.fonte && x.simbolo === g.simbolo && x.tf === g.tf) === i); }
      default: throw new Error('A base não conhece o pedido "' + curto(metodo, 40) + '".');
    }
  }

  /* ---------- carteiras ---------- */
  /** Preço de um ativo da carteira na moeda dela, se alguma fonte aprovada o tiver (BTC em USDT → BTCUSDT). Sem preço: null. */
  async function precoNaMoeda(ativo, moeda) {
    for (const s of [ativo + moeda, ativo]) {
      const x = ofertas(s).find(i => i.fonte && i.ativo.moeda === moeda && agentes.aprovado(i.a.id)); if (!x) continue;
      try { const cs = await candles({ fonte: x.fonte, simbolo: s, tf: temposDe(donoDaFonte(x.fonte).manifesto.fonte)[0], n: 2 }); if (cs.length) return cs[cs.length - 1].c; } catch {}
    }
    return null;
  }
  const funcoes = criarFuncoes({ agentes, banco, rede, gateway, filtro, registrar, precoDe: precoNaMoeda, emitir: e => { if (!fechado) emitir(e); }, diagnosticar });
  const MOVIMENTOS_NA_TELA = 200;
  function carteiraReal(a) {
    const d = a.conexoes.carteira, g = banco.carteira(a.id), s = funcoes.situacao(a.id, 'carteira'), { movimentos, totais } = resumirMovimentos(banco.movimentos(a.id)), saldos = g ? g.saldos : [];
    const comValor = saldos.filter(x => x.valor != null);
    return { id: a.id, agente: a.id, nomeAgente: a.manifesto.nome, cor: a.manifesto.cor || '#8fd3ff', nome: d.nome, moeda: d.moeda, simulada: false, em: g ? g.em : 0, erro: s.erro, lendo: s.indo, ativo: !!agentes.ligado(a.id), faltam: a.credenciais.filter(c => !cofre.tem(c.nome)).map(c => c.nome),
      saldos, patrimonio: g && g.temSaldos && comValor.length ? HG.dinheiro(comValor.reduce((t, x) => t + x.valor, 0)) : null, semPreco: saldos.length - comValor.length, totais, quantos: movimentos.length, movimentos: movimentos.slice(-MOVIMENTOS_NA_TELA).reverse() };
  }
  /** A conta simulada de cada agente, no mesmo formato: abrir é entrada, encerrar é saída, e o resultado já vem com os custos. */
  function carteirasSimuladas() {
    return [...contas.values()].map(c => {
      const ps = [...fechadas, ...abertas].filter(p => contaDe(p) === c), tot = { entradas: 0, saidas: 0, gain: 0, loss: 0, semResultado: 0 }, movimentos = [];
      for (const p of ps) {
        const base = { ativo: p.ativo.simbolo, qtd: p.qtd, custo: null }, ve = nocional(p.entrada.preco, p.qtd, p.ativo); tot.entradas += ve;
        movimentos.push({ ...base, id: p.id + ':e', t: p.entrada.t, tipo: 'entrada', detalhe: p.lado === 'compra' ? 'compra' : 'venda', preco: p.entrada.preco, valor: HG.dinheiro(ve), resultado: null });
        if (!p.saida) continue;
        const r = liquido(p, p.saida.preco), vs = nocional(p.saida.preco, p.qtd, p.ativo); tot.saidas += vs; if (r > 0) tot.gain += r; else tot.loss += r;
        movimentos.push({ ...base, id: p.id + ':s', t: p.saida.t, tipo: 'saida', detalhe: String(p.saida.motivo).replace('stop_', 'stop ').slice(0, 40), preco: p.saida.preco, valor: HG.dinheiro(vs), resultado: HG.dinheiro(r) });
      }
      for (const k of ['entradas', 'saidas', 'gain', 'loss']) tot[k] = HG.dinheiro(tot[k]);
      const ab = [...abertas].filter(p => contaDe(p) === c), saldos = ab.map(p => ({ ativo: p.ativo.simbolo, qtd: p.qtd * p.dir, preco: precoDe(p), valor: HG.dinheiro(nocional(precoDe(p), p.qtd, p.ativo)), resultado: HG.dinheiro(liquido(p, precoDe(p))) }));
      return { id: 'sim:' + c.k, agente: c.agente.k, nomeAgente: c.agente.nome, cor: c.agente.cor || '#8fd3ff', nome: 'Conta simulada', moeda: c.moeda, simulada: true, em: Date.now(), erro: '', lendo: false, ativo: true, faltam: [], saldos, patrimonio: null, semPreco: 0, totais: tot, quantos: movimentos.length, movimentos: movimentos.sort((x, y) => y.t - x.t).slice(0, MOVIMENTOS_NA_TELA) };
    });
  }
  const carteiras = () => [...agentes.todos().filter(a => a.conexoes.carteira && agentes.aprovado(a.id)).map(carteiraReal), ...carteirasSimuladas()];

  /** Ferramentas de conversa que a base dá a cada agente, conforme as pastas que ele tem. */
  function ferramentasDaBase(a) {
    const l = [], perm = a.manifesto.permissoes || {}, com = f => a.funcoes.includes(f), doc = { type: 'object', properties: {} };
    if (com('grafico')) l.push({ nome: 'ver_grafico', descricao: 'Preço atual, tendência, IFR, ATR, suporte e resistência de um ativo que você acompanha, calculados pelo Hydra Node sobre candles reais.',
      parametros: { type: 'object', properties: { simbolo: { type: 'string', description: 'Um destes: ' + [...new Set([...(a.manifesto.graficos || []), ...(a.manifesto.ativos || []), ...graficos.filter(g => g.agente === a.id)].map(x => x.simbolo))].slice(0, 40).join(', ') }, tf: { type: 'string', enum: Object.keys(HG.TEMPOS) } }, required: ['simbolo'] },
      fazer: async p => {
        const g = [...(a.manifesto.graficos || []), ...graficos.filter(x => x.agente === a.id)].find(x => x.simbolo === p.simbolo), e = acharAtivo(p.simbolo, g && g.fonte, a.id);
        if (!perm.mercado && !g && e.a.id !== a.id) throw new Error('Você não acompanha ' + curto(p.simbolo, 40) + '.');
        const tem = temposDe(donoDaFonte(e.fonte).manifesto.fonte), tf = p.tf || (g && g.tf) || (tem.includes('1h') ? '1h' : tem[0]);
        return { simbolo: e.ativo.simbolo, tf, fonte: donoDaFonte(e.fonte).manifesto.fonte.nome, ...A.resumo(await candles({ fonte: e.fonte, simbolo: e.ativo.simbolo, tf, n: 300 })) };
      } });
    if (com('noticias')) l.push({ nome: 'ver_noticias', descricao: 'As notícias que você já leu e registrou, com fonte, horário, ativo, impacto e link. Aceita uma palavra para filtrar.', parametros: { type: 'object', properties: { busca: { type: 'string' }, quantas: { type: 'integer', minimum: 1, maximum: 30 } } },
      fazer: p => banco.registrosDe(a.id, 300).filter(r => r.tipo === 'Notícia' && (!p.busca || semAcento(r.texto + ' ' + (r.ativo || '')).includes(semAcento(p.busca)))).slice(0, Math.min(30, Number(p.quantas) || 12)).map(r => ({ quando: new Date(r.t).toLocaleString('pt-BR'), fonte: r.fonte, titulo: r.texto, ativo: r.ativo, impacto: r.impacto, importancia: r.imp, link: r.link })) });
    if (com('carteira')) l.push({ nome: 'ver_carteira', descricao: 'Saldos, entradas, saídas, gain e loss da carteira que você acompanha.', parametros: doc,
      fazer: () => { const c = carteiraReal(a); return { nome: c.nome, moeda: c.moeda, lidaEm: c.em ? new Date(c.em).toLocaleString('pt-BR') : 'ainda não', problema: c.erro || undefined, faltamCredenciais: c.faltam.length ? c.faltam : undefined, patrimonio: c.patrimonio, totais: c.totais, saldos: c.saldos.slice(0, 40), ultimosMovimentos: c.movimentos.slice(0, 30).map(m => ({ ...m, id: undefined, t: new Date(m.t).toLocaleString('pt-BR') })) }; } });
    return l;
  }

  const diretor = criarDiretor({ procurarAtivos, adicionarGrafico, graficosDe: a => [...(a.manifesto.graficos || []), ...graficos.filter(g => g.agente === a.id)].map(g => g.simbolo + ' ' + g.tf), gateway, banco, filtro, agentes, emitir, posicoes, ranking, ferramentasDaBase, pastaUsuario, instalador, funcoes, rede, maquina: criarMaquina({ fechada: pastaDados, aberta: pastaUsuario }), diagnosticoDe: id => (diag.get(id) || { lista: [] }).lista, faltam: a => a.credenciais.filter(c => !cofre.tem(c.nome)).map(c => c.nome), mudou: () => mudouCofre() });
  let relogio = null, faxineiro = null, ponteiro = null;
  const faxina = () => { if (!fechado && banco.apagarAntigos()) setTimeout(faxina, 50).unref(); };

  const prontosLivres = () => instalador.prontos().filter(p => !agentes.todos().some(a => a.id === p.id)).map(({ arquivos, impressao, pasta, ...p }) => p);
  return {
    cofre, filtro, banco, agentes, /* para testes e para quem hospeda */
    async iniciar() {
      instalador.preparar(); agentes.varrer(); refazerMesa(); await agentes.ligarTodos(); if (fechado) return;
      pronto = true; funcoes.volta(); ponteiro = setInterval(() => funcoes.volta(), 30e3); if (ponteiro.unref) ponteiro.unref();
      const conferir = () => conferirMesa().catch(() => {}); relogio = setInterval(conferir, intervaloMesa); if (relogio.unref) relogio.unref(); conferir();
      faxina(); faxineiro = setInterval(faxina, 6 * 36e5); if (faxineiro.unref) faxineiro.unref();
    },
    estado: () => ({ temChave: gateway.temChave(), temIa: gateway.pronto(), ias: ias.estado(), modelo: banco.ajuste('modelo') || '', cofre: cofre.nomes().filter(n => n !== CHAVE), agentes: fichas(), problemas: agentes.problemas(), ceo: fichaCeo(), registros: banco.registros(100), mesa: recentes(200).flatMap(mensagensDe), posicoes: [...abertas].map(resumo), avisos, posicoesSemAtivo: semAtivo, marcas: [...marcas.values()], ranking: ranking(), graficos, pedidos: diretor.pedidos(), prontos: prontosLivres(), diagnostico: Object.fromEntries([...diag].map(([id, d]) => [id, d.lista])) }),
    conversa: c => banco.conversa(String(c), 40),
    conversar: diretor.conversar, cancelar: diretor.cancelar, opinar: diretor.opinar, responder: diretor.responder, corpoDoDiretor: () => { const { corpo, corpoPadrao } = diretor.daPasta(); return { arquivo: corpo, padrao: !!corpoPadrao }; },
    async definirChave(v) {
      v = String(v || '').trim(); if (!/^[\x21-\x7e]{16,300}$/.test(v)) throw new Error('Isso não parece uma chave da OpenRouter.');
      const antes = cofre.usar(CHAVE); cofre.guardar(CHAVE, v);
      try { return await gateway.testarChave(); } catch (e) { if (e.codigo === 'http_401') { if (antes) cofre.guardar(CHAVE, antes); else cofre.apagar(CHAVE); } throw e; }
    },
    apagarChave: () => cofre.apagar(CHAVE),
    apagarSegredo(n) { if (n === CHAVE) throw new Error('Use o campo da chave.'); const ok = cofre.apagar(String(n)); mudouCofre(); return ok; },
    guardarSegredo(n, v) { if (n === CHAVE) throw new Error('Use o campo da chave.'); cofre.guardar(String(n), String(v).trim()); mudouCofre(); for (const a of agentes.todos()) if (a.credenciais.some(c => c.nome === n)) { funcoes.volta(a.id); /* quem esperava por ela tenta agora */ if (a.credenciais.every(c => cofre.tem(c.nome))) diretor.resolver('credenciais', a.id); } return true; },
    modelos: gateway.listarModelos,
    definirModelo(m) { if (m && !MODELO.test(m)) throw new Error('Modelo inválido.'); banco.ajuste('modelo', m || ''); return true; },
    idioma: () => banco.ajuste('idioma') || 'pt',
    definirIdioma(id) { if (!Object.hasOwn(LINGUAS, id)) throw new Error('Idioma inválido.'); banco.ajuste('idioma', id); return true; },
    /** Liga uma inteligência (e testa). Se ainda não há nenhuma em uso, ela já vira o padrão. Devolve quantos modelos achou. */
    async ligarIa(id, onde) { const l = await ias.ligar(id, onde); if (!gateway.pronto() && !(banco.agente('ceo') || {}).modelo) banco.ajuste('modelo', l[0].id); return l.length; },
    desligarIa(id) { ias.desligar(id); const x = ias.ler(banco.ajuste('modelo')); if (x && x.id === id) banco.ajuste('modelo', ''); return true; },
    procurarAgentes: async () => { agentes.varrer(); await agentes.ligarTodos(); return { agentes: fichas(), problemas: agentes.problemas() }; },
    async aprovar(id, impressao) { await agentes.aprovar(id, impressao); diretor.resolver('agente', id); },
    revogar: agentes.revogar, pausar: agentes.pausar,
    configurar(id, d) { if (id !== 'ceo') agentes.pega(id); agentes.configurar(id, d || {}); },
    procurarAtivos, adicionarGrafico, mudarGrafico, removerGrafico, personagem: agentes.personagem,
    habitat: habitats.arquivo,
    /** Relê as pastas antes: uma construção que acabou de ser posta lá já aparece. */
    async habitats() { agentes.varrer(); await agentes.ligarTodos(); mudouCofre(); return habitats.listar(); },
    escolherHabitat(id, ref) { habitats.escolher(String(id), ref == null ? null : String(ref)); mudouCofre(); return true; },
    montarAgente: p => instalador.montar(p), async instalarPronto(id) { await instalador.instalarPronto(id); mudouCofre(); return id; }, instalarZip: c => instalador.instalarZip(c), async removerAgente(id) { const r = await instalador.remover(id); habitats.esquecer(id); return r; },
    carteiras, atualizarFuncoes: id => { agentes.pega(String(id)); return funcoes.volta(String(id)); },
    candles: p => candles(p), mesa: m => operar('voce', m), conferirMesa,
    encerrar() { fechado = true; clearInterval(relogio); clearInterval(faxineiro); clearInterval(ponteiro); agentes.encerrar(); banco.fechar(); },
  };
}
module.exports = { criarNucleo };
