/*
 * Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026.
 * Copia as bibliotecas 3D (three.js e VRM) para vendor/, que vai dentro do programa,
 * para o app funcionar sem internet. Roda antes de "npm start" e "npm run build".
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const raiz = path.join(__dirname, '..');
const destino = path.join(raiz, 'vendor');
const itens = [
  ['node_modules/three/build', 'three/build'],
  ['node_modules/three/examples/jsm', 'three/examples/jsm'],
  ['node_modules/three/LICENSE', 'three/LICENSE'],
  ['node_modules/@pixiv/three-vrm/lib', '@pixiv/three-vrm/lib'],
  ['node_modules/@pixiv/three-vrm/LICENSE', '@pixiv/three-vrm/LICENSE'],
  ['node_modules/@pixiv/three-vrm-animation/lib', '@pixiv/three-vrm-animation/lib'],
  ['node_modules/@pixiv/three-vrm-animation/LICENSE', '@pixiv/three-vrm-animation/LICENSE'],
];

fs.rmSync(destino, { recursive: true, force: true });
for (const [de, para] of itens) {
  fs.cpSync(path.join(raiz, de), path.join(destino, para), { recursive: true });
}
console.log('vendor: bibliotecas 3D copiadas');
