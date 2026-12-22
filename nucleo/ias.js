/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/*
 * As outras inteligências, além da OpenRouter: modelos que rodam neste computador (Ollama, LM Studio e parecidos) e
 * agentes de IA já instalados e conectados pelo usuário (Claude Code e Codex). Todas ficam desligadas até o usuário ligar.
 * Quem chama é sempre o gateway, com o texto já sem segredos. O modelo escolhido é "conexão:modelo", como "ollama:qwen3:8b".
 *
 * Claude Code e Codex entram só como cérebro: rodam numa pasta vazia e sem as ferramentas deles, porque usar o computador
 * é coisa que só o Hydra Node faz, pedindo permissão. Esta parte nunca lê nem guarda o login deles.
 */
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { acharPrograma, rodarPrograma } = require('./programas.js');
const { paraOpenAI, porLinha, lerOpenAI, emTexto, separar, textoDe, imagensDe, temImagem, comImagens } = require('./protocolo.js');

const CONTEXTO = 32768; /* fichas: o Ollama, sozinho, usa 4 mil em placas comuns e corta as instruções sem avisar */
const TIPOS = {
  ollama: { nome: 'Ollama', endereco: 'http://127.0.0.1:11434', vagas: 1 },
  local: { nome: 'LM Studio', endereco: 'http://127.0.0.1:1234/v1', vagas: 1 }, /* ou outro servidor no formato OpenAI */
  claude: { nome: 'Claude Code', comando: 'claude', pacote: '@anthropic-ai/claude-code', vagas: 2 },
  codex: { nome: 'Codex', comando: 'codex', pacote: '@openai/codex', vagas: 2, plano: true },
};
const falha = (codigo, msg) => Object.assign(new Error(msg), { codigo });
const soma = (a, b) => (Number(a) || 0) + (Number(b) || 0);

/** Só este computador ou a rede de casa: um endereço da internet aqui levaria a conversa para fora sem proteção. */
function conferirEndereco(v) {
  let u; try { u = new URL(String(v || '').trim()); } catch { throw new Error('Escreva o endereço completo, como http://127.0.0.1:1234/v1.'); }
  const h = u.hostname.replace(/^\[|\]$/g, '');
  if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.search || u.hash) throw new Error('Esse endereço não serve. Use um como http://127.0.0.1:1234/v1.');
  if (!/^(localhost|::1|127(\.\d+){3}|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2}|[\w-]+\.local)$/i.test(h)) throw new Error('O endereço precisa ser deste computador ou da sua rede local.');
  return u.href.replace(/\/+$/, '');
}

/** achar e rodar existem para os testes trocarem os programas de verdade. */
function criarIas({ banco, buscar = fetch, achar = acharPrograma, rodar = rodarPrograma }) {
  const filas = new Map(), fichas = new Map(), semFerramentas = new Set(); let loginClaude = 0;
  const guardado = () => banco.ajuste('ias') || {};
  const enderecoDe = id => (guardado()[id] || {}).endereco || TIPOS[id].endereco, ligada = id => !!(guardado()[id] || {}).ligada;
  const gravar = (id, d) => banco.ajuste('ias', { ...guardado(), [id]: { ...guardado()[id], ...d } });
  const existe = id => { if (!Object.hasOwn(TIPOS, id)) throw new Error('Conexão desconhecida.'); };
  /** "ollama:qwen3:8b" → {id, modelo}; modelo da OpenRouter → null */
  const ler = m => { const x = /^(ollama|local|claude|codex):(.+)$/.exec(m || ''); return x && { id: x[1], modelo: x[2] }; };

  /* ---------- modelos neste computador ---------- */
  async function http(id, caminho, corpo, { sinal, tempo = 5e3 } = {}) {
    const t = AbortSignal.timeout(tempo); let r;
    try { r = await buscar(enderecoDe(id) + caminho, { method: corpo ? 'POST' : 'GET', redirect: 'error', signal: sinal ? AbortSignal.any([sinal, t]) : t, ...(corpo ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) } : {}) }); }
    catch { throw falha('rede', sinal && sinal.aborted ? 'Cancelado.' : 'Não consegui falar com o ' + TIPOS[id].nome + ' em ' + enderecoDe(id) + '. Confira se ele está aberto' + (id === 'local' ? ' e com o servidor ligado.' : '.')); }
    if (r.ok) return r;
    let d = ''; try { const j = await r.json(); d = String(j.error && j.error.message || j.error || ''); } catch {}
    throw falha('http_' + r.status, 'O ' + TIPOS[id].nome + ' respondeu com erro ' + r.status + (d ? ': ' + d.slice(0, 200) : '.'));
  }
  async function fichaOllama(modelo) {
    if (fichas.has(modelo)) return fichas.get(modelo);
    const j = await (await http('ollama', '/api/show', { model: modelo })).json(), info = j.model_info || {}, c = Object.keys(info).find(k => k.endsWith('.context_length'));
    const f = { conversa: !j.capabilities || j.capabilities.includes('completion'), ferramentas: !j.capabilities || j.capabilities.includes('tools'), contexto: Math.min(CONTEXTO, Number(info[c]) || CONTEXTO), visao: !j.capabilities || j.capabilities.includes('vision') };
    fichas.set(modelo, f); return f;
  }
  async function pelaApi(id, modelo, o) {
    const r = { texto: '', chamadas: [], uso: null, fichas: 0 }, erro = m => falha('modelo', 'O modelo parou com erro: ' + m.slice(0, 200)), tempo = Math.max(o.espera, 600e3); /* o modelo pode levar minutos para carregar */
    const temF = !!(o.ferramentas && o.ferramentas.length), f = id === 'ollama' ? await fichaOllama(modelo) : null;
    if (f && !f.visao && temImagem(o.mensagens)) throw falha('sem_visao', 'O modelo ' + modelo + ' não enxerga imagens. No Ollama, use um modelo com visão (como qwen2.5vl, gemma3 ou llava) ou mande só o texto.');
    const sep = temF && (semFerramentas.has(id + modelo) || (f && !f.ferramentas)) ? separar(o.aoTexto) : null;
    const aoTexto = sep ? sep.mandar : o.aoTexto, tools = temF && !sep ? { tools: paraOpenAI(o.ferramentas) } : {};
    let msgs = o.mensagens; if (sep) { const t = emTexto(msgs, o.ferramentas); msgs = [{ role: 'system', content: t.sistema }, { role: 'user', content: comImagens(t.pedido, t.imagens) }]; }
    if (id === 'local') {
      await lerOpenAI((await http(id, '/chat/completions', { model: modelo, messages: msgs, stream: true, stream_options: { include_usage: true }, max_tokens: o.maximo, ...tools }, { sinal: o.sinal, tempo })).body, r, { aoTexto, erro });
      r.fichas = r.uso ? Number(r.uso.total_tokens) || 0 : 0;
    } else {
      /* API própria do Ollama: só por ela dá para pedir o contexto */
      const nomes = new Map(), conv = msgs.map(m => {
        for (const c of m.tool_calls || []) nomes.set(c.id, c.function.name);
        if (m.role === 'tool') return { role: 'tool', tool_name: nomes.get(m.tool_call_id), content: m.content };
        const imgs = imagensDe(m.content); /* o Ollama quer as imagens à parte, em base64 puro */
        return { role: m.role, content: textoDe(m.content), ...(imgs.length ? { images: imgs.map(u => u.slice(u.indexOf(',') + 1)) } : {}), ...(m.tool_calls ? { tool_calls: m.tool_calls.map(c => { let a = {}; try { a = JSON.parse(c.function.arguments); } catch {} return { function: { name: c.function.name, arguments: a } }; }) } : {}) };
      });
      const resp = await http(id, '/api/chat', { model: modelo, messages: conv, stream: true, options: { num_ctx: f.contexto, num_predict: o.maximo }, ...tools }, { sinal: o.sinal, tempo });
      await porLinha(resp.body, l => {
        let j; try { j = JSON.parse(l); } catch { return; } if (j.error) throw erro(String(j.error)); const m = j.message || {};
        if (m.content) { r.texto += m.content; aoTexto(m.content); }
        for (const c of m.tool_calls || []) r.chamadas.push({ id: 'o' + Date.now().toString(36) + r.chamadas.length, nome: c.function.name, args: JSON.stringify(c.function.arguments || {}) });
        if (j.done) r.fichas = soma(j.prompt_eval_count, j.eval_count);
      });
    }
    return { ...(sep ? sep.fim() : { texto: r.texto, chamadas: r.chamadas }), usd: 0, fichas: r.fichas };
  }

  /* ---------- agentes instalados neste computador ---------- */
  function programa(id) { const p = achar(TIPOS[id]); if (!p) throw falha('falta', 'Não encontrei o ' + TIPOS[id].nome + ' neste computador.'); return p; }
  /** Claude Code só com chave de API ou nuvem: a Anthropic não permite que outro programa use a assinatura (Pro, Max…). */
  async function conferirClaude(prog) {
    if (Date.now() - loginClaude < 60e3) return;
    let saida = ''; await rodar(prog, ['auth', 'status'], { aoLer: l => { saida += l; } });
    let j = {}; try { j = JSON.parse(saida); } catch {}
    if (['api_key', 'api_key_helper', 'third_party'].includes(j.authMethod)) { loginClaude = Date.now(); return; }
    if (j.loggedIn || ['claude.ai', 'oauth_token'].includes(j.authMethod)) throw falha('assinatura', 'O Claude Code está conectado com a assinatura, e a Anthropic não permite usar a assinatura dentro de outro programa. Entre nele com uma chave de API do Claude Console, ou use os modelos Claude pela OpenRouter.');
    throw falha('login', 'O Claude Code está instalado, mas sem login. Abra um terminal, rode "claude" e entre com uma conta do Claude Console.');
  }
  async function conferirCodex(prog) { if ((await rodar(prog, ['login', 'status'])).codigo !== 0) throw falha('login', 'O Codex está instalado, mas sem login. Abra um terminal e rode "codex login".'); }

  async function peloPrograma(id, modelo, o) {
    const prog = programa(id), nome = TIPOS[id].nome; if (id === 'claude') await conferirClaude(prog);
    const t = emTexto(o.mensagens, o.ferramentas), sep = separar(o.aoTexto), pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'hidra-ia-')), arq = path.join(pasta, 'instrucoes.md');
    const r = { usd: 0, fichas: 0, erro: '', veio: false }, dizer = x => { r.veio = true; sep.mandar(String(x)); };
    const proibido = oque => { throw falha('ferramenta', 'O ' + nome + ' tentou usar uma ferramenta própria (' + oque + ') e foi parado. Aqui só valem as ferramentas do Hydra Node.'); };
    const escolha = opcao => (modelo === 'padrao' ? [] : [opcao, modelo]);
    const jeito = {
      claude: {
        args: ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--system-prompt-file', arq, '--tools', '', '--disallowedTools', 'mcp__*', '--strict-mcp-config', '--safe-mode', '--no-session-persistence', '--max-turns', '1', ...escolha('--model')],
        ler(j) {
          const e = j.event || {}, u = j.usage || {};
          if (j.type === 'stream_event') { if (e.content_block && e.content_block.type === 'tool_use') proibido(e.content_block.name); if (e.delta && e.delta.type === 'text_delta') dizer(e.delta.text); return; }
          if (j.type !== 'result') return;
          r.usd = Number(j.total_cost_usd) || 0; r.fichas = soma(u.input_tokens, u.output_tokens);
          if (j.is_error || j.subtype !== 'success') r.erro = String(j.result || (j.errors || []).join(' ') || j.subtype); else if (!r.veio && j.result) dizer(j.result);
        },
      },
      codex: {
        args: ['exec', '--json', '--ephemeral', '--skip-git-repo-check', '--ignore-user-config', '--ignore-rules', '--sandbox', 'read-only', '-c', 'features.shell_tool=false', '-c', 'features.apps=false', '-c', 'features.multi_agent=false', '-c', 'web_search="disabled"', '-c', "model_instructions_file='" + arq + "'", ...escolha('-m'), '-'],
        ler(j) {
          const i = j.item || {}; if (['command_execution', 'file_change', 'mcp_tool_call', 'web_search'].includes(i.type)) proibido(i.type);
          if (j.type === 'item.completed' && i.type === 'agent_message') dizer(i.text || '');
          else if (j.type === 'turn.completed' && j.usage) r.fichas = soma(j.usage.input_tokens, j.usage.output_tokens);
          else if (j.type === 'turn.failed' || j.type === 'error') r.erro = String(j.error && j.error.message || j.message || 'erro');
        },
      },
    }[id];
    try {
      fs.writeFileSync(arq, t.sistema);
      const fim = await rodar(prog, jeito.args, { entrada: t.pedido, sinal: o.sinal, tempo: o.espera, cwd: pasta, aoLer: l => { let j; try { j = JSON.parse(l); } catch { return; } jeito.ler(j); } });
      if (fim.codigo !== 0 || (r.erro && !r.veio)) throw Object.assign(falha('programa', 'O ' + nome + ' parou com erro: ' + (r.erro || fim.erros.trim().split('\n').pop() || 'código ' + fim.codigo).slice(0, 250)), { usd: r.usd, fichas: r.fichas });
      return { ...sep.fim(), usd: r.usd, fichas: r.fichas };
    } finally { try { fs.rmSync(pasta, { recursive: true, force: true, maxRetries: 3 }); } catch {} }
  }

  /* ---------- o que o resto do núcleo usa ---------- */
  /** Os modelos de uma conexão. Também é o teste dela: se algo falta, o erro diz o quê. */
  async function modelosDe(id) {
    if (id === 'ollama') {
      fichas.clear(); const r = [];
      for (const m of (await (await http(id, '/api/tags')).json()).models || []) { const f = await fichaOllama(m.name); if (f.conversa) r.push({ id: 'ollama:' + m.name, nome: m.name + (m.remote_host || /[:-]cloud$/.test(m.name) ? ' (na nuvem do Ollama)' : '') }); }
      if (!r.length) throw falha('vazio', 'O Ollama está aberto, mas sem nenhum modelo de conversa. Baixe um nele, por exemplo com: ollama pull qwen3:8b');
      return r;
    }
    if (id === 'local') {
      const l = ((await (await http(id, '/models')).json()).data || []).map(m => String(m.id)).filter(n => !/embed/i.test(n));
      if (!l.length) throw falha('vazio', 'O servidor está aberto, mas sem nenhum modelo.'); return l.map(n => ({ id: 'local:' + n, nome: n }));
    }
    const p = programa(id);
    if (id === 'codex') { await conferirCodex(p); return [{ id: 'codex:padrao', nome: 'O modelo padrão do Codex' }]; }
    loginClaude = 0; await conferirClaude(p);
    return [['padrao', 'O modelo padrão do Claude Code'], ['sonnet', 'Claude Sonnet'], ['opus', 'Claude Opus'], ['haiku', 'Claude Haiku']].map(([m, n]) => ({ id: 'claude:' + m, nome: n }));
  }
  /* poucas chamadas por vez: um modelo local divide a mesma placa de vídeo, e cada programa é um processo inteiro */
  async function naVez(id, sinal, fn) {
    const f = filas.get(id) || { usando: 0, espera: [] }; filas.set(id, f);
    if (f.usando < TIPOS[id].vagas) f.usando++;
    else await new Promise((res, rej) => {
      const entra = () => { if (sinal) sinal.removeEventListener('abort', sai); res(); }, sai = () => { f.espera.splice(f.espera.indexOf(entra), 1); rej(falha('rede', 'Cancelado.')); };
      f.espera.push(entra); if (sinal) sinal.addEventListener('abort', sai, { once: true });
    });
    try { return await fn(); } finally { const x = f.espera.shift(); if (x) x(); else f.usando--; }
  }
  /** @returns {Promise<{texto, chamadas, usd, fichas}>} */
  async function chamar(m, o) {
    const { id, modelo } = ler(m); if (!ligada(id)) throw falha('desligada', 'O ' + TIPOS[id].nome + ' está desligado. Ligue em Configurações ou escolha outro modelo.');
    if (TIPOS[id].comando && temImagem(o.mensagens)) throw falha('sem_visao', 'O ' + TIPOS[id].nome + ' ligado aqui não recebe imagens. Para mandar imagens, escolha outro modelo, ou mande só o texto.');
    return naVez(id, o.sinal, async () => {
      if (TIPOS[id].comando) return peloPrograma(id, modelo, o);
      try { return await pelaApi(id, modelo, o); }
      catch (e) { if (e.codigo !== 'http_400' || !/tool/i.test(e.message) || semFerramentas.has(id + modelo)) throw e; semFerramentas.add(id + modelo); return pelaApi(id, modelo, o); }
    });
  }
  return {
    ler, chamar, ligada, pagaPlano: id => !!TIPOS[id].plano,
    /** O que a tela mostra. Não abre nada: só diz o que está ligado e o que existe no computador. */
    estado: () => Object.entries(TIPOS).map(([id, t]) => ({ id, nome: t.nome, ligada: ligada(id), ...(t.comando ? { instalado: !!achar(t) } : { endereco: enderecoDe(id) }) })),
    async ligar(id, endereco) {
      existe(id); const antes = guardado()[id]; if (TIPOS[id].endereco) gravar(id, { endereco: conferirEndereco(endereco || enderecoDe(id)) });
      try { const l = await modelosDe(id); gravar(id, { ligada: true }); return l; } catch (e) { banco.ajuste('ias', { ...guardado(), [id]: antes }); throw e; }
    },
    desligar(id) { existe(id); gravar(id, { ligada: false }); },
    /** Os modelos de tudo que está ligado; uma conexão fora do ar só não aparece. */
    async modelos() { return (await Promise.all(Object.keys(TIPOS).filter(ligada).map(id => modelosDe(id).then(l => l.map(m => ({ ...m, grupo: TIPOS[id].nome })), () => [])))).flat(); },
  };
}
module.exports = { criarIas, conferirEndereco };
