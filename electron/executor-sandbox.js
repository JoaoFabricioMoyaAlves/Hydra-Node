'use strict';
/*
 * Executor de agentes em JavaScript. Cada agente roda numa página invisível, em processo próprio, dentro do
 * sandbox do Chromium: sem arquivos, sem Node e sem rede. A única saída é a ponte com a base (preload-agente.js).
 * Os arquivos do agente são servidos da cópia em memória que o usuário aprovou.
 */
const { BrowserWindow, session } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const ESQUEMA_AGENTE = 'hidra-agente';
const SDK = path.join(__dirname, '..', 'app', 'sdk');
const BASE = { 'grafico.js': 'hidra-grafico.js', 'indicadores.js': 'hidra-indicadores.js', 'analise.js': 'hidra-analise.js', 'agente.js': 'hidra-agente.js' };
const CSP = "default-src 'none'; script-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; webrtc 'block'";
let seq = 0;

function criarExecutorSandbox({ registrar = () => {} } = {}) {
  return {
    async iniciar({ id, manifesto, arquivos, aoPedir, aoSair }) {
      const origem = ESQUEMA_AGENTE + '://' + id, ses = session.fromPartition('agente-' + id + '-' + (++seq), { cache: false });
      const pagina = '<!DOCTYPE html><meta charset="utf-8"><title>' + id + '</title>' + Object.keys(BASE).map(n => '<script src="/_base/' + n + '"></script>').join('') + '<script type="module" src="/' + manifesto.execucao.entrada + '"></script>';
      const resp = (corpo, tipo, status) => new Response(corpo, { status: status || 200, headers: { 'content-type': tipo + '; charset=utf-8', 'content-security-policy': CSP, 'x-content-type-options': 'nosniff' } });
      ses.protocol.handle(ESQUEMA_AGENTE, req => {
        const u = new URL(req.url), c = decodeURIComponent(u.pathname).slice(1);
        if (u.hostname !== id) return resp('', 'text/plain', 404);
        if (!c) return resp(pagina, 'text/html');
        if (c.startsWith('_base/')) { const n = BASE[c.slice(6)]; return n ? resp(fs.readFileSync(path.join(SDK, n)), 'text/javascript') : resp('', 'text/plain', 404); }
        const b = arquivos.get(c); if (!b) return resp('', 'text/plain', 404);
        return resp(b, /\.m?js$/.test(c) ? 'text/javascript' : c.endsWith('.json') ? 'application/json' : 'text/plain');
      });
      /* três barreiras para a rede: CSP, bloqueio de pedidos e proxy que não existe */
      ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !d.url.startsWith(origem + '/') }));
      await ses.setProxy({ mode: 'fixed_servers', proxyRules: 'http://127.0.0.1:9', proxyBypassRules: '<-loopback>' });
      ses.setPermissionRequestHandler((w, p, cb) => cb(false)); ses.setPermissionCheckHandler(() => false);
      ses.on('will-download', e => e.preventDefault());

      const jan = new BrowserWindow({ show: false, width: 200, height: 200, webPreferences: { session: ses, preload: path.join(__dirname, 'preload-agente.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, webgl: false, images: false, spellcheck: false, devTools: false } });
      const wc = jan.webContents, esperando = new Map(); let n = 0, vivo = true, falha = '';
      wc.setWebRTCIPHandlingPolicy('disable_non_proxied_udp'); wc.setAudioMuted(true);
      wc.setWindowOpenHandler(() => ({ action: 'deny' }));
      wc.on('will-navigate', e => e.preventDefault()); wc.on('will-frame-navigate', e => { if (!e.url.startsWith(origem + '/')) e.preventDefault(); });
      const limpar = msg => { vivo = false; esperando.forEach(w => { clearTimeout(w.tempo); w.rej(new Error(msg)); }); esperando.clear(); if (!jan.isDestroyed()) jan.destroy(); };
      const cair = motivo => { if (!vivo) return; limpar('O agente parou.'); aoSair(motivo); };
      wc.on('render-process-gone', (e, d) => cair('O agente caiu (' + d.reason + ').'));
      wc.on('unresponsive', () => cair('O agente travou.'));
      wc.ipc.handle('agente:pedir', async (e, metodo, params) => {
        if (!vivo) return { erro: 'O agente foi parado.' };
        try { const v = await aoPedir(String(metodo), params && typeof params === 'object' ? params : {}); return { valor: v === undefined ? null : v }; }
        catch (x) { return { erro: String(x && x.message || x) }; }
      });
      wc.ipc.on('agente:resposta', (e, r) => { const w = r && esperando.get(r.n); if (!w) return; esperando.delete(r.n); clearTimeout(w.tempo); if (r.erro != null) w.rej(new Error(String(r.erro).slice(0, 500))); else w.res(r.valor); });
      wc.ipc.on('agente:falha', (e, t) => { falha = falha || String(t).slice(0, 300); registrar(id, falha); });

      try { await jan.loadURL(origem + '/'); } catch (e) { limpar('O agente não carregou.'); throw new Error('O agente não carregou: ' + e.message); }
      if (falha) { const f = falha; limpar('O agente não carregou.'); throw new Error('Erro no código do agente: ' + f); }
      return {
        chamar: (metodo, params, ms = 30e3) => new Promise((res, rej) => {
          if (!vivo) return rej(new Error('O agente parou.'));
          const k = ++n, tempo = setTimeout(() => { esperando.delete(k); rej(new Error('O agente demorou demais para responder.')); }, ms);
          esperando.set(k, { res, rej, tempo }); wc.send('agente:chamar', { n: k, metodo, params: params || {} });
        }),
        parar() { if (vivo) limpar('O agente foi parado.'); },
      };
    },
  };
}
module.exports = { criarExecutorSandbox, ESQUEMA_AGENTE };
