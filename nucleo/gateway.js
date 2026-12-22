/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/*
 * Gateway da LLM (a "chama"). É o ÚNICO lugar que lê a chave da OpenRouter. Os agentes pedem a chamada à base;
 * aqui a base confere o limite de gasto do dia, limpa segredos do texto, faz a chamada e anota o custo.
 * O modelo pode ser da OpenRouter ou de outra inteligência que o usuário ligou (ias.js).
 */
const { paraOpenAI, lerOpenAI, temImagem } = require('./protocolo.js');
const CHAVE = 'OPENROUTER_API_KEY';
const ENDERECO = 'https://openrouter.ai/api/v1';
const RESERVA = 0.02; /* US$ reservados por chamada em andamento, para várias ao mesmo tempo não furarem o limite */
const CHAMADAS_PLANO = 200; /* por dia, para um agente-plugin que usa a cota do plano do usuário: ali não há custo em US$ para limitar */

class ErroGateway extends Error { constructor(codigo, msg) { super(msg); this.codigo = codigo; } }

function criarGateway({ cofre, filtro, banco, ias, limiteDe, buscar = fetch, endereco = ENDERECO }) {
  const reservado = new Map(), semBusca = new Set(); /* modelos que recusaram a busca na internet */
  let modelos = null, modelosEm = 0;

  async function explicar(r) {
    let d = ''; try { const j = await r.json(); d = j && j.error && j.error.message || ''; } catch {}
    const base = { 401: 'A OpenRouter recusou a chave. Confira em Configurações.', 402: 'A conta da OpenRouter está sem crédito.', 404: 'Esse modelo não está disponível na OpenRouter.', 429: 'Muitas chamadas seguidas. Tente de novo em instantes.' }[r.status] || 'A OpenRouter respondeu com erro ' + r.status + '.';
    return new ErroGateway('http_' + r.status, base + (d ? ' (' + filtro.limpar(d).slice(0, 200) + ')' : ''));
  }

  /**
   * Uma chamada ao modelo, com resposta em pedaços.
   * @returns {Promise<{texto:string, chamadas:Array<{id,nome,args}>, usd:number}>}
   */
  async function completar(o) {
    if (ias.ler(o.modelo)) return porOutraIa(o);
    if (temImagem(o.mensagens)) await conferirVisao(o.modelo);
    if (!o.busca || semBusca.has(o.modelo)) return chamar({ ...o, busca: false });
    try { return await chamar(o); }
    catch (e) { if (!['http_400', 'http_404', 'http_422'].includes(e.codigo)) throw e; const r = await chamar({ ...o, busca: false }); semBusca.add(o.modelo); return r; }
  }
  /* a imagem vai como veio: o filtro de segredos é para texto, e trocar um pedaço do base64 estragaria a imagem */
  const limpas = mensagens => mensagens.map(m => (m.role === 'tool' ? { ...m, content: filtro.limparDados(m.content) }
    : Array.isArray(m.content) ? { ...m, content: m.content.map(p => (p.type === 'text' ? { ...p, text: filtro.limpar(p.text) } : p)) } : filtro.limparTudo(m)));
  /** Imagem só para modelo que enxerga. Sem a lista da OpenRouter, deixa a chamada seguir: ela mesma recusa se não der. */
  async function conferirVisao(modelo) {
    if (!modelo || modelo === 'openrouter/auto') return;
    let l; try { l = await daOpenRouter(); } catch { return; }
    const m = l.find(x => x.id === modelo);
    if (m && !m.imagem) throw new ErroGateway('sem_visao', 'O modelo ' + m.nome + ' não enxerga imagens. Escolha um modelo marcado com 🖼 em Configurações, ou mande só o texto.');
  }
  function reservar(agente) {
    const limite = limiteDe(agente), emUso = reservado.get(agente) || 0;
    if (banco.gastoHoje(agente) + emUso + RESERVA > limite) throw new ErroGateway('limite', 'Limite de gasto de hoje atingido (US$ ' + limite.toFixed(2).replace('.', ',') + ').');
    reservado.set(agente, emUso + RESERVA);
  }
  const soltar = agente => reservado.set(agente, Math.max(0, (reservado.get(agente) || 0) - RESERVA));
  /* no computador é de graça e o Codex usa a cota do plano; só o Claude Code cobra por chamada */
  async function porOutraIa({ agente, modelo, mensagens, ferramentas, aoTexto = () => {}, sinal, maximo = 1500, espera = 120e3 }) {
    const { id } = ias.ler(modelo), paga = id === 'claude';
    if (agente !== 'ceo' && ias.pagaPlano(id) && banco.chamadasHoje(agente) >= CHAMADAS_PLANO) throw new ErroGateway('limite', 'Este agente já usou as ' + CHAMADAS_PLANO + ' chamadas de hoje.');
    if (paga) reservar(agente);
    try {
      const r = await ias.chamar(modelo, { mensagens: limpas(mensagens), ferramentas, aoTexto, sinal, maximo, espera });
      banco.gastar(agente, r.usd, r.fichas); return r;
    } catch (e) {
      /* parou no meio sem dizer o custo: conta a reserva */
      if (paga && ['programa', 'tempo', 'rede', 'ferramenta'].includes(e.codigo)) banco.gastar(agente, e.usd || RESERVA, e.fichas || 0);
      throw new ErroGateway(e.codigo || 'ia', filtro.limpar(String(e.message)));
    } finally { if (paga) soltar(agente); }
  }
  /* busca: a OpenRouter procura na internet quando o modelo pede, e cobra por isso junto da chamada */
  async function chamar({ agente, modelo, mensagens, ferramentas, aoTexto = () => {}, sinal, maximo = 1500, espera = 120e3, busca }) {
    const chave = cofre.usar(CHAVE);
    if (!chave) throw new ErroGateway('sem_chave', 'Falta a chave da OpenRouter. Coloque em Configurações.');
    reservar(agente);
    const res = { texto: '', chamadas: [], uso: null };
    try {
      const corpo = { model: modelo || 'openrouter/auto', messages: limpas(mensagens), stream: true, max_tokens: maximo, usage: { include: true } };
      if (ferramentas && ferramentas.length) corpo.tools = paraOpenAI(ferramentas);
      if (busca) corpo.tools = [...(corpo.tools || []), { type: 'openrouter:web_search', parameters: { max_results: 5 } }];
      const tempo = AbortSignal.timeout(espera);
      let r;
      try {
        r = await buscar(endereco + '/chat/completions', { method: 'POST', redirect: 'error', signal: sinal ? AbortSignal.any([sinal, tempo]) : tempo,
          headers: { authorization: 'Bearer ' + chave, 'content-type': 'application/json' }, body: JSON.stringify(corpo) });
      } catch (e) { throw new ErroGateway('rede', sinal && sinal.aborted ? 'Cancelado.' : 'Não consegui falar com a OpenRouter. Confira a internet.'); }
      if (!r.ok) throw await explicar(r);
      await lerOpenAI(r.body, res, { aoTexto, erro: m => new ErroGateway('modelo', 'O modelo parou com erro: ' + filtro.limpar(m).slice(0, 200)) });
      return { texto: res.texto, chamadas: res.chamadas, usd: res.uso && Number(res.uso.cost) || 0 };
    } finally {
      soltar(agente); const { uso, texto, chamadas } = res;
      /* sem informação de custo (queda no meio da resposta), conta a reserva: errar para mais protege o bolso */
      if (uso) banco.gastar(agente, Number.isFinite(Number(uso.cost)) ? Number(uso.cost) : RESERVA, Number(uso.total_tokens) || 0);
      else if (texto || chamadas.length) banco.gastar(agente, RESERVA, 0);
    }
  }

  /** Tudo que dá para escolher. A lista da OpenRouter só entra com a chave, ou quando ainda não há outra inteligência ligada. */
  async function listarModelos() {
    const outros = await ias.modelos(); if (outros.length && !cofre.tem(CHAVE)) return outros;
    try { return [...outros, ...(await daOpenRouter()).map(m => ({ ...m, grupo: 'OpenRouter' }))]; } catch (e) { if (outros.length) return outros; throw e; }
  }
  async function daOpenRouter() {
    if (modelos && Date.now() - modelosEm < 36e5) return modelos;
    const r = await buscar(endereco + '/models', { signal: AbortSignal.timeout(20e3) });
    if (!r.ok) throw await explicar(r);
    const j = await r.json();
    modelos = (j.data || []).filter(m => (m.supported_parameters || []).includes('tools'))
      .map(m => ({ id: String(m.id), nome: String(m.name || m.id), entrada: Number(m.pricing && m.pricing.prompt) * 1e6, saida: Number(m.pricing && m.pricing.completion) * 1e6, imagem: ((m.architecture && m.architecture.input_modalities) || []).includes('image') }))
      .sort((a, b) => a.nome.localeCompare(b.nome));
    modelosEm = Date.now(); return modelos;
  }
  /** Confere a chave sem gastar: a OpenRouter devolve os dados da própria chave. */
  async function testarChave() {
    const chave = cofre.usar(CHAVE); if (!chave) throw new ErroGateway('sem_chave', 'Falta a chave da OpenRouter.');
    let r; try { r = await buscar(endereco + '/key', { headers: { authorization: 'Bearer ' + chave }, redirect: 'error', signal: AbortSignal.timeout(20e3) }); }
    catch { throw new ErroGateway('rede', 'Não consegui falar com a OpenRouter. Confira a internet.'); }
    if (!r.ok) throw await explicar(r);
    const d = (await r.json()).data || {};
    return { limite: d.limit == null ? null : Number(d.limit), resta: d.limit_remaining == null ? null : Number(d.limit_remaining) };
  }
  /** Qual modelo vale: o que o usuário escolheu para o agente, o que o autor sugeriu (só da OpenRouter e com chave) ou o padrão. */
  const escolher = (id, sugerido) => (banco.agente(id) || {}).modelo || (sugerido && !ias.ler(sugerido) && cofre.tem(CHAVE) ? sugerido : '') || banco.ajuste('modelo') || '';
  /** Esse agente (ou o Diretor) tem com o que pensar? */
  const pronto = (id = 'ceo', sugerido) => { const x = ias.ler(escolher(id, sugerido)); return x ? ias.ligada(x.id) : cofre.tem(CHAVE); };
  return { completar, listarModelos, testarChave, escolher, pronto, temChave: () => cofre.tem(CHAVE) };
}
module.exports = { criarGateway, ErroGateway, CHAVE };
