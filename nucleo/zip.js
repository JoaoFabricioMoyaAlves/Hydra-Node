/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/*
 * Leitor de .zip para instalar agentes, sem dependência: só o necessário (arquivos guardados ou comprimidos com deflate).
 * O .zip vem de fora, então nada nele é confiável: cada nome e cada tamanho é conferido ANTES de algo ir para o disco, e
 * o que não for entendido é recusado.
 */
const zlib = require('node:zlib'), { promisify } = require('node:util');
const inflar = promisify(zlib.inflateRaw);

const RESERVADO = /^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$)(?:\.|$)/i;
/** Por que um caminho de dentro do zip não serve, ou '' se serve. */
function problemaNoNome(nome) {
  if (!nome || nome.length > 240) return 'nome vazio ou longo demais';
  if (nome.includes('\\')) return 'barra invertida';
  if (nome.startsWith('/') || /^[a-z]:/i.test(nome)) return 'caminho absoluto';
  if (/[\u0000-\u001f\u007f<>:"|?*\u202a-\u202e\u2066-\u2069]/.test(nome)) return 'caractere não permitido';
  for (const p of nome.split('/')) {
    if (!p || p === '.' || p === '..') return 'caminho que sai da pasta';
    if (/[. ]$/.test(p) || RESERVADO.test(p)) return 'nome reservado do Windows';
    if (/^\.git$/i.test(p)) return 'pasta .git';
  }
  return '';
}

/**
 * @param {Buffer} b
 * @param {{maxArquivos:number, maxBytes:number}} limites  maxBytes vale para o tamanho REAL, depois de descomprimir
 * @returns {Promise<Map<string, Buffer>>} caminho → conteúdo (pastas vazias não entram)
 */
async function lerZip(b, { maxArquivos, maxBytes }) {
  const ruim = t => { throw new Error('Não dá para instalar este .zip: ' + t + '.'); };
  let fim = -1; for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 65535); i--) if (b.readUInt32LE(i) === 0x06054b50 && i + 22 + b.readUInt16LE(i + 20) === b.length) { fim = i; break; }
  if (fim < 0) ruim('o arquivo não é um .zip ou está incompleto');
  const total = b.readUInt16LE(fim + 10), tamCentral = b.readUInt32LE(fim + 12); let p = b.readUInt32LE(fim + 16);
  if (b.readUInt16LE(fim + 4) || b.readUInt16LE(fim + 6) || b.readUInt16LE(fim + 8) !== total) ruim('zip dividido em partes não é aceito');
  if (total === 0xffff || p === 0xffffffff || tamCentral === 0xffffffff) ruim('formato zip64 não é aceito');
  if (!total || p + tamCentral > fim) ruim('o índice está vazio ou estragado');
  if (total > maxArquivos) ruim('tem arquivos demais (máximo: ' + maxArquivos + ')');

  const entradas = [], tipos = new Map(); /* caminho em minúsculas → 'a' (arquivo) ou 'p' (pasta) */
  for (let n = 0; n < total; n++) {
    if (p + 46 > fim || b.readUInt32LE(p) !== 0x02014b50) ruim('o índice está estragado');
    const marcas = b.readUInt16LE(p + 8), metodo = b.readUInt16LE(p + 10), crc = b.readUInt32LE(p + 16), comp = b.readUInt32LE(p + 20), tamNome = b.readUInt16LE(p + 28), extra = b.readUInt16LE(p + 30), coment = b.readUInt16LE(p + 32), modo = b.readUInt32LE(p + 38) >>> 16, local = b.readUInt32LE(p + 42);
    const bruto = b.subarray(p + 46, p + 46 + tamNome); p += 46 + tamNome + extra + coment; if (p > fim) ruim('o índice está estragado');
    let nome; try { nome = new TextDecoder('utf-8', { fatal: true }).decode(bruto); } catch { ruim('um nome de arquivo não está em UTF-8'); }
    const ehPasta = nome.endsWith('/'), limpo = ehPasta ? nome.slice(0, -1) : nome, q = problemaNoNome(limpo), mostra = JSON.stringify(nome.slice(0, 80));
    if (q) ruim(q + ' em ' + mostra);
    const tipo = modo & 0xf000; if (tipo && tipo !== 0x8000 && tipo !== 0x4000) ruim('atalho (link simbólico) em ' + mostra);
    if (marcas & 0x2041) ruim('arquivo com senha');
    if (metodo !== 0 && metodo !== 8) ruim('compressão desconhecida em ' + mostra);
    const chave = limpo.normalize('NFC').toLowerCase(), ja = tipos.get(chave);
    if (ja && !(ja === 'p' && ehPasta)) ruim('nome repetido: ' + mostra);
    tipos.set(chave, ehPasta ? 'p' : 'a');
    const partes = chave.split('/'); for (let i = 1; i < partes.length; i++) { const acima = partes.slice(0, i).join('/'); if (tipos.get(acima) === 'a') ruim('nome repetido: ' + mostra); tipos.set(acima, 'p'); }
    if (ehPasta) continue;
    if (local + 30 > b.length || b.readUInt32LE(local) !== 0x04034b50) ruim('o arquivo está estragado');
    const tn = b.readUInt16LE(local + 26), de = local + 30 + tn + b.readUInt16LE(local + 28);
    if (!b.subarray(local + 30, local + 30 + tn).equals(bruto)) ruim('o nome no índice é diferente do nome no arquivo, em ' + mostra);
    if (de + comp > b.length) ruim('o arquivo está incompleto');
    entradas.push({ nome, metodo, crc, dados: b.subarray(de, de + comp), mostra });
  }
  const saida = new Map(); let soma = 0;
  for (const e of entradas) {
    let c; const resta = maxBytes - soma;
    if (e.metodo === 0) c = e.dados;
    else try { c = await inflar(e.dados, { maxOutputLength: resta + 1 }); } catch (x) { if (x.code === 'ERR_BUFFER_TOO_LARGE') ruim('descomprimido, passa do limite de ' + Math.round(maxBytes / 1048576) + ' MB'); ruim('não consegui descomprimir ' + e.mostra); }
    if (c.length > resta) ruim('descomprimido, passa do limite de ' + Math.round(maxBytes / 1048576) + ' MB');
    if (zlib.crc32(c) !== e.crc) ruim('o conteúdo de ' + e.mostra + ' está estragado');
    soma += c.length; saida.set(e.nome, c);
  }
  return saida;
}
module.exports = { lerZip, problemaNoNome };
