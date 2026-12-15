/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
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

function criarExecutorSandbox() {
  return {
    async iniciar({ id, manifesto, arquivos, aoPedir, aoSair, aoDiagnostico = () => {} }) {
      const origem = ESQUEMA_AGENTE + '://' + id, ses = session.fromPartition('agente-' + id + '-' + (++seq), { cache: false });
      const pagina = '<!DOCTYPE html><meta charset="utf-8"><title>' + id + '</title>' + Object.keys(BASE).map(n => '<script src="/_base/' + n + '"></script>').join('') + '<script type="module" src="/_base/carregar.js"></script>';
      /* importa o agente e conta como foi: um erro em qualquer módulo, até num await solto, impede de ficar "ativo" sem rodar */
      const carregar = 'import(' + JSON.stringify('/' + manifesto.execucao.entrada) + ').then(() => hidraPonte.carregou(null), e => hidraPonte.carregou(String(e && e.message || e) || "erro"));';
      const resp = (corpo, tipo, status) => new Response(corpo, { status: status || 200, headers: { 'content-type': tipo + '; charset=utf-8', 'content-security-policy': CSP, 'x-content-type-options': 'nosniff' } });
      let faltou = ''; /* o navegador não diz qual import falhou */
      ses.protocol.handle(ESQUEMA_AGENTE, req => {
        const u = new URL(req.url), c = decodeURIComponent(u.pathname).slice(1);
        if (u.hostname !== id) return resp('', 'text/plain', 404);
        if (!c) return resp(pagina, 'text/html');
        if (c === '_base/carregar.js') return resp(carregar, 'text/javascript');
        if (c.startsWith('_base/')) { const n = BASE[c.slice(6)]; return n ? resp(fs.readFileSync(path.join(SDK, n)), 'text/javascript') : resp('', 'text/plain', 404); }
        const b = arquivos.get(c); if (!b) { faltou = faltou || c; return resp('', 'text/plain', 404); }
        return resp(b, /\.m?js$/.test(c) ? 'text/javascript' : c.endsWith('.json') ? 'application/json' : 'text/plain');
      });
      /* três barreiras para a rede: CSP, bloqueio de pedidos e proxy que não existe */
      ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !d.url.startsWith(origem + '/') }));
      await ses.setProxy({ mode: 'fixed_servers', proxyRules: 'http://127.0.0.1:9', proxyBypassRules: '<-loopback>' });
      ses.setPermissionRequestHandler((w, p, cb) => cb(false)); ses.setPermissionCheckHandler(() => false);
      ses.on('will-download', e => e.preventDefault());

      const jan = new BrowserWindow({ show: false, width: 200, height: 200, webPreferences: { session: ses, preload: path.join(__dirname, 'preload-agente.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, webgl: false, images: false, spellcheck: false, devTools: false } });
      const wc = jan.webContents, esperando = new Map(); let n = 0, vivo = true;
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
      /* erros não tratados, promessas rejeitadas, console.warn e console.error: tudo isso passa pelo console da página */
      wc.on('console-message', e => { if (vivo && !String(e.message).startsWith('Unrecognized Content-Security-Policy directive') /* da nossa página, não do agente */ && (e.level === 'error' || e.level === 'warning')) aoDiagnostico(e.level === 'error' ? 'erro' : 'aviso', String(e.message).slice(0, 2000) + (e.lineNumber && String(e.sourceId).startsWith(origem) && !String(e.sourceId).includes('/_base/') ? ' (' + e.sourceId.slice(origem.length + 1) + ', linha ' + e.lineNumber + ')' : '')); });
      const carregou = new Promise(res => { wc.ipc.on('agente:carregou', (e, t) => res(t == null ? '' : String(t).slice(0, 300))); setTimeout(() => res('o código não terminou de carregar em 20 segundos'), 20e3); });

      try { await jan.loadURL(origem + '/'); } catch (e) { limpar('O agente não carregou.'); throw new Error('O agente não carregou: ' + e.message); }
      const falha = await carregou; if (falha) { limpar('O agente não carregou.'); throw new Error('Erro no código do agente: ' + (faltou ? 'não encontrei o arquivo ' + faltou : falha)); }
      return {
        chamar: (metodo, params, ms = 30e3) => new Promise((res, rej) => {
          if (!vivo) return rej(new Error('O agente parou.'));
          const k = ++n, tempo = setTimeout(() => { esperando.delete(k); rej(new Error('O agente demorou demais para responder.')); }, ms);
          esperando.set(k, { res, rej, tempo }); wc.send('agente:chamar', { n: k, metodo, params: params || {} });
        }),
        avisar(metodo, params) { if (vivo) wc.send('agente:chamar', { n: 0, metodo, params: params || {} }); },
        parar() { if (vivo) limpar('O agente foi parado.'); },
      };
    },
  };
}
module.exports = { criarExecutorSandbox, ESQUEMA_AGENTE };
