### Antes do commit

**A revisão é sua. Ela vem antes de toda publicação.** Publicação é todo `git commit`, `merge`, `cherry-pick`, `revert`, `am` e `push`, e todo `gh pr create`, `gh pr merge` e `origin pr create`. Um hook confere cada publicação do agente principal contra a revisão da janela.

A janela começa na última publicação aceita do agente principal que tem mudança depois dela. Uma publicação sem mudança depois dela não recomeça a janela. Por isso, commits pequenos seguidos usam a mesma revisão. O painel conta só se foi lançado depois da última mudança. O `alicerce:comment-sicko` deixa de contar quando outro autor muda o projeto depois de um painel concluído. Por isso, lance o painel depois que o `alicerce:comment-sicko` terminar e depois das suas correções aos achados dele.

O hook nega a publicação sem a revisão dos passos 1 a 3 nestes casos:

- Um `commit`, `cherry-pick`, `revert` ou `am`, quando a janela tem mudança ou quando o commit leva arquivo fora dos logs.
- Um `push`, `merge` ou PR, quando a janela tem commit de subagente.

Fora desses casos, pule para o passo 7.

Um subagente não roda estes passos. Ele pode fazer `commit`, `cherry-pick`, `revert`, `am` e `merge` local. O hook nega push e PR de subagente. A revisão do trabalho dele acontece na próxima publicação do agente principal.

**Passo opcional.** Num diff pequeno de efeito amplo, como uma mudança de hook ou de regra, rode a skill **alicerce:raio-de-impacto** antes do passo 2. O hook não exige este passo. Ele conta o painel da skill como painel, mas rode o passo 2 do mesmo jeito.

1. Rode a skill **alicerce:no-comments** sobre o diff desde o início da janela, incluindo a árvore de trabalho.
2. Rode o painel de revisão: duas chamadas `Agent` com o mesmo prompt, uma em `fable` e outra em `opus`. O prompt abre com `Papel: revisao` e traz o objetivo, o intervalo de commits e os arquivos, e pede os achados em ordem de gravidade. Ele exige que cada achado venha provado por uma execução contra o código real, como um teste que falha, um script que reproduz o erro ou a saída de um comando. Cada achado traz o comando, a saída que ele imprimiu e a saída que o objetivo pede. O assento deixa de fora o que não rodou, e nenhum achado é um resultado válido. Achado sem o comando e a saída não vale.
3. Espere a conclusão dos três subagentes: o `alicerce:comment-sicko` e os dois do painel. O hook conta a notificação de conclusão, não o lançamento.
4. Grave no log uma linha por achado, com `result` igual a `aceito` ou `recusado` e o motivo em `why`.
5. Corrija os achados aceitos e volte ao passo 1. A revisão depois da correção cobre só o delta dela. Depois de 2 painéis seguidos de correção, o hook nega a publicação até o usuário escrever uma mensagem depois da conclusão do último painel, então pare e pergunte a ele.
6. Feche cada linha `open` resolvida com uma linha que cita o `ts` completo dela na coluna `evidence`.
7. Publique. Num commit, a primeira linha da mensagem segue `type(scope): subject`, e o corpo abre com o objetivo. Para PR, siga também **Abrir um PR**.
