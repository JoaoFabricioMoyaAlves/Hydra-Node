/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/*
 * Os poderes do Diretor neste computador: ver pastas, ler arquivos de texto e rodar comandos. Aqui só se faz; quem pergunta
 * ao usuário, antes de cada uso, é o Diretor (poderes.js). Nenhum agente-plugin tem acesso a isto.
 */
const fs = require('node:fs'), path = require('node:path'), { spawn } = require('node:child_process');

const MAX_ARQUIVO = 2 * 1024 * 1024, MAX_SAIDA = 200000, TEMPO = 120e3;
const dentroDe = (base, alvo) => { const r = path.relative(base, alvo); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)); };

/** fechada: pasta que nunca é lida (o cofre e o banco moram nela), menos o que estiver em "aberta" (a pasta dos agentes). */
function criarMaquina({ fechada, aberta, tempo = TEMPO } = {}) {
  /** O caminho de verdade, já sem atalhos: é ele que aparece na pergunta ao usuário e é ele que é lido. */
  function real(caminho) {
    if (typeof caminho !== 'string' || !path.isAbsolute(caminho)) throw new Error('Diga o caminho completo.');
    let r; try { r = fs.realpathSync.native(caminho); } catch { throw new Error('Não encontrei ' + caminho + '.'); }
    const certo = p => { try { return fs.realpathSync.native(p); } catch { return p; } };
    if (fechada && dentroDe(certo(fechada), r) && !(aberta && dentroDe(certo(aberta), r))) throw new Error('A pasta de dados do Hydra Node (cofre e histórico) não pode ser lida pelo Diretor.');
    return r;
  }
  function verPasta(caminho) {
    const l = fs.readdirSync(real(caminho), { withFileTypes: true });
    return { total: l.length, itens: l.slice(0, 300).map(d => d.name + (d.isDirectory() ? '/' : '')) };
  }
  function lerArquivo(caminho) {
    const r = real(caminho), s = fs.statSync(r); if (!s.isFile()) throw new Error('Isso não é um arquivo.'); if (s.size > MAX_ARQUIVO) throw new Error('O arquivo passa de 2 MB.');
    const b = fs.readFileSync(r); if (b.subarray(0, 4000).includes(0)) throw new Error('Este não é um arquivo de texto.'); return b.toString('utf8');
  }
  /** PowerShell no Windows, sh nos outros. Devolve {codigo, saida}. Para no tempo limite ou quando o usuário cancela. */
  function rodar(comando, sinal) {
    return new Promise((res, rej) => {
      const win = process.platform === 'win32', p = win
        ? spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from("$ProgressPreference='SilentlyContinue';[Console]::OutputEncoding=[Text.Encoding]::UTF8;\n" + comando, 'utf16le').toString('base64')], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], cwd: aberta })
        : spawn('/bin/sh', ['-c', comando], { stdio: ['ignore', 'pipe', 'pipe'], detached: true, cwd: aberta });
      const partes = []; let n = 0, motivo = '';
      const junta = b => { if (n < MAX_SAIDA) partes.push(b); n += b.length; }; p.stdout.on('data', junta); p.stderr.on('data', junta);
      const matar = m => { motivo = motivo || m; try { if (win) spawn('taskkill', ['/pid', String(p.pid), '/t', '/f'], { windowsHide: true, stdio: 'ignore' }); else process.kill(-p.pid, 'SIGKILL'); } catch {} };
      const r = setTimeout(() => matar('passou de ' + Math.round(tempo / 1000) + ' segundos e foi parado'), tempo), cancela = () => matar('cancelado'); if (sinal) sinal.addEventListener('abort', cancela, { once: true });
      const fim = () => { clearTimeout(r); if (sinal) sinal.removeEventListener('abort', cancela); };
      p.on('error', e => { fim(); rej(new Error('Não consegui rodar o comando: ' + e.message)); });
      p.on('close', codigo => { fim(); res({ codigo, saida: Buffer.concat(partes).toString('utf8').slice(0, MAX_SAIDA), ...(motivo ? { motivo } : {}) }); });
    });
  }
  return { real, verPasta, lerArquivo, rodar };
}
module.exports = { criarMaquina, dentroDe };
