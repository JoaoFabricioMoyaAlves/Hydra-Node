/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const I = require('../app/idioma.js');
const { LINGUAS } = require('../nucleo/diretor.js');
const IDS = I.LISTA.map(l => l.id).filter(id => id !== 'pt'), DIC = Object.fromEntries(IDS.map(id => [id, require('../app/idiomas/' + id + '.js')]));
const T = (id, s) => { I.usar(id); return I.T(s); };

test('os idiomas têm os mesmos textos, nenhum vazio, e as mesmas partes variáveis', () => {
  for (const id of ['en', 'de', 'ru', 'ja']) assert.ok(IDS.includes(id));
  const base = Object.keys(DIC.en);
  for (const id of IDS) {
    assert.deepEqual(Object.keys(DIC[id]), base, id);
    for (const [pt, tr] of Object.entries(DIC[id])) {
      assert.ok(tr.trim(), id + ': ' + pt);
      const n = (pt.match(/\{\}/g) || []).length, m = tr.match(/\{\d*\}/g) || [];
      assert.equal(m.length, n, id + ': ' + pt);
      if (m.some(x => x !== '{}')) assert.deepEqual(m.map(x => +x.slice(1, -1)).sort(), [...Array(n)].map((_, i) => i + 1), id + ': ' + pt);
    }
  }
});
test('em português nada muda, e o que não está no dicionário volta como veio', () => {
  assert.equal(T('pt', 'Configurações'), 'Configurações');
  assert.equal(T('en', 'Texto que ninguém traduziu'), 'Texto que ninguém traduziu');
  assert.equal(T('en', '1.234,56'), '1.234,56');
  assert.equal(T('xx', 'Configurações'), 'Configurações');
});
test('traduz com partes variáveis, itens, linhas, frases e espaços em volta', () => {
  assert.equal(T('en', 'Configurações'), 'Settings');
  assert.equal(T('de', ' Configurações '), ' Einstellungen ');
  assert.equal(T('en', 'Abrir gráfico BTCUSDT 1h'), 'Open chart BTCUSDT 1h');
  assert.equal(T('en', 'conta simulada · 30 dias'), 'simulated account · 30 days');
  assert.equal(T('en', 'Ligado.\nDesligado.'), 'On.\nOff.');
  assert.equal(T('en', 'Desligado. Ligado.'), 'Off. On.');
  assert.equal(T('en', 'Resultado ▾'), 'Result ▾');
  assert.equal(T('ja', 'Mostrando os 50 mais recentes de 80. Os totais contam todos.'), '80件中、最新の50件を表示。合計は全件分です。');
});
test('duas frases que só existem juntas no dicionário são achadas no meio de um texto maior', () => {
  const s = T('en', 'Um gráfico só aparece quando um agente de operação cuida dele: é esse agente que acompanha o ativo e pode operar, sempre na conta simulada. Você já tem Neon. Posso colocar o gráfico com ele ou montar um agente novo para a sua estratégia. Qual ativo você quer operar?');
  assert.match(s, /You already have Neon\. I can put the chart with it/); assert.match(s, /Which asset do you want to trade\?$/);
});
test('cada idioma da tela tem a língua das respostas', () => assert.deepEqual(Object.keys(LINGUAS).sort(), I.LISTA.map(l => l.id).sort()));
test('rótulo e valor, quando só o rótulo está no dicionário', () => {
  assert.equal(T('en', 'Internet: api.exemplo.com'), 'Internet: api.exemplo.com');
  assert.equal(T('en', 'Selic (meta): 13,75% ao ano (13/12/2026)'), 'Selic (target): 13,75% per year (13/12/2026)');
  assert.equal(T('en', 'Isolamento: sandbox: sem acesso a arquivos nem à internet direta'), 'Isolation: sandbox: no access to files or direct internet');
});
