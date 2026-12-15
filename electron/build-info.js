/*
 * Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026.
 * Grava a data de geração da versão, mostrada em "Ajuda > Sobre o Hydra Node".
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const agora = new Date();
const data = agora.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' });
const info = { data, iso: agora.toISOString(), autor: 'João Fabrício Moya Alves', local: 'Pacaembu, SP, Brasil' };
fs.writeFileSync(path.join(__dirname, 'build-info.json'), JSON.stringify(info, null, 2) + '\n');
console.log('build-info:', data);
