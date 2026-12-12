# Hidra (beta)

Plataforma open source de agentes de IA. Um agente central, o **Diretor** (CEO), coordena agentes-plugin criados pela comunidade, todos usando uma única chave de LLM (OpenRouter) guardada pela base. A interface é gamificada: cada agente tem um personagem 3D (VRM, do VRoid Studio, por exemplo).

> Versão beta. As operações são sempre **simuladas**: não existe ordem real em corretora. Nada aqui é recomendação de investimento.

## O que já existe

- **Diretor**: conversa com a LLM que você escolher na OpenRouter, delega aos agentes e junta as respostas.
- **Agentes**: você vê as permissões, decide, e só então o agente roda, num sandbox sem arquivos e sem internet direta. Se um arquivo dele mudar, a Hidra pede aprovação de novo.
- **Cofre**: senhas e chaves coladas no chat viram variáveis. O valor fica criptografado no computador, protegido pela conta do Windows.
- **Gráficos operáveis**: cotações reais, com suporte e resistência de cada agente, e a sua boleta simulada.
- **Gain Rank**: resultado medido pela base, em conta simulada ou backtest.
- **NEWs / REG** e **Habitats**: o que cada agente está fazendo de verdade.

| Agente oficial | Faz | Fonte |
|---|---|---|
| Neon | Bitcoin, Ethereum e Solana | Binance (pública) |
| Arauto | notícias de economia | RSS do InfoMoney e da Agência Brasil |
| Magma | Selic, IPCA, dólar e desemprego | Banco Central |
| Lupa | backtests | cotações dos outros agentes |
| Sentinela | alertas de risco da mesa simulada | a própria mesa |
| Mobdick | B3 | Ponte MT5 |
| Ponte MT5 | cotações do seu MetaTrader 5, só leitura (**ainda não testada** com um terminal real) | MetaTrader 5 + Python |

## Começar

1. Abra o programa e, em **Agentes**, aprove os que quiser. Eles já trabalham sem chave.
2. Para conversar, coloque a chave da [OpenRouter](https://openrouter.ai/keys) em **Configurações**. Cada agente tem um limite de gasto por dia.
3. Para a B3, instale o Python 3, rode `python -m pip install MetaTrader5`, abra o MetaTrader 5 e aprove a Ponte MT5 e o Mobdick.

## Criar um agente

Veja [docs/criar-agente.md](docs/criar-agente.md) e copie uma pasta de [modelos/](modelos). Para mexer na base, leia [CONTRIBUTING.md](CONTRIBUTING.md).

## SDK de gráficos

`app/sdk/hidra-grafico.js` define o contrato mínimo de candles e as funções base de posição (entrada, stop loss, stop gain), para qualquer agente operar qualquer gráfico que siga o contrato. Documentação em [`app/sdk/LEIA-ME.md`](app/sdk/LEIA-ME.md).

## Demonstração no navegador (Windows)

Abre só a interface, com dados de exemplo e sem o núcleo.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tools\serve.ps1 -Root app -Port 8766
```

Abra http://localhost:8766. Para carregar um personagem automaticamente no teste, passe `-VrmDir <pasta com arquivos .vrm>`; ou escolha um `.vrm` pela própria interface (fica salvo só no navegador).

Os arquivos `.vrm` não vão para o repositório: cada um usa os próprios personagens.

## Programa para Windows (instalador)

O programa é feito com Electron e embute as bibliotecas 3D. Para gerar, use o Node.js 24 ou mais novo.

```powershell
npm install
npm test           # testes do núcleo
npm start          # abre o programa a partir do código
npm run build      # gera dist\Hidra-Setup-<versão>.exe
```

Atualização automática: o programa instalado procura versões novas nos Releases do GitHub deste repositório. Para publicar uma versão, aumente `version` no `package.json` e rode `npm run release` com a variável `GH_TOKEN` definida.

Personagens `.vrm` podem ficar na pasta aberta por **Ajuda > Abrir pasta de personagens**.

## Autoria

Criado por João Fabrício Moya Alves, em Pacaembu, SP, Brasil, em 2026. Veja [AUTORIA.md](AUTORIA.md).

## Regras de segurança do projeto

- A chave da LLM fica num único lugar e nunca é entregue aos agentes.
- Senhas digitadas no chat viram variáveis no cofre local; chat, logs e modelo só veem o nome.
- Nenhum agente roda antes da aprovação do usuário; mudar um arquivo dele pede aprovação de novo.
- Agentes em JavaScript rodam isolados. Os do tipo "programa" (Python) não, e a tela de aprovação avisa.
- O resultado do Gain Rank é medido pela base, não informado pelo agente.
