# Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md).
"""Gera os áudios das falas do Diretor (app/som/falas.js) com a Kokoro, em inglês.

A Kokoro (https://huggingface.co/hexgrad/Kokoro-82M) e as vozes dela são Apache 2.0, então os áudios podem ir
no instalador e no repositório. Precisa de Python 3.10 a 3.12 e de:  pip install kokoro soundfile

Uso (os áudios vão para app/som/voz/<nome>/<id>.wav):
  python ferramentas/gerar-voz.py --voz af_nicole --nome nicole --tom -1 --velocidade 0.92
  python ferramentas/gerar-voz.py --voz am_michael --nome michael
  python ferramentas/gerar-voz.py --amostras pasta --vozes "af_nicole;am_michael"   uma amostra de cada voz
Várias vozes separadas por vírgula viram uma mistura (ex.: af_nicole,af_bella).
"""
import argparse, json, pathlib, re

import numpy as np
import soundfile as sf
from kokoro import KPipeline

RAIZ = pathlib.Path(__file__).resolve().parent.parent
FALAS = RAIZ / 'app' / 'som' / 'falas.js'
SAIDA = RAIZ / 'app' / 'som' / 'voz'
TAXA = 24000
# a primeira letra da voz diz o idioma da pronúncia: a = inglês americano, b = britânico, p = português, j = japonês
IDIOMA = {'a': 'a', 'b': 'b', 'p': 'p', 'j': 'j'}


def ler_falas():
    texto = FALAS.read_text(encoding='utf-8')
    return [{'id': i, 'en': json.loads(e)} for i, e in re.findall(r"\{id:'([^']+)',en:(\"(?:[^\"\\]|\\.)*\")", texto)]


def cortar_silencio(a, limite=0.01, folga=0.06):
    """Tira o silêncio do começo e do fim, deixando uma folga curta."""
    alto = np.where(np.abs(a) > limite)[0]
    if not len(alto):
        return a
    f = int(folga * TAXA)
    return a[max(0, alto[0] - f):min(len(a), alto[-1] + f)]


def limpar(a):
    """Tira o chiado: corta graves e agudos fora da voz e abaixa o que fica entre as palavras."""
    esp = np.fft.rfft(a)
    f = np.fft.rfftfreq(len(a), 1 / TAXA)
    ganho = np.clip((f - 70) / 50, 0, 1) * np.clip((7500 - f) / 1500, 0, 1)  # 120 Hz a 6 kHz, com rampas suaves
    a = np.fft.irfft(esp * ganho, len(a))
    jan = int(0.012 * TAXA)
    env = np.sqrt(np.convolve(a * a, np.ones(jan) / jan, mode='same'))
    porta = np.clip((env / (np.max(env) or 1) - 0.02) / 0.04, 0, 1)  # silêncio entre palavras vira silêncio de verdade
    porta = np.convolve(porta, np.ones(jan) / jan, mode='same')
    return a * porta


def falar(pipe, texto, voz, velocidade):
    partes = [np.asarray(audio) for _, _, audio in pipe(texto, voice=voz, speed=velocidade)]
    a = cortar_silencio(limpar(np.concatenate(partes)))
    pico = float(np.max(np.abs(a))) or 1.0
    return (a / pico * 0.89).astype(np.float32)  # todas as falas no mesmo volume


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--voz', default='af_nicole', help='voz da Kokoro (ex.: af_nicole, am_michael)')
    ap.add_argument('--nome', help='pasta da voz em app/som/voz (padrão: o nome da voz sem o prefixo)')
    ap.add_argument('--velocidade', type=float, default=0.95, help='velocidade final da fala (1 = normal)')
    ap.add_argument('--tom', type=float, default=0.0, help='semitons em relação à voz original (negativo = mais grave)')
    ap.add_argument('--amostras', help='pasta onde gravar uma amostra de cada voz')
    ap.add_argument('--vozes', help='para --amostras: vozes separadas por ponto e vírgula')
    arg = ap.parse_args()

    # o tom muda gravando o áudio com outra taxa; a Kokoro compensa na velocidade para o ritmo não mudar
    fator = 2 ** (arg.tom / 12)
    taxa = int(round(TAXA * fator))
    vel = arg.velocidade / fator
    pipes = {}
    def pipe_de(voz):
        lang = IDIOMA[voz.split(',')[0][0]]
        if lang not in pipes:
            pipes[lang] = KPipeline(lang_code=lang, repo_id='hexgrad/Kokoro-82M')
        return pipes[lang]

    falas = ler_falas()
    if arg.amostras:
        pasta = pathlib.Path(arg.amostras)
        pasta.mkdir(parents=True, exist_ok=True)
        texto = ' '.join(f['en'] for f in falas[:3])
        for voz in (arg.vozes or arg.voz).split(';'):
            sf.write(pasta / f"amostra-{voz.replace(',', '+')}.wav", falar(pipe_de(voz), texto, voz, vel), taxa, subtype='PCM_16')
            print('amostra', voz)
        return

    nome = arg.nome or arg.voz.split(',')[0].split('_', 1)[-1]
    pasta = SAIDA / nome
    pasta.mkdir(parents=True, exist_ok=True)
    for f in falas:
        sf.write(pasta / f"{f['id']}.wav", falar(pipe_de(arg.voz), f['en'], arg.voz, vel), taxa, subtype='PCM_16')
        print('ok', nome, f['id'], f['en'])
    (pasta / 'voz.json').write_text(json.dumps({'voz': arg.voz, 'velocidade': arg.velocidade, 'tom': arg.tom,
        'modelo': 'hexgrad/Kokoro-82M (Apache 2.0)'}, ensure_ascii=False, indent=1), encoding='utf-8')


if __name__ == '__main__':
    main()
