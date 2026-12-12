'use strict';
/*
 * Internet dos agentes. Um agente no sandbox não tem rede: ele pede a página à base, e a base só busca nos
 * domínios que o usuário aprovou, por https, sem seguir redirecionamento para fora deles.
 */
const dns = require('node:dns/promises');
const net = require('node:net');

const MAXIMO = 3 * 1024 * 1024;
const BLOQUEADOS = new Set(['host', 'cookie', 'connection', 'content-length', 'transfer-encoding', 'origin', 'referer', 'proxy-authorization']);

function enderecoPrivado(ip) {
  if (net.isIPv6(ip)) { const x = ip.toLowerCase(); if (x.startsWith('::ffff:')) return enderecoPrivado(x.slice(7)); return !/^[23]/.test(x); }
  const [a, b] = ip.split('.').map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19));
}

function criarRede({ cofre, filtro, buscar = fetch, resolver = h => dns.lookup(h, { all: true }), porMinuto = 120 }) {
  const uso = new Map();
  async function pedir(id, manifesto, p) {
    const perm = manifesto.permissoes || {}, dominios = perm.internet || [];
    const agora = Date.now(), ult = (uso.get(id) || []).filter(t => agora - t < 60e3);
    if (ult.length >= porMinuto) throw new Error('Muitos pedidos de internet por minuto.');
    ult.push(agora); uso.set(id, ult);
    if (!p || typeof p.url !== 'string') throw new Error('Informe a url.');
    const metodo = String(p.metodo || 'GET').toUpperCase();
    if (metodo !== 'GET' && metodo !== 'POST') throw new Error('Só GET e POST são aceitos.');
    let url = new URL(p.url);
    for (let salto = 0; salto < 4; salto++) {
      if (url.protocol !== 'https:' || url.port || url.username || url.password) throw new Error('Só endereços https comuns são aceitos.');
      if (!dominios.includes(url.hostname)) throw new Error('O domínio ' + url.hostname + ' não está entre os aprovados para este agente.');
      const ips = await resolver(url.hostname);
      if (!ips.length || ips.some(i => enderecoPrivado(i.address))) throw new Error('O domínio ' + url.hostname + ' aponta para um endereço interno.');
      /* variáveis do cofre: a base troca {{NOME}} pelo valor só no cabeçalho e só para o domínio declarado */
      const cab = { accept: '*/*' };
      for (const [k, v] of Object.entries(p.cabecalhos || {})) {
        if (BLOQUEADOS.has(k.toLowerCase())) continue;
        cab[k] = String(v).replace(/\{\{([A-Z][A-Z0-9_]+)\}\}/g, (m, nome) => {
          if (!(perm.cofre || []).some(c => c.nome === nome && c.dominio === url.hostname)) throw new Error('A variável ' + nome + ' não está liberada para ' + url.hostname + '.');
          const valor = cofre.usar(nome); if (valor == null) throw new Error('A variável ' + nome + ' ainda não está no cofre.');
          return valor;
        });
      }
      const r = await buscar(url, { method: metodo, headers: cab, body: metodo === 'POST' ? filtro.limpar(typeof p.corpo === 'string' ? p.corpo : JSON.stringify(p.corpo || {})) : undefined, redirect: 'manual', signal: AbortSignal.timeout(20e3) });
      if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
        if (metodo === 'POST') throw new Error('O site redirecionou um envio; por segurança a base não seguiu.');
        url = new URL(r.headers.get('location'), url); continue;
      }
      const partes = []; let n = 0;
      if (r.body) for await (const b of r.body) { n += b.length; if (n > MAXIMO) throw new Error('A resposta passou de 3 MB.'); partes.push(b); }
      return { status: r.status, texto: filtro.limpar(Buffer.concat(partes).toString('utf8')) };
    }
    throw new Error('Redirecionamentos demais.');
  }
  return { pedir };
}
module.exports = { criarRede, enderecoPrivado };
