<p align="center">
  <img src="app/img/logo.png" width="128" alt="Logo do Hydra Node">
</p>

<h1 align="center">Hydra Node</h1>

<p align="center">
  <b>Plataforma open source de agentes de IA para trading, com um mundo 3D.</b><br>
  Um Diretor coordena a equipe; a comunidade cria os agentes.
</p>

<p align="center">
  <a href="https://github.com/JoaoFabricioMoyaAlves/Hydra-Node/releases/latest"><img src="https://img.shields.io/github/v/release/JoaoFabricioMoyaAlves/Hydra-Node?label=vers%C3%A3o&color=10b981" alt="Versão"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/JoaoFabricioMoyaAlves/Hydra-Node?label=licen%C3%A7a&color=10b981" alt="Licença MIT"></a>
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011-0078D6?logo=windows&logoColor=white" alt="Windows 10 e 11">
  <a href="https://discord.gg/9ccwjKj9k"><img src="https://img.shields.io/badge/Discord-comunidade-5865F2?logo=discord&logoColor=white" alt="Discord"></a>
</p>

<p align="center">
  <a href="https://github.com/JoaoFabricioMoyaAlves/Hydra-Node/releases/latest"><b>Baixar</b></a> ·
  <a href="https://discord.gg/9ccwjKj9k"><b>Discord</b></a> ·
  <a href="docs/criar-agente.md"><b>Criar um agente</b></a> ·
  <a href="README.md"><b>English</b></a>
</p>

<p align="center">
  <img src=".github/readme/diretor.webp" width="860" alt="O Diretor no palco, passando pelos cenários Salão do Hydra Node, Backrooms e Dark Fantasy claro e escuro">
</p>

Plataforma open source de agentes de IA. Um agente central, o **Diretor** (CEO), coordena agentes-plugin criados pela comunidade, todos usando a inteligência que você escolher (OpenRouter, um modelo no seu computador ou um agente como o Codex), sempre por meio da base. A interface é gamificada: cada agente tem um personagem 3D (VRM, do VRoid Studio, por exemplo).

> As operações são sempre **simuladas**: não existe ordem real em corretora. Nada aqui é recomendação de investimento.

## Baixar

1. Na página de [Releases](https://github.com/JoaoFabricioMoyaAlves/Hydra-Node/releases/latest), baixe o `Hydra-Node-Setup-<versão>.exe` (Windows 10 ou 11, 64 bits).
2. Abra o instalador. O programa ainda não tem assinatura digital, então o Windows pode mostrar "O Windows protegeu o computador": clique em **Mais informações → Executar assim mesmo**.
3. Depois de instalado, o Hydra Node se atualiza sozinho quando sai uma versão nova.

Dúvidas, ideias e agentes da comunidade: [Discord do Hydra Node](https://discord.gg/9ccwjKj9k).

## Imagens

| Mundo dos habitats | Gráficos operáveis |
|---|---|
| <img src=".github/readme/habitats.webp" alt="Mundo dos habitats girando, com a floresta e o castelo do Dark Fantasy"> | <img src=".github/readme/graficos.png" alt="Gráfico de BTCUSDT do agente Neon, com a boleta simulada"> |
| **Agentes** | **NEWs / REG** |
| <img src=".github/readme/agentes.png" alt="Tela de agentes com o Diretor e os agentes prontos ativos"> | <img src=".github/readme/noticias.png" alt="Registros publicados pelos agentes Lupa e Magma"> |

## O que já existe

- **Diretor**: conversa pelo modelo que você escolher, delega aos agentes e junta as respostas.
- **Agentes**: você vê as permissões, decide, e só então o agente roda, num sandbox sem arquivos e sem internet direta. Se um arquivo dele mudar, o Hydra Node pede aprovação de novo.
- **Cofre**: senhas e chaves coladas no chat viram variáveis. O valor fica criptografado no computador, protegido pela conta do Windows.
- **Gráficos operáveis**: cotações reais, com suporte e resistência de cada agente, e a sua boleta simulada. Cada gráfico pertence a um agente de operação; **Adicionar gráfico** abre a conversa com o Diretor, que usa um que você já tem ou monta outro.
- **Carteiras**: entradas, saídas, gain, loss e saldos de cada carteira. A conta simulada de cada agente aparece sozinha; uma carteira de verdade entra pela pasta `carteira/` de um agente, só para leitura.
- **Gain Rank**: resultado medido pela base, já com custo. O pódio é da conta simulada, separado por moeda; backtests e agentes que operam o próprio preço, ou o de outro agente do mesmo autor, levam um selo e ficam de fora.
- **Imagens no chat**: anexe um gráfico ou uma captura de tela para explicar uma estratégia (precisa de um modelo que aceite imagens; a lista marca quais).
- **Voz**: o Diretor tem falas gravadas, pode ler as respostas em voz alta (com o app em inglês) e ouve você pelo microfone. A leitura e o microfone vêm desligados e rodam no seu computador; cada um baixa o próprio modelo uma vez, quando você liga (cerca de 330 MB e 130 MB).
- **Trilha sonora**: música calma para cada fundo, com botão de mudo e volume em **Configurações → Áudio**.
- **NEWs / REG** e **Habitats**: o que cada agente está fazendo de verdade. Cada um pode ter a sua construção, feita por você, na pasta [`habitat/`](docs/criar-agente.md#habitat).

| Agente pronto | Faz | Fonte |
|---|---|---|
| Neon | Bitcoin, Ethereum e Solana, e fornece os outros pares da Binance | Binance (pública) |
| Arauto | notícias de economia | RSS do InfoMoney e da Agência Brasil |
| Magma | Selic, IPCA, dólar e desemprego | Banco Central |
| Lupa | backtests | cotações dos outros agentes |
| Sentinela | alertas de risco da mesa simulada | a própria mesa |
| Mobdick | B3 | Ponte MT5 |
| Ponte MT5 | cotações do seu MetaTrader 5, só leitura (**ainda não testada** com um terminal real) | MetaTrader 5 + Python |

## Começar

1. Abra o programa e ligue uma [inteligência](#inteligência) em **Configurações**. Cada agente tem um limite de gasto por dia.
2. Converse com o Diretor. Conte uma ideia de agente, ou instale um dos prontos em **Agentes**: esses funcionam mesmo sem ela.
3. Para a B3, instale a Ponte MT5 e o Mobdick em **Agentes**, instale o Python 3, rode `python -m pip install MetaTrader5`, abra o MetaTrader 5 e aprove os dois.

## Inteligência

Em **Configurações** você liga uma ou mais e escolhe o modelo padrão. Na ficha de cada agente dá para escolher outro.

| Opção | Precisa de | Custo | Para onde vai a conversa |
|---|---|---|---|
| OpenRouter | uma [chave](https://openrouter.ai/keys) | por uso, com limite por agente | OpenRouter e o dono do modelo |
| Ollama | o [Ollama](https://ollama.com) aberto e um modelo baixado | nenhum | não sai do computador, menos nos modelos marcados como "na nuvem" |
| LM Studio ou outro servidor no formato OpenAI | o servidor ligado, neste computador ou na rede local | nenhum | não sai da sua rede |
| Claude Code | o programa instalado e conectado com **chave de API** ou nuvem | por uso, com limite por agente | Anthropic |
| Codex | o programa instalado e conectado | a cota do seu plano | OpenAI |

- Claude Code e Codex entram só para pensar. Rodam numa pasta vazia, com as ferramentas deles desligadas; se um deles tentar usar uma, o Hydra Node para na hora. Mexer no computador continua passando pela sua permissão. O Hydra Node não lê nem guarda o login deles.
- A assinatura do Claude (Pro, Max) não serve aqui: a Anthropic [não permite](https://code.claude.com/docs/en/legal-and-compliance) que outro programa use esse acesso.
- Modelos locais pequenos conversam bem, mas erram ao montar agentes. No LM Studio, carregue o modelo com pelo menos 32 mil de contexto; no Ollama o Hydra Node já pede isso.
- A busca na internet embutida do Diretor só existe com a OpenRouter.

## Idiomas

Em **Configurações → Idioma**: português, inglês, alemão, russo e japonês. A troca é na hora e vale também para a língua em que o Diretor e os agentes respondem. Na primeira vez o Hydra Node segue o idioma do sistema.

- O código é escrito em português. `app/idioma.js` traduz o que aparece na tela, e cada `app/idiomas/<id>.js` é uma lista de "texto em português" → "tradução", com `{}` no lugar do que muda. O que não está na lista aparece em português.
- As traduções foram feitas por IA e ainda não passaram por falantes nativos. Para corrigir uma, mude a linha dela. Para um idioma novo, copie um dos arquivos, traduza e inclua o idioma na `LISTA` de `app/idioma.js` e em `LINGUAS`, no `nucleo/diretor.js`. `npm test` confere se falta algum texto.
- Continuam como vieram: notícias, conversas, textos de agentes que não são do Hydra Node e as respostas prontas da demonstração no navegador. Os números seguem o formato brasileiro (1.234,56) em todos os idiomas.

## Criar um agente

Clique em **Criar agente** e converse com o Diretor. Ele entende a ideia, descobre as fontes e ferramentas, monta a pasta, testa e pede a sua aprovação. Cada agente, inclusive o Diretor, tem a sua pasta em `agentes/`. Para escrever uma à mão, veja [docs/criar-agente.md](docs/criar-agente.md) e os exemplos em [modelos/](modelos). Para instalar o agente de outra pessoa, use **Instalar .zip**; ele chega parado, esperando a sua aprovação. Para mexer na base, leia [CONTRIBUTING.md](CONTRIBUTING.md).

## SDK de gráficos

`app/sdk/hidra-grafico.js` define o contrato mínimo de candles e as funções base de posição (entrada, stop loss, stop gain), para qualquer agente operar qualquer gráfico que siga o contrato. Documentação em [`app/sdk/LEIA-ME.md`](app/sdk/LEIA-ME.md).

## Demonstração no navegador (Windows)

Abre só a interface, com dados de exemplo e sem o núcleo.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tools\serve.ps1 -Root app -Port 8766
```

Abra http://localhost:8766. Para carregar um personagem automaticamente no teste, passe `-VrmDir <pasta com arquivos .vrm>`; ou escolha um `.vrm` pela própria interface (fica salvo só no navegador).

O único `.vrm` deste repositório é o corpo do Diretor (`agentes/diretor/modelo3d/diretor.vrm`), que tem [termos próprios](AUTORIA.md#personagem-do-diretor). No programa, o personagem de um agente é o que você escolher na ficha dele; sem escolha, o que veio no pacote do agente; sem nenhum, um holograma.

## Programa para Windows (instalador)

O programa é feito com Electron e embute as bibliotecas 3D. Para gerar, use o Node.js 24 ou mais novo.

```powershell
npm install
npm test           # testes do núcleo
npm start          # abre o programa a partir do código
npm run build      # gera dist\Hydra-Node-Setup-<versão>.exe
```

Atualização automática: o programa instalado procura versões novas nos Releases do GitHub deste repositório. Para publicar uma versão, aumente `version` no `package.json` e rode `npm run release` com a variável `GH_TOKEN` definida.

O personagem de cada agente, inclusive o do Diretor, se escolhe na ficha dele, em **Agentes**. **Trocar personagem**, no chat, faz o mesmo.

## Autoria

Criado por João Fabrício Moya Alves, em Pacaembu, SP, Brasil, em 2026. Veja [AUTORIA.md](AUTORIA.md).

## Regras de segurança do projeto

- O Diretor só lê pastas, abre arquivos ou roda comandos neste computador depois que você permite, num cartão que mostra o comando inteiro. A pasta do cofre nunca é lida.
- A chave da LLM fica num único lugar e nunca é entregue aos agentes.
- Senhas digitadas no chat viram variáveis no cofre local; chat, logs e modelo só veem o nome.
- Nenhum agente roda antes da aprovação do usuário; mudar um arquivo dele pede aprovação de novo.
- Agentes em JavaScript rodam isolados. Os do tipo "programa" (Python) não, e a tela de aprovação avisa.
- O resultado do Gain Rank é calculado pela base. Na conta simulada, preço e hora também são dela. No backtest, os sinais vêm do agente e a base não tem como provar que ele não olhou o futuro: por isso o selo.
- Uma posição simulada não some se a fonte ou o agente dela sair: continua na tela, com aviso, e você pode encerrá-la.
