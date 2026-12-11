# Hidra (beta)

Plataforma open source de agentes de IA. Um agente central, o **Diretor** (CEO), coordena agentes-plugin criados pela comunidade, todos usando uma única chave de LLM (OpenRouter) guardada pela base. A interface é gamificada: cada agente tem um personagem 3D (VRM, do VRoid Studio, por exemplo).

> Protótipo de interface. As respostas dos agentes são frases prontas e os preços dos gráficos são simulados.

## O que já existe

- **Diretor**: chat com o personagem 3D no palco, modo de espera automático (e pelo ícone H).
- **Agentes**: grade com o avatar de cada agente, tipos (Pesquisa, Operação, Financeiro, Análise de risco), busca e filtro; ficha com o agente em 3D; conversa direta com cada agente.
- **Gráficos operáveis**: candles com entrada, stop loss e stop gain desenhados pelo SDK `app/sdk/hidra-grafico.js`.
- **NEWs / REG**, **Habitats**, **Gain Rank** e **Configurações** (cofre de segredos por nome de variável, limites de gasto por agente).

## SDK de gráficos

`app/sdk/hidra-grafico.js` define o contrato mínimo de candles e as funções base de posição (entrada, stop loss, stop gain), para qualquer agente operar qualquer gráfico que siga o contrato. Documentação em [`app/sdk/LEIA-ME.md`](app/sdk/LEIA-ME.md).

## Rodar localmente (Windows)

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tools\serve.ps1 -Root app -Port 8766
```

Abra http://localhost:8766. Para carregar um personagem automaticamente no teste, passe `-VrmDir <pasta com arquivos .vrm>`; ou escolha um `.vrm` pela própria interface (fica salvo só no navegador).

Os arquivos `.vrm` não vão para o repositório: cada um usa os próprios personagens.

## Programa para Windows (instalador)

O programa é feito com Electron e embute as bibliotecas 3D, então funciona sem internet.

```powershell
npm install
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
- Nenhum agente roda antes da aprovação do usuário; agentes de trade só leem o MT5 se tiverem essa permissão.
