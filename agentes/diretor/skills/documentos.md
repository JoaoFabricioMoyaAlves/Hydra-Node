# Documentos: gráfico, carteira, notícias, credenciais

Cada pasta é uma função do agente e tem um `conexao.json`. A base faz os pedidos; só GET por https.

## Como descrever um pedido
`{"url":"https://api.exemplo.com/x?s={simbolo}&k={{MINHA_CHAVE}}","cabecalhos":{"X-KEY":"{{MINHA_CHAVE}}"},"lista":"data.itens","campos":{"t":"time","c":"close"}}`
- `{simbolo}` (chave simples): a base preenche. `{{NOME}}` (chave dupla): variável do cofre, só em cabeçalho ou depois do `?`.
- `lista`: caminho até a lista na resposta; sem ele, a resposta é a lista.
- `campos`: nome (`"price"`), caminho (`"asset.name"`), posição (`4`) ou soma (`"free+locked"`).
- Opcionais: `colunas: true` (a API manda uma lista por campo), `padrao` (valores fixos), `datas` (formato de {de}, {ate} e {agora}: `ms`, `s`, `aaaa-mm-dd`, `dd/mm/aaaa`), `fuso` (`"-03:00"`), `assinatura` (`{"tipo":"hmac-sha256","segredo":"NOME"}`, como na Binance).

## grafico/conexao.json
Com API:
```json
{
  "conexao": "api",
  "fonte": { "id": "minha-fonte", "nome": "Minha fonte" },
  "tempos": { "1m": "1m", "5m": "5m", "1h": "1h", "1D": "1d" },
  "candles": { "url": "https://data-api.binance.vision/api/v3/klines?symbol={simbolo}&interval={tf}&limit={n}", "maximo": 1000, "campos": { "t": 0, "o": 1, "h": 2, "l": 3, "c": 4, "v": 5 } },
  "ativos": [{ "simbolo": "BTCUSDT", "nome": "Bitcoin", "tick": 0.01, "valorTick": 0.01, "moeda": "USDT", "unidade": "BTC", "passoQtd": 0.00001 }],
  "graficos": [{ "simbolo": "BTCUSDT", "tf": "1h", "qtd": 0.02 }]
}
```
- `tempos`: tempo do Hydra Node → nome na API. Tempos do Hydra Node: 1m, 5m, 15m, 1h, 5h, 1D e maiores. Os que faltam são montados com velas menores, quando dá.
- `campos` precisa de `t` e `c`. Parâmetros: {simbolo} {tf} {n} {de} {ate}. `folga` (1 a 10) alarga o período de {de}.
- `codigos`: `{"USDBRL": 1}` troca o símbolo pelo nome na API. `pedidosPorMinuto`: 5 a 600.
- `tick` é a menor variação do preço e `valorTick` quanto ela vale para 1 unidade. Confira na fonte; não chute.
- `fonte.id` é único. Se uma fonte da equipe já tem o ativo, não crie outra: use `{"conexao":"fonte","graficos":[{"fonte":"binance","simbolo":"BTCUSDT","tf":"1h","qtd":0.02}]}`. Fontes dos agentes prontos: `binance` (Neon), `mt5` (Ponte MT5, B3).
- `busca` (opcional): pedido com {texto} e {n} que devolve `simbolo`, `tick` e `valorTick`.

## noticias/conexao.json
```json
{
  "conexao": "api", "aCada": 10,
  "fontes": [
    { "nome": "Agência Brasil", "tipo": "rss", "url": "https://agenciabrasil.ebc.com.br/rss/economia/feed.xml" },
    { "nome": "Outra", "tipo": "json", "url": "https://api.exemplo.com/news", "lista": "articles", "campos": { "titulo": "title", "link": "url", "t": "publishedAt" } }
  ],
  "ignorar": ["loteria"],
  "importancia": { "3": ["copom", "selic"], "2": ["petrobras"] },
  "ativos": { "PETR4": ["petrobras", "petróleo"] },
  "interpretar": true
}
```
`aCada`: minutos, 5 a 1440. `interpretar: true` usa a IA para importância e impacto e gasta do limite do agente. Só entram links https das últimas 36 horas.

## carteira/conexao.json
```json
{
  "conexao": "api", "nome": "Minha corretora", "moeda": "USDT", "aCada": 5,
  "saldos": { "url": "…", "lista": "balances", "campos": { "ativo": "asset", "qtd": "free+locked" } },
  "movimentos": [{ "url": "…", "campos": { "id": "id", "t": "time", "tipo": "side", "ativo": "symbol", "qtd": "qty", "preco": "price" } }]
}
```
- `tipo`: buy, sell, deposit e withdraw já são entendidos; outros, com `"tipos":{"true":"entrada","false":"saida"}`. Use `"padrao":{"ativo":"BTC"}` se a resposta não traz o ativo.
- Parâmetros: {agora} e, em movimentos, {de}. Outros campos: `valor`, `resultado`, `custo`, `detalhe`.
- Só leitura. Peça ao usuário uma chave só com permissão de leitura. O exemplo da Binance, com assinatura, está em ver_exemplo `agente-completo`, arquivo `carteira/LEIA-ME.md`.

## credenciais.json
Dentro da pasta da função ou na raiz: `{"variaveis":[{"nome":"MINHA_CHAVE","descricao":"para que serve","comoObter":"Site > Perfil > API"}]}`. Só nomes, nunca valores. Com `"dominio":"api.exemplo.com"` o código do agente também pode usar a variável.
