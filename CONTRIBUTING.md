# Como contribuir

Obrigado por ajudar. Há dois caminhos:

- **Criar um agente.** Siga [docs/criar-agente.md](docs/criar-agente.md). O agente pode viver no seu próprio repositório; não precisa entrar aqui.
- **Melhorar a base.** Abra uma issue contando o problema antes de uma mudança grande.

## Preparar

Você precisa do Node.js 24 ou mais novo.

```powershell
npm install
npm test     # testes do núcleo
npm start    # abre o programa
```

Os testes não usam internet nem chave de LLM.

## Onde fica cada coisa

| Pasta | O que tem |
|---|---|
| `nucleo/` | cofre, filtro de segredos, banco, gateway da LLM, agentes, mesa, Diretor. Node puro, sem Electron |
| `electron/` | janela, ponte com a interface e sandbox dos agentes |
| `app/` | interface. Aberta no navegador, roda como demonstração, com dados de exemplo |
| `app/sdk/` | gráfico, indicadores, análise e o SDK dos agentes |
| `agentes/` | agentes oficiais |
| `modelos/` | pastas para copiar |

## Regras que não mudam

1. A chave da LLM fica só no cofre e nunca chega a um agente, a um registro ou à interface.
2. Todo texto passa pelo filtro de segredos antes de ir ao modelo, ao banco ou à tela.
3. Nenhum agente roda sem aprovação, e mudar um arquivo pede aprovação de novo.
4. Quem mede resultado é a base, não o agente.
5. Não existe ordem real nesta versão.

Uma mudança que toque nessas regras precisa de teste. Não envie chaves, senhas nem personagens `.vrm` (o único no repositório é o do Diretor).

## Achou uma falha de segurança?

Não abra uma issue pública. Use **Security > Report a vulnerability** neste repositório.
