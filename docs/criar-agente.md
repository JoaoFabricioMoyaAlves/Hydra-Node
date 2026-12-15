# Criar um agente para o Hydra Node

Um agente é uma pasta. Documentos em um padrão simples dizem de onde vêm o gráfico, a carteira e as notícias dele, e código é opcional. A base cuida do resto: chave da LLM, internet, cofre, mesa simulada, medição e telas.

## O caminho normal: conversar com o Diretor

Em **Agentes**, clique em **Criar agente** e conte a sua ideia. O Diretor pergunta o que falta, procura as fontes de dados, escreve a pasta do agente, testa os pedidos de verdade e mostra um cartão para você aprovar. Se for preciso uma chave, ele mostra os campos na conversa, e o valor vai direto para o cofre. Para isso ele precisa da chave da OpenRouter, em **Configurações**.

Para mudar um agente, peça a ele também. Este guia é para quem quer entender ou escrever a pasta à mão.

## Onde os agentes moram

Todos ficam na mesma pasta, a que o botão **Abrir pasta** mostra, inclusive o Diretor:

```
agentes/
  diretor/        o agente original: skills/ e modelo3d/ dele
  meu-agente/     um por agente
```

- **Diretor**: `agentes/diretor/skills/*.md` é o que ele sabe fazer. Mude ou acrescente um `.md` e ele vale na próxima mensagem. As regras de segurança ficam no código e não dependem desses arquivos.
- **Agentes prontos**: Arauto, Neon, Magma e os outros vêm com o Hydra Node, mas só entram na pasta quando você clica em **Instalar**.
- Quando o Hydra Node é atualizado, ele troca só os arquivos dele em que você não mexeu.

## À mão, do zero ao ranking

1. Copie [`modelos/agente-estrategia`](../modelos/agente-estrategia) para a pasta dos agentes, com outro nome.
2. No `hidra.json`, troque `id`, `nome`, `autor` e `descricao`.
3. Em **Agentes**, clique em **Procurar de novo**. Aprove o seu agente e um que forneça cotações, como o Neon.
4. Em **Gráficos**, clique em **Adicionar gráfico** e diga ao Diretor qual ativo quer e que quem cuida dele é o seu agente.
5. Em até um minuto ele acompanha o gráfico, marca suporte e resistência e mede o backtest. Quando as médias se cruzam, opera na mesa simulada. O resultado aparece em **Gain Rank**.
6. Para ter a sua estratégia, mude a função `sinais` do `agente.js`. Depois de salvar, clique em **Procurar de novo** e aprove outra vez.

Os exemplos, que o Diretor também consulta, ficam em [`modelos/`](../modelos):

| Exemplo | Mostra |
|---|---|
| [`agente-completo`](../modelos/agente-completo) | a pasta inteira, **sem código**: gráfico, notícias, skill e um exemplo de carteira |
| [`agente-js`](../modelos/agente-js) | o mínimo em código: ler um site, publicar, responder no chat |
| [`agente-estrategia`](../modelos/agente-estrategia) | ler candles, operar na mesa com stop e alvo, marcar o gráfico, medir backtest |
| [`fonte-js`](../modelos/fonte-js) | fornecer cotações e procurar ativos |
| [`agente-python`](../modelos/agente-python) | o protocolo do tipo `programa` |

A aprovação vale para o conteúdo exato da pasta. Se qualquer arquivo mudar, o agente para e o Hydra Node pede aprovação de novo. Enquanto você programa, isso acontece a cada alteração.

## A pasta do agente

```
agentes/
  meu-agente/
    hidra.json              quem ele é (obrigatório)
    skills/                 o que ele sabe: um .md por assunto
    modelo3d/               o corpo: modelo.json + personagem.vrm
    habitat/                a construção dele no mundo 3D: habitat.json + modelos
    grafico/
      conexao.json          de onde vêm os candles e quais gráficos ele opera
    carteira/
      conexao.json          qual carteira ele acompanha
      credenciais.json      os nomes das chaves que ela usa
    noticias/
      conexao.json          quais canais ele lê
      credenciais.json
    agente.js               código próprio, se precisar
```

Só o `hidra.json` é obrigatório. **Cada pasta que existir vira uma função**, com um ícone no agente: gráfico, carteira e notícias. O quarto ícone, operação simulada, vem da permissão `mesa`. Um agente pode ter várias.

Se os documentos bastarem, **não escreva código**: deixe `execucao` fora do `hidra.json` e a própria base busca, confere e mostra tudo. Os sites e as variáveis usados nos documentos entram sozinhos na tela de aprovação.

### Como um `conexao.json` descreve um pedido

```json
{
  "url": "https://api.exemplo.com/klines?symbol={simbolo}&interval={tf}&limit={n}",
  "cabecalhos": { "X-API-KEY": "{{MINHA_CHAVE}}" },
  "lista": "data.itens",
  "campos": { "t": "time", "o": "open", "h": "high", "l": "low", "c": "close", "v": "volume" }
}
```

- **`{simbolo}`**, com chaves simples, é um parâmetro que a base preenche. **`{{MINHA_CHAVE}}`**, com chaves duplas, é uma variável do cofre. Ela pode ir em `cabecalhos` ou depois do `?`.
- `lista`: o caminho até a lista dentro da resposta. Sem ele, a resposta inteira é a lista.
- `campos`: onde está cada informação em cada item. Vale um nome (`"price"`), um caminho (`"asset.name"`), uma posição (`4`) ou uma soma (`"free+locked"`).
- Só existe leitura: todo pedido de um documento é um GET por https.

| Opcional | Para quê |
|---|---|
| `colunas: true` | a API manda uma lista por campo, em vez de uma lista de itens |
| `padrao` | valores fixos, como `{"ativo": "BTC"}` |
| `datas` | como escrever `{de}`, `{ate}` e `{agora}`: `ms` (padrão), `s`, `aaaa-mm-dd` ou `dd/mm/aaaa` |
| `fuso` | fuso dos horários da resposta que não trazem um, como `"-03:00"` |
| `assinatura` | `{"tipo": "hmac-sha256", "segredo": "NOME_DA_VARIAVEL"}`: a base assina o pedido, como a Binance exige. `hora` e `campo` mudam os nomes `timestamp` e `signature` |

### grafico/conexao.json

| `conexao` | Quando usar |
|---|---|
| `"api"` | a base busca os candles na API descrita em `candles` |
| `"fonte"` | os candles vêm de outro agente já instalado. Diga só `graficos`, cada um com a `fonte` |
| `"codigo"` | o `agente.js` entrega os candles com `hidra.fonte` |

```json
{
  "conexao": "api",
  "fonte": { "id": "binance", "nome": "Binance" },
  "tempos": { "1m": "1m", "1h": "1h", "1D": "1d" },
  "candles": {
    "url": "https://data-api.binance.vision/api/v3/klines?symbol={simbolo}&interval={tf}&limit={n}",
    "maximo": 1000,
    "campos": { "t": 0, "o": 1, "h": 2, "l": 3, "c": 4, "v": 5 }
  },
  "ativos": [{ "simbolo": "BTCUSDT", "nome": "Bitcoin", "tick": 0.01, "valorTick": 0.01, "moeda": "USDT", "unidade": "BTC", "passoQtd": 0.00001 }],
  "graficos": [{ "simbolo": "BTCUSDT", "tf": "1h", "qtd": 0.02 }]
}
```

- `tempos` liga cada tempo do Hydra Node ao nome dele na API. Os tempos que a API não tem a base monta juntando velas menores, quando dá: `5h` sai de `1h`, por exemplo.
- `campos` precisa de `t` e `c`. Se a API só dá o fechamento, cada candle abre no fechamento do anterior.
- Parâmetros da `url`: `{simbolo}`, `{tf}`, `{n}`, `{de}` e `{ate}`. `maximo` é o teto de candles por pedido. `folga` (1 a 10) alarga o período de `{de}` para cobrir feriados e fins de semana.
- `codigos` troca o símbolo pelo nome dele na API: `{"USDBRL": 1}`.
- `busca` deixa o Diretor achar ativos nesta fonte: um pedido com `{texto}` e `{n}`, e em `campos` ao menos `simbolo`, `tick` e `valorTick`. Ou `"codigo"`, com `hidra.procurarAtivos`.
- Sem `fonte`, valem o `id` e o `nome` do agente. `pedidosPorMinuto` limita o ritmo.

### carteira/conexao.json

```json
{
  "conexao": "api",
  "nome": "Minha corretora",
  "moeda": "USDT",
  "aCada": 5,
  "saldos": { "url": "…", "lista": "balances", "campos": { "ativo": "asset", "qtd": "free+locked" } },
  "movimentos": [{ "url": "…", "campos": { "id": "id", "t": "time", "tipo": "side", "ativo": "symbol", "qtd": "qty", "preco": "price" } }]
}
```

O resultado aparece em **Carteiras**: entradas, saídas, gain, loss e saldos.

- `saldos`: `ativo` e `qtd`; se a API der, `preco`, `valor` e `resultado`. Sem preço, a base usa uma fonte de cotações aprovada que tenha o ativo (`BTC` em `USDT` → `BTCUSDT`). Sem nenhuma, o ativo fica fora do patrimônio e a tela avisa.
- `movimentos`: `t` e, quando houver, `id`, `tipo`, `ativo`, `qtd`, `preco`, `valor`, `resultado`, `custo` e `detalhe`. Aceita até 10 pedidos. Sempre que puder, informe `id`.
- `tipo` vira **entrada** (depósito, compra) ou **saida** (saque, venda). `buy`, `sell`, `deposit`, `withdraw` e parecidos já são entendidos; para outros, use `"tipos": {"true": "entrada", "false": "saida"}`.
- Gain e loss vêm de `resultado`. Se a API não disser, a base calcula a venda pelo preço médio das compras que ela conhece, menos o `custo`, que precisa estar na moeda da carteira. Venda sem compra conhecida fica sem resultado.
- A base guarda cada movimento já visto, mesmo que a API só devolva os últimos. `aCada` são minutos (1 a 1440).
- Com `"conexao": "codigo"`, `hidra.carteira(async ({ de }) => ({ saldos, movimentos }))` devolve esses mesmos campos.

O exemplo completo da Binance está em [`agente-completo/carteira`](../modelos/agente-completo/carteira/LEIA-ME.md). Crie a chave na corretora **só com permissão de leitura**.

### noticias/conexao.json

```json
{
  "conexao": "api",
  "aCada": 10,
  "fontes": [
    { "nome": "Agência Brasil", "tipo": "rss", "url": "https://agenciabrasil.ebc.com.br/rss/economia/feed.xml" },
    { "nome": "Outra API", "tipo": "json", "url": "https://api.exemplo.com/news?k={{NOTICIAS_CHAVE}}", "lista": "articles", "campos": { "titulo": "title", "link": "url", "t": "publishedAt" } }
  ],
  "ignorar": ["loteria"],
  "importancia": { "3": ["copom", "selic"], "2": ["petrobras"] },
  "ativos": { "PETR4": ["petrobras", "petróleo"] },
  "interpretar": true
}
```

O agente **vê, interpreta e exporta** sempre no mesmo formato para NEWs / REG: título, fonte, horário, link, ativo, importância (1 a 3) e impacto (alta, baixa ou neutro).

- `ignorar`, `importancia` e `ativos` são listas de palavras. Vale a palavra inteira, sem ligar para acento.
- Com `interpretar: true` a IA da base lê os títulos novos, em lotes, e dá a importância e o impacto. Isso conta no limite de gasto do agente e aparece na aprovação. Sem uma inteligência ligada, sem limite ou com uma resposta inválida, valem as palavras, e o impacto fica em branco.
- O título é dado de fora: a resposta da IA é conferida campo a campo, e só entra o que está na lista de valores aceitos.
- Entram notícias das últimas 36 horas, até 25 por leitura, só com link https, e nenhuma se repete. `aCada` são minutos (5 a 1440).
- Com `"conexao": "codigo"`, `hidra.noticias(async () => [{ titulo, link, t, resumo, ativo, fonte }])`.

### credenciais.json

```json
{
  "variaveis": [
    { "nome": "BINANCE_CHAVE", "descricao": "API Key, só leitura", "comoObter": "Binance > Gerenciamento de API" }
  ]
}
```

**Só os nomes ficam na pasta, nunca os valores.** Um agente é feito para ser compartilhado, e uma senha aqui iria junto; por isso um campo `valor` é recusado. Depois da aprovação, a ficha do agente pede cada valor e guarda no cofre criptografado deste computador. O arquivo pode ficar na raiz ou dentro de cada função.

Para usar a variável também no código, acrescente `"dominio": "api.exemplo.com"`.

### skills/

Um `.md` por assunto, ou uma pasta com `SKILL.md`. A primeira linha com `#` é o título. Se todas juntas tiverem até 12 mil caracteres, vão inteiras para a conversa. Acima disso a IA recebe só os títulos e abre a que precisar. São até 20 skills, de até 30 mil caracteres cada.

Na conversa, todo agente também ganha as ferramentas das suas funções, sem declarar nada: `ver_grafico`, `ver_carteira` e `ver_noticias`.

### modelo3d/

Um `.vrm` e o `modelo.json`:

```json
{ "arquivo": "corpo.vrm", "autor": "Quem modelou", "licenca": "CC BY 4.0", "link": "https://exemplo.com/modelo" }
```

- Até 60 MB, em glTF binário. Ele não conta no limite de 50 MB do resto da pasta.
- `autor` e `licenca` são obrigatórios e aparecem na aprovação e na ficha. Só inclua um modelo que você tem direito de distribuir.
- O personagem faz parte do que o usuário aprova: trocar o arquivo pede aprovação de novo, e ele só aparece depois dela.
- Em todas as telas a ordem é a mesma: o `.vrm` que o usuário escolheu para o agente, depois o do pacote, depois o holograma. Um arquivo que não abre vira holograma, com aviso na ficha.

### habitat/

A construção do agente no mundo 3D. Sem esta pasta ele usa a padrão. O `habitat.json` é só texto: quem desenha é o Hydra Node, então código aqui não roda. Há três jeitos, e o segundo e o terceiro se misturam.

**Um modelo pronto.** Ponha um `.glb` (ou `.gltf`, com o `.bin` e as texturas ao lado) na pasta. O Hydra Node centraliza e ajusta o tamanho:

```json
{ "nome": "Taverna", "arquivo": "taverna.glb", "autor": "Quem modelou", "licenca": "CC0 1.0", "link": "https://exemplo.com/modelo" }
```

**Vários modelos**, cada um no seu lugar:

```json
{ "nome": "Vila", "largura": 5, "profundidade": 5, "autor": "Quem modelou", "licenca": "CC0 1.0",
  "pecas": [
    { "arquivo": "casa.glb", "posicao": [-1, 0, -0.8], "rotacao": 90, "escala": 1.2 },
    { "arquivo": "poco.glb", "posicao": [1.4, 0, 0] }
  ] }
```

**Formas simples**, sem programa de 3D:

```json
{ "nome": "Torre", "pecas": [
    { "forma": "cilindro", "tamanho": [1.2, 2, 1.2], "posicao": [0, 0, -0.7], "cor": "#8d8577", "material": "pedra" },
    { "forma": "cone", "tamanho": [1.6, 1, 1.6], "posicao": [0, 2, -0.7], "cor": "#34506b", "material": "madeira" }
  ] }
```

| Campo | O que é |
|---|---|
| `largura`, `profundidade` | o terreno, de 3 a 6. Sem eles, 4 por 4 |
| `forma` | `caixa`, `cilindro`, `cone`, `esfera`, `piramide` ou `telhado` |
| `tamanho` | `[largura, altura, profundidade]`. Um personagem tem cerca de 1 de altura |
| `posicao` | `[x, altura, z]` da base da peça. O zero é o centro do terreno, no chão; `z` positivo vai para a frente |
| `rotacao` | graus em volta do eixo vertical, ou `[x, y, z]` |
| `cor`, `material`, `brilho` | `#rrggbb` (sem ela, a cor do agente); `liso`, `metal`, `madeira` ou `pedra`; e de 0 a 3 para janelas e tochas |
| `gira` | graus por segundo, para o que roda sem parar |

- Deixe livre 1,3 na frente do terreno: é onde os personagens ficam.
- Até 150 peças e 20 MB. Modelos com compressão Draco, Meshopt ou KTX2 não abrem. Animações do arquivo tocam sozinhas; luzes e câmeras dele são ignoradas.
- `autor` e `licenca` são obrigatórios quando há um modelo, e aparecem na aprovação e na ficha. Só inclua o que você tem direito de distribuir.
- Mudar a construção pede aprovação de novo, e ela é refeita na hora, com o mundo aberto.
- O Diretor também aceita: `agentes/diretor/habitat/`. A mudança dele vale sem aprovação, depois de **Procurar de novo** na tela Agentes ou de reabrir o Hydra Node.
- No mundo, um clique num habitat e **Alterar** abre todas as construções: as das pastas dos agentes aprovados, as que vêm com o Hydra Node e os desenhos dela. A troca é só aparência: fica nas preferências do usuário, não muda a pasta e não pede aprovação.
- Há uma casa com torre feita só de formas em [`modelos/agente-completo`](../modelos/agente-completo/habitat/habitat.json).

## Com ou sem código

| | sem código | `js` | `programa` |
|---|---|---|---|
| Linguagem | só documentos | JavaScript | Python ou Node |
| Isolamento | não há o que isolar: quem trabalha é a base | sandbox: sem arquivos e sem internet direta | nenhum: roda como um programa comum |
| Quando usar | acompanhar gráfico, carteira e notícias, e conversar | para ter uma estratégia ou regras próprias | só se precisar de uma biblioteca do computador, como o MetaTrader 5 |

A tela de aprovação avisa quando um agente não é isolado.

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
| `categoria` | `pesquisa`, `operacao`, `financeiro` ou `risco`. Sem ela, a base deduz pelas pastas. Só um agente de operação (`operacao`, ou com a permissão `mesa`) tem gráfico na tela; os outros podem fornecer cotações a ele |
| `execucao` | só se tiver código: `{"tipo":"js","entrada":"agente.js"}` ou `{"tipo":"programa","comando":"python","entrada":"agente.py"}` |
| `cor` | `#rrggbb`, usada nas telas e no habitat |
| `modelo`, `limiteDiario` | modelo sugerido da OpenRouter (só vale para quem usa a OpenRouter) e limite de gasto por dia, em dólares. O usuário pode mudar |
| `ferramentas` | o que a LLM pode chamar no seu agente: `nome`, `descricao`, `parametros` (JSON Schema) |
| `habitat` | `{"nome":"..."}`, o nome do lugar dele no mundo 3D. A construção fica na pasta `habitat/` |

Os campos `instrucoes`, `graficos`, `fonte`, `ativos` e `personagem`, da versão anterior, continuam funcionando no `hidra.json`. Nos agentes novos, use as pastas.

### Permissões

Peça só o que usar: cada item aparece na tela de aprovação. O que os documentos das pastas usam entra sozinho.

| Permissão | Libera |
|---|---|
| `internet: ["api.exemplo.com"]` | `hidra.buscar` nesses domínios, por https. Sem `*` e sem endereço IP |
| `cofre: [{"nome":"MINHA_KEY","dominio":"api.exemplo.com"}]` | usar uma variável do cofre, só nesse domínio. O mesmo que `dominio` em `credenciais.json` |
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
| `marcar({simbolo, fonte, tf, zonas})` | desenha faixas no gráfico: `{de, ate, rotulo, tom}` (`alta`, `baixa`, `neutro`) |
| `mesa({tipo, ...})` | `abrir` (`simbolo, fonte, lado, qtd, stopLoss, stopGain`), `stop_loss`, `stop_gain`, `encerrar` |
| `posicoes()` | as posições abertas e, depois, as últimas 100 encerradas, da mais antiga para a mais nova. `resultado` é só do preço; `liquido` já desconta o `custo` |
| `ativos()` | os ativos que você pode usar, cada um com a `fonte`. Inclui os que o usuário adicionou na tela |
| `graficos()` | os seus gráficos: os de `grafico/conexao.json` e os que o Diretor entregou a você a pedido do usuário. Cada um: `{fonte, simbolo, tf, qtd}` |
| `aoMudarPosicao(fn)` | avisa quando uma posição sua muda sem ter sido você. Veja [Posições](#posições) |
| `medir({nome, simbolo, fonte, tf, n, sinais})` | backtest feito pela base. `sinais`: `{t, lado, stopLoss, stopGain}`. A resposta traz `ignorados`: quantos sinais não viraram operação e por quê |
| `pensar(mensagens)` | chama a LLM. `mensagens`: `{papel, texto}` |
| `gaveta(nome, valor)` | guarda um dado pequeno. Sem `valor`, lê |
| `carteira(fn)`, `noticias(fn)` | com `"conexao": "codigo"` na pasta da função |
| `fonte(fn)` | se você fornece cotações: `fn({simbolo, tf, n})` devolve os candles |
| `procurarAtivos(fn)` | se a sua fonte sabe procurar: `fn({texto, n})` devolve os ativos encontrados |

### De qual fonte é o ativo

Um ativo é **fonte + símbolo**: `PETR4` de duas fontes são dois ativos, cada um com o próprio preço, e os stops de um nunca olham o preço do outro. Em `mesa` (abrir) e `medir`, passe `fonte`. Sem ela, a base usa a sua própria fonte, se você tiver o símbolo; senão, a única fonte aprovada que tem. Se houver mais de uma, o pedido é recusado com a lista.

### Fornecer cotações

Em `grafico/conexao.json`, quando os candles vêm do seu código:

```json
"conexao": "codigo", "fonte": { "id": "minha-fonte", "nome": "Minha fonte" }, "tempos": ["1h", "1D"], "pedidosPorMinuto": 30, "busca": "codigo",
"ativos": [{ "simbolo": "PETR4", "nome": "Petrobras PN", "tick": 0.01, "valorTick": 0.01, "moeda": "BRL", "unidade": "ações", "passoQtd": 1 }]
```

Cada ativo precisa dizer como pontos viram dinheiro:

| Campo | O que é |
|---|---|
| `simbolo` | obrigatório, até 40 caracteres |
| `tick` | obrigatório: a menor variação do preço |
| `valorTick` | quanto vale 1 tick para 1 unidade, na `moeda` |
| `moeda` | `BRL`, `USD`, `USDT`… Resultados em moedas diferentes nunca se somam |
| `unidade`, `passoQtd` | nome da quantidade e a menor fração aceita |
| `nome` | o que o usuário lê, até 60 caracteres |

A função registrada com `hidra.fonte` devolve candles `{t, o, h, l, c, v}`, do mais antigo para o mais novo, com `t` no **início** do candle, em milissegundos UTC. Sem dado, lance um erro: nunca invente preço.

- `tempos`: os tempos gráficos que você fornece. Sem o campo, a base entende que são todos. O preço de uma operação vem do menor deles, e uma cotação só é dada como velha depois de um candle inteiro (mais uma folga) sem novidade.
- `pedidosPorMinuto` (5 a 600, padrão 100): quantas vezes por minuto a base pode pedir candles a você. Declare menos se o site que você consulta limitar mais. Cada agente também só pode fazer 120 buscas por minuto.
- A base guarda cada série e a divide entre gráficos, agentes e mesa: depois da primeira vez, ela pede só os candles que faltam. A conferência de stops tem prioridade sobre os gráficos.
- `busca: "codigo"`: a fonte sabe procurar ativos que não estão em `ativos`. É o que o Diretor usa para achar um ativo. A função de `hidra.procurarAtivos` recebe `{texto, n}` e devolve até `n` ativos (no máximo 30) com os campos da tabela acima. A base confere cada um com as mesmas regras do `hidra.json`; os inválidos ficam de fora e aparecem no diagnóstico do seu agente.
- O gráfico adicionado guarda a especificação que você devolveu. Ele volta ao reiniciar, e os stops das operações nele continuam sendo conferidos mesmo se o gráfico for removido.
- Os textos (`nome`, `simbolo`, `moeda`, `unidade`) não aceitam caracteres de controle.

### Variáveis do cofre

O agente nunca vê o valor. Escreva o nome entre chaves duplas em um cabeçalho, ou depois do `?` do endereço, e a base troca na hora do envio:

```js
await hidra.buscar('https://api.exemplo.com/conta', { cabecalhos: { 'X-API-KEY': '{{MINHA_KEY}}' } });
```

O filtro de segredos também vale para o que chega ao agente: se um site repetir na resposta um valor guardado no cofre, você recebe o nome da variável no lugar. Senhas curtas só com números (até 6 dígitos, como um PIN) não são trocadas dentro de respostas numéricas, para não estragar preços e horários. A exceção é uma variável que você tem permissão de usar: essa é sempre trocada.

### Resultado medido pela base

Na mesa, o preço e a hora são sempre os da base, não os que o agente informa. No backtest você manda os sinais. A base entra na abertura do candle seguinte, desconta 0,05% por lado e calcula o resultado. É isso que aparece no Gain Rank.

- **Mesmo custo para todos.** A conta simulada, de agentes e do usuário, também paga 0,05% por lado. Operações gravadas antes dessa regra continuam com o resultado bruto original no banco; o custo é aplicado na hora de medir, igual para todas.
- **Resultado em %.** É o resultado líquido, com as posições abertas a preço de agora, dividido pelo maior capital que esteve aplicado ao mesmo tempo. O drawdown conta também a pior marcação que a base viu com a posição aberta.
- **Pódio.** Só a conta simulada, uma linha por agente em cada moeda. Moedas não se somam nem se convertem.
- **Selo.** Ficam fora do pódio, com um selo: o backtest (os sinais são seus), a conta que opera preço da própria fonte e a conta que opera preço de outro agente do mesmo `autor`. Os nomes são comparados sem diferenciar maiúsculas nem espaços, e a regra não vale para fontes dos agentes oficiais. O selo de mesmo autor é um **aviso, não uma prova**: o autor é um texto que cada um escreve, e quem quiser burlar escreve outro.
- Ficam guardadas as 20 medições mais recentes de cada agente. Registros de NEWs / REG duram 90 dias; operações da mesa, para sempre.

### Posições

```js
const p = await hidra.mesa({ tipo: 'abrir', fonte: 'binance', simbolo: 'BTCUSDT', lado: 'compra', qtd: 0.01, stopLoss: 90000, stopGain: 99000 });
await hidra.mesa({ tipo: 'stop_loss', id: p.id, preco: 92000 }); // null remove
await hidra.mesa({ tipo: 'encerrar', id: p.id, motivo: 'perdeu força' });
```

- Cada agente tem até 5 posições abertas. A quantidade segue o `passoQtd` do ativo e o stop precisa estar do lado certo do preço atual. Um pedido recusado vira erro, com o motivo.
- `aoMudarPosicao(fn)` recebe `{tipo, origem, posicao}`. `origem: 'usuario'`: a pessoa moveu um stop (`tipo` `stop_loss` ou `stop_gain`) ou encerrou (`encerrar`). `origem: 'base'`: um stop foi tocado; `tipo` é `encerrar` e `posicao.saida.motivo` diz qual. Respeite a mudança: quem manda é o usuário.
- O que você mesmo faz não gera aviso. O que mudou com o agente desligado também não: ao ligar, leia `posicoes()`.

### Stops

- No candle em que você entrou, vale só o preço atual: a máxima e a mínima podem ser de antes da entrada. No backtest a entrada é na abertura, então esse candle conta inteiro.
- Ao mover um stop, o candle em que você mudou só conta pelo preço atual. Uma máxima ou mínima de antes da mudança não encerra a posição. Os candles seguintes contam inteiros.
- Se a sua fonte ficar sem aprovação ou fora do ar, as posições continuam abertas e o usuário vê um aviso de que os stops não estão sendo conferidos. Nesse período não dá para abrir nem mover stop, e só o usuário pode encerrar, no último preço conhecido.

## Diagnóstico

A ficha do agente mostra o que deu errado nele: erros não tratados, promessas rejeitadas, `console.warn` e `console.error`, e, no tipo `programa`, tudo o que sai em stderr. São as 40 mensagens mais recentes, só em memória, com limite de 20 a cada 10 segundos e sem os segredos do cofre. `console.log` não aparece.

Um agente que falha ao carregar fica **com problema**, com o motivo na ficha. A base tenta de novo algumas vezes; depois, use **Tentar de novo**.

## Limites

| Limite | Valor |
|---|---|
| Pasta do agente | 2000 arquivos, 50 MB, mais 60 MB de personagem |
| Posições abertas por agente | 5 |
| Buscas na internet | 120 por minuto, respostas de até 3 MB |
| Pedidos à base | 300 a cada 10 segundos |
| Resposta de uma ferramenta, dos candles ou da busca | 20 a 30 segundos |
| Gráficos adicionados pelo usuário | 40 |

## Código em Python ou Node (`programa`)

A conversa é JSON-RPC 2.0 por stdin e stdout, uma mensagem por linha, em UTF-8. Escreva avisos só em stderr. Veja [`modelos/agente-python`](../modelos/agente-python).

- A base chama `iniciar`, `ferramenta` (`{nome, args}`) e, se você for fonte, `candles` (`{simbolo, tf, n}`) e `procurar` (`{texto, n}`, com `"busca": "codigo"`). Com `"conexao": "codigo"` na pasta, chama também `carteira` (`{de}`) e `noticias`.
- A base avisa `posicao` (`{tipo, origem, posicao}`) quando uma posição sua muda sem ter sido você. É uma notificação: vem **sem `id`**, e não se responde.
- O agente chama os mesmos nomes da tabela acima: `publicar`, `estado`, `buscar`, `mesa` e os demais.

O processo não recebe as variáveis de ambiente do usuário, só as básicas do sistema.

## Distribuir

Compacte a pasta num `.zip`, com o `hidra.json` na raiz ou dentro de uma única pasta. Quem for usar clica em **Agentes > Instalar .zip**. O agente chega parado e só roda depois da aprovação.

O Hydra Node recusa o `.zip` com caminhos para fora da pasta, atalhos, nomes reservados do Windows, nomes repetidos, senha, conteúdo grande demais ou um `id` que já existe. Para atualizar, remova a versão antiga antes; **Remover agente** manda a pasta para a Lixeira e guarda o histórico de operações e registros.

## Antes de publicar

- Não invente dados: sem resposta da fonte, diga que não há dado.
- Faça contas em código, não na LLM.
- Respeite os termos de uso dos sites que você lê.
- Nunca peça senha. Peça uma variável do cofre.
