/* Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. */
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const PASTA = path.join(__dirname, '..', 'app', 'movimentos');
const lista = JSON.parse(fs.readFileSync(path.join(PASTA, 'lista.json'), 'utf8'));
const vrmas = fs.readdirSync(PASTA, { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.vrma'));

test('movimentos: a lista e a pasta têm os mesmos arquivos, todos .vrma de verdade e de origem com licença conhecida', () => {
  assert.deepEqual([...new Set(lista.map((d) => d.arq))].sort(), vrmas.sort());
  for (const f of vrmas) {
    assert.match(f, /^(quaternius|cmu)\//);
    const b = fs.readFileSync(path.join(PASTA, f));
    assert.equal(b.toString('latin1', 0, 4), 'glTF');
    assert.ok(JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))).extensions.VRMC_vrm_animation, f);
  }
});
test('movimentos: há clipe para cada situação, e os trechos fazem sentido', () => {
  for (const t of ['parado', 'fala', 'andar', 'gesto']) assert.ok(lista.some((d) => d.tipo === t), t);
  for (const d of lista) {
    assert.ok(['parado', 'fala', 'andar', 'gesto'].includes(d.tipo)); assert.equal(typeof d.laco, 'boolean');
    if (d.fim != null) assert.ok(d.fim - (d.ini || 0) > 2, d.arq);
    if (d.tipo === 'andar') assert.ok(d.laco, 'andar precisa repetir');
  }
});
