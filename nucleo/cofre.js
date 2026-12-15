/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/*
 * Cofre local. Cada valor é cifrado com AES-256-GCM; a chave-mestra é aleatória e só é gravada depois de
 * protegida pelo sistema (no Windows, DPAPI, pela função "protetor"). O arquivo sozinho não abre em outro
 * computador nem em outra conta. O valor só sai daqui por usar(), chamado dentro da própria base.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');

const NOME = /^[A-Z][A-Z0-9_]{1,63}$/;

function gravarSeguro(arquivo, texto) {
  const tmp = arquivo + '.tmp';
  fs.writeFileSync(tmp, texto, { mode: 0o600 });
  fs.renameSync(tmp, arquivo);
}

/**
 * @param {{arquivo:string, protetor:{proteger:(b:Buffer)=>Buffer, abrir:(b:Buffer)=>Buffer}}} o
 */
function criarCofre({ arquivo, protetor }) {
  let dados, mestra;
  if (fs.existsSync(arquivo)) {
    dados = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
    if (dados.v !== 1) throw new Error('Versão de cofre desconhecida.');
    mestra = protetor.abrir(Buffer.from(dados.chave, 'base64'));
    if (mestra.length !== 32) throw new Error('Não consegui abrir o cofre nesta conta do Windows.');
  } else {
    mestra = crypto.randomBytes(32);
    dados = { v: 1, chave: protetor.proteger(mestra).toString('base64'), itens: {} };
    gravarSeguro(arquivo, JSON.stringify(dados));
  }
  const salvar = () => gravarSeguro(arquivo, JSON.stringify(dados));
  const tem = nome => Object.prototype.hasOwnProperty.call(dados.itens, nome);

  function guardar(nome, valor) {
    if (!NOME.test(nome)) throw new Error('Nome de variável inválido: use letras maiúsculas, números e _.');
    if (typeof valor !== 'string' || !valor) throw new Error('O valor está vazio.');
    const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', mestra, iv);
    c.setAAD(Buffer.from(nome)); /* prende o valor ao nome: trocar dois itens no arquivo não funciona */
    const d = Buffer.concat([c.update(valor, 'utf8'), c.final()]);
    dados.itens[nome] = { iv: iv.toString('base64'), marca: c.getAuthTag().toString('base64'), dados: d.toString('base64') };
    salvar();
  }
  function usar(nome) {
    if (!tem(nome)) return null;
    const i = dados.itens[nome], c = crypto.createDecipheriv('aes-256-gcm', mestra, Buffer.from(i.iv, 'base64'));
    c.setAAD(Buffer.from(nome)); c.setAuthTag(Buffer.from(i.marca, 'base64'));
    return Buffer.concat([c.update(Buffer.from(i.dados, 'base64')), c.final()]).toString('utf8');
  }
  return {
    guardar, usar, tem,
    apagar(nome) { if (!tem(nome)) return false; delete dados.itens[nome]; salvar(); return true; },
    nomes: () => Object.keys(dados.itens),
    valores: () => Object.keys(dados.itens).map(n => [n, usar(n)]),
  };
}
module.exports = { criarCofre, NOME };
