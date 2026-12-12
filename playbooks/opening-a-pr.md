### Abrir um PR

Invocado ao fim de todos os outros playbooks. O agente principal abre o PR, depois de **Antes do commit**. Um subagente para no commit e devolve a branch no relatório, porque um hook nega push e PR de subagente.

Trabalhe em uma git worktree a partir do trunk e mantenha trabalho não relacionado fora dela. Faça rebase em commits pequenos, que possam entrar sozinhos.

Antes de abrir o PR, rode a skill **alicerce:no-comments** uma vez sobre o diff da branch inteira. Faça os commits dela pelo **Antes do commit**. Não a repita a cada commit nem depois das correções. Pule-a se o diff não tem código.

Título do PR e primeira linha da mensagem de cada commit: `type(scope): subject`, nomeando um símbolo real quando um deles carrega a mudança. Corpo do PR: um briefing de um minuto, com menos de 40 linhas, com estes títulos `##` nesta ordem, sem os vazios: `## Por quê`, `## O que mudou`, `## Escopo`, `## Trade-offs` (só alternativas rejeitadas sobre as quais um revisor perguntaria), `## Raio de impacto`, `## Verificação`.

Empilhe os follow-ups por branch base. Abra os PRs prontos para revisão: `gh pr create` sem `--draft`, ou `origin pr create --status open` quando a CLI do Origin resolve o repositório.
