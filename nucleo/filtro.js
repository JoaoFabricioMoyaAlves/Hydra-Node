'use strict';
/*
 * Filtro de segredos. Roda no computador do usuário ANTES de qualquer texto ir para o modelo, para os
 * registros ou para o disco. Faz duas coisas:
 *   extrair(texto)  acha segredos novos (senhas, chaves) e troca cada um por {{NOME}};
 *   limpar(texto)   troca qualquer valor que já está no cofre pelo nome da variável.
 * Nenhum filtro acha tudo: ele cobre os formatos comuns e frases como "minha senha é ...".
 */

/* formatos que são segredo sozinhos, sem precisar de contexto */
const FORMATOS = [
  ['CHAVE_PRIVADA', /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]+?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g],
  ['CHAVE', /\bsk-[A-Za-z0-9_-]{16,}/g],
  ['CHAVE', /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})/g],
  ['CHAVE', /\bAKIA[0-9A-Z]{16}\b/g],
  ['CHAVE', /\bAIza[0-9A-Za-z_-]{30,}/g],
  ['CHAVE', /\bxox[abprs]-[A-Za-z0-9-]{10,}/g],
  ['TOKEN', /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g],
];
/* palavra-chave + valor. Com "é", ":" ou "=" qualquer valor conta; sem isso, só se tiver número ou símbolo */
const PALAVRA = '(?:senha|password|passwd|pwd|passphrase|token|pin|segredo|secret|api[ _-]?key|api[ _-]?secret|chave(?: (?:da api|secreta|privada|de api))?|(?:frase|seed)(?: (?:semente|de recuperação|de recuperacao|phrase))?)';
const COM_LIGACAO = new RegExp('(^|[^\\p{L}\\p{N}_])(' + PALAVRA + ')((?:\\s+(?:do|da|de|no|na|pra|para|o|a)\\s+[\\p{L}\\p{N}]+){0,2}\\s*(?:[:=]|\\s(?:é|eh|is)\\s)\\s*)("[^"\\n]{3,}"|\'[^\'\\n]{3,}\'|[^\\s{"\']{3,})', 'giu');
const SEM_LIGACAO = new RegExp('(^|[^\\p{L}\\p{N}_])(' + PALAVRA + ')(\\s+)((?=[^\\s{]*[\\d!@#$%&*])[^\\s{]{4,})', 'giu');
const SEMENTE = /((?:seed|semente|recupera[cç][aã]o)[^:\n]{0,20}:\s*)((?:[a-z]{3,8}[ ]+){11,23}[a-z]{3,8})/gi;
const CARTAO = /\b(?:\d[ -]?){13,19}\b/g;

function luhn(txt) {
  const d = txt.replace(/\D/g, '');
  if (d.length < 13 || d.length > 19 || !/^[2-6]/.test(d) || /^(\d)\1+$/.test(d)) return false; /* bandeiras começam de 2 a 6; horários em ms começam com 1 */
  let s = 0;
  for (let i = 0; i < d.length; i++) { let n = +d[d.length - 1 - i]; if (i % 2) { n *= 2; if (n > 9) n -= 9; } s += n; }
  return s % 10 === 0;
}
const prefixo = palavra => {
  const p = palavra.toLowerCase();
  return /token/.test(p) ? 'TOKEN' : /pin/.test(p) ? 'PIN' : /chave|key|secret|segredo/.test(p) ? 'CHAVE' : /frase|seed/.test(p) ? 'FRASE' : 'SENHA';
};

/**
 * @param {{guardar:(nome:string,valor:string)=>void, nomes:()=>string[], valores:()=>Array<[string,string]>}} cofre
 */
function criarFiltro(cofre) {
  function limpar(texto) {
    let t = String(texto == null ? '' : texto);
    /* os valores mais longos primeiro: um segredo pode conter outro */
    for (const [nome, valor] of cofre.valores().sort((a, b) => b[1].length - a[1].length)) {
      if (valor.length < 4) continue;
      for (const forma of new Set([valor, JSON.stringify(valor).slice(1, -1), encodeURIComponent(valor)])) t = t.split(forma).join('{{' + nome + '}}');
    }
    return t;
  }
  function nomeLivre(base) {
    const usados = new Set(cofre.nomes());
    for (let i = 1; ; i++) if (!usados.has(base + '_' + i)) return base + '_' + i;
  }
  function extrair(texto) {
    const nomes = [];
    const guardar = (base, valor) => { const n = nomeLivre(base); cofre.guardar(n, valor); nomes.push(n); return '{{' + n + '}}'; };
    let t = limpar(texto);
    for (const [base, re] of FORMATOS) t = t.replace(re, v => guardar(base, v));
    t = t.replace(SEMENTE, (m, antes, v) => antes + guardar('FRASE', v));
    t = t.replace(CARTAO, v => (luhn(v) ? guardar('CARTAO', v.trim()) + (/\s$/.test(v) ? ' ' : '') : v));
    const troca = (m, ini, palavra, meio, v) => {
      const aspas = /^["']/.test(v); let valor = aspas ? v.slice(1, -1) : v, fim = '';
      if (!aspas) { const p = valor.match(/[.,;)]+$/); if (p && valor.length - p[0].length >= 3) { fim = p[0]; valor = valor.slice(0, -fim.length); } }
      return ini + palavra + meio + guardar(prefixo(palavra), valor) + fim;
    };
    t = t.replace(COM_LIGACAO, troca).replace(SEM_LIGACAO, troca);
    return { texto: t, nomes };
  }
  /** Aplica limpar() em todo texto dentro de um objeto JSON. */
  function limparTudo(v) {
    if (typeof v === 'string') return limpar(v);
    if (Array.isArray(v)) return v.map(limparTudo);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, limparTudo(x)]));
    return v;
  }
  return { extrair, limpar, limparTudo };
}
module.exports = { criarFiltro };
