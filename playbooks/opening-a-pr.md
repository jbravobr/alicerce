### Abrir um PR

Invocado ao fim de todos os outros playbooks.

Trabalhe em uma git worktree a partir do trunk e mantenha trabalho não relacionado fora dela. Faça rebase em commits pequenos, que possam entrar sozinhos.

Título: `type(scope): subject`, nomeando um símbolo real quando um deles carrega a mudança. Corpo: um briefing de um minuto, com menos de 40 linhas, com estes títulos `##` nesta ordem, sem os vazios: `## Por quê`, `## O que mudou`, `## Escopo`, `## Trade-offs` (só alternativas rejeitadas sobre as quais um revisor perguntaria), `## Raio de impacto`, `## Verificação`.

Empilhe os follow-ups por branch base. Abra os PRs prontos para revisão: `gh pr create` sem `--draft`, ou `origin pr create --status open` quando a CLI do Origin resolve o repositório.
