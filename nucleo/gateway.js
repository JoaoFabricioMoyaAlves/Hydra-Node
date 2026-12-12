'use strict';
/*
 * Gateway da LLM (a "chama"). É o ÚNICO lugar que lê a chave da OpenRouter. Os agentes pedem a chamada à base;
 * aqui a base confere o limite de gasto do dia, limpa segredos do texto, faz a chamada e anota o custo.
 */
const CHAVE = 'OPENROUTER_API_KEY';
const ENDERECO = 'https://openrouter.ai/api/v1';
const RESERVA = 0.02; /* US$ reservados por chamada em andamento, para várias ao mesmo tempo não furarem o limite */

class ErroGateway extends Error { constructor(codigo, msg) { super(msg); this.codigo = codigo; } }

function criarGateway({ cofre, filtro, banco, limiteDe, buscar = fetch, endereco = ENDERECO }) {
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
    if (!o.busca || semBusca.has(o.modelo)) return chamar({ ...o, busca: false });
    try { return await chamar(o); }
    catch (e) { if (!['http_400', 'http_404', 'http_422'].includes(e.codigo)) throw e; const r = await chamar({ ...o, busca: false }); semBusca.add(o.modelo); return r; }
  }
  /* busca: a OpenRouter procura na internet quando o modelo pede, e cobra por isso junto da chamada */
  async function chamar({ agente, modelo, mensagens, ferramentas, aoTexto = () => {}, sinal, maximo = 1500, espera = 120e3, busca }) {
    const chave = cofre.usar(CHAVE);
    if (!chave) throw new ErroGateway('sem_chave', 'Falta a chave da OpenRouter. Coloque em Configurações.');
    const limite = limiteDe(agente), emUso = reservado.get(agente) || 0;
    if (banco.gastoHoje(agente) + emUso + RESERVA > limite) throw new ErroGateway('limite', 'Limite de gasto de hoje atingido (US$ ' + limite.toFixed(2).replace('.', ',') + ').');
    reservado.set(agente, emUso + RESERVA);
    let texto = '', uso = null; const partes = [];
    try {
      const corpo = { model: modelo || 'openrouter/auto', messages: mensagens.map(m => (m.role === 'tool' ? { ...m, content: filtro.limparDados(m.content) } : filtro.limparTudo(m))), stream: true, max_tokens: maximo, usage: { include: true } };
      if (ferramentas && ferramentas.length) corpo.tools = ferramentas.map(f => ({ type: 'function', function: { name: f.nome, description: f.descricao, parameters: f.parametros || { type: 'object', properties: {} } } }));
      if (busca) corpo.tools = [...(corpo.tools || []), { type: 'openrouter:web_search', parameters: { max_results: 5 } }];
      const tempo = AbortSignal.timeout(espera);
      let r;
      try {
        r = await buscar(endereco + '/chat/completions', { method: 'POST', redirect: 'error', signal: sinal ? AbortSignal.any([sinal, tempo]) : tempo,
          headers: { authorization: 'Bearer ' + chave, 'content-type': 'application/json' }, body: JSON.stringify(corpo) });
      } catch (e) { throw new ErroGateway('rede', sinal && sinal.aborted ? 'Cancelado.' : 'Não consegui falar com a OpenRouter. Confira a internet.'); }
      if (!r.ok) throw await explicar(r);
      const dec = new TextDecoder(); let resto = '';
      const linha = l => {
        if (!l.startsWith('data:')) return; const d = l.slice(5).trim(); if (!d || d === '[DONE]') return;
        let j; try { j = JSON.parse(d); } catch { return; }
        if (j.error) throw new ErroGateway('modelo', 'O modelo parou com erro: ' + filtro.limpar(String(j.error.message || '')).slice(0, 200));
        if (j.usage) uso = j.usage;
        const dl = j.choices && j.choices[0] && j.choices[0].delta; if (!dl) return;
        if (dl.content) { texto += dl.content; aoTexto(dl.content); }
        for (const t of dl.tool_calls || []) { const p = partes[t.index || 0] || (partes[t.index || 0] = { id: '', nome: '', args: '' }); if (t.id) p.id = t.id; if (t.function && t.function.name) p.nome += t.function.name; if (t.function && t.function.arguments) p.args += t.function.arguments; }
      };
      for await (const b of r.body) { resto += dec.decode(b, { stream: true }); let i; while ((i = resto.indexOf('\n')) >= 0) { linha(resto.slice(0, i).trim()); resto = resto.slice(i + 1); } }
      linha(resto.trim());
      return { texto, chamadas: partes.filter(p => p && p.nome), usd: uso && Number(uso.cost) || 0 };
    } finally {
      reservado.set(agente, Math.max(0, (reservado.get(agente) || 0) - RESERVA));
      /* sem informação de custo (queda no meio da resposta), conta a reserva: errar para mais protege o bolso */
      if (uso) banco.gastar(agente, Number.isFinite(Number(uso.cost)) ? Number(uso.cost) : RESERVA, Number(uso.total_tokens) || 0);
      else if (texto || partes.length) banco.gastar(agente, RESERVA, 0);
    }
  }

  async function listarModelos() {
    if (modelos && Date.now() - modelosEm < 36e5) return modelos;
    const r = await buscar(endereco + '/models', { signal: AbortSignal.timeout(20e3) });
    if (!r.ok) throw await explicar(r);
    const j = await r.json();
    modelos = (j.data || []).filter(m => (m.supported_parameters || []).includes('tools'))
      .map(m => ({ id: String(m.id), nome: String(m.name || m.id), entrada: Number(m.pricing && m.pricing.prompt) * 1e6, saida: Number(m.pricing && m.pricing.completion) * 1e6 }))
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
  return { completar, listarModelos, testarChave, temChave: () => cofre.tem(CHAVE) };
}
module.exports = { criarGateway, ErroGateway, CHAVE };
