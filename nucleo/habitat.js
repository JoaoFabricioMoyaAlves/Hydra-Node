/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/*
 * A construção de um agente no mundo 3D: habitat/habitat.json, com modelos .glb/.gltf da própria pasta e formas simples.
 * São só dados, nunca código: quem desenha é o Hydra Node. Por isso uma construção de fora não consegue fazer nada além de aparecer.
 */
const crypto = require('node:crypto'), { obj } = require('./conexoes.js');

const FORMAS = ['caixa', 'cilindro', 'cone', 'esfera', 'piramide', 'telhado'], MATERIAIS = ['liso', 'metal', 'madeira', 'pedra'];
const MAX_PECAS = 150, MAX_BYTES = 20 * 1024 * 1024, TIPOS = { glb: 'model/gltf-binary', gltf: 'model/gltf+json', bin: 'application/octet-stream', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };
const SERVE = /^habitat\/.+\.(glb|gltf|bin|png|jpe?g|webp)$/i, MODELO = /\.(?:glb|gltf)$/i;
const SEM_SUPORTE = ['KHR_draco_mesh_compression', 'EXT_meshopt_compression', 'KHR_texture_basisu'];

/** Começo de um glTF binário (.glb e .vrm são): "glTF", versão 2, o tamanho do arquivo e um bloco JSON. */
const ehGltf = (b, tamanho) => b.length >= 20 && b.toString('latin1', 0, 4) === 'glTF' && b.readUInt32LE(4) === 2 && b.readUInt32LE(8) === tamanho && b.toString('latin1', 16, 20) === 'JSON';

/** Abre o modelo e confere se ele só usa arquivos da pasta. Devolve o problema, ou ''. */
function problemaNoModelo(arquivos, nome) {
  const b = arquivos.get(nome); let j;
  try { if (/\.glb$/i.test(nome)) { if (!ehGltf(b, b.length)) throw 0; j = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))); } else j = JSON.parse(b.toString('utf8').replace(/^﻿/, '')); if (!obj(j) || !obj(j.asset)) throw 0; } catch { return nome + ' não é um modelo glTF 2.0 válido.'; }
  const ext = (Array.isArray(j.extensionsRequired) ? j.extensionsRequired : []).find(x => SEM_SUPORTE.includes(x)); if (ext) return nome + ' usa uma compressão que o Hydra Node não abre (' + ext + '). Exporte sem compressão.';
  for (const x of [].concat(j.buffers || [], j.images || [])) {
    const u = obj(x) ? x.uri : null; if (u == null || /^data:/i.test(u)) continue;
    let alvo = ''; try { alvo = decodeURIComponent(String(u)); } catch {}
    if (!alvo || /^[a-z][a-z0-9+.-]*:|^[\\/]|\\|[?#]|(?:^|\/)\.\.(?:\/|$)/i.test(alvo)) return nome + ' aponta para fora da pasta do agente: "' + String(u).slice(0, 80) + '".';
    const c = nome.slice(0, nome.lastIndexOf('/') + 1) + alvo.replace(/^\.\//, ''); if (!arquivos.has(c) || !SERVE.test(c)) return nome + ' precisa do arquivo ' + c + ', que não está na pasta.';
  }
  return '';
}

/** Devolve {nome, largura, profundidade, pecas, credito, v} ou null, se o agente não tem construção própria. Os problemas vão para e(). */
function lerHabitat(arquivos, h, e) {
  const nomes = [...arquivos.keys()].filter(k => k.startsWith('habitat/')), modelos = nomes.filter(k => MODELO.test(k)), onde = 'habitat/habitat.json';
  if (!h) { if (modelos.length && !arquivos.has(onde)) e('A pasta habitat/ precisa do habitat.json, com "autor" e "licenca" do modelo.'); return null; }
  let ok = true; const ruim = t => { ok = false; e(onde + ': ' + t); };
  const num = (v, min, max) => typeof v === 'number' && v >= min && v <= max, trio = (v, min, max) => Array.isArray(v) && v.length === 3 && v.every(x => num(x, min, max));
  const extra = Object.keys(h).find(k => !['nome', 'largura', 'profundidade', 'arquivo', 'pecas', 'autor', 'licenca', 'link'].includes(k)); if (extra) ruim('campo desconhecido: "' + extra + '".');
  if (nomes.reduce((t, k) => t + arquivos.get(k).length, 0) > MAX_BYTES) ruim('a pasta habitat/ passa de 20 MB.');
  for (const [k, max] of [['nome', 30], ['autor', 60], ['licenca', 80]]) if (h[k] != null && (typeof h[k] !== 'string' || !h[k].trim() || h[k].length > max)) ruim('"' + k + '" precisa ser um texto de até ' + max + ' caracteres.');
  for (const k of ['largura', 'profundidade']) if (h[k] != null && !(Number.isInteger(h[k]) && num(h[k], 3, 6))) ruim('"' + k + '" precisa ser um número inteiro de 3 a 6.');
  if (h.link != null && (typeof h.link !== 'string' || !/^https:\/\/[^\s"'<>]{4,300}$/.test(h.link))) ruim('"link" precisa ser um endereço https.');
  const usados = new Set(), doArquivo = a => { const n = 'habitat/' + a; if (typeof a !== 'string' || !MODELO.test(a) || !arquivos.has(n)) { ruim('não encontrei o modelo "' + String(a).slice(0, 80) + '" na pasta habitat/. Use um .glb ou .gltf.'); return false; } usados.add(n); return true; };
  let pecas = [];
  if (h.pecas == null) { /* um modelo só: o Hydra Node centraliza e ajusta o tamanho */
    const a = h.arquivo != null ? h.arquivo : modelos.length === 1 ? modelos[0].slice(8) : null;
    if (a == null) ruim(modelos.length ? 'há mais de um modelo na pasta. Diga qual em "arquivo", ou monte com "pecas".' : 'falta a construção: ponha um modelo .glb na pasta ou descreva as "pecas".'); else if (doArquivo(a)) pecas = [{ arquivo: a, caber: true }];
  } else if (h.arquivo != null) ruim('use "arquivo" ou "pecas", não os dois.');
  else if (!Array.isArray(h.pecas) || !h.pecas.length || h.pecas.length > MAX_PECAS) ruim('"pecas" precisa ser uma lista de 1 a ' + MAX_PECAS + ' itens.');
  else h.pecas.forEach((p, i) => {
    const r = t => ruim('peça ' + (i + 1) + ': ' + t); if (!obj(p)) return r('precisa ser um objeto.');
    const deModelo = p.arquivo != null, campos = deModelo ? ['arquivo', 'posicao', 'rotacao', 'escala', 'gira'] : ['forma', 'tamanho', 'cor', 'material', 'brilho', 'posicao', 'rotacao', 'gira'];
    const x = Object.keys(p).find(k => !campos.includes(k)); if (x) return r('campo que não vale aqui: "' + x + '".');
    if (deModelo) { if (!doArquivo(p.arquivo)) return; if (p.escala != null && !num(p.escala, .01, 100)) r('"escala" precisa ser um número de 0.01 a 100.'); }
    else {
      if (!FORMAS.includes(p.forma)) return r('precisa de "arquivo" ou de "forma": ' + FORMAS.join(', ') + '.');
      if (!trio(p.tamanho, .01, 8)) r('"tamanho" precisa ser [largura, altura, profundidade], de 0.01 a 8.');
      if (p.cor != null && !/^#[0-9a-f]{6}$/i.test(p.cor)) r('"cor" precisa ser como "#8a6a4a".');
      if (p.material != null && !MATERIAIS.includes(p.material)) r('"material" precisa ser ' + MATERIAIS.join(', ') + '.');
      if (p.brilho != null && !num(p.brilho, 0, 3)) r('"brilho" precisa ser um número de 0 a 3.');
    }
    if (p.posicao != null && !(trio(p.posicao, -6, 6) && p.posicao[1] >= 0)) r('"posicao" precisa ser [x, altura, z], de -6 a 6, com altura a partir de 0.');
    if (p.rotacao != null && !num(p.rotacao, -360, 360) && !trio(p.rotacao, -360, 360)) r('"rotacao" precisa ser um número em graus, ou três: [x, y, z].');
    if (p.gira != null && !num(p.gira, -360, 360)) r('"gira" precisa ser um número de graus por segundo.');
    pecas.push(p);
  });
  if (usados.size) { for (const n of usados) { const t = problemaNoModelo(arquivos, n); if (t) ruim(t); } for (const k of ['autor', 'licenca']) if (h[k] == null) ruim('falta "' + k + '" do modelo 3D.'); }
  if (!ok) return null;
  const s = crypto.createHash('sha256'); for (const n of nomes.sort()) { const b = arquivos.get(n); s.update(n + ':' + b.length + ':'); s.update(b); }
  return { ...(h.nome ? { nome: h.nome } : {}), largura: h.largura || 4, profundidade: h.profundidade || 4, pecas, credito: usados.size ? { autor: h.autor, licenca: h.licenca, ...(h.link ? { link: h.link } : {}) } : null, v: s.digest('hex').slice(0, 16) };
}

/** Um arquivo da construção, para a tela: {bytes, tipo}. Só o que está em habitat/ e é modelo ou textura. */
function arquivoDoHabitat(arquivos, nome) {
  const n = 'habitat/' + nome, m = SERVE.exec(n), bytes = m && arquivos.get(n); if (!bytes) throw new Error('Esse arquivo não existe.');
  return { bytes, tipo: TIPOS[m[1].toLowerCase()] };
}
/* desenhos que já vêm em app/mundo.html; aqui só o nome interno de cada um */
const DESENHOS = ['padrao', 'ceo', 'trade', 'news', 'cripto', 'pesq', 'risco', 'macro'];
/**
 * Todas as construções conhecidas e qual cada agente usa. Uma construção é citada por "agente.<id>" (da pasta dele), "pronto.<id>"
 * (vem com o Hydra Node, mesmo sem instalar) ou "base.<desenho>". A escolha do usuário é só aparência: fica nos ajustes, nunca na pasta
 * do agente, então não pede aprovação de novo. Se a escolhida sumir, o agente volta para a dele.
 */
function criarHabitats({ agentes, banco, instalador, doDiretor }) {
  const escolhas = v => (v ? banco.ajuste('habitats', v) : banco.ajuste('habitats') || {});
  function achar(ref) { /* → {habitat, arquivos} ou null. De agente sem aprovação, nada aparece */
    const [tipo, id] = String(ref).split('.');
    if (tipo === 'pronto') return instalador.habitats().find(x => x.id === id) || null;
    if (tipo !== 'agente') return null; if (id === 'ceo') { const d = doDiretor(); return d.habitat ? d : null; }
    const a = agentes.todos().find(x => x.id === id); return a && a.habitat && agentes.aprovado(id) ? a : null;
  }
  const propria = (id, h) => (h ? { ref: 'agente.' + id, ...h } : null);
  return {
    /** A construção em uso: a escolhida ou a da pasta (h). null: o desenho de sempre. */
    emUso(id, h) { const ref = escolhas()[id]; if (!ref) return propria(id, h); if (ref.startsWith('base.')) return { ref, base: ref.slice(5), v: ref }; const x = achar(ref); return x ? { ref, ...x.habitat } : propria(id, h); },
    listar() {
      const d = doDiretor(), l = [...(d.habitat ? [{ ref: 'agente.ceo', dono: 'Diretor', pasta: 'agentes/diretor/habitat', livre: true, ...d.habitat }] : []),
        ...agentes.todos().filter(a => a.habitat).map(a => ({ ref: 'agente.' + a.id, dono: a.manifesto.nome, pasta: 'agentes/' + a.pasta.split(/[\\/]/).pop() + '/habitat', livre: agentes.aprovado(a.id), ...a.habitat }))];
      for (const p of instalador.habitats()) if (!l.some(x => x.v === p.habitat.v && x.livre)) l.push({ ref: 'pronto.' + p.id, dono: p.nome, pasta: '', livre: true, ...p.habitat });
      return l;
    },
    escolher(id, ref) {
      if (id !== 'ceo') agentes.pega(id); const e = { ...escolhas() }, [tipo, qual] = String(ref).split('.');
      if (ref == null || ref === 'agente.' + id) delete e[id];
      else if (tipo === 'base') { if (!DESENHOS.includes(qual)) throw new Error('Essa construção não existe.'); e[id] = ref; }
      else { const x = achar(ref); if (!x) throw new Error('Essa construção não está disponível. Confira se o agente dela está aprovado.'); const p = instalador.habitats().find(y => y.habitat.v === x.habitat.v); e[id] = p ? 'pronto.' + p.id : ref; } /* a que vem com o Hydra Node continua valendo mesmo se o dono for removido */
      escolhas(e); return true;
    },
    esquecer(id) { const e = { ...escolhas() }; if (e[id]) { delete e[id]; escolhas(e); } },
    arquivo(ref, nome) { const x = achar(ref); if (!x) throw new Error('Sem construção aprovada.'); return arquivoDoHabitat(x.arquivos, nome); },
  };
}
module.exports = { lerHabitat, arquivoDoHabitat, criarHabitats, DESENHOS, ehGltf, FORMAS, MATERIAIS };
