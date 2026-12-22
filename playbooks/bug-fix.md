### Correção de bug

**Objetivo:** corrigir a causa, em todo lugar onde ela existe, com a menor mudança que a evidência justifica.

**Pronto quando:**

- Você reproduziu o defeito onde ele aparece. Peça ao usuário só se não alcança o alvo, e diga por quê.
- A causa está provada por execução, não por leitura. Corte as hipóteses ao meio até sobrar uma. O que uma hipótese refutada motivou sai do código.
- Um teste falhou pelo defeito e passa com a correção, com o mesmo comando. Se o defeito quebra uma regra geral, o teste é de propriedade.
- Todo lugar com a mesma falha foi corrigido, cada um com teste.
- O caso original funciona na mesma superfície.

**Armadilhas:** guarda, retry, erro engolido e valor limitado à força escondem o defeito em vez de corrigir (princípio **Corrija a causa raiz**). Se duas correções falharam no mesmo teste, a premissa das duas está errada: escreva-a e teste-a antes da terceira (princípio **Ataque a premissa**).

Faça você mesmo. No fim, siga `antes-do-commit`.

**Resposta:** a causa, a correção, os outros lugares e a saída do teste antes e depois.
