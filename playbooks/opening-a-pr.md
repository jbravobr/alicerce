### Abrir um PR

**Objetivo:** um PR que um revisor entende em um minuto. Quem abre é o agente principal, depois de `antes-do-commit`.

**Pronto quando:**

- O diff só tem o trabalho do PR, em commits pequenos que entram sozinhos.
- A skill **alicerce:no-comments** rodou uma vez sobre o diff da branch. Pule-a se o diff não tem código.
- O título segue `type(scope): subject`.
- O corpo tem menos de 40 linhas, com estes títulos `##`, sem os vazios: `Por quê`, `O que mudou`, `Escopo`, `Trade-offs` (só o que um revisor perguntaria), `Raio de impacto`, `Verificação`.
- O PR está pronto para revisão, sem `--draft`. Um PR que depende de outro usa a branch dele como base.
