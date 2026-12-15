/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/* Acha e roda um programa instalado pelo usuário, sem passar por um terminal: o texto vai pela entrada, nunca pela linha de comando. */
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process');
const { porLinha } = require('./protocolo.js');
const falha = (codigo, msg) => Object.assign(new Error(msg), { codigo });

/** Um executável nas pastas de sempre ou, no Windows, o pacote do npm, que roda pelo Node do Hydra Node. Devolve {arquivo, antes, env} ou null. */
function acharPrograma({ comando, pacote }, env = process.env, casa = os.homedir()) {
  const win = process.platform === 'win32';
  const pastas = [...String(env.PATH || env.Path || '').split(path.delimiter), path.join(casa, '.local', 'bin'),
    ...(win ? [path.join(env.APPDATA || casa, 'npm'), path.join(env.LOCALAPPDATA || casa, 'Microsoft', 'WinGet', 'Links')] : ['/usr/local/bin', '/opt/homebrew/bin'])];
  for (const p of new Set(pastas.filter(x => path.isAbsolute(x)))) {
    const direto = path.join(p, comando + (win ? '.exe' : '')); try { fs.lstatSync(direto); return { arquivo: direto, antes: [], env: {} }; } catch {}
    if (!win) continue;
    try {
      const raiz = path.join(p, 'node_modules', pacote), b = JSON.parse(fs.readFileSync(path.join(raiz, 'package.json'), 'utf8')).bin, alvo = path.join(raiz, typeof b === 'string' ? b : b[comando]);
      if (fs.existsSync(alvo)) return /\.exe$/i.test(alvo) ? { arquivo: alvo, antes: [], env: {} } : { arquivo: process.execPath, antes: [alvo], env: { ELECTRON_RUN_AS_NODE: '1' } };
    } catch {}
  }
  return null;
}

/** Entrega cada linha da saída em aoLer; se aoLer der erro, o programa é parado na hora. Devolve {codigo, erros}. */
function rodarPrograma(prog, args, { entrada = '', aoLer = () => {}, sinal, tempo = 20e3, cwd } = {}) {
  return new Promise((res, rej) => {
    const env = { ...process.env }; for (const k of ['ELECTRON_RUN_AS_NODE', 'CLAUDECODE', 'CLAUDE_CODE_ENTRYPOINT']) delete env[k];
    const win = process.platform === 'win32', p = spawn(prog.arquivo, [...prog.antes, ...args], { cwd, env: { ...env, ...prog.env }, windowsHide: true, detached: !win, stdio: ['pipe', 'pipe', 'pipe'] });
    let erros = '', motivo = null;
    const matar = e => { if (motivo) return; motivo = e; try { if (win) spawn('taskkill', ['/pid', String(p.pid), '/t', '/f'], { windowsHide: true, stdio: 'ignore' }); else process.kill(-p.pid, 'SIGKILL'); } catch {} };
    const cancelar = () => matar(falha('rede', 'Cancelado.')), relogio = setTimeout(() => matar(falha('tempo', 'O programa demorou demais para responder e foi parado.')), tempo);
    const fim = () => { clearTimeout(relogio); if (sinal) sinal.removeEventListener('abort', cancelar); };
    p.on('error', () => { fim(); rej(falha('programa', 'Não consegui abrir o programa.')); });
    if (sinal) { if (sinal.aborted) cancelar(); else sinal.addEventListener('abort', cancelar, { once: true }); }
    p.stderr.on('data', b => { erros = (erros + b).slice(-4000); }); p.stdin.on('error', () => {}); p.stdin.end(entrada);
    const lendo = porLinha(p.stdout, l => { if (motivo || !l) return; try { aoLer(l); } catch (e) { matar(e); } }).catch(() => {});
    p.on('close', async codigo => { fim(); await lendo; if (motivo) rej(motivo); else res({ codigo, erros }); });
  });
}
module.exports = { acharPrograma, rodarPrograma };
