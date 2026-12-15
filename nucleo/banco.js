/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/* Dados locais em um único arquivo SQLite (módulo que já vem no Node). Todo texto passa pelo filtro antes de gravar. */
const { DatabaseSync } = require('node:sqlite');

const DIAS_REGISTROS = 90, MAX_MEDICOES = 20;
const diaDe = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

function criarBanco({ arquivo, limpar = x => x, limparItem = x => x, agora = () => Date.now() }) {
  const db = new DatabaseSync(arquivo);
  db.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS mensagens(id INTEGER PRIMARY KEY, conversa TEXT NOT NULL, papel TEXT NOT NULL, texto TEXT NOT NULL, t INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS msg_conv ON mensagens(conversa, id);
    CREATE TABLE IF NOT EXISTS registros(id INTEGER PRIMARY KEY, agente TEXT NOT NULL, tipo TEXT NOT NULL, ativo TEXT, imp INTEGER NOT NULL, texto TEXT NOT NULL, link TEXT, marca TEXT, t INTEGER NOT NULL, UNIQUE(agente, marca));
    CREATE INDEX IF NOT EXISTS reg_t ON registros(t);
    CREATE TABLE IF NOT EXISTS gastos(dia TEXT NOT NULL, agente TEXT NOT NULL, usd REAL NOT NULL, fichas INTEGER NOT NULL, chamadas INTEGER NOT NULL, PRIMARY KEY(dia, agente));
    CREATE TABLE IF NOT EXISTS agentes(id TEXT PRIMARY KEY, impressao TEXT, pausado INTEGER NOT NULL DEFAULT 0, limite REAL, modelo TEXT);
    CREATE TABLE IF NOT EXISTS mesa(id INTEGER PRIMARY KEY, dono TEXT NOT NULL, msg TEXT NOT NULL, t INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS medicoes(agente TEXT NOT NULL, nome TEXT NOT NULL, dados TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY(agente, nome));
    CREATE TABLE IF NOT EXISTS gaveta(agente TEXT NOT NULL, nome TEXT NOT NULL, valor TEXT NOT NULL, PRIMARY KEY(agente, nome));
    CREATE TABLE IF NOT EXISTS carteiras(agente TEXT PRIMARY KEY, dados TEXT NOT NULL, t INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS movimentos(agente TEXT NOT NULL, marca TEXT NOT NULL, t INTEGER NOT NULL, dados TEXT NOT NULL, PRIMARY KEY(agente, marca));
    CREATE INDEX IF NOT EXISTS mov_t ON movimentos(agente, t);
    CREATE TABLE IF NOT EXISTS ajustes(nome TEXT PRIMARY KEY, valor TEXT NOT NULL);`);
  const s = new Map(), q = sql => { let x = s.get(sql); if (!x) s.set(sql, x = db.prepare(sql)); return x; };
  const colunas = new Set(db.prepare('PRAGMA table_info(registros)').all().map(c => c.name)); /* bancos da versão 0.2.0 não tinham estas */
  for (const c of ['fonte', 'impacto']) if (!colunas.has(c)) db.exec('ALTER TABLE registros ADD COLUMN ' + c + ' TEXT');
  const puro = r => (r ? { ...r } : null);

  return {
    /* conversas */
    mensagem(conversa, papel, texto) { const t = agora(), lim = limpar(texto); q('INSERT INTO mensagens(conversa,papel,texto,t) VALUES(?,?,?,?)').run(conversa, papel, lim, t); return lim; },
    conversa: (conversa, n = 30) => q('SELECT papel,texto,t FROM mensagens WHERE conversa=? ORDER BY id DESC LIMIT ?').all(conversa, n).map(puro).reverse(),
    apagarConversa: conversa => { q('DELETE FROM mensagens WHERE conversa=?').run(conversa); },
    /* NEWs / REG */
    registrar(r) {
      const t = r.t || agora(); if (t < agora() - DIAS_REGISTROS * 864e5) return null;
      const x = q('INSERT OR IGNORE INTO registros(agente,tipo,ativo,imp,texto,link,marca,t,fonte,impacto) VALUES(?,?,?,?,?,?,?,?,?,?)').run(r.agente, r.tipo, r.ativo || null, r.imp, limpar(r.texto), r.link || null, r.marca || null, t, r.fonte || null, r.impacto || null);
      return x.changes ? { id: Number(x.lastInsertRowid), ...r, texto: limpar(r.texto), t } : null;
    },
    registrosDe: (agente, n) => q('SELECT * FROM registros WHERE agente=? ORDER BY t DESC, id DESC LIMIT ?').all(agente, n).map(puro),
    temMarca: (agente, marca) => !!q('SELECT 1 FROM registros WHERE agente=? AND marca=?').get(agente, marca),
    registros: (n = 100) => q('SELECT * FROM registros ORDER BY t DESC, id DESC LIMIT ?').all(n).map(puro),
    /** Apaga até "lote" registros com mais de 90 dias. Devolve true se ainda pode haver mais: em lotes, a tela não trava. */
    apagarAntigos: (lote = 5000) => q('DELETE FROM registros WHERE id IN (SELECT id FROM registros WHERE t<? ORDER BY t LIMIT ?)').run(agora() - DIAS_REGISTROS * 864e5, lote).changes >= lote,
    /* carteiras: a foto mais recente dos saldos e todo movimento já visto (a API só devolve os últimos) */
    guardarCarteira(agente, dados, movimentos) {
      db.exec('BEGIN');
      try {
        q('INSERT OR REPLACE INTO carteiras VALUES(?,?,?)').run(agente, JSON.stringify(limparItem(dados)), agora());
        for (const m of movimentos) q('INSERT OR REPLACE INTO movimentos VALUES(?,?,?,?)').run(agente, m.id, m.t, JSON.stringify(limparItem(m)));
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    carteira: agente => { const r = q('SELECT dados,t FROM carteiras WHERE agente=?').get(agente); return r ? { ...JSON.parse(r.dados), em: r.t } : null; },
    movimentos: agente => q('SELECT dados FROM movimentos WHERE agente=? ORDER BY t, marca').all(agente).map(r => JSON.parse(r.dados)),
    ultimoMovimento: agente => q('SELECT MAX(t) t FROM movimentos WHERE agente=?').get(agente).t,
    /* gasto por dia */
    gastar(agente, usd, fichas) { q('INSERT INTO gastos VALUES(?,?,?,?,1) ON CONFLICT(dia,agente) DO UPDATE SET usd=usd+excluded.usd, fichas=fichas+excluded.fichas, chamadas=chamadas+1').run(diaDe(agora()), agente, usd, fichas); },
    chamadasHoje: agente => { const r = q('SELECT chamadas FROM gastos WHERE dia=? AND agente=?').get(diaDe(agora()), agente); return r ? r.chamadas : 0; },
    gastoHoje: agente => { const r = q('SELECT usd FROM gastos WHERE dia=? AND agente=?').get(diaDe(agora()), agente); return r ? r.usd : 0; },
    /* decisões do usuário sobre cada agente */
    agente: id => puro(q('SELECT * FROM agentes WHERE id=?').get(id)),
    salvarAgente(id, d) {
      const a = { impressao: null, pausado: 0, limite: null, modelo: null, ...(this.agente(id) || {}), ...d };
      q('INSERT INTO agentes(id,impressao,pausado,limite,modelo) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET impressao=excluded.impressao,pausado=excluded.pausado,limite=excluded.limite,modelo=excluded.modelo')
        .run(id, a.impressao, a.pausado ? 1 : 0, a.limite, a.modelo);
    },
    /* mesa: as mensagens do protocolo, na ordem, refazem as posições */
    guardarMesa(dono, msg) { q('INSERT INTO mesa(dono,msg,t) VALUES(?,?,?)').run(dono, JSON.stringify(msg), agora()); },
    mesa: () => q('SELECT id,dono,msg,t FROM mesa ORDER BY id').all().map(r => ({ id: r.id, dono: r.dono, t: r.t, msg: JSON.parse(r.msg) })),
    /** Acrescenta a mensagens antigas o que faltava nelas (lista de {id, msg}), tudo ou nada. */
    completarMesa(l) { db.exec('BEGIN'); try { l.forEach(x => q('UPDATE mesa SET msg=? WHERE id=?').run(JSON.stringify(x.msg), x.id)); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } },
    /* medições feitas pela base (Gain Rank) */
    guardarMedicao(agente, nome, dados) {
      q('INSERT OR REPLACE INTO medicoes VALUES(?,?,?,?)').run(agente, nome, JSON.stringify(dados), agora());
      q('DELETE FROM medicoes WHERE agente=? AND rowid NOT IN (SELECT rowid FROM medicoes WHERE agente=? ORDER BY t DESC, rowid DESC LIMIT ?)').run(agente, agente, MAX_MEDICOES); /* ficam as mais recentes */
    },
    medicoes: () => q('SELECT * FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY agente ORDER BY t DESC, rowid DESC) ordem FROM medicoes) WHERE ordem<=?').all(MAX_MEDICOES).map(r => ({ agente: r.agente, nome: r.nome, t: r.t, ...JSON.parse(r.dados) })),
    /* gaveta: um espaço pequeno e separado para cada agente lembrar coisas */
    gaveta(agente, nome, valor) {
      if (valor === undefined) { const r = q('SELECT valor FROM gaveta WHERE agente=? AND nome=?').get(agente, nome); return r ? JSON.parse(r.valor) : null; }
      const v = JSON.stringify(limparItem(valor)); /* limpa antes de virar JSON: trocar no texto pronto quebraria números */
      if (v.length > 64e3) throw new Error('Valor grande demais para a gaveta (64 mil caracteres).');
      if (!q('SELECT 1 FROM gaveta WHERE agente=? AND nome=?').get(agente, nome) && q('SELECT COUNT(*) n FROM gaveta WHERE agente=?').get(agente).n >= 100) throw new Error('A gaveta do agente está cheia (100 itens).');
      q('INSERT OR REPLACE INTO gaveta VALUES(?,?,?)').run(agente, nome, v); return valor;
    },
    ajuste(nome, valor) {
      if (valor === undefined) { const r = q('SELECT valor FROM ajustes WHERE nome=?').get(nome); return r ? JSON.parse(r.valor) : null; }
      q('INSERT OR REPLACE INTO ajustes VALUES(?,?)').run(nome, JSON.stringify(valor)); return valor;
    },
    fechar: () => db.close(),
  };
}
module.exports = { criarBanco };
