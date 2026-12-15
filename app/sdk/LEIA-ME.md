# Hydra Node · contrato do gráfico e das operações (protocolo v1 · SDK 1.3)

Este é o padrão que **todo agente do Hydra Node** segue para:

1. entregar candles a um gráfico, venham do MT5, da Binance, de um CSV ou de qualquer outra origem;
2. marcar a entrada de uma operação e definir **stop loss** e **stop gain**;
3. aparecer no gráfico do jeito padrão: o retrato do agente na entrada, uma linha tracejada da entrada até a direita e linhas de stop gain e stop loss. Na ponta de cada linha aparece o valor em dinheiro.

A referência é o arquivo [`hidra-grafico.js`](hidra-grafico.js). Ele não tem dependências e roda no navegador (`window.HidraGrafico`) e no Node (`require`). Um agente em outra linguagem, como Python com MetaTrader5, só precisa produzir os **JSON** descritos abaixo.

> Versão do protocolo: **1**. Dentro da v1 só entram mudanças compatíveis, ou seja, campos novos e opcionais. Uma mudança que quebre algo vira v2, e a base avisa quando receber uma versão que não entende.

---

## 1. Candle: a entrada mínima de dados

```json
{ "t": 1765285200000, "o": 124100, "h": 124300, "l": 124000, "c": 124250, "v": 510 }
```

| campo | obrigatório | significado |
|---|---|---|
| `t` | sim | **início** do candle, em milissegundos desde 1970, **em UTC**. Segundos também são aceitos e convertidos. |
| `o` `h` `l` `c` | sim | abertura, máxima, mínima e fechamento |
| `v` | não | volume (padrão 0) |

A base também aceita os formatos mais comuns e converte tudo para o formato acima:

- arrays `[t, o, h, l, c, v]`, como os da Binance e de um CSV;
- objetos `{time, open, high, low, close, volume}` ou `{data, abertura, maxima, minima, fechamento}`;
- `t` como texto ISO (`"2026-12-09T13:00:00Z"`);
- CSV com cabeçalho, separado por `,`, `;` ou tab, incluindo o CSV exportado pelo MT5 (`<DATE>`, `<TIME>`…), pela função `lerCSV`.

`normalizarCandles(lista, {tf})` devolve `{candles, erros, avisos}`:

- **erros**: candles **descartados** (tempo ou preço inválido). A fonte registra o aviso no console.
- **avisos**: problemas que a base corrige sozinha. Máxima ou mínima incoerente vira o maior ou o menor entre o/h/l/c. Num tempo repetido, vale o último candle. Velas mais próximas que o tempo gráfico também geram aviso.
- O resultado sai ordenado por `t` e sem repetidos.

**Tempos gráficos aceitos:** `1m 5m 10m 15m 30m 1h 5h 1D 1S 1M 3M 1A`.

> ⚠️ **MT5:** o `time` de `copy_rates_*` vem no **fuso do servidor da corretora**, apresentado como se fosse UTC. O adaptador do MT5 precisa subtrair esse deslocamento antes de enviar.

## 2. Ativo: como pontos viram dinheiro

```json
{ "simbolo": "WIN$", "tick": 5, "valorTick": 1, "moeda": "BRL", "unidade": "contratos", "passoQtd": 1 }
```

| campo | significado | WIN | PETR4 | BTCUSDT |
|---|---|---|---|---|
| `tick` | menor variação de preço | 5 | 0,01 | 0,01 |
| `valorTick` | quanto 1 tick vale para **1** unidade | R$ 1,00 | R$ 0,01 | 0,01 USDT |
| `unidade` | nome da quantidade | contratos | ações | BTC |
| `passoQtd` | menor fração de quantidade | 1 | 1 | 0,00001 |

`resultado = (preço − entrada) × direção ÷ tick × valorTick × quantidade`, arredondado a centavos. Os preços são arredondados ao tick, com até 12 casas decimais (`1e-8` é um tick válido). Um preço de entrada que o tick arredonda para zero é recusado.

Esse resultado é **bruto**. `custoDe(p, precoDeSaida)` devolve o custo simulado que a base desconta no Gain Rank: `CUSTO_PCT` (0,05%) do valor da operação em cada lado.

A identidade de um ativo é **fonte + símbolo**: o mesmo símbolo em duas fontes são dois ativos.

## 3. Fonte de dados: o adaptador

Toda origem de candles vira uma **fonte** com esta forma:

```js
HidraGrafico.registrarFonte({
  id: 'mt5', nome: 'MetaTrader 5',
  ativo: simbolo => ({ simbolo, tick: 5, valorTick: 1, moeda: 'BRL', unidade: 'contratos' }),
  historico: async (simbolo, tf, { n, ate }) => [ /* candles */ ],
  assinar: (simbolo, tf, aoCandle) => { /* chame aoCandle(candle) a cada mudança */ return () => { /* cancelar */ }; }
});
```

- `historico` devolve os últimos `n` candles, até `ate` (ms) se ele for informado.
- `assinar` é opcional. Para atualizar o candle atual, envie o **mesmo** `t` do último candle; para começar um candle novo, envie um `t` maior.
- Tudo o que sai da fonte passa por `normalizarCandles`, então o gráfico nunca recebe dado malformado.
- Para dados fixos (um backtest ou um CSV), use `fonteDeLista({ativo, tf, candles})`.

## 4. Operações: entrada, stop loss e stop gain

Toda posição entra pela **mesa** por meio de 4 mensagens. Elas são a interface entre os agentes, em qualquer linguagem, e a base:

```jsonc
{"v":1, "tipo":"abrir", "id":"op-42", "agente":"trade", "simbolo":"WIN$",
 "lado":"compra", "qtd":5, "preco":124145, "t":1765285500000,
 "stopLoss":123525, "stopGain":128145}               // stops opcionais
{"v":1, "tipo":"stop_loss", "id":"op-42", "preco":124000}   // move o stop (null remove)
{"v":1, "tipo":"stop_gain", "id":"op-42", "preco":128500}
{"v":1, "tipo":"encerrar",  "id":"op-42", "preco":127000, "t":1765289100000}
```

**Campos que a base acrescenta.** Ao gravar um `abrir`, o programa junta `fonte`, `fonteDe` (o agente que fornece a fonte), `espec` (o ativo completo da seção 2) e `dono` (`{nome, cor}`). Assim a posição pode ser refeita mesmo sem a fonte ou sem o agente. `mesmoAutor` marca que a fonte é de outro agente do mesmo autor. Todos são opcionais: mensagens antigas, sem eles, continuam valendo. `stop_loss` e `stop_gain` levam `t`, a hora da mudança. Em `encerrar`, `precoDe` é a hora do preço, quando ele era antigo.

**Quem mudou.** `stop_loss`, `stop_gain` e `encerrar` aceitam `"origem":"usuario"` quando foi a pessoa que mudou (arrastando a linha no gráfico, por exemplo). Sem `origem`, vale `"agente"`. A origem fica registrada no evento da posição, junto com o valor anterior (`antes`), e a base mostra as mudanças da pessoa em NEWs / REG. O agente dono da posição é avisado por `hidra.aoMudarPosicao(fn)` (no tipo `programa`, pela notificação `posicao`), também quando um stop é tocado, e deve respeitar a mudança: a decisão final sobre o stop é de quem é dono do dinheiro. Com o agente desligado o aviso se perde: ao ligar, leia `hidra.posicoes()`.

Regras que a base garante, iguais para todos os agentes:

- **Lado do stop.** Numa compra, o stop loss fica **abaixo** do preço atual e o stop gain **acima**; numa venda, o contrário. Um stop do lado errado é recusado com o erro `stop_lado`. O stop pode passar da entrada (subir o stop loss para garantir lucro, por exemplo), desde que fique do lado certo do preço atual. `p.validarStop(tipo, preco)` confere sem aplicar.
- **Execução.** A cada candle, a posição confere se algum stop foi tocado e encerra sozinha (`stop_loss` / `stop_gain`).
- **Candle da entrada.** Vale só o fechamento dele, ou seja, o preço atual: a máxima e a mínima podem ser de antes da entrada. Isso exige o tempo do candle em `p.atualizar(candle, ms)`; sem `ms`, ele não dispara stop.
- **Candle da mudança de um stop.** Vale só o fechamento dele, ou seja, o preço atual: a máxima e a mínima podem ser de antes da mudança. Os candles seguintes contam inteiros. Passe `t` na mensagem (ou `p.definirStopLoss(preco, origem, t)`) e o tempo do candle em `p.atualizar(candle, ms)`.
- **Stop e alvo no mesmo candle.** Vale o **stop loss**, por ser a hipótese conservadora. O motivo fica registrado.
- **Gap.** Se o candle abre além do stop, a saída acontece na **abertura** do candle.
- **Erros.** Todo erro tem um `codigo` estável (`stop_lado`, `posicao_qtd`, `agente_desconhecido`, `protocolo`…) e uma mensagem em português.

A mesa **não envia ordem a corretora nenhuma**. Ela é a representação que a base desenha e acompanha. Um agente que opera de verdade envia a ordem pelo canal dele (por exemplo, o MT5 com a permissão "Operar ao vivo" aprovada) e publica na mesa o que fez.

Em JavaScript, a mesma coisa sem mensagens:

```js
const p = HidraGrafico.abrirPosicao({ agente:{k:'trade', nome:'Mobdick'}, ativo, lado:'compra', qtd:5,
                                      entrada:{preco:124145, t:Date.now()} });
p.definirStopLoss(123525); p.definirStopGain(128145);
p.risco();          // { perda: -620, ganho: 4000, retornoPorRisco: 6.45 }
p.atualizar(candle, ms) // confere os stops; ms: duração do candle
p.resultadoAtual(); p.encerrar(preco, t); p.paraJSON();
```

## 5. Desenho padrão no gráfico

`desenharPosicao(ctx, posicao, eixo, {retrato})` desenha sobre **qualquer** gráfico em canvas. O gráfico só informa como converter tempo e preço em pixels:

```js
eixo = { x: t => px /* -Infinity antes da tela, Infinity depois */, y: preco => px,
         esquerda, direita, topo, base, eixoX, eixoLarg }
```

| elemento | como aparece |
|---|---|
| entrada | retrato do agente sobre o candle da entrada; se a entrada saiu da tela, ele fica preso à esquerda com uma seta |
| linha da entrada | branca e tracejada até a direita; na ponta, o **resultado atual** |
| stop gain | linha verde tracejada; na ponta, quanto **ganha** |
| stop loss | linha vermelha tracejada; na ponta, quanto **perde** |
| faixas | verde suave entre a entrada e o stop gain, vermelha entre a entrada e o stop loss |
| eixo de preços | o preço das três linhas, com as mesmas cores |
| × nas etiquetas | só com a posição aberta: no stop, remove o stop; na entrada, encerra a posição |
| posição encerrada | vira histórico discreto: retrato pequeno na entrada, pontilhado até o ponto da saída e o resultado final; sem linhas, faixas nem stops, e nada é mexível (`{encerrada:"completa"}` desenha tudo) |

`desenharPosicao` devolve o **mapa** do que desenhou (onde estão as linhas, as etiquetas e os ×), usado para saber o que está sob o mouse.

## 5.1 Mexer na posição pelo gráfico

O comportamento segue o que já funciona nas plataformas de mercado ([TradingView](https://www.tradingview.com/blog/en/brackets-from-the-chart-28634), [MetaTrader 5](https://metatrader5.com/en/terminal/help/trading/one_click_trading)):

| gesto | o que faz |
|---|---|
| arrastar a linha ou a etiqueta do stop gain / stop loss | move o stop, em passos de tick |
| arrastar a linha da entrada (ou o retrato) para cima ou para baixo | cria o stop daquele lado: numa compra, para cima é stop gain e para baixo é stop loss; numa venda, o contrário |
| durante o arrasto | a etiqueta mostra quanto ganha/perde e o risco:retorno; onde o stop estava fica uma linha apagada; a escala de preços fica parada |
| stop do lado errado do preço atual | a linha fica cinza com "lado errado do preço atual" e nada é aplicado ao soltar |
| × no stop | remove o stop |
| × na entrada | pede confirmação (segundo clique) e encerra a posição a mercado |
| Esc | cancela o arrasto |

```js
const ctrl = HidraGrafico.controlarPosicao(canvas, {
  mapa: () => ultimoMapa,              // o que desenharPosicao devolveu
  posicao: () => posicao,
  precoEm: y => precoNaAltura(y),       // inverso de eixo.y
  aplicar: (p, tipo, preco) => mesa.processar({ v:1, tipo, id:p.id, preco, origem:'usuario' }),
  encerrar: p => { /* confirme com a pessoa e mande {tipo:'encerrar', origem:'usuario'} */ },
  redesenhar, aoErro: e => mostrar(e.message),
  aoArrastar: ligado => { /* trave a escala de preços enquanto ligado */ }
});
// a cada desenho:
ultimoMapa = HidraGrafico.desenharPosicao(ctx, posicao, eixo, { retrato, previa: ctrl.previa(), foco: ctrl.foco() });
```

O diferencial do Hydra Node continua na entrada: o **retrato do agente** marca onde ele entrou, e arrastar a partir dele cria os stops.

**Retrato:** é a foto do rosto do avatar (.vrm) do agente. A base gera essa imagem sozinha quando o personagem carrega. Um agente também pode mandar a própria imagem em `agente.retrato`. Sem nenhum dos dois, aparece a inicial do agente na cor dele.

## 6. Exemplo: agente em Python com MetaTrader5

```python
import MetaTrader5 as mt5, json, time
mt5.initialize()
OFFSET_MS = 3 * 3600 * 1000  # fuso do servidor da corretora em relação ao UTC (confira o seu)

def candles(simbolo, tf=mt5.TIMEFRAME_M5, n=300):
    rates = mt5.copy_rates_from_pos(simbolo, tf, 0, n)
    return [{"t": int(r["time"]) * 1000 - OFFSET_MS, "o": float(r["open"]), "h": float(r["high"]),
             "l": float(r["low"]), "c": float(r["close"]), "v": int(r["tick_volume"])} for r in rates]

# depois de decidir a entrada:
msg = {"v": 1, "tipo": "abrir", "id": "op-42", "agente": "trade", "simbolo": "WIN$",
       "lado": "compra", "qtd": 5, "preco": 124145, "t": int(time.time() * 1000),
       "stopLoss": 123525, "stopGain": 128145}
print(json.dumps(msg))  # o transporte (JSON-RPC por stdio, no app final) leva isto até a base
```

## 7. No protótipo

- O protótipo usa uma fonte `simulada`, que segue exatamente este contrato. Para trocar por MT5 ou Binance, registre a nova fonte e aponte o gráfico para o `id` dela (campo `fonte` de cada gráfico).
- No console do navegador, `Hidra.mesa.processar({...})` aceita as mensagens acima, e `Hidra.grafico` é o próprio `HidraGrafico`.
- **Boleta.** No topo do gráfico ampliado, você pode abrir a sua própria operação simulada: quantidade, stop loss e stop gain (opcionais) e **Comprar** / **Vender**, a mercado no último preço. Ela entra na mesa como `{"tipo":"abrir", "agente":"voce", ...}`, aparece com a inicial **V** na entrada e se mexe pelo gráfico como qualquer outra. Fica guardada neste navegador e volta ao recarregar. Com uma posição sua aberta no ativo, os botões ficam bloqueados até você encerrá-la.

## 8. Indicadores e ferramentas de desenho (SDK 1.2)

Dois arquivos novos, independentes do app, para quem quiser usar em outro gráfico:

- **`sdk/hidra-indicadores.js` → `HidraIndicadores`.** 29 indicadores em 4 grupos (Tendência, Volatilidade, Momento, Volume): MMS, MME, MMP, Hull, VWAP, Envelope, Ichimoku, SAR parabólico, SuperTrend, Bollinger, Keltner, Donchian, ATR, Desvio padrão, IFR (RSI), MACD, Estocástico, Estocástico do IFR, CCI, Williams %R, Momentum, ROC, ADX/DMI, Aroon, Volume, OBV, MFI, Acumulação/Distribuição e Chaikin Money Flow.
  ```js
  const r = HidraIndicadores.calcular('macd', candles, { r: 12, l: 26, s: 9 });
  // r.linhas[k].dados alinhado aos candles (null = sem valor); r.niveis; r.escala; r.nuvens
  HidraIndicadores.desenhar(ctx, r, { x: i => px, y: v => px, ini, fim, larg });
  ```
  `onde: 'preco'` desenha sobre os candles; `onde: 'painel'` ganha um painel próprio abaixo.
- **`sdk/hidra-desenhos.js` → `HidraDesenhos`.** 35 ferramentas em 6 grupos: Linhas (tendência, raio, estendida, informação, ângulo, horizontal, raio horizontal, vertical, cruzada, canal paralelo, canal de regressão, garfo de Andrews), Fibonacci e Gann (retração, extensão, zonas de tempo, leque de Fibonacci, leque de Gann), Formas (retângulo, elipse, triângulo, seta, pincel), Padrões (XABCD, ombro-cabeça-ombro, impulso de Elliott, correção ABC), Previsão e medição (posição comprada/vendida, faixa de preço, de datas, de datas e preço) e Anotações (texto, rótulo de preço, marcadores de alta e de baixa).
  Um desenho é `{ id, tipo, pts: [{ t, p }], txt?, tam?, ang? }` (nos marcadores de alta e baixa, `tam` é o tamanho, de 0,6 a 10, e `ang` o giro em radianos em volta do ponto; selecionado, o marcador mostra uma alça quadrada no canto da diagonal para o tamanho e uma alça redonda depois do fim da seta para girar, com Shift de 15 em 15 graus): guardado por **tempo e preço**, vale em qualquer tempo gráfico. `HidraDesenhos.controlar(canvas, {...})` cuida dos cliques: escolher a ferramenta, clicar os pontos, selecionar, arrastar um ponto ou o desenho inteiro, Delete apaga, duplo clique edita o texto, Esc cancela. Ímã, travar e ocultar ficam nas utilidades.

No app, os botões ficam no centro da linha de cima do gráfico ampliado: **caixa de ferramentas** (desenhos) e **π** (indicadores). Indicadores escolhidos valem para todos os gráficos; desenhos ficam por ativo (fonte + símbolo). Tudo é guardado neste navegador. Referências usadas: [ferramentas de desenho do TradingView](https://www.tradingview.com/support/solutions/43000703396-drawing-tools/), [indicadores embutidos do TradingView](https://www.tradingview.com/support/folders/43000587405-built-in-indicators/).
