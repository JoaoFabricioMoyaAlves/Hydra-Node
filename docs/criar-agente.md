# Criar um agente para a Hidra

Um agente é uma pasta com um `hidra.json` (o que ele é e o que ele pede) e o código. A base cuida do resto: chave da LLM, internet, cofre, mesa simulada, medição e telas.

O caminho mais rápido é copiar uma pasta de [`modelos/`](../modelos):

1. Copie `modelos/agente-js` para a pasta de agentes. No programa: **Agentes > Abrir pasta de agentes**.
2. Troque `id`, `nome`, `autor` e `descricao` no `hidra.json`.
3. Em **Agentes**, clique em **Procurar de novo**, abra a ficha e aprove.

A aprovação vale para o conteúdo exato da pasta. Se qualquer arquivo mudar, o agente para e a Hidra pede aprovação de novo. Enquanto você programa, isso acontece a cada alteração.

## Dois tipos de agente

| | `js` | `programa` |
|---|---|---|
| Linguagem | JavaScript | Python ou Node |
| Isolamento | sandbox: sem arquivos e sem internet direta | nenhum: roda como um programa comum |
| Quando usar | quase sempre | só se precisar de uma biblioteca do computador, como o MetaTrader 5 |

A tela de aprovação avisa quando um agente não é isolado. Prefira `js`.

## hidra.json

```json
{
  "hidra": 1,
  "id": "meu-agente",
  "nome": "Meu Agente",
  "versao": "1.0.0",
  "autor": "Seu nome",
  "categoria": "pesquisa",
  "funcao": "Uma linha sobre o que ele faz",
  "descricao": "Até 400 caracteres. É o que o usuário lê antes de aprovar.",
  "execucao": { "tipo": "js", "entrada": "agente.js" },
  "permissoes": { "internet": ["api.exemplo.com"] }
}
```

Campos desconhecidos são recusados.

| Campo | O que é |
|---|---|
| `id` | 2 a 32 letras minúsculas, números ou hífens. Único |
| `categoria` | `pesquisa`, `operacao`, `financeiro` ou `risco` |
| `execucao` | `{"tipo":"js","entrada":"agente.js"}` ou `{"tipo":"programa","comando":"python","entrada":"agente.py"}` |
| `cor` | `#rrggbb`, usada nas telas e no habitat |
| `instrucoes` | arquivo de texto com instruções para a LLM quando alguém conversa com o agente |
| `modelo`, `limiteDiario` | modelo sugerido da OpenRouter e limite de gasto por dia, em dólares. O usuário pode mudar |
| `ferramentas` | o que a LLM pode chamar no seu agente: `nome`, `descricao`, `parametros` (JSON Schema) |
| `graficos` | gráficos que aparecem na tela: `simbolo`, `fonte`, `tf`, `qtd` |
| `fonte`, `ativos` | se o agente fornece cotações: id da fonte e a especificação de cada ativo |
| `habitat` | `{"nome":"..."}`, o lugar dele no mundo 3D |

### Permissões

Peça só o que usar: cada item aparece na tela de aprovação.

| Permissão | Libera |
|---|---|
| `internet: ["api.exemplo.com"]` | `hidra.buscar` nesses domínios, por https. Sem `*` e sem endereço IP |
| `cofre: [{"nome":"MINHA_KEY","dominio":"api.exemplo.com"}]` | usar uma variável do cofre, só nesse domínio |
| `mercado: true` | ler cotações de outros agentes e medir backtests |
| `posicoes: true` | ler as posições de todos (sem ela, só as próprias) |
| `mesa: "simulada"` | abrir e encerrar operações simuladas |
| `ia: true` | chamar a LLM por conta própria, dentro do limite de gasto |

Ordem real em corretora não existe nesta versão.

## Código em JavaScript

A base cria o objeto global `hidra` antes de carregar o seu arquivo. Também ficam disponíveis `HidraGrafico`, `HidraIndicadores` e `HidraAnalise`. Você pode dividir o código em módulos com `import './outro.js'`.

```js
hidra.ferramenta('cotacao', async ({ moeda }) => {
  const d = await hidra.json('https://api.exemplo.com/preco?m=' + encodeURIComponent(moeda));
  return { moeda, preco: d.preco };
});

hidra.aoIniciar(() => {
  hidra.aCada(60000, async () => {
    await hidra.estado('procurando novidades');
    await hidra.publicar({ tipo: 'Registro', ativo: 'BTC', importancia: 2, texto: 'Algo aconteceu', marca: 'evento-123' });
  });
});
```

| Função | Faz |
|---|---|
| `aoIniciar(fn)` | roda uma vez, quando o agente liga |
| `aCada(ms, fn)` | repete (mínimo 5 s), sem sobrepor |
| `ferramenta(nome, fn)` | liga uma ferramenta declarada no `hidra.json` |
| `buscar(url, {metodo, cabecalhos, corpo})` | devolve `{status, texto}`. `json(url)` já devolve o objeto |
| `publicar({tipo, ativo, importancia, texto, link, marca})` | registra em NEWs / REG. Com `marca`, o mesmo item não entra duas vezes |
| `estado(texto)` | o que aparece em "Agora:" e no mundo 3D |
| `candles({fonte, simbolo, tf, n})` | lista de `{t,o,h,l,c,v}`, com `t` em milissegundos |
| `marcar({simbolo, tf, zonas})` | desenha faixas no gráfico: `{de, ate, rotulo, tom}` (`alta`, `baixa`, `neutro`) |
| `mesa({tipo, ...})` | `abrir` (`simbolo, lado, qtd, stopLoss, stopGain`), `stop_loss`, `stop_gain`, `encerrar` |
| `posicoes()`, `ativos()` | lê posições e ativos |
| `medir({nome, simbolo, tf, n, sinais})` | backtest feito pela base. `sinais`: `{t, lado, stopLoss, stopGain}` |
| `pensar(mensagens)` | chama a LLM. `mensagens`: `{papel, texto}` |
| `gaveta(nome, valor)` | guarda um dado pequeno. Sem `valor`, lê |
| `fonte(fn)` | se você fornece cotações: `fn({simbolo, tf, n})` devolve os candles |

### Variáveis do cofre

O agente nunca vê o valor. Escreva o nome entre chaves duplas em um cabeçalho e a base troca na hora do envio:

```js
await hidra.buscar('https://api.exemplo.com/conta', { cabecalhos: { 'X-API-KEY': '{{MINHA_KEY}}' } });
```

### Resultado medido pela base

Na mesa, o preço e a hora são sempre os da base, não os que o agente informa. No backtest você manda os sinais. A base entra na abertura do candle seguinte, desconta 0,05% por lado e calcula o resultado. É isso que aparece no Gain Rank.

## Código em Python ou Node (`programa`)

A conversa é JSON-RPC 2.0 por stdin e stdout, uma mensagem por linha, em UTF-8. Escreva avisos só em stderr. Veja [`modelos/agente-python`](../modelos/agente-python).

- A base chama `iniciar`, `ferramenta` (`{nome, args}`) e, se você for fonte, `candles` (`{simbolo, tf, n}`).
- O agente chama os mesmos nomes da tabela acima: `publicar`, `estado`, `buscar`, `mesa` e os demais.

O processo não recebe as variáveis de ambiente do usuário, só as básicas do sistema.

## Antes de publicar

- Não invente dados: sem resposta da fonte, diga que não há dado.
- Faça contas em código, não na LLM.
- Respeite os termos de uso dos sites que você lê.
- Nunca peça senha. Peça uma variável do cofre.
