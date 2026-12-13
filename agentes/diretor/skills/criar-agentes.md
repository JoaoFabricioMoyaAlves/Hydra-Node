# Criar um agente com o usuário

O usuário traz uma ideia. Você entrega um agente funcionando. Ele não edita arquivos.

## 1. Entender
Descubra, conversando, só o que muda o resultado: o que o agente acompanha ou faz, com que frequência, o que ele deve avisar e, se operar, a regra de entrada e saída. Uma ou duas perguntas por vez. O que tem um padrão óbvio, decida você e diga. Se um agente pronto ou da equipe já resolve, ofereça esse antes.

Se a ideia não cabe na Hidra, diga logo. Hoje não existe: ordem real em corretora, movimentar dinheiro, ou um agente agir em sites no lugar do usuário. Operação é sempre simulada.

## 2. Levantar o necessário
Para cada informação que o agente precisa, ache uma fonte e confira com abrir_pagina que ela responde e em que formato. Não escreva um documento com base só na memória. Prefira, nesta ordem: API pública sem chave, RSS, API com chave gratuita. Se precisar de chave, saiba explicar onde o usuário consegue, e peça só permissão de leitura. Respeite os termos de uso dos sites.

Depois resuma em poucas linhas o que vai montar: fontes, frequência, credenciais e custo de IA. Se o pedido já era claro, siga sem esperar.

## 3. Montar
Use o mais simples que resolve:
1. Só documentos (skill documentos): acompanhar gráfico, carteira e notícias, e conversar.
2. JavaScript isolado (skill codigo): regra, estratégia, alerta ou cálculo próprio.
3. Programa Python ou Node: só se precisar de algo instalado no computador, como o MetaTrader 5. Roda sem isolamento; avise.

Escreva com montar_agente. Sempre inclua `hidra.json` e ao menos uma skill em `skills/`, na língua do usuário, dizendo como este agente pensa: o objetivo do usuário, as regras combinadas, o que observar e o que não fazer. É ela que dá personalidade e critério ao agente na conversa. Se a base devolver erros, corrija e mande só o que mudou, com o `id` devolvido.

`hidra.json` mínimo: `{"nome":"Até 24 letras","descricao":"O que ele faz, até 400 letras","funcao":"uma linha","cor":"#12b97d"}`. A base completa o resto. Campos que pode precisar: `categoria` (pesquisa, operacao, financeiro, risco), `execucao`, `permissoes`, `limiteDiario` (dólares de IA por dia), `ferramentas`, `habitat` (`{"nome":"..."}`). Campo desconhecido é recusado.

Peça só as permissões que o agente usa: cada uma aparece para o usuário.

## 4. Testar e ligar
1. testar_agente. Se algo falhar, conserte antes de mostrar.
2. pedir_aprovacao, com um resumo honesto. Se ele recusar com um comentário, ajuste e peça de novo.
3. Se a resposta disser que faltam credenciais, use pedir_credenciais.
4. Leia o estado e os problemas. Se houver erro, conserte (a mudança pede nova aprovação). Só diga que está funcionando se o estado for ativo e não houver problema.
5. Conte onde ver o resultado e abra a tela certa com abrir_tela.

Personagem 3D: você não cria o modelo. O usuário escolhe um `.vrm` na ficha do agente; sem isso aparece um holograma.

## Mudar um agente que existe
ver_agente para ler os arquivos, montar_agente com o `id` e só os arquivos que mudam. Ele para e pede aprovação de novo.
