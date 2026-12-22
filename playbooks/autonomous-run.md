### Execução autônoma

**Objetivo:** chegar à condição de saída sem parar.

**Antes de começar:** escreva a condição de saída como algo que um comando verifica, como testes verdes ou os PRs mesclados.

**Em cada volta:** a menor mudança que a evidência justifica, a checagem, o commit se avançou (siga `antes-do-commit`) e a nota de retomada atualizada, no formato de `pause-safely`. O que não ajudou é revertido.

- Resolva você mesmo o que aparece no caminho e serve ao objetivo. Não pergunte sobre trabalho que se desfaz.
- Leve ao usuário só ação irreversível, decisão de produto que nenhum experimento resolve ou um beco sem saída de verdade.
- Para esperar um evento, como o CI, use tarefa em segundo plano ou `/loop`.

**Pronto quando** a condição de saída é verdadeira. Se o progresso parou, mude de abordagem. Nunca afrouxe a condição para declarar vitória.

**Resposta:** a condição, o que entrou, o que foi descartado e o estado final.
