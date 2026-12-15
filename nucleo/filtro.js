/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/*
 * Filtro de segredos. Roda no computador do usuário ANTES de qualquer texto ir para o modelo, para os
 * registros ou para o disco. Faz duas coisas:
 *   extrair(texto)  acha segredos novos (senhas, chaves) e troca cada um por {{NOME}};
 *   limpar(texto)   troca qualquer valor que já está no cofre pelo nome da variável.
 * limpar() é para texto escrito por pessoas ou pela LLM. limparDados() é para o que vem de sites e agentes: igual,
 * menos nos números curtos (um PIN), que ali apareceriam por acaso dentro de cotações e estragariam a resposta.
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

/* depois de "senha é" ou "token é" costuma vir frase comum, não segredo. Com aspas, qualquer valor é segredo */
const FUNCAO = new Set('muito muita muitos muitas bem mais menos tão tao que qual quem como onde quando para pra por com sem não nao uma uns umas essa esse esta este isso isto aquela aquele está esta estão foi era ser ter sua seu minha meu nossa nosso dela dele algo nada tudo apenas ainda sempre nunca the not very'.split(' '));
const ADJETIVO = new Set('fraca fraco forte fortes curta curto longa longo fácil facil difícil dificil segura seguro insegura boa bom ruim nova novo antiga antigo mesma mesmo igual diferente simples grande pequena pequeno errada errado certa certo inválida invalida inválido invalido obrigatória obrigatoria obrigatório obrigatorio necessária necessaria secreta secreto importante válida valida'.split(' '));
const SENHA = /^(?:senha|password|passwd|pwd|passphrase|pin)$/i, DONO = /(?:^|[^\p{L}])(?:minha|meu|nossa|nosso|my)\s+$/iu;
/** Vale a pena guardar? Em dúvida, sim: só fica de fora o que é claramente palavra comum ou código de ativo. */
function pareceSegredo(palavra, ligacao, valor, antes) {
  const igual = /[:=]/.test(ligacao), verbo = !igual && /\S/.test(ligacao), cara = valor.length >= 8 && /\d/.test(valor) && /\p{L}/u.test(valor);
  if (FUNCAO.has(valor) || (verbo && ADJETIVO.has(valor))) return false;
  if (SENHA.test(palavra) || DONO.test(antes)) return true;
  /* "o token é SOLUSDT", "a chave é paciência": token, chave e segredo são palavras do dia a dia */
  if (igual) return !/^[A-Z]{2,12}$/.test(valor);
  return cara || valor.length >= 16;
}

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

const literal = s => s.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');
/* começo isolado: nem letra nem dígito antes, ou um escape (\n, \u0020, %20), que não faz parte da palavra */
const INICIO = '(?:(?<![\\p{L}\\p{N}])|(?<=\\\\[nrtbf])|(?<=\\\\u[0-9a-fA-F]{4})|(?<=%[0-9a-fA-F]{2}))', FIM = '(?![\\p{L}\\p{N}])';
/** Acha o valor num texto. Senha longa e misturada não aparece por acaso: vale em qualquer ponto. O resto só isolado. */
function procura(forma, valor) {
  if (valor.length >= 16 && /\D/.test(valor) || valor.length >= 8 && /\p{L}/u.test(valor) && /[^\p{L}]/u.test(valor)) return new RegExp(literal(forma), 'gu');
  const numero = /^[\d.,]+$/.test(valor);
  return new RegExp((/^[\p{L}\p{N}]/u.test(forma) ? INICIO + (numero ? '(?<!\\d\\.)' : '') : '') + literal(forma) + (/[\p{L}\p{N}]$/u.test(forma) ? FIM + (numero ? '(?!\\.\\d)' : '') : ''), 'gu');
}
const ehCurto = v => /^\d{1,6}$/.test(v);

/**
 * @param {{guardar:(nome:string,valor:string)=>void, nomes:()=>string[], valores:()=>Array<[string,string]>}} cofre
 */
function criarFiltro(cofre) {
  /* os valores mais longos primeiro: um segredo pode conter outro */
  const conhecidos = () => cofre.valores().filter(([, v]) => v.length >= 4).sort((a, b) => b[1].length - a[1].length);
  const formas = v => new Set([v, JSON.stringify(v).slice(1, -1), encodeURIComponent(v)]);
  const trocar = (t, nome, valor) => { for (const forma of formas(valor)) t = t.replace(procura(forma, valor), () => '{{' + nome + '}}'); return t; };
  function limpar(texto) {
    let t = String(texto == null ? '' : texto);
    for (const [nome, valor] of conhecidos()) t = trocar(t, nome, valor);
    return t;
  }
  /** liberados: nomes de variáveis que este site recebe (e por isso pode devolver): dessas, até número curto é escondido. */
  function limparDados(texto, liberados = []) {
    let t = String(texto == null ? '' : texto); const json = /^\s*[[{"]/.test(t), numerico = t.replace(/[^\d]/g, '').length > t.replace(/\s/g, '').length / 4;
    for (const [nome, valor] of conhecidos()) {
      if (!ehCurto(valor) || liberados.includes(nome)) t = trocar(t, nome, valor);
      else if (numerico) continue;
      else if (json) t = t.split('"' + valor + '"').join('"{{' + nome + '}}"'); /* sem aspas é número de verdade, e trocar quebraria o JSON */
      else t = trocar(t, nome, valor);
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
    const troca = (m, ini, palavra, meio, v, pos, tudo) => {
      const aspas = /^["']/.test(v); let valor = aspas ? v.slice(1, -1) : v, fim = '';
      if (!aspas) { const p = valor.match(/[.,;)]+$/); if (p && valor.length - p[0].length >= 3) { fim = p[0]; valor = valor.slice(0, -fim.length); } }
      if (!aspas && !pareceSegredo(palavra, meio, valor, tudo.slice(0, pos) + ini)) return m;
      return ini + palavra + meio + guardar(prefixo(palavra), valor) + fim;
    };
    t = t.replace(COM_LIGACAO, troca).replace(SEM_LIGACAO, troca);
    return { texto: t, nomes };
  }
  /** Aplica limpar() (ou limparDados) em todo texto dentro de um objeto JSON. Números e a forma do objeto não mudam. */
  function limparTudo(v, f = limpar) {
    if (typeof v === 'string') return f(v);
    if (Array.isArray(v)) return v.map(x => limparTudo(x, f));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [f(k), limparTudo(x, f)]));
    return v;
  }
  /**
   * Para texto que chega aos pedaços (a resposta da LLM): só solta o que já não pode fazer parte de um segredo. Segura a
   * palavra que ainda está no meio e qualquer final que seja o começo de um valor do cofre, mesmo com espaços.
   */
  function criarFluxo(soltar) {
    let pend = '';
    return {
      mandar(t) {
        pend += t; let corte = pend.length;
        while (corte && !/\s/.test(pend[corte - 1]) && pend.length - corte < 400) corte--;
        const todas = conhecidos().flatMap(([, v]) => [...formas(v)]);
        for (const forma of todas) for (let i = Math.max(0, pend.length - forma.length); i < corte; i++) if (forma.startsWith(pend.slice(i))) { corte = i; break; }
        /* um valor inteiro atravessando o corte também espera */
        for (let antes = -1; antes !== corte;) { antes = corte; for (const forma of todas) { const i = corte ? pend.lastIndexOf(forma, corte - 1) : -1; if (i >= 0 && i + forma.length > corte) corte = i; } }
        const s = pend.slice(0, corte); pend = pend.slice(corte); if (s) soltar(limpar(s));
      },
      fim() { const s = pend; pend = ''; if (s) soltar(limpar(s)); },
    };
  }
  return { extrair, limpar, limparDados, limparTudo, criarFluxo };
}
module.exports = { criarFiltro };
