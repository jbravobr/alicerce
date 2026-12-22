### Refatoração

**Objetivo:** mudar a estrutura sem mudar o comportamento. Um bug ou uma feature que aparecer no caminho vira outro commit.

**Pronto quando:**

- Um teste que fica no projeto fixa o comportamento, foi escrito antes da mudança e passou no código antigo. Ele cobre cada ramo e os dois lados de cada limite, com o valor esperado escrito no teste.
- O código novo e o antigo deram a mesma saída numa comparação ampla, inclusive com entrada inválida. O script da comparação pode ser descartável. O teste não.
- Todos os chamadores usam a forma nova, e a antiga saiu. Procure o nome também em strings e na documentação.
- O código ficou mais fácil de ler. Se não ficou, reverta.

**Armadilhas:** comparar com o antigo e apagar a comparação deixa o projeto sem teste. Um teste que recalcula o esperado com os mesmos dados do código passa mesmo com o dado errado. Uma abstração que não remove ramo nem estado inválido é só indireção.

Faça você mesmo. Um subagente só compensa numa edição mecânica grande. No fim, siga `antes-do-commit`.
