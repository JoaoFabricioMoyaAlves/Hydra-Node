'use strict';
/*
 * Núcleo da Hidra: junta cofre, filtro, banco, gateway, agentes, mesa simulada e Diretor.
 * Não depende do Electron: quem o hospeda entrega a pasta de dados, o "protetor" do cofre e os executores.
 */
const path = require('node:path');
const HG = require('../app/sdk/hidra-grafico.js');
const { criarCofre } = require('./cofre.js');
const { criarFiltro } = require('./filtro.js');
const { criarBanco } = require('./banco.js');
const { criarGateway, CHAVE } = require('./gateway.js');
const { criarRede } = require('./rede.js');
const { criarAgentes } = require('./agentes.js');
const { criarDiretor } = require('./diretor.js');
const { backtest, metricas, nocional } = require('./medidor.js');

const MAX_ABERTAS = 5, TIPOS_REG = ['Notícia', 'Registro', 'Alerta'];
const curto = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f‪-‮⁦-⁩]+/g, ' ').trim().slice(0, n);

function criarNucleo({ pastaDados, pastasAgentes, protetor, executores, emitir = () => {}, buscar, endereco, resolver, intervaloMesa = 10e3 }) {
  const cofre = criarCofre({ arquivo: path.join(pastaDados, 'cofre.json'), protetor });
  const filtro = criarFiltro(cofre);
  const banco = criarBanco({ arquivo: path.join(pastaDados, 'hidra.db'), limpar: filtro.limpar });
  const rede = criarRede({ cofre, filtro, buscar, resolver });
  const marcas = new Map(), cacheCandles = new Map(), ritmo = new Map();
  let avisoAgentes = null, fechado = false;
  const agentes = criarAgentes({ pastas: pastasAgentes, banco, executores, aoPedir: atender, aoMudar: () => { if (!avisoAgentes) avisoAgentes = setImmediate(() => { avisoAgentes = null; if (!fechado) emitir({ canal: 'agentes', agentes: fichas(), ceo: fichaCeo() }); }); } });
  const gateway = criarGateway({ cofre, filtro, banco, limiteDe: id => agentes.limite(id), buscar, endereco });
  const fichas = () => agentes.todos().map(agentes.ficha);
  const fichaCeo = () => ({ limite: agentes.limite('ceo'), gasto: banco.gastoHoje('ceo'), modelo: (banco.agente('ceo') || {}).modelo || '' });

  /* ---------- cotações ---------- */
  function espec(simbolo) { for (const a of agentes.todos()) { if (!agentes.aprovado(a.id)) continue; const x = (a.manifesto.ativos || []).find(i => i.simbolo === simbolo); if (x) return { ativo: HG.definirAtivo(x), fonte: a.manifesto.fonte && a.manifesto.fonte.id }; } return null; }
  async function candles({ fonte, simbolo, tf, n = 300 }) {
    HG.msDoTempo(tf); n = Math.max(2, Math.min(1000, Math.round(Number(n) || 300)));
    const dono = agentes.todos().find(a => a.manifesto.fonte && a.manifesto.fonte.id === fonte);
    if (!dono) throw new Error('Nenhum agente fornece a fonte "' + fonte + '".');
    if (!agentes.aprovado(dono.id)) throw new Error('Para ver este gráfico, aprove o agente ' + dono.manifesto.nome + ' na tela de Agentes.');
    const k = [fonte, simbolo, tf, n].join('|'), c = cacheCandles.get(k);
    if (c && Date.now() - c.em < 2000) return c.p;
    const p = agentes.chamar(dono.id, 'candles', { simbolo: String(simbolo).slice(0, 40), tf, n }, 30e3).then(b => HG.normalizarCandles(Array.isArray(b) ? b.slice(-n) : [], { tf }).candles);
    cacheCandles.set(k, { em: Date.now(), p }); if (cacheCandles.size > 300) cacheCandles.delete(cacheCandles.keys().next().value);
    p.catch(() => cacheCandles.delete(k)); return p;
  }
  async function precoAgora(simbolo) {
    const e = espec(simbolo); if (!e || !e.fonte) throw new Error('Não conheço o ativo ' + simbolo + '.');
    const cs = await candles({ fonte: e.fonte, simbolo, tf: '1m', n: 2 }), u = cs[cs.length - 1];
    if (!u) throw new Error('Sem cotação de ' + simbolo + ' agora.');
    return { preco: u.c, velha: Date.now() - u.t > 10 * 60e3 };
  }

  /* ---------- mesa simulada: o preço e a hora são SEMPRE os da base ---------- */
  let refazendo = false, vindoDaMensagem = false;
  const mesa = HG.criarMesa({ ativo: s => { const e = espec(s); return e && e.ativo; }, agente: k => { if (k === 'voce') return { k, nome: 'Você' }; const a = agentes.todos().find(x => x.id === k); return a ? { k, nome: a.manifesto.nome, cor: a.manifesto.cor } : null; } });
  mesa.aoMudar((p, tipo) => {
    if (refazendo || tipo !== 'saida' || vindoDaMensagem) return;
    const m = { v: 1, tipo: 'encerrar', id: p.id, preco: p.saida.preco, t: p.saida.t, motivo: p.saida.motivo }; /* stop tocado */
    banco.guardarMesa(p.agente.k, m); emitir({ canal: 'mesa', msg: m });
    registrar(p.agente.k, { tipo: 'Registro', ativo: p.ativo.simbolo, importancia: 2, texto: (p.saida.motivo.startsWith('stop_gain') ? 'Stop gain' : 'Stop loss') + ' atingido em ' + HG.formatarPreco(p.saida.preco, p.ativo) + ' (' + HG.formatarValor(p.saida.resultado.valor, p.ativo.moeda) + ', simulado)' });
    emitir({ canal: 'ranking', ranking: ranking() });
  });
  async function operar(dono, bruto) {
    const m = { v: 1, tipo: bruto && bruto.tipo }, num = v => (v == null || v === '' ? undefined : Number(v));
    if (m.tipo === 'abrir') {
      const e = espec(bruto.simbolo); if (!e) throw new Error('Não conheço o ativo ' + curto(bruto.simbolo, 40) + '.');
      const abertas = mesa.posicoes({ agente: dono, estado: 'aberta' });
      if (abertas.length >= MAX_ABERTAS) throw new Error('Limite de ' + MAX_ABERTAS + ' posições abertas atingido.');
      if (abertas.some(p => p.ativo.simbolo === bruto.simbolo)) throw new Error('Já existe uma posição aberta em ' + bruto.simbolo + '.');
      const { preco, velha } = await precoAgora(bruto.simbolo);
      if (velha) throw new Error('O mercado de ' + bruto.simbolo + ' parece fechado: a última cotação é antiga.');
      Object.assign(m, { id: dono + ':' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), agente: dono, simbolo: bruto.simbolo, lado: bruto.lado, qtd: num(bruto.qtd), preco, t: Date.now(), stopLoss: num(bruto.stopLoss), stopGain: num(bruto.stopGain), simulada: true });
      if (mesa.posicoes({ agente: dono, estado: 'aberta' }).some(p => p.ativo.simbolo === bruto.simbolo)) throw new Error('Já existe uma posição aberta em ' + bruto.simbolo + '.');
    } else if (['stop_loss', 'stop_gain', 'encerrar'].includes(m.tipo)) {
      const p = mesa.posicao(bruto.id); if (!p) throw new Error('Posição não encontrada.');
      if (dono !== 'voce' && p.agente.k !== dono) throw new Error('Um agente só mexe nas próprias posições.');
      m.id = p.id; if (dono === 'voce') m.origem = 'usuario';
      const { preco } = await precoAgora(p.ativo.simbolo); if (p.estado === 'aberta') p.ultimo = preco;
      if (m.tipo === 'encerrar') Object.assign(m, { preco, t: Date.now(), motivo: dono === 'voce' ? 'manual (você)' : curto(bruto.motivo, 80) || 'decisão do agente' });
      else m.preco = bruto.preco == null ? null : num(bruto.preco);
    } else throw new Error('Tipo de mensagem desconhecido.');
    vindoDaMensagem = true; let p; try { p = mesa.processar(m); } finally { vindoDaMensagem = false; }
    banco.guardarMesa(dono, m); emitir({ canal: 'mesa', msg: m });
    if (m.tipo === 'encerrar') emitir({ canal: 'ranking', ranking: ranking() });
    anotar(dono, p, m); return resumo(p);
  }
  /* toda mudança na mesa vira um registro em NEWs / REG */
  function anotar(dono, p, m) {
    const a = p.ativo, pr = v => HG.formatarPreco(v, a), nome = { stop_loss: 'Stop loss', stop_gain: 'Stop gain' };
    const texto = m.tipo === 'abrir' ? (p.lado === 'compra' ? 'Compra' : 'Venda') + ' simulada de ' + p.qtd.toLocaleString('pt-BR', { maximumFractionDigits: 8 }) + ' ' + a.unidade + ' a ' + pr(p.entrada.preco) + (p.stopLoss != null ? ' · stop loss ' + pr(p.stopLoss) : '') + (p.stopGain != null ? ' · stop gain ' + pr(p.stopGain) : '')
      : m.tipo === 'encerrar' ? 'Posição encerrada a ' + pr(p.saida.preco) + ' (' + HG.formatarValor(p.saida.resultado.valor, a.moeda) + ', simulado) · ' + p.saida.motivo
        : nome[m.tipo] + (p.agente.k === dono ? '' : ' da posição de ' + p.agente.nome) + (m.preco == null ? ' removido' : ' em ' + pr(m.preco));
    registrar(dono, { tipo: 'Registro', ativo: a.simbolo, importancia: 2, texto });
  }
  const resumo = p => { const r = p.risco(); return { id: p.id, agente: p.agente.k, simbolo: p.ativo.simbolo, lado: p.lado, qtd: p.qtd, entrada: p.entrada.preco, desde: p.entrada.t, stopLoss: p.stopLoss, stopGain: p.stopGain, preco: p.ultimo, estado: p.estado, resultado: p.resultadoAtual().valor, risco: r.perda, moeda: p.ativo.moeda, valor: Math.round(nocional(p.entrada.preco, p.qtd, p.ativo) * 100) / 100, saida: p.saida ? { preco: p.saida.preco, t: p.saida.t, motivo: p.saida.motivo } : null, simulada: true }; };
  const posicoes = () => mesa.posicoes().slice(-100).map(resumo);

  let conferindo = false;
  async function conferirMesa() {
    if (conferindo) return; conferindo = true;
    try {
      const abertas = mesa.posicoes({ estado: 'aberta' }), porAtivo = new Map();
      abertas.forEach(p => porAtivo.set(p.ativo.simbolo, [...(porAtivo.get(p.ativo.simbolo) || []), p]));
      await Promise.all([...porAtivo].map(async ([s, ps]) => {
        const e = espec(s); if (!e || !e.fonte) return;
        /* retoma de onde parou: se o programa ficou fechado, pega candles suficientes para cobrir o intervalo */
        const chave = 'visto:' + s, desde = Math.max(Math.min(...ps.map(p => p.entrada.t)), Number(banco.ajuste(chave)) || 0), falta = Date.now() - desde;
        const tf = ['1m', '5m', '15m', '1h', '1D'].find(t => falta / HG.msDoTempo(t) < 900) || '1D';
        try {
          const cs = await candles({ fonte: e.fonte, simbolo: s, tf, n: Math.ceil(falta / HG.msDoTempo(tf)) + 2 });
          cs.filter(c => c.t + HG.msDoTempo(tf) > desde).forEach(c => ps.forEach(p => p.atualizar(c)));
          if (cs.length) banco.ajuste(chave, cs[cs.length - 1].t);
        } catch { /* fonte fora do ar: tenta na próxima volta, sem perder o ponto */ }
      }));
    } finally { conferindo = false; }
  }
  function refazerMesa() { refazendo = true; try { for (const { msg } of banco.mesa()) { try { if (msg.tipo !== 'abrir') { const p = mesa.posicao(msg.id); if (p && p.estado === 'aberta') p.ultimo = null; if (p && msg.tipo !== 'encerrar') { aplicarStop(p, msg); continue; } } mesa.processar(msg); } catch { /* agente removido: a posição dele não volta */ } } } finally { refazendo = false; } }
  /* ao refazer, o preço da época já foi conferido; aqui só reaplica o valor */
  function aplicarStop(p, msg) { p[msg.tipo === 'stop_loss' ? 'stopLoss' : 'stopGain'] = msg.preco; }

  /* ---------- Gain Rank ---------- */
  function ranking() {
    const grupos = new Map();
    mesa.posicoes({ estado: 'encerrada' }).forEach(p => { const k = p.agente.k + '|' + p.ativo.moeda; grupos.set(k, [...(grupos.get(k) || []), p]); });
    const l = [...grupos].map(([k, ps]) => {
      const [agente, moeda] = k.split('|'), ord = ps.sort((a, b) => a.saida.t - b.saida.t), capital = Math.max(...ps.map(p => nocional(p.entrada.preco, p.qtd, p.ativo)));
      const dias = Math.max(1, Math.ceil((Date.now() - Math.min(...ps.map(p => p.entrada.t))) / 864e5));
      return { agente, moeda, nome: 'Conta simulada', fonte: 'conta simulada', periodo: dias + (dias > 1 ? ' dias' : ' dia'), ...metricas(ord.map(p => ({ valor: p.saida.resultado.valor, t: p.saida.t })), capital) };
    });
    banco.medicoes().forEach(m => l.push({ ...m, fonte: 'backtest' }));
    return l;
  }

  function registrar(agente, p) {
    const texto = curto(p.texto, 300); if (!texto) throw new Error('O registro está sem texto.');
    const link = typeof p.link === 'string' && /^https:\/\/[^\s"'<>]{4,500}$/.test(p.link) ? p.link : null;
    const t = Number(p.t) > 0 ? Math.min(Number(p.t), Date.now()) : Date.now();
    const r = banco.registrar({ agente, tipo: TIPOS_REG.includes(p.tipo) ? p.tipo : 'Registro', ativo: curto(p.ativo, 30) || null, imp: Math.max(1, Math.min(3, Math.round(Number(p.importancia) || 1))), texto, link, marca: p.marca ? curto(p.marca, 200) : null, t });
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
        const d = banco.agente(a.id); return (await gateway.completar({ agente: a.id, modelo: d && d.modelo || a.manifesto.modelo || banco.ajuste('modelo'), mensagens: ms, maximo: Math.min(1500, Number(p.maximo) || 600) })).texto; }
      case 'publicar': return registrar(a.id, p);
      case 'estado': a.tarefa = curto(p.texto, 80); emitir({ canal: 'tarefa', agente: a.id, texto: a.tarefa }); return true;
      case 'marcar': {
        if (!(p.tf in HG.TEMPOS)) throw new Error('Tempo gráfico inválido.');
        const zonas = (Array.isArray(p.zonas) ? p.zonas : []).slice(0, 12).map(z => ({ de: Math.min(+z.de, +z.ate), ate: Math.max(+z.de, +z.ate), rotulo: curto(z.rotulo, 30), tom: ['alta', 'baixa', 'neutro'].includes(z.tom) ? z.tom : 'neutro' })).filter(z => Number.isFinite(z.de) && Number.isFinite(z.ate));
        const m = { agente: a.id, simbolo: curto(p.simbolo, 40), tf: p.tf, zonas }; marcas.set(a.id + '|' + m.simbolo + '|' + m.tf, m); emitir({ canal: 'marcas', marca: m }); return true; }
      case 'mesa': exige(perm.mesa === 'simulada', 'mesa'); return operar(a.id, p);
      case 'posicoes': return posicoes().filter(x => perm.posicoes || x.agente === a.id);
      case 'medir': { exige(perm.mercado, 'mercado');
        const e = espec(p.simbolo); if (!e) throw new Error('Não conheço o ativo.');
        const cs = await candles({ fonte: e.fonte, simbolo: p.simbolo, tf: p.tf, n: p.n });
        const nome = curto(p.nome, 40) || 'teste', d = { ...backtest({ ativo: e.ativo, candles: cs, sinais: p.sinais, qtd: Number(p.qtd) || 1 }), periodo: Math.max(1, Math.round((cs[cs.length - 1].t - cs[0].t) / 864e5)) + ' dias', simbolo: e.ativo.simbolo, tf: p.tf };
        banco.guardarMedicao(a.id, nome, d); emitir({ canal: 'ranking', ranking: ranking() }); return d; }
      case 'gaveta': return banco.gaveta(a.id, curto(p.nome, 60), p.valor);
      case 'ativos': return (a.manifesto.ativos || []).concat(perm.mercado ? agentes.todos().filter(x => x.id !== a.id && agentes.aprovado(x.id)).flatMap(x => (x.manifesto.ativos || []).map(i => ({ ...i, fonte: x.manifesto.fonte && x.manifesto.fonte.id }))) : []);
      default: throw new Error('A base não conhece o pedido "' + curto(metodo, 40) + '".');
    }
  }

  const diretor = criarDiretor({ gateway, banco, filtro, agentes, emitir, posicoes, ranking });
  let relogio = null;

  return {
    cofre, filtro, banco, agentes, /* para testes e para quem hospeda */
    async iniciar() {
      agentes.varrer(); refazerMesa(); await agentes.ligarTodos();
      const conferir = () => conferirMesa().catch(() => {}); relogio = setInterval(conferir, intervaloMesa); if (relogio.unref) relogio.unref(); conferir();
    },
    estado: () => ({ temChave: gateway.temChave(), modelo: banco.ajuste('modelo') || '', cofre: cofre.nomes().filter(n => n !== CHAVE), agentes: fichas(), problemas: agentes.problemas(), ceo: fichaCeo(), registros: banco.registros(100), mesa: banco.mesa().map(x => x.msg), marcas: [...marcas.values()], ranking: ranking() }),
    conversa: c => banco.conversa(String(c), 40),
    conversar: diretor.conversar, cancelar: diretor.cancelar, opinar: diretor.opinar,
    async definirChave(v) {
      v = String(v || '').trim(); if (!/^[\x21-\x7e]{16,300}$/.test(v)) throw new Error('Isso não parece uma chave da OpenRouter.');
      const antes = cofre.usar(CHAVE); cofre.guardar(CHAVE, v);
      try { return await gateway.testarChave(); } catch (e) { if (e.codigo === 'http_401') { if (antes) cofre.guardar(CHAVE, antes); else cofre.apagar(CHAVE); } throw e; }
    },
    apagarChave: () => cofre.apagar(CHAVE),
    apagarSegredo(n) { if (n === CHAVE) throw new Error('Use o campo da chave.'); return cofre.apagar(String(n)); },
    guardarSegredo(n, v) { if (n === CHAVE) throw new Error('Use o campo da chave.'); cofre.guardar(String(n), String(v)); return true; },
    modelos: gateway.listarModelos,
    definirModelo(m) { if (m && !/^[\w.:~\/-]{1,100}$/.test(m)) throw new Error('Modelo inválido.'); banco.ajuste('modelo', m || ''); return true; },
    procurarAgentes: async () => { agentes.varrer(); await agentes.ligarTodos(); return { agentes: fichas(), problemas: agentes.problemas() }; },
    aprovar: agentes.aprovar, revogar: agentes.revogar, pausar: agentes.pausar,
    configurar(id, d) { if (id !== 'ceo') agentes.pega(id); agentes.configurar(id, d || {}); },
    candles, mesa: m => operar('voce', m), conferirMesa,
    encerrar() { fechado = true; clearInterval(relogio); agentes.encerrar(); banco.fechar(); },
  };
}
module.exports = { criarNucleo };
