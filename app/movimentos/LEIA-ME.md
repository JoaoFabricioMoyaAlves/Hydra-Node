# Movimentos que vêm com o Hydra Node

O Diretor e os outros agentes usam estes movimentos para respirar, conversar, andar e gesticular. Eles já vêm no formato
VRM Animation (`.vrma`), convertidos pelo projeto [open-vrma](https://huggingface.co/datasets/Sanami/open-vrma), que
libera a conversão em CC0 1.0. Os arquivos não foram alterados: cortes e ajustes são feitos pelo programa ao carregar.

| Pasta | Origem | Licença |
|---|---|---|
| `quaternius/` | [Universal Animation Library 1 e 2](https://quaternius.com/packs/universalanimationlibrary.html), de Quaternius | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) (domínio público) |
| `cmu/` | [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu/) | Pode copiar, modificar e redistribuir, inclusive dentro de produtos vendidos. Não pode vender os movimentos em si, nem convertidos |

Crédito pedido pela CMU:

> The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

## Para acrescentar um movimento

1. Confira se a licença permite redistribuir. Os do Mixamo e do pacote oficial do VRoid **não** podem vir para cá: carregue-os só no
   seu computador, em Configurações > Movimentos.
2. Coloque o `.vrma` na pasta da origem e acrescente uma linha em `lista.json`:

| Campo | O que é |
|---|---|
| `arq` | caminho do arquivo a partir desta pasta |
| `tipo` | `parado`, `fala`, `andar` ou `gesto` |
| `laco` | `true` quando o fim encontra o começo |
| `ini`, `fim` | trecho usado, em segundos (opcional) |
| `frente` | `true` quando a gravação não olha para a frente |
