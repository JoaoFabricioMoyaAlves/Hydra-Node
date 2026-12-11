/*
 * Hidra: programa de computador (Electron).
 * Criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026.
 * © 2026 João Fabrício Moya Alves. Licença MIT: este aviso deve ser mantido
 * em todas as cópias ou partes substanciais do software (ver LICENSE e AUTORIA.md).
 */
'use strict';

const { app, BrowserWindow, Menu, dialog, shell, protocol, net } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const AUTORIA = Object.freeze({
  autor: 'João Fabrício Moya Alves',
  local: 'Pacaembu, SP, Brasil',
  criado: '2026',
  repositorio: 'https://github.com/JoaoFabricioMoyaAlves/project-hidra-beta',
});

const RAIZ = path.join(__dirname, '..');
const APP_DIR = path.join(RAIZ, 'app');
const ESQUEMA = 'hidra';
const ORIGEM = `${ESQUEMA}://app`;
const CDN = 'https://cdn.jsdelivr.net/npm/';

/* Bibliotecas 3D que o app pedia ao CDN: aqui vêm de dentro do programa, sem internet. */
const PACOTES = {
  three: path.join(RAIZ, 'vendor', 'three'),
  '@pixiv/three-vrm': path.join(RAIZ, 'vendor', '@pixiv', 'three-vrm'),
  '@pixiv/three-vrm-animation': path.join(RAIZ, 'vendor', '@pixiv', 'three-vrm-animation'),
};

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.vrm': 'application/octet-stream',
};

protocol.registerSchemesAsPrivileged([
  { scheme: ESQUEMA, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

function lerInfoBuild() {
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, 'build-info.json'), 'utf8'));
  } catch {
    return { data: 'versão de desenvolvimento' };
  }
}

const pastaPersonagens = () => path.join(app.getPath('userData'), 'personagens');

/* Resolve um caminho dentro de uma pasta, recusando qualquer coisa que saia dela. */
function dentro(base, relativo) {
  const alvo = path.resolve(base, relativo);
  return alvo === base || alvo.startsWith(base + path.sep) ? alvo : null;
}

function resposta(corpo, tipo, status = 200) {
  return new Response(corpo, { status, headers: { 'content-type': tipo } });
}

async function servir(request) {
  const url = new URL(request.url);
  const caminho = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';

  /* Bibliotecas embutidas: /_npm/<pacote>@<versão>/<arquivo> */
  if (caminho.startsWith('_npm/')) {
    const m = caminho.slice(5).match(/^((?:@[^/]+\/)?[^@/]+)@[^/]+\/(.+)$/);
    const base = m && PACOTES[m[1]];
    const arquivo = base && dentro(base, m[2]);
    if (!arquivo || !fs.existsSync(arquivo)) return resposta('', 'text/plain', 404);
    return resposta(fs.readFileSync(arquivo), TIPOS[path.extname(arquivo)] || 'application/octet-stream');
  }

  /* Personagens .vrm do usuário: pasta "personagens" nos dados do programa */
  if (caminho === 'vrm/lista.json') {
    let nomes = [];
    try { nomes = fs.readdirSync(pastaPersonagens()).filter((n) => n.toLowerCase().endsWith('.vrm')); } catch {}
    return resposta(JSON.stringify(nomes), TIPOS['.json']);
  }
  if (caminho.startsWith('vrm/')) {
    const arquivo = dentro(pastaPersonagens(), caminho.slice(4));
    if (!arquivo || !fs.existsSync(arquivo)) return resposta('', 'text/plain', 404);
    return resposta(fs.readFileSync(arquivo), TIPOS['.vrm']);
  }

  const arquivo = dentro(APP_DIR, caminho);
  if (!arquivo || !fs.existsSync(arquivo) || fs.statSync(arquivo).isDirectory()) return resposta('', 'text/plain', 404);
  const ext = path.extname(arquivo).toLowerCase();
  if (ext === '.html') {
    /* Troca o CDN pelas bibliotecas embutidas, sem mudar os arquivos do app. */
    const html = fs.readFileSync(arquivo, 'utf8').split(CDN).join('/_npm/');
    return resposta(html, TIPOS['.html']);
  }
  return net.fetch(pathToFileURL(arquivo).toString());
}

function mostrarSobre(janela) {
  const info = lerInfoBuild();
  dialog.showMessageBox(janela, {
    type: 'info',
    title: 'Sobre a Hidra',
    message: `Hidra ${app.getVersion()}`,
    detail:
      `Criado por ${AUTORIA.autor}\n` +
      `${AUTORIA.local} - ${AUTORIA.criado}\n\n` +
      `Versão gerada em: ${info.data}\n\n` +
      `© ${AUTORIA.criado} ${AUTORIA.autor}. Software livre sob a licença MIT.\n` +
      `${AUTORIA.repositorio}`,
    buttons: ['OK', 'Ver no GitHub'],
    noLink: true,
  }).then(({ response }) => { if (response === 1) shell.openExternal(AUTORIA.repositorio); });
}

function montarMenu(janela) {
  const modelo = [
    { label: 'Arquivo', submenu: [{ role: 'quit', label: 'Sair' }] },
    {
      label: 'Exibir',
      submenu: [
        { role: 'reload', label: 'Recarregar' },
        { role: 'togglefullscreen', label: 'Tela cheia' },
        { type: 'separator' },
        { role: 'zoomIn', label: 'Aumentar' },
        { role: 'zoomOut', label: 'Diminuir' },
        { role: 'resetZoom', label: 'Tamanho original' },
        { type: 'separator' },
        { role: 'toggleDevTools', label: 'Ferramentas do desenvolvedor' },
      ],
    },
    {
      label: 'Ajuda',
      submenu: [
        {
          label: 'Abrir pasta de personagens (.vrm)',
          click: () => { fs.mkdirSync(pastaPersonagens(), { recursive: true }); shell.openPath(pastaPersonagens()); },
        },
        { label: 'Procurar atualizações', click: () => procurarAtualizacoes(janela, true) },
        { type: 'separator' },
        { label: 'Sobre a Hidra', click: () => mostrarSobre(janela) },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(modelo));
}

function procurarAtualizacoes(janela, avisarSeNada = false) {
  if (!app.isPackaged) {
    if (avisarSeNada) dialog.showMessageBox(janela, { message: 'Atualizações só funcionam no programa instalado.' });
    return;
  }
  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.removeAllListeners();
  autoUpdater.on('update-downloaded', (ev) => {
    dialog.showMessageBox(janela, {
      type: 'info',
      title: 'Atualização pronta',
      message: `A Hidra ${ev.version} foi baixada.`,
      detail: 'Ela será instalada quando você fechar o programa. Quer reiniciar agora?',
      buttons: ['Reiniciar agora', 'Depois'],
    }).then(({ response }) => { if (response === 0) autoUpdater.quitAndInstall(); });
  });
  autoUpdater.on('update-not-available', () => {
    if (avisarSeNada) dialog.showMessageBox(janela, { message: 'Você já está na versão mais recente da Hidra.' });
  });
  autoUpdater.on('error', (erro) => {
    if (avisarSeNada) dialog.showMessageBox(janela, { type: 'warning', message: 'Não foi possível procurar atualizações agora.', detail: String(erro && erro.message || erro) });
  });
  autoUpdater.checkForUpdates().catch(() => {});
}

function criarJanela() {
  const janela = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#05080a',
    title: 'Hidra',
    icon: path.join(APP_DIR, 'img', 'logo.png'),
    show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  janela.once('ready-to-show', () => janela.show());

  /* Links externos abrem no navegador do usuário, nunca dentro do programa. */
  janela.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  janela.webContents.on('will-navigate', (ev, url) => {
    if (!url.startsWith(ORIGEM)) { ev.preventDefault(); if (/^https?:\/\//.test(url)) shell.openExternal(url); }
  });

  montarMenu(janela);
  janela.loadURL(`${ORIGEM}/index.html`);
  return janela;
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let principal = null;
  app.on('second-instance', () => {
    if (principal) { if (principal.isMinimized()) principal.restore(); principal.focus(); }
  });
  app.setAppUserModelId('br.com.joaofabriciomoyaalves.hidra');
  app.whenReady().then(() => {
    protocol.handle(ESQUEMA, servir);
    principal = criarJanela();
    setTimeout(() => procurarAtualizacoes(principal), 5000);
  });
  app.on('window-all-closed', () => app.quit());
}
