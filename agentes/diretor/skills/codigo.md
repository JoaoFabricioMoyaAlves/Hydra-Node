# Código de agente em JavaScript

No `hidra.json`: `"execucao":{"tipo":"js","entrada":"agente.js"}`. O código roda isolado: sem arquivos, sem `fetch`, sem `require`. Existe o objeto global `hidra`, e também `HidraAnalise` e `HidraIndicadores`.

## Permissões
`"permissoes"`: `internet: ["api.exemplo.com"]` (para hidra.buscar), `mercado: true` (ler candles de outros agentes e medir), `posicoes: true` (ler as posições de todos), `mesa: "simulada"` (operar na conta simulada), `ia: true` (chamar a IA sozinho). Peça só o que usar. O que os documentos usam entra sozinho.

## O que hidra faz
- `aoIniciar(fn)`: roda ao ligar. `aCada(ms, fn)`: repete, mínimo 5000.
- `json(url)` e `buscar(url, {metodo, cabecalhos, corpo})` → `{status, texto}`. Variável do cofre: `{{NOME}}` no cabeçalho ou depois do `?`.
- `publicar({tipo, ativo, importancia, texto, link, marca})`: tipo `Notícia`, `Registro` ou `Alerta`; importância 1 a 3. Com `marca`, o mesmo item não se repete.
- `estado(texto)`: o que aparece em "Agora:".
- `graficos()`: os gráficos dele e os que o usuário lhe deu, `{fonte, simbolo, tf, qtd}`. `candles({fonte, simbolo, tf, n})` → `{t,o,h,l,c,v}`; o último ainda está se formando.
- `marcar({fonte, simbolo, tf, zonas:[{de, ate, rotulo, tom}]})`: desenha no gráfico; tom `alta`, `baixa` ou `neutro`.
- `mesa({tipo:'abrir', fonte, simbolo, lado:'compra'|'venda', qtd, stopLoss, stopGain})`, `mesa({tipo:'encerrar', id, motivo})`. `posicoes()`. `aoMudarPosicao(fn)`.
- `medir({nome, fonte, simbolo, tf, n, qtd, sinais})`: backtest feito pela base; sinais `{t, lado, stopLoss, stopGain}`.
- `gaveta(nome, valor)` guarda e `gaveta(nome)` lê, mesmo depois de reiniciar.
- `pensar([{papel:'system', texto}, {papel:'user', texto}])` → o texto da resposta; exige `ia`.
- `ferramenta(nome, fn)`: liga uma ferramenta declarada em `"ferramentas":[{"nome":"cotacao","descricao":"...","parametros":{"type":"object","properties":{}}}]`, que o agente usa quando conversam com ele.
- `HidraAnalise.zonas(candles)`, `HidraAnalise.resumo(candles)` e `HidraAnalise.sinaisMedias(candles, curta, longa, stopATR, alvoATR)`.

## Modelo de alerta
```js
hidra.aoIniciar(() => {
  hidra.aCada(60000, async () => {
    for (const g of await hidra.graficos()) {
      await hidra.estado('acompanhando ' + g.simbolo);
      const cs = await hidra.candles({ fonte: g.fonte, simbolo: g.simbolo, tf: g.tf, n: 50 }), u = cs[cs.length - 2];
      if (u && u.c > u.o * 1.03) await hidra.publicar({ tipo: 'Alerta', ativo: g.simbolo, importancia: 3, texto: g.simbolo + ' subiu mais de 3% em um candle', marca: 'alta:' + g.simbolo + ':' + u.t });
    }
  });
});
```
Para operar com estratégia, leia antes ver_exemplo `agente-estrategia`, arquivo `agente.js`, e mude a função `sinais`. Para dar cotações por código, `fonte-js`. Para Python, `agente-python`.

## Cuidados
Contas em código, nunca na IA. Sem resposta da fonte, não invente valor: lance o erro, ele aparece no diagnóstico. Decida só com candle fechado. Guarde na gaveta o que já foi tratado.
