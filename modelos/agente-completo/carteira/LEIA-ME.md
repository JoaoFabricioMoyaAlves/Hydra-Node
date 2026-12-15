# Ligar uma carteira

Esta pasta vira uma função quando você cria os dois arquivos abaixo. O Hydra Node só lê a carteira: não existe pedido de compra, venda ou saque aqui. Crie a chave na corretora **só com permissão de leitura**.

`credenciais.json` tem apenas os nomes. Os valores o Hydra Node pede na ficha do agente e guarda no cofre deste computador:

```json
{
  "variaveis": [
    { "nome": "BINANCE_CHAVE", "descricao": "API Key da Binance, só leitura", "comoObter": "Binance > Perfil > Gerenciamento de API" },
    { "nome": "BINANCE_SEGREDO", "descricao": "Secret Key da mesma chave" }
  ]
}
```

`conexao.json`, com a conta Spot da Binance de exemplo:

```json
{
  "conexao": "api",
  "nome": "Binance Spot",
  "moeda": "USDT",
  "aCada": 5,
  "saldos": {
    "url": "https://api.binance.com/api/v3/account?omitZeroBalances=true",
    "cabecalhos": { "X-MBX-APIKEY": "{{BINANCE_CHAVE}}" },
    "assinatura": { "tipo": "hmac-sha256", "segredo": "BINANCE_SEGREDO" },
    "lista": "balances",
    "campos": { "ativo": "asset", "qtd": "free+locked" }
  },
  "movimentos": [
    {
      "url": "https://api.binance.com/api/v3/myTrades?symbol=BTCUSDT",
      "cabecalhos": { "X-MBX-APIKEY": "{{BINANCE_CHAVE}}" },
      "assinatura": { "tipo": "hmac-sha256", "segredo": "BINANCE_SEGREDO" },
      "campos": { "id": "id", "t": "time", "tipo": "isBuyer", "qtd": "qty", "preco": "price", "valor": "quoteQty" },
      "tipos": { "true": "entrada", "false": "saida" },
      "padrao": { "ativo": "BTC" }
    }
  ]
}
```
