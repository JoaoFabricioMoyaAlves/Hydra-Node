/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/*
 * Executor de agentes do tipo "programa" (Python ou Node). Conversa por JSON-RPC 2.0, uma mensagem por linha, em
 * stdin/stdout. NÃO é isolado: o programa roda com as permissões do usuário, e a tela de aprovação diz isso.
 */
const { spawn, execFile } = require('node:child_process');
const path = require('node:path');

const HERDA = ['PATH', 'Path', 'SYSTEMROOT', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMFILES', 'ProgramFiles', 'PROGRAMDATA', 'ProgramData', 'HOME', 'LANG', 'PATHEXT', 'COMSPEC', 'ComSpec'];
const LINHA_MAX = 8 * 1024 * 1024;

function criarExecutorPrograma({ comandos = {} } = {}) {
  return {
    async iniciar({ id, manifesto, pasta, aoPedir, aoSair, aoDiagnostico = () => {} }) {
      const env = { PYTHONDONTWRITEBYTECODE: '1', PYTHONIOENCODING: 'utf-8', PYTHONUNBUFFERED: '1' };
      HERDA.forEach(k => { if (process.env[k] != null) env[k] = process.env[k]; });
      const x = manifesto.execucao, c = comandos[x.comando] || { arquivo: x.comando, env: {} };
      const p = spawn(c.arquivo, [path.join(pasta, x.entrada)], { cwd: pasta, env: { ...env, ...c.env }, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
      const esperando = new Map(); let seq = 0, vivo = true, resto = '', erros = '';
      const mandar = o => { if (vivo && p.stdin.writable) p.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n'); };
      const fim = motivo => { if (!vivo) return; vivo = false; esperando.forEach(w => { clearTimeout(w.tempo); w.rej(new Error('O agente parou.')); }); esperando.clear(); aoSair(motivo); };
      const matar = () => { if (process.platform === 'win32' && p.pid) execFile('taskkill', ['/pid', String(p.pid), '/T', '/F'], () => {}); else p.kill('SIGKILL'); };
      p.stdin.on('error', () => {});
      p.on('error', e => fim(e.code === 'ENOENT' ? 'Não encontrei "' + x.comando + '" neste computador.' : e.message));
      p.on('exit', cod => fim(/^Python was not found|^Python não foi encontrado/m.test(erros) ? 'Não encontrei o Python neste computador. Instale o Python 3 e tente de novo.' : (erros.trim().split('\n').pop() || 'O programa terminou (código ' + cod + ').').slice(0, 300)));
      p.stderr.setEncoding('utf8'); p.stderr.on('data', d => { erros = (erros + d).slice(-4000); d.split('\n').forEach(l => { if (l.trim()) aoDiagnostico('stderr', l); }); });
      p.stdout.setEncoding('utf8'); p.stdout.on('data', d => {
        resto += d; let i;
        while ((i = resto.indexOf('\n')) >= 0) { const l = resto.slice(0, i).trim(); resto = resto.slice(i + 1); if (l) tratar(l); }
        if (resto.length > LINHA_MAX) { fim('O agente mandou uma mensagem grande demais.'); matar(); }
      });
      async function tratar(l) {
        let m; try { m = JSON.parse(l); } catch { aoDiagnostico('aviso', 'linha que não é JSON no stdout: ' + l.slice(0, 200)); return; }
        if (!m || typeof m !== 'object') return;
        if (m.method) {
          try { const r = await aoPedir(String(m.method), m.params || {}); if (m.id != null) mandar({ id: m.id, result: r === undefined ? null : r }); }
          catch (e) { if (m.id != null) mandar({ id: m.id, error: { code: -32000, message: String(e && e.message || e) } }); }
          return;
        }
        const w = esperando.get(m.id); if (!w) return; esperando.delete(m.id); clearTimeout(w.tempo);
        if (m.error) w.rej(new Error(String(m.error.message || 'erro do agente').slice(0, 500))); else w.res(m.result);
      }
      const chamar = (metodo, params, ms = 30e3) => new Promise((res, rej) => {
        if (!vivo) return rej(new Error('O agente parou.'));
        const n = ++seq, tempo = setTimeout(() => { esperando.delete(n); rej(new Error('O agente demorou demais para responder.')); }, ms);
        esperando.set(n, { res, rej, tempo }); mandar({ id: n, method: metodo, params });
      });
      return { chamar, avisar: (metodo, params) => mandar({ method: metodo, params }), parar() { if (!vivo) return; vivo = false; esperando.forEach(w => { clearTimeout(w.tempo); w.rej(new Error('O agente foi parado.')); }); esperando.clear(); matar(); } };
    },
  };
}
module.exports = { criarExecutorPrograma };
