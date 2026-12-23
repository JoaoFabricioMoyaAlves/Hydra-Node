/*
 * Hydra Node: programa de computador (Electron).
 * Criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026.
 * © 2026 João Fabrício Moya Alves. Licença MIT: este aviso deve ser mantido
 * em todas as cópias ou partes substanciais do software (ver LICENSE e AUTORIA.md).
 */
'use strict';

const { app, BrowserWindow, Menu, dialog, shell, protocol, net, safeStorage, utilityProcess, screen } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { criarNucleo } = require('../nucleo/index.js');
const { criarExecutorPrograma } = require('../nucleo/executor-programa.js');
const { criarExecutorSandbox, ESQUEMA_AGENTE } = require('./executor-sandbox.js');
const idioma = require('../app/idioma.js'), { T } = idioma; /* menus e janelas do sistema, no idioma escolhido em Configurações */

const AUTORIA = Object.freeze({
  autor: 'João Fabrício Moya Alves',
  local: 'Pacaembu, SP, Brasil',
  criado: '2026',
  repositorio: 'https://github.com/JoaoFabricioMoyaAlves/Hydra-Node',
});

const RAIZ = path.join(__dirname, '..');
const APP_DIR = path.join(RAIZ, 'app');
const ESQUEMA = 'hidra';
const ORIGEM = `${ESQUEMA}://app`;
/* O nome mudou de Hidra para Hydra Node, mas os dados continuam na mesma pasta: quem já usava não perde nada. */
if (!app.commandLine.hasSwitch('user-data-dir')) app.setPath('userData', path.join(app.getPath('appData'), 'Hidra'));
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
  '.ttf': 'font/ttf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.vrm': 'application/octet-stream',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

protocol.registerSchemesAsPrivileged([
  { scheme: ESQUEMA, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
  { scheme: ESQUEMA_AGENTE, privileges: { standard: true, secure: true } },
]);

function lerInfoBuild() {
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, 'build-info.json'), 'utf8'));
  } catch {
    return { data: 'versão de desenvolvimento' };
  }
}

const pastaPersonagens = () => path.join(app.getPath('userData'), 'personagens');
const pastaAgentes = () => path.join(app.getPath('userData'), 'agentes');

/* A interface só fala com o próprio programa: nem um erro nela consegue mandar dados para fora. */
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self' data: blob:; worker-src 'self' blob:; frame-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";

/* ---------- Núcleo: cofre, IA, agentes e mesa ---------- */
let nucleo = null, principal = null;
/* a chave-mestra do cofre é protegida pela conta do Windows (DPAPI) */
const protetor = {
  proteger(b) { if (!safeStorage.isEncryptionAvailable()) throw new Error('O sistema não oferece proteção para o cofre.'); return safeStorage.encryptString(b.toString('base64')); },
  abrir: (b) => Buffer.from(safeStorage.decryptString(b), 'base64'),
};
function ligarNucleo() {
  const dados = app.getPath('userData');
  fs.mkdirSync(pastaAgentes(), { recursive: true });
  nucleo = criarNucleo({
    pastaDados: dados, protetor,
    /* todos moram na mesma pasta, a do usuário. A que vem no programa é só a origem do Diretor e dos agentes prontos */
    pastasAgentes: [{ caminho: pastaAgentes(), oficial: false }], pastaProntos: path.join(RAIZ, 'agentes'), pastaModelos: path.join(RAIZ, 'modelos'), lixeira: (pasta) => shell.trashItem(pasta),
    executores: { js: criarExecutorSandbox(), programa: criarExecutorPrograma({ comandos: { node: { arquivo: process.execPath, env: { ELECTRON_RUN_AS_NODE: '1' } } } }) },
    emitir: (ev) => { if (principal && !principal.isDestroyed()) principal.webContents.send('hidra:evento', ev); },
  });
  nucleo.iniciar().catch((e) => console.error('núcleo:', e.message));
}
/* ---- voz e ouvido do Diretor (Kokoro e Whisper), num processo à parte: ver ia-local.js ---- */
let iaLocal = null, iaN = 0; const iaEspera = new Map();
const pastaIa = () => path.join(app.getPath('userData'), 'modelos-ia');
const LINGUA_OUVIDO = { pt: 'portuguese', en: 'english', de: 'german', ru: 'russian', ja: 'japanese' };
function ia() {
  if (iaLocal) return iaLocal;
  fs.mkdirSync(pastaIa(), { recursive: true });
  const p = iaLocal = utilityProcess.fork(path.join(__dirname, 'ia-local.js'), [], { serviceName: 'Hydra Node - voz' });
  p.on('message', (m) => {
    if (m.tipo === 'progresso') { if (principal && !principal.isDestroyed()) principal.webContents.send('hidra:evento', { canal: 'voz', qual: m.qual, pct: m.pct, mb: m.mb }); return; }
    const e = iaEspera.get(m.id); if (!e) return; iaEspera.delete(m.id); if (m.erro) e.rej(new Error(m.erro)); else e.res(m.valor);
  });
  p.on('exit', () => { if (iaLocal === p) iaLocal = null; for (const e of iaEspera.values()) e.rej(new Error('A voz parou. Tente de novo.')); iaEspera.clear(); });
  return p;
}
const pedirIa = (tipo, d) => new Promise((res, rej) => { const id = ++iaN; iaEspera.set(id, { res, rej }); ia().postMessage({ ...d, id, tipo, pasta: pastaIa() }); });
const VOZ = {
  vozEstado: () => ({ fala: fs.existsSync(path.join(pastaIa(), 'pronto-fala')), ouvido: fs.existsSync(path.join(pastaIa(), 'pronto-ouvido')) }),
  vozPreparar: (q) => { if (q !== 'fala' && q !== 'ouvido') throw new Error('Modelo desconhecido.'); return pedirIa('preparar', { qual: q }); },
  vozFalar: (t, voz, vel, vez) => pedirIa('falar', { texto: String(t || '').slice(0, 600), voz: String(voz || ''), velocidade: Number(vel) || 1, vez: Number(vez) || 0 }),
  vozCalar: (vez) => { if (iaLocal) iaLocal.postMessage({ tipo: 'calar', vez: Number(vez) || 0 }); return true; },
  vozOuvir: (a, lingua) => { if (!(a instanceof Float32Array)) throw new Error('Não consegui ouvir.'); return pedirIa('ouvir', { audio: a, lingua: LINGUA_OUVIDO[String(lingua || '').slice(0, 2)] || null }); },
  /* desligou as duas opções: o processo sai e devolve a memória */
  vozDesligar: () => { if (iaLocal) iaLocal.kill(); return true; },
};

/* da interface só passam textos, e só os campos esperados. Caminho nunca: quem escolhe é o seletor do sistema, aberto aqui */
const textos = (o, ...campos) => Object.fromEntries(campos.filter((c) => o && typeof o === 'object' && typeof o[c] === 'string').map((c) => [c, o[c].slice(0, 200)]));
const CHAMADAS = {
  estado: () => nucleo.estado(), conversa: (c) => nucleo.conversa(c), conversar: (c, t, im) => nucleo.conversar(String(c), t, im), cancelar: (c) => nucleo.cancelar(String(c)), opinar: (id) => nucleo.opinar(String(id)),
  definirChave: (v) => nucleo.definirChave(v), apagarChave: () => nucleo.apagarChave(), apagarSegredo: (n) => nucleo.apagarSegredo(n), guardarSegredo: (n, v) => nucleo.guardarSegredo(n, v),
  modelos: () => nucleo.modelos(), definirModelo: (m) => nucleo.definirModelo(m && String(m)),
  definirIdioma: (id) => { nucleo.definirIdioma(String(id)); if (idioma.atual() !== id) { idioma.usar(String(id)); montarMenu(principal); } return true; },
  ligarIa: (id, onde) => nucleo.ligarIa(String(id), typeof onde === 'string' ? onde.slice(0, 200) : ''), desligarIa: (id) => nucleo.desligarIa(String(id)),
  habitats: () => nucleo.habitats(), escolherHabitat: (id, ref) => nucleo.escolherHabitat(id, ref),
  procurarAgentes: () => nucleo.procurarAgentes(), abrirPastaAgentes: async (id) => { await shell.openPath(id === 'ceo' ? path.join(pastaAgentes(), 'diretor') : id == null ? pastaAgentes() : nucleo.agentes.pega(String(id)).pasta); return true; },
  aprovar: (id, imp) => nucleo.aprovar(String(id), String(imp)), revogar: (id) => nucleo.revogar(String(id)), pausar: (id, s) => nucleo.pausar(String(id), !!s), configurar: (id, d) => nucleo.configurar(String(id), d),
  candles: (p) => nucleo.candles(p || {}), mesa: (m) => nucleo.mesa(m),
  mudarGrafico: (id, p) => nucleo.mudarGrafico(String(id), textos(p, 'agente')), removerGrafico: (id) => nucleo.removerGrafico(String(id)),
  instalarPronto: (id) => nucleo.instalarPronto(String(id)),
  responder: (id, r) => nucleo.responder(String(id), { sim: !!(r && r.sim === true), ...(r && typeof r.comentario === 'string' ? { comentario: r.comentario } : {}) }),
  instalarZip: async () => {
    const r = await dialog.showOpenDialog(principal, { title: T('Instalar agente'), properties: ['openFile'], filters: [{ name: T('Agente do Hydra Node (.zip)'), extensions: ['zip'] }] });
    return r.canceled || !r.filePaths[0] ? null : nucleo.instalarZip(r.filePaths[0]);
  },
  removerAgente: (id) => nucleo.removerAgente(String(id)),
  atualizacao: () => infoAtualizacao(), procurarAtualizacao: () => { procurarAtualizacoes(principal); return infoAtualizacao(); }, reiniciarParaAtualizar: () => reiniciarParaAtualizar(),
  definirAtualizacao: (ligada) => { gravarPrefs({ atualizarSozinho: ligada === true }); mudarAtualizacao({}); if (ligada === true) procurarAtualizacoes(principal); return infoAtualizacao(); },
  ...VOZ,
  janela: () => lerPrefs().janela || 'livre',
  definirJanela: (m) => { const v = String(m || ''); if (!TAMANHOS.includes(v)) throw new Error('Resolução desconhecida.'); gravarPrefs({ janela: v }); aplicarJanela(principal, v); return v; },
  carteiras: () => nucleo.carteiras(), atualizarFuncoes: async (id) => { await nucleo.atualizarFuncoes(String(id)); return true; },
};
/* só a página principal do programa pode chamar o núcleo */
function ligarPonte(janela) {
  const wc = janela.webContents, confere = (e) => e.senderFrame && e.senderFrame === wc.mainFrame && e.senderFrame.url.startsWith(ORIGEM + '/');
  wc.ipc.on('hidra:inicial', (e) => { e.returnValue = confere(e) ? nucleo.estado() : null; });
  for (const [nome, fn] of Object.entries(CHAMADAS)) wc.ipc.handle('hidra:' + nome, async (e, ...a) => {
    if (!confere(e)) return { erro: 'Pedido recusado.' };
    try { const v = await fn(...a); return { valor: v === undefined ? null : v }; } catch (x) { const t = String((x && x.message) || x); return { erro: nucleo ? nucleo.filtro.limpar(t) : t }; }
  });
}

/* Resolve um caminho dentro de uma pasta, recusando qualquer coisa que saia dela. */
function dentro(base, relativo) {
  const alvo = path.resolve(base, relativo);
  return alvo === base || alvo.startsWith(base + path.sep) ? alvo : null;
}

function resposta(corpo, tipo, status = 200) {
  return new Response(corpo, { status, headers: { 'content-type': tipo, ...(tipo === TIPOS['.html'] ? { 'content-security-policy': CSP } : {}) } });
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
    /* vale o primeiro: um .vrm seu em agentes/diretor/modelo3d, depois a pasta de personagens, depois o que vem com o Hydra Node */
    const c = nucleo && nucleo.corpoDoDiretor(); if (c && c.arquivo) nomes[c.padrao ? 'push' : 'unshift']('@diretor');
    return resposta(JSON.stringify(nomes), TIPOS['.json']);
  }
  if (caminho.startsWith('vrm/')) {
    const arquivo = caminho === 'vrm/@diretor' ? nucleo && nucleo.corpoDoDiretor().arquivo : dentro(pastaPersonagens(), caminho.slice(4));
    if (!arquivo || !fs.existsSync(arquivo)) return resposta('', 'text/plain', 404);
    return resposta(fs.readFileSync(arquivo), TIPOS['.vrm']);
  }

  /* Personagem que veio no pacote de um agente: o pedido traz só o id; qual arquivo é, e se pode ser lido, o núcleo decide */
  if (caminho.startsWith('personagem/')) {
    const id = caminho.slice(11); if (!/^[a-z][a-z0-9-]{1,31}$/.test(id) || !nucleo) return resposta('', 'text/plain', 404);
    try { return resposta(await nucleo.personagem(id), TIPOS['.vrm']); } catch { return resposta('', 'text/plain', 404); }
  }

  /* Construção de um agente: habitat/<construção>/<versão>/<arquivo>. A versão só evita cache velho; o núcleo procura o arquivo numa lista, nunca no disco */
  if (caminho.startsWith('habitat/')) {
    const m = /^habitat\/((?:agente|pronto)\.[a-z][a-z0-9-]{1,31})\/[0-9a-f]+\/(.+)$/.exec(caminho);
    try { const { bytes, tipo } = nucleo.habitat(m[1], m[2]); return resposta(bytes, tipo); } catch { return resposta('', 'text/plain', 404); }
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
    title: T('Sobre o Hydra Node'),
    message: `Hydra Node ${app.getVersion()}`,
    detail:
      T(`Criado por ${AUTORIA.autor}`) + '\n' +
      `${AUTORIA.local} - ${AUTORIA.criado}\n\n` +
      T(`Versão gerada em: ${info.data}`) + '\n\n' +
      T(`© ${AUTORIA.criado} ${AUTORIA.autor}. Software livre sob a licença MIT.`) + '\n' +
      `${AUTORIA.repositorio}`,
    buttons: ['OK', T('Ver no GitHub')],
    noLink: true,
  }).then(({ response }) => { if (response === 1) shell.openExternal(AUTORIA.repositorio); });
}

function montarMenu(janela) {
  const modelo = [
    { label: T('Arquivo'), submenu: [{ role: 'quit', label: T('Sair') }] },
    {
      label: T('Exibir'),
      submenu: [
        { role: 'reload', label: T('Recarregar') },
        { role: 'togglefullscreen', label: T('Tela cheia') },
        { type: 'separator' },
        { role: 'zoomIn', label: T('Aumentar') },
        { role: 'zoomOut', label: T('Diminuir') },
        { role: 'resetZoom', label: T('Tamanho original') },
        { type: 'separator' },
        { role: 'toggleDevTools', label: T('Ferramentas do desenvolvedor') },
      ],
    },
    {
      label: T('Ajuda'),
      submenu: [
        {
          label: T('Abrir pasta de personagens (.vrm)'),
          click: () => { fs.mkdirSync(pastaPersonagens(), { recursive: true }); shell.openPath(pastaPersonagens()); },
        },
        { label: T('Abrir pasta de agentes'), click: () => shell.openPath(pastaAgentes()) },
        { label: T('Procurar atualizações'), click: () => procurarAtualizacoes(janela, true) },
        { type: 'separator' },
        { label: T('Sobre o Hydra Node'), click: () => mostrarSobre(janela) },
      ],
    },
  ];
  /* o menu não aparece: fica só pelos atalhos (F11, Ctrl+R, zoom) */
  Menu.setApplicationMenu(Menu.buildFromTemplate(modelo));
  if (janela && !janela.isDestroyed()) janela.setMenuBarVisibility(false);
}

/* ---------- Atualizações ----------
   Com a atualização automática ligada (o padrão), o programa procura uma versão nova ao abrir e a cada 6 horas,
   baixa sem atrapalhar e instala sozinho quando você fecha. A escolha fica em preferencias.json, na pasta de dados. */
const arqPrefs = () => path.join(app.getPath('userData'), 'preferencias.json');
function lerPrefs() { try { return { atualizarSozinho: true, ...JSON.parse(fs.readFileSync(arqPrefs(), 'utf8')) }; } catch { return { atualizarSozinho: true }; } }
function gravarPrefs(muda) { fs.writeFileSync(arqPrefs(), JSON.stringify({ ...lerPrefs(), ...muda }, null, 1)); }
const ATUALIZA = { estado: 'parado', nova: null, progresso: 0 };
let atualizador = null, pedidoMenu = false;
const infoAtualizacao = () => ({ versao: app.getVersion(), instalado: app.isPackaged, ligada: lerPrefs().atualizarSozinho, ...ATUALIZA });
function mudarAtualizacao(muda) {
  Object.assign(ATUALIZA, muda);
  if (principal && !principal.isDestroyed()) principal.webContents.send('hidra:evento', { canal: 'atualizacao', atualizacao: infoAtualizacao() });
}
function procurarAtualizacoes(janela, menu = false) {
  if (!app.isPackaged) {
    if (menu) dialog.showMessageBox(janela, { message: T('Atualizações só funcionam no programa instalado.') });
    return;
  }
  if (menu) pedidoMenu = true;
  if (ATUALIZA.estado === 'procurando' || ATUALIZA.estado === 'baixando') return;
  if (ATUALIZA.estado === 'pronta') { if (menu) avisarPronta(janela); return; }
  if (!atualizador) {
    atualizador = require('electron-updater').autoUpdater;
    atualizador.autoDownload = true;
    atualizador.autoInstallOnAppQuit = true; /* baixada, ela entra sozinha quando o programa fecha */
    atualizador.on('checking-for-update', () => mudarAtualizacao({ estado: 'procurando' }));
    atualizador.on('update-available', (i) => mudarAtualizacao({ estado: 'baixando', nova: i.version, progresso: 0 }));
    atualizador.on('download-progress', (p) => mudarAtualizacao({ progresso: Math.round(p.percent || 0) }));
    atualizador.on('update-not-available', () => {
      mudarAtualizacao({ estado: 'em-dia' });
      if (pedidoMenu) { pedidoMenu = false; dialog.showMessageBox(principal, { message: T('Você já está na versão mais recente do Hydra Node.') }); }
    });
    atualizador.on('update-downloaded', (i) => {
      mudarAtualizacao({ estado: 'pronta', nova: i.version, progresso: 100 });
      if (pedidoMenu) { pedidoMenu = false; avisarPronta(principal); }
    });
    atualizador.on('error', (erro) => {
      mudarAtualizacao({ estado: 'erro' });
      if (pedidoMenu) { pedidoMenu = false; dialog.showMessageBox(principal, { type: 'warning', message: T('Não foi possível procurar atualizações agora.'), detail: String(erro && erro.message || erro) }); }
    });
  }
  atualizador.checkForUpdates().catch(() => {});
}
function avisarPronta(janela) {
  dialog.showMessageBox(janela, {
    type: 'info',
    title: T('Atualização pronta'),
    message: T(`O Hydra Node ${ATUALIZA.nova} foi baixado.`),
    detail: T('Ele será instalado quando você fechar o programa. Quer reiniciar agora?'),
    buttons: [T('Reiniciar agora'), T('Depois')],
  }).then(({ response }) => { if (response === 0) reiniciarParaAtualizar(); });
}
function reiniciarParaAtualizar() { if (ATUALIZA.estado === 'pronta' && atualizador) atualizador.quitAndInstall(true, true); return true; }

/* Resolução da janela, escolhida nas Configurações e lembrada para a próxima vez */
const TAMANHOS = ['livre', '1280x720', '1600x900', '1920x1080', 'maximizada', 'cheia'];
function aplicarJanela(j, modo) {
  if (!j || j.isDestroyed() || !TAMANHOS.includes(modo)) return;
  if (modo !== 'cheia' && j.isFullScreen()) j.setFullScreen(false);
  if (modo === 'cheia') { j.setFullScreen(true); return; }
  if (modo === 'maximizada') { j.maximize(); return; }
  if (modo === 'livre') return;
  if (j.isMaximized()) j.unmaximize();
  const [w, h] = modo.split('x').map(Number), area = screen.getDisplayMatching(j.getBounds()).workAreaSize;
  j.setSize(Math.min(w, area.width), Math.min(h, area.height)); j.center();
}

function criarJanela() {
  const janela = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#05080a',
    title: 'Hydra Node',
    icon: path.join(APP_DIR, 'img', 'logo.png'),
    show: false,
    /* sem a barra do Windows: o fundo do app vai até a borda, e só os botões da janela ficam por cima */
    titleBarStyle: 'hidden', titleBarOverlay: { color: 'rgba(0,0,0,0)', symbolColor: '#e8ecf2', height: 34 },
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, autoplayPolicy: 'no-user-gesture-required', preload: path.join(__dirname, 'preload.js') }, /* a trilha sonora começa sem esperar um clique */
  });
  ligarPonte(janela);
  janela.on('closed', () => app.quit()); /* os agentes rodam em janelas invisíveis: sem isto o programa não fecharia */
  janela.once('ready-to-show', () => { aplicarJanela(janela, lerPrefs().janela || 'livre'); janela.show(); });

  /* Links externos abrem no navegador do usuário, nunca dentro do programa. */
  janela.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  janela.webContents.on('will-navigate', (ev, url) => {
    if (!url.startsWith(ORIGEM + '/')) { ev.preventDefault(); if (/^https?:\/\//.test(url)) shell.openExternal(url); }
  });

  montarMenu(janela);
  janela.loadURL(`${ORIGEM}/index.html`);
  return janela;
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (principal) { if (principal.isMinimized()) principal.restore(); principal.focus(); }
  });
  app.setAppUserModelId('br.com.joaofabriciomoyaalves.hidra');
  app.whenReady().then(() => {
    protocol.handle(ESQUEMA, servir);
    try { ligarNucleo(); } catch (e) { dialog.showErrorBox('O Hydra Node não conseguiu abrir', 'Não consegui abrir os dados em ' + app.getPath('userData') + '.\n\n' + e.message); app.exit(1); return; }
    idioma.usar(nucleo.idioma());
    principal = criarJanela();
    const sozinho = () => { if (lerPrefs().atualizarSozinho) procurarAtualizacoes(principal); };
    setTimeout(sozinho, 5000); setInterval(sozinho, 6 * 60 * 60 * 1000);
  });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => { if (nucleo) { nucleo.encerrar(); nucleo = null; } });
}
