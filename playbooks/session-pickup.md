### Retomada de sessão

**O ponto de retomada é seu. Leia a trilha anterior, não a refaça.**

1. Localize a trilha anterior: o `decisions.tsv` do diretório de trabalho, a nota de retomada em `.audit/`, um transcript local ou uma branch enviada. Numa sessão nova, o hook de início de sessão informa o caminho e a data da nota de retomada mais recente. O usuário entra neste playbook pela skill `/alicerce:retomar`, que escolhe a nota e lê a trilha. Os transcripts deste workspace ficam em `~/.claude/projects/<slug>/<sessão>.jsonl`, e o hook de início de sessão informa o caminho da sessão atual. Leia só a pasta deste workspace. Não varra `~/.claude/projects/*/`: isso cruza fronteiras de workspace e lê conversas privadas de projetos não relacionados. Leia primeiro o panorama dos metadados e as últimas mensagens, depois volte procurando os pontos de decisão. Processe um transcript longo em um subagente e mantenha na thread principal só a linha do tempo reduzida. Escolha o nível de raciocínio de cada subagente conforme a seção Subagentes do `CLAUDE.md`.
2. Reconstrua o estado operacional: a branch e a worktree, o que já entrou (`git log`, `git diff` contra a base), os todos abertos, as decisões tomadas. A trilha anterior é entrada com autoridade. Resista ao viés de rederivá-la.
3. Compare feito e pendente. Confronte o que foi entregue com o que foi planejado, dê nome ao ponto de retomada, não rode de novo o repro anterior nem refaça trabalho concluído. Uma passada de "deixa eu verificar do zero" significa tratar a trilha como não confiável quando ela tem autoridade.
4. Roteie o trabalho restante para o playbook correspondente e escolha o veredito: continuar a execução, entregar uma recomendação pronta, ratificar ou derrubar uma conclusão anterior, ou fazer o postmortem de uma execução que falhou. O playbook de retomada termina aqui. O playbook roteado é dono do resto.
5. Verifique as alegações herdadas contra o objetivo original, no artefato real (princípio **Prove que funciona**). Um autorrelato anterior aprovado não é a prova.

**Resposta:** onde o agente anterior parou, o que você herdou e o que refez (idealmente nada refeito), o ponto de retomada e o resultado.
