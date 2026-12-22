/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/*
 * Voz e ouvido do Diretor, neste computador, num processo à parte (utilityProcess) para não travar a tela nem o 3D.
 *  - fala: Kokoro-82M (Apache 2.0) lê as respostas em voz alta, em inglês;
 *  - ouvido: Whisper base (MIT) transforma o que o usuário fala no microfone em texto, nos idiomas do app.
 * Os modelos só são baixados quando o usuário liga a opção, e ficam na pasta de dados do programa. Nada do que a pessoa
 * fala ou do que o Diretor responde sai do computador.
 */
const fs = require('node:fs'), path = require('node:path');

const MODELOS = {
  fala: { repo: 'onnx-community/Kokoro-82M-v1.0-ONNX' },
  ouvido: { repo: 'onnx-community/whisper-base' },
};
const VOZES = new Set(['af_nicole', 'am_michael']);
const LINGUAS = new Set(['portuguese', 'english', 'german', 'russian', 'japanese']);
let libs = null, fila = Promise.resolve(), calado = 0; /* falas pedidas antes do último "calar" não são geradas */
const carregando = {};

async function bibliotecas(pasta) {
  if (!libs) libs = { t: await import('@huggingface/transformers'), k: await import('kokoro-js') };
  libs.t.env.cacheDir = pasta;
  libs.t.env.allowLocalModels = false;
  return libs;
}
/** O download vem em vários arquivos: soma tudo para dar uma porcentagem só. */
function medidor(qual) {
  const arqs = new Map(); let ultimo = -1;
  return (p) => {
    if (p.status !== 'progress' || !p.total) return;
    arqs.set(p.file, [p.loaded || 0, p.total]);
    let feito = 0, total = 0; for (const [f, t] of arqs.values()) { feito += f; total += t; }
    const pct = Math.floor((feito / total) * 100);
    if (pct !== ultimo) { ultimo = pct; process.parentPort.postMessage({ tipo: 'progresso', qual, pct, mb: Math.round(total / 1e6) }); }
  };
}
function preparar(qual, pasta) {
  if (!carregando[qual]) {
    carregando[qual] = (async () => {
      const { t, k } = await bibliotecas(pasta), progress_callback = medidor(qual);
      const m = qual === 'fala'
        ? await k.KokoroTTS.from_pretrained(MODELOS.fala.repo, { dtype: 'fp32', device: 'cpu', progress_callback })
        : await t.pipeline('automatic-speech-recognition', MODELOS.ouvido.repo, { dtype: { encoder_model: 'fp32', decoder_model_merged: 'q8' }, device: 'cpu', progress_callback });
      fs.writeFileSync(path.join(pasta, 'pronto-' + qual), MODELOS[qual].repo);
      return m;
    })();
    carregando[qual].catch(() => { delete carregando[qual]; });
  }
  return carregando[qual];
}

const FAZER = {
  async preparar({ qual, pasta }) {
    if (!MODELOS[qual]) throw new Error('Modelo desconhecido.');
    await preparar(qual, pasta); return true;
  },
  async falar({ texto, voz, velocidade, pasta, vez }) {
    const tts = await preparar('fala', pasta), t = String(texto || '').trim().slice(0, 600);
    if (!t || vez <= calado) return null;
    const a = await tts.generate(t, { voice: VOZES.has(voz) ? voz : 'af_nicole', speed: Math.min(1.3, Math.max(0.7, Number(velocidade) || 1)) });
    return { audio: a.audio, taxa: a.sampling_rate };
  },
  async ouvir({ audio, lingua, pasta }) {
    if (!(audio instanceof Float32Array) || audio.length < 1600 || audio.length > 16000 * 60) throw new Error('Não consegui ouvir: fale por até 1 minuto.');
    const asr = await preparar('ouvido', pasta);
    const r = await asr(audio, { language: LINGUAS.has(lingua) ? lingua : null, task: 'transcribe', chunk_length_s: 30 });
    return String((r && r.text) || '').trim();
  },
};

process.parentPort.on('message', ({ data: m }) => {
  if (m.tipo === 'calar') { calado = Number(m.vez) || 0; return; }
  /* uma coisa por vez: o computador é um só, e a fala precisa sair na ordem */
  fila = fila.then(async () => {
    try { process.parentPort.postMessage({ id: m.id, valor: await FAZER[m.tipo](m) }); }
    catch (e) { process.parentPort.postMessage({ id: m.id, erro: String((e && e.message) || e).slice(0, 300) }); }
  });
});
