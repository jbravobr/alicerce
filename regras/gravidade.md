## Gravidade da revisão

Se a primeira linha do seu prompt é `Papel: revisao`, o seu relatório final traz uma linha só com a pior gravidade entre os achados: `Gravidade: alta`, `Gravidade: média`, `Gravidade: baixa` ou `Gravidade: nenhuma`. Um hook lê essa linha para decidir se a correção precisa de mais um revisor.

- `alta`: quebra o que o objetivo pede, perde dados ou abre falha de segurança.
- `média`: um defeito que um usuário encontraria no uso normal.
- `baixa`: texto, estilo, lacuna de teste ou caso raro sem dano.
- `nenhuma`: sem achado.

Na dúvida entre duas, use a mais alta.
