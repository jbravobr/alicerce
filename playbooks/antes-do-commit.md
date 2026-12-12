### Antes do commit

**A revisão é sua. Ela vem antes de toda publicação.** Publicação é todo `git commit`, `merge`, `cherry-pick`, `revert`, `am` e `push`, e todo `gh pr create`, `gh pr merge` e `origin pr create`. Um hook confere cada publicação do agente principal contra a revisão da janela.

A janela começa na última publicação aceita do agente principal que tem mudança depois dela. Uma publicação sem mudança depois dela não recomeça a janela. Por isso, commits pequenos seguidos usam a mesma revisão. O painel e o assento da correção contam só se foram lançados depois da última mudança. O `alicerce:comment-sicko` deixa de contar quando outro autor muda o projeto depois de uma revisão completa. Por isso, lance o painel ou o assento depois que o `alicerce:comment-sicko` terminar e depois das suas correções aos achados dele.

O hook nega a publicação sem a revisão dos passos 1 a 3 nestes casos:

- Um `commit`, `cherry-pick`, `revert` ou `am`, quando a janela tem mudança ou quando o commit leva arquivo fora dos logs.
- Um `push`, `merge` ou PR, quando a janela tem commit de subagente.

Fora desses casos, pule para o passo 7.

Um subagente não roda estes passos. Ele pode fazer `commit`, `cherry-pick`, `revert`, `am` e `merge` local. O hook nega push e PR de subagente. A revisão do trabalho dele acontece na próxima publicação do agente principal.

**Passo opcional.** Num diff pequeno de efeito amplo, como uma mudança de hook ou de regra, rode a skill **alicerce:raio-de-impacto** antes do passo 2. O hook não exige este passo. Ele conta o painel da skill como painel, mas rode o passo 2 do mesmo jeito.

1. Rode a skill **alicerce:no-comments** sobre o diff desde o início da janela, incluindo a árvore de trabalho.
2. Na primeira revisão da janela, rode o painel de revisão: duas chamadas `Agent` com o mesmo prompt, uma em `fable` e outra em `opus`. Na revisão de uma correção, depois que um painel concluído da janela foi superado por uma mudança, rode um assento só: uma chamada `Agent` em `opus`. O par também serve. Um painel incompleto não abre a correção, e uma publicação seguida de mudança volta a pedir o par. O prompt, do painel ou do assento, abre com `Papel: revisao` e traz o objetivo, o intervalo de commits e os arquivos, e pede os achados em ordem de gravidade. Ele exige que cada achado venha provado por uma execução contra o código real, como um teste que falha, um script que reproduz o erro ou a saída de um comando. O hook entrega ao revisor o formato do achado, com a correção proposta e o teste que falha, e recusa o relatório incompleto. O assento deixa de fora o que não rodou, e nenhum achado é um resultado válido. Achado sem o comando e a saída não vale. O relatório traz a linha `Gravidade:` com a pior gravidade dos achados, e o hook de início de subagente já pede essa linha ao revisor. Na correção, `Gravidade: alta` ou `média`, ou um relatório fora do formato de achado, traz o `fable` de volta: se você corrigir o achado, a revisão seguinte é o par; se você o recusar, rode uma chamada em `fable` com o mesmo prompt do assento.
3. Espere a conclusão dos subagentes: o `alicerce:comment-sicko` e os dois do painel, ou o do assento. O hook conta a notificação de conclusão, não o lançamento.
4. Grave no log uma linha por achado, com `result` igual a `aceito` ou `recusado` e o motivo em `why`.
5. Separe os achados aceitos pela maior gravidade que um assento deu a cada um. Se algum é `alta` ou `média`, corrija todos e volte ao passo 1. Para delegar a correção, use o papel `correcao` e copie os achados aceitos no prompt, sem mudar os campos. O hook escolhe o modelo. Se só há achados de gravidade `baixa`, não corrija agora: grave uma linha `open` para cada um e siga para o passo 6. Lacuna de teste e ajuste de texto são achados baixos. A revisão depois da correção cobre só o delta dela. Depois de 2 revisões concluídas e superadas por mudança, painel ou assento, o hook nega a publicação até o usuário escrever uma mensagem depois da conclusão da última, então pare e pergunte a ele.
6. Feche cada linha `open` resolvida com uma linha que cita o `ts` completo dela na coluna `evidence`.
7. Publique. Num commit, a primeira linha da mensagem segue `type(scope): subject`, e o corpo abre com o objetivo. Para PR, siga também **Abrir um PR**.
