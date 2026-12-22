# Autoria

**Hydra Node** foi criado por **João Fabrício Moya Alves**, em **Pacaembu, SP, Brasil**, em **2026**.

- Primeiro commit público: 10/12/2026, no repositório
  [JoaoFabricioMoyaAlves/Hydra-Node](https://github.com/JoaoFabricioMoyaAlves/Hydra-Node).
- O programa instalável oficial é publicado apenas nos Releases desse repositório e,
  quando assinado, traz o editor "João Fabrício Moya Alves" no certificado.

## Personagem do Diretor

O modelo 3D `agentes/diretor/modelo3d/diretor.vrm` ("Hidra Project") foi criado por João Fabrício Moya Alves no
VRoid Studio e **não** está sob a licença MIT do código. Valem os termos gravados no próprio arquivo, no formato da
[licença VRM 1.0](https://vrm.dev/licenses/1.0/):

- qualquer pessoa pode usar e redistribuir o personagem, com crédito ao autor;
- só para uso pessoal e sem fins lucrativos;
- não é permitido modificar o modelo, nem usá-lo em conteúdo sexual, violento em excesso, político, religioso ou de ódio.

As peças prontas do VRoid Studio usadas nele continuam sob os [termos da pixiv](https://policies.pixiv.net/en.html).

## Movimentos dos personagens

As animações em `app/movimentos/` são de terceiros, com licenças que permitem redistribuir: Quaternius (CC0) e
CMU Graphics Lab Motion Capture Database. Créditos e condições em [app/movimentos/LEIA-ME.md](app/movimentos/LEIA-ME.md).

> The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

## Construções do mundo 3D

As construções em `agentes/*/habitat/` são do [Medieval Hexagon Pack](https://kaylousberg.itch.io/kaykit-medieval-hexagon), de
Kay Lousberg (KayKit), sob [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Os modelos não foram alterados.

## Trilha sonora

As músicas da trilha são composições originais do Hydra Node, geradas pelo próprio programa (`app/som/`), e seguem a licença MIT.
A exceção é a faixa gravada **Black Moon (remix)**, de **Teuzeedy**, usada com permissão do autor e fora da licença MIT.
Detalhes em [app/som/licenciadas/CREDITOS.md](app/som/licenciadas/CREDITOS.md).

As falas do Diretor (`app/som/voz/`) foram geradas com a [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M), vozes Nicole e Michael, sob a licença Apache 2.0. Para gerar de novo: `ferramentas/gerar-voz.py`.

A leitura das respostas em voz alta e o microfone rodam neste computador com bibliotecas abertas: [kokoro-js](https://github.com/hexgrad/kokoro) e o modelo [Kokoro-82M](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) (Apache 2.0), [Whisper base](https://huggingface.co/onnx-community/whisper-base) (MIT), [Transformers.js](https://github.com/huggingface/transformers.js) (Apache 2.0) e [ONNX Runtime](https://github.com/microsoft/onnxruntime) (MIT). Os modelos não vêm no instalador: o programa baixa quando o usuário liga a opção.

## Uso e cópias

O Hydra Node é software livre sob a [licença MIT](LICENSE). Você pode usar, copiar, modificar
e distribuir, **desde que mantenha o aviso de copyright e a licença** em todas as cópias
ou partes substanciais do software. Remover o aviso de autoria descumpre a licença.

Forks e versões modificadas não são o Hydra Node oficial e não devem se apresentar como tal.
