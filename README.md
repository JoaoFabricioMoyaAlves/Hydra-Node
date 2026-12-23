<p align="center">
  <img src="app/img/logo.png" width="128" alt="Hydra Node logo">
</p>

<h1 align="center">Hydra Node</h1>

<p align="center">
  <b>Open source platform of AI agents for trading, with a 3D world.</b><br>
  A Director runs the team; the community builds the agents.
</p>

<p align="center">
  <a href="https://github.com/JoaoFabricioMoyaAlves/Hydra-Node/releases/latest"><img src="https://img.shields.io/github/v/release/JoaoFabricioMoyaAlves/Hydra-Node?label=version&color=10b981" alt="Version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/JoaoFabricioMoyaAlves/Hydra-Node?label=license&color=10b981" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011-0078D6?logo=windows&logoColor=white" alt="Windows 10 and 11">
  <a href="https://discord.gg/9ccwjKj9k"><img src="https://img.shields.io/badge/Discord-community-5865F2?logo=discord&logoColor=white" alt="Discord"></a>
</p>

<p align="center">
  <a href="https://github.com/JoaoFabricioMoyaAlves/Hydra-Node/releases/latest"><b>Download</b></a> ·
  <a href="https://discord.gg/9ccwjKj9k"><b>Discord</b></a> ·
  <a href="docs/criar-agente.md"><b>Build an agent</b></a> ·
  <a href="README.pt-BR.md"><b>Português</b></a>
</p>

<p align="center">
  <img src=".github/readme/diretor.webp" width="860" alt="The Director on stage, going through the Hydra Node Hall, Backrooms and Dark Fantasy light and dark backgrounds">
</p>

Hydra Node is an open source platform of AI agents. A central agent, the **Director** (CEO), coordinates plugin agents built by the community. They all use the AI you choose (OpenRouter, a model on your own computer, or an agent such as Codex), always through the core. The interface is gamified: each agent has a 3D character (VRM, made with VRoid Studio, for example).

> Trades are always **simulated**: no real orders are sent to any broker. Nothing here is investment advice.

## Download

1. On the [Releases](https://github.com/JoaoFabricioMoyaAlves/Hydra-Node/releases/latest) page, download `Hydra-Node-Setup-<version>.exe` (Windows 10 or 11, 64-bit).
2. Run the installer. The program is not digitally signed yet, so Windows may show "Windows protected your PC": click **More info → Run anyway**.
3. Once installed, Hydra Node updates itself when a new version comes out.

Questions, ideas and community agents: [Hydra Node Discord](https://discord.gg/9ccwjKj9k).

## Screenshots

| Habitats world | Tradable charts |
|---|---|
| <img src=".github/readme/habitats.webp" alt="The habitats world turning, with the Dark Fantasy forest and castle"> | <img src=".github/readme/graficos.png" alt="BTCUSDT chart from the Neon agent, with the simulated order ticket"> |
| **Agents** | **News / Log** |
| <img src=".github/readme/agentes.png" alt="Agents screen with the Director and the ready-made agents active"> | <img src=".github/readme/noticias.png" alt="Records published by the Lupa and Magma agents"> |

> The interface in these images is in Portuguese. In the app, choose English (or German, Russian, Japanese) under **Settings → Language**.

## Features

- **Director**: talks through the model you choose, delegates to the agents and brings the answers together.
- **Agents**: you see the permissions, decide, and only then the agent runs, in a sandbox with no file access and no direct internet. If one of its files changes, Hydra Node asks for approval again.
- **Vault**: passwords and keys pasted in the chat become variables. The value stays encrypted on your computer, protected by your Windows account.
- **Tradable charts**: real quotes, with each agent's support and resistance, and your own simulated order ticket. Each chart belongs to a trading agent; **Add chart** opens a chat with the Director, who uses one you already have or builds a new one.
- **Wallets**: deposits, withdrawals, gains, losses and balances of each wallet. Each agent's simulated account shows up by itself; a real wallet comes in, read-only, through an agent's `carteira/` folder.
- **Gain Rank**: results measured by the core, with costs included. The podium is for the simulated account, split by currency; backtests and agents that trade their own price feed, or the feed of another agent by the same author, get a badge and stay off the podium.
- **Images in the chat**: attach a chart or a screenshot to explain a strategy (needs a model that accepts images; the list marks them).
- **Voice**: the Director has recorded lines, can read answers aloud (app in English) and hears you through the microphone. Reading aloud and the microphone are off by default and run on your computer; each downloads its model once, when you turn it on (about 330 MB and 130 MB).
- **Soundtrack**: calm music for each background, with a mute button and volume under **Settings → Audio**.
- **News / Log** and **Habitats**: what each agent is really doing. Each agent can have its own building, made by you, in its [`habitat/`](docs/criar-agente.md#habitat) folder.

| Ready-made agent | Does | Source |
|---|---|---|
| Neon | Bitcoin, Ethereum and Solana, and provides the other Binance pairs | Binance (public) |
| Arauto | economy news | InfoMoney and Agência Brasil RSS |
| Magma | Selic, IPCA, US dollar and unemployment (Brazil) | Central Bank of Brazil |
| Lupa | backtests | other agents' quotes |
| Sentinela | risk alerts for the simulated desk | the desk itself |
| Mobdick | B3 (Brazilian stock exchange) | MT5 Bridge |
| MT5 Bridge | quotes from your MetaTrader 5, read-only (**not yet tested** with a live terminal) | MetaTrader 5 + Python |

## Getting started

1. Open the program and connect an [AI](#ai) under **Settings**. Each agent has a daily spending limit.
2. Talk to the Director. Describe an agent idea, or install a ready-made one under **Agents**: those work even without an AI.
3. For B3, install the MT5 Bridge and Mobdick under **Agents**, install Python 3, run `python -m pip install MetaTrader5`, open MetaTrader 5 and approve both.

## AI

Under **Settings** you connect one or more and choose the default model. Each agent's page lets you pick a different one.

| Option | Needs | Cost | Where the conversation goes |
|---|---|---|---|
| OpenRouter | a [key](https://openrouter.ai/keys) | pay per use, with a limit per agent | OpenRouter and the model's owner |
| Ollama | [Ollama](https://ollama.com) running and a downloaded model | none | stays on your computer, except models marked as "cloud" |
| LM Studio or another OpenAI-compatible server | the server running, on this computer or the local network | none | stays on your network |
| Claude Code | the program installed and connected with an **API key** or cloud provider | pay per use, with a limit per agent | Anthropic |
| Codex | the program installed and connected | your plan's quota | OpenAI |

- Claude Code and Codex are used only for thinking. They run in an empty folder with their tools turned off; if one of them tries to use a tool, Hydra Node stops it right away. Anything that touches your computer still needs your permission. Hydra Node does not read or store their login.
- A Claude subscription (Pro, Max) does not work here: Anthropic [does not allow](https://code.claude.com/docs/en/legal-and-compliance) other programs to use that access.
- Small local models chat well but make mistakes when building agents. In LM Studio, load the model with a context of at least 32K; with Ollama, Hydra Node already asks for it.
- The Director's built-in web search is only available with OpenRouter.

## Languages

Under **Settings → Language**: Portuguese, English, German, Russian and Japanese. The change is instant and also sets the language the Director and the agents answer in. On first run, Hydra Node follows the system language.

- The code is written in Portuguese. `app/idioma.js` translates what shows on screen, and each `app/idiomas/<id>.js` is a list of "Portuguese text" → "translation", with `{}` where the text changes. Anything not on the list shows in Portuguese.
- Translations were made with AI and have not been reviewed by native speakers yet. To fix one, edit its line. For a new language, copy one of the files, translate it and add the language to `LISTA` in `app/idioma.js` and to `LINGUAS` in `nucleo/diretor.js`. `npm test` checks for missing texts.
- These stay as they came: news, conversations, texts from agents that are not part of Hydra Node, and the canned answers of the browser demo. Numbers use the Brazilian format (1.234,56) in every language.

## Build an agent

Click **Create agent** and talk to the Director. It understands the idea, finds the sources and tools, builds the folder, tests it and asks for your approval. Every agent, including the Director, has its own folder in `agentes/`. To write one by hand, see [docs/criar-agente.md](docs/criar-agente.md) (in Portuguese) and the examples in [modelos/](modelos). To install someone else's agent, use **Install .zip**; it arrives stopped, waiting for your approval. To work on the core, read [CONTRIBUTING.md](CONTRIBUTING.md).

## Charts SDK

`app/sdk/hidra-grafico.js` defines the minimum candle contract and the basic position functions (entry, stop loss, take profit), so any agent can trade any chart that follows the contract. Documentation in [`app/sdk/LEIA-ME.md`](app/sdk/LEIA-ME.md) (in Portuguese).

## Browser demo (Windows)

Opens only the interface, with sample data and without the core.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tools\serve.ps1 -Root app -Port 8766
```

Open http://localhost:8766. To load a character automatically for testing, pass `-VrmDir <folder with .vrm files>`, or pick a `.vrm` in the interface itself (it is saved only in the browser).

The only `.vrm` in this repository is the Director's body (`agentes/diretor/modelo3d/diretor.vrm`), which has [its own terms](AUTORIA.md#personagem-do-diretor). In the program, an agent's character is the one you choose on its page; if you don't choose, the one that came in the agent's package; if there is none, a hologram.

## Windows program (installer)

The program is built with Electron and bundles the 3D libraries. To build it, use Node.js 24 or newer.

```powershell
npm install
npm test           # core tests
npm start          # opens the program from the source code
npm run build      # builds dist\Hydra-Node-Setup-<version>.exe
```

Automatic updates: the installed program looks for new versions in this repository's GitHub Releases. To publish a version, bump `version` in `package.json` and run `npm run release` with the `GH_TOKEN` variable set.

Each agent's character, including the Director's, is chosen on its own page under **Agents**. **Change character**, in the chat, does the same.

## Author

Created by João Fabrício Moya Alves, in Pacaembu, SP, Brazil, in 2026. See [AUTORIA.md](AUTORIA.md).

## Security rules

- The Director only reads folders, opens files or runs commands on this computer after you allow it, on a card that shows the full command. The vault folder is never read.
- The LLM key lives in a single place and is never given to the agents.
- Passwords typed in the chat become variables in the local vault; chat, logs and model only see the name.
- No agent runs before the user approves it; changing one of its files asks for approval again.
- JavaScript agents run isolated. "Program" agents (Python) do not, and the approval screen says so.
- Gain Rank results are computed by the core. In the simulated account, price and time come from the core too. In backtests, the signals come from the agent and the core cannot prove it did not look into the future: hence the badge.
- A simulated position does not disappear if its source or agent leaves: it stays on screen, with a warning, and you can close it.
