/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/*
 * Os dois jeitos de conversar com um modelo:
 *  - OpenAI: o formato da OpenRouter, do LM Studio e de quase todo servidor local;
 *  - texto: para quem não aceita as ferramentas do Hydra Node (Claude Code, Codex e modelos locais simples). O catálogo vai
 *    escrito nas instruções, e o modelo pede uma ferramenta num bloco <usar>{"nome":…,"args":…}</usar>.
 */
/* Uma mensagem pode ter imagens: o conteúdo vira uma lista no formato OpenAI, com partes de texto e de imagem (data URL). */
const textoDe = c => (Array.isArray(c) ? c.filter(p => p && p.type === 'text').map(p => p.text).join('\n') : c || '');
const imagensDe = c => (Array.isArray(c) ? c.filter(p => p && p.type === 'image_url' && p.image_url).map(p => String(p.image_url.url)) : []);
const temImagem = ms => ms.some(m => imagensDe(m.content).length > 0);
const comImagens = (texto, imagens) => (imagens.length ? [{ type: 'text', text: texto }, ...imagens.map(url => ({ type: 'image_url', image_url: { url } }))] : texto);
const paraOpenAI = fs => fs.map(f => ({ type: 'function', function: { name: f.nome, description: f.descricao, parameters: f.parametros || { type: 'object', properties: {} } } }));

/** Lê as linhas de uma resposta conforme chegam. */
async function porLinha(corpo, aoLer) {
  const dec = new TextDecoder(); let resto = '';
  for await (const b of corpo) { resto += dec.decode(b, { stream: true }); let i; while ((i = resto.indexOf('\n')) >= 0) { aoLer(resto.slice(0, i).trim()); resto = resto.slice(i + 1); } }
  aoLer((resto + dec.decode()).trim());
}
/** Junta uma resposta em pedaços (SSE) do formato OpenAI. Em "r" fica o que já chegou, mesmo se a conexão cair. */
async function lerOpenAI(corpo, r, { aoTexto, erro }) {
  const partes = [];
  try {
    await porLinha(corpo, l => {
      if (!l.startsWith('data:')) return; const d = l.slice(5).trim(); if (!d || d === '[DONE]') return;
      let j; try { j = JSON.parse(d); } catch { return; }
      if (j.error) throw erro(String(j.error.message || j.error));
      if (j.usage) r.uso = j.usage;
      const dl = j.choices && j.choices[0] && j.choices[0].delta; if (!dl) return;
      if (dl.content) { r.texto += dl.content; aoTexto(dl.content); }
      for (const t of dl.tool_calls || []) { const p = partes[t.index || 0] || (partes[t.index || 0] = { id: '', nome: '', args: '' }); if (t.id) p.id = t.id; if (t.function && t.function.name) p.nome += t.function.name; if (t.function && t.function.arguments) p.args += t.function.arguments; }
    });
  } finally { r.chamadas = partes.filter(p => p && p.nome); }
}

const ABRE = '<usar>', FECHA = '</usar>';
/** As instruções e a conversa em texto. A conversa vai em JSON: nada que esteja dentro de uma mensagem se passa por outra. */
function emTexto(mensagens, ferramentas) {
  const nomes = new Map(), conversa = [], imagens = [];
  for (const m of mensagens) {
    if (m.role === 'system') continue;
    for (const c of m.tool_calls || []) nomes.set(c.id, c.function.name);
    imagens.push(...imagensDe(m.content));
    if (m.role === 'tool') conversa.push({ de: 'ferramenta', nome: nomes.get(m.tool_call_id) || '', resultado: m.content });
    else conversa.push({ de: m.role === 'assistant' ? 'você' : 'usuário', texto: textoDe(m.content) + (m.tool_calls || []).map(c => '\n' + ABRE + '{"nome":' + JSON.stringify(c.function.name) + ',"args":' + c.function.arguments + '}' + FECHA).join('') });
  }
  const sistema = mensagens.filter(m => m.role === 'system').map(m => m.content).join('\n\n') + (ferramentas && ferramentas.length
    ? '\n\n# Ferramentas do Hydra Node\nEstas são as suas únicas ferramentas; não use nenhuma outra. Para usar, termine a mensagem com um bloco por ferramenta, com JSON válido, e nada depois:\n' + ABRE + '{"nome":"nome_da_ferramenta","args":{}}' + FECHA +
      '\nO resultado chega na mensagem seguinte. Nunca invente um resultado. Se não precisar de ferramenta, só responda.\n' + JSON.stringify(ferramentas.map(f => ({ nome: f.nome, descricao: f.descricao, args: f.parametros || {} })))
    : '');
  return { sistema, pedido: 'A conversa até aqui, em JSON, da mais antiga para a mais nova:\n' + JSON.stringify(conversa) + '\n\nEscreva a sua próxima mensagem. Só o texto dela, sem JSON em volta.', imagens };
}
/** Separa, enquanto o texto chega, o que é para o usuário do que é pedido de ferramenta. */
function separar(aoTexto) {
  let tudo = '', dito = 0, texto = '';
  const dizer = ate => { if (ate > dito) { const t = tudo.slice(dito, ate); texto += t; dito = ate; aoTexto(t); } };
  return {
    mandar(t) {
      tudo += t; const i = tudo.indexOf(ABRE); if (i >= 0) return dizer(i);
      let n = Math.min(ABRE.length - 1, tudo.length); while (n && !ABRE.startsWith(tudo.slice(-n))) n--; /* o fim pode ser o começo do bloco */
      dizer(tudo.length - n);
    },
    fim() {
      const i = tudo.indexOf(ABRE); dizer(i < 0 ? tudo.length : i); if (i < 0) return { texto, chamadas: [] };
      return { texto: texto.trimEnd(), chamadas: tudo.slice(i).split(ABRE).slice(1).map((b, n) => {
        const cru = b.split(FECHA)[0].trim(); let j = null; try { j = JSON.parse(cru); } catch {}
        /* com JSON quebrado o pedido segue assim mesmo: a base recusa e o modelo tenta de novo */
        return { id: 'u' + Date.now().toString(36) + n, nome: String(j ? j.nome : (cru.match(/"nome"\s*:\s*"(\w+)"/) || [])[1] || 'desconhecida'), args: j ? JSON.stringify(j.args || {}) : cru };
      }) };
    },
  };
}
module.exports = { textoDe, imagensDe, temImagem, comImagens, paraOpenAI, porLinha, lerOpenAI, emTexto, separar };
