### Pausar com segurança

**Uma parada limpa é sua. Deixe um checkpoint do qual um agente que começa a frio consiga retomar.** Vale quando o usuário pede uma pausa, pergunta se pode digitar `/clear` ou fala em abrir uma sessão nova. Diante de "continue", "vou dormir, continue" ou "não pare", não pause.

1. Pare em uma fronteira segura. Termine o passo atômico atual ou desfaça-o. Não comece nada novo e cancele os subagentes aninhados. A revisão do passo 3 é a única exceção.
2. Não tome nenhuma ação irreversível para pausar. Sem PR e sem push, a menos que já houvesse um aberto.
3. Torne o trabalho durável na branch atual, para nada se perder.
   - Com tempo para a revisão, rode o playbook **Antes do commit** e faça commit das edições pendentes como um único commit `chore(wip): <assunto>`. Se a árvore está quebrada, diga isso em uma linha no corpo do commit.
   - Sem tempo para a revisão, deixe as edições sem commit na árvore e registre isso na nota de retomada.
4. Escreva a nota de retomada fora do contexto, em `.audit/<slug>-resume.md` na raiz do repositório. Fora de um repositório git, a raiz é a pasta de trabalho. O `<slug>` é o nome da branch depois da última `/`. A branch `feat/entrevista-por-chat` dá `entrevista-por-chat`. Troque por hífen cada caractere que não é letra, dígito, ponto, hífen ou sublinhado: a branch `feat/a+b` dá `a-b`. Com o HEAD destacado ou fora de um repositório git, o `<slug>` é `sessao-` seguido dos 8 primeiros caracteres do id da sessão. Use só esse caminho: o hook de parada e a `/alicerce:retomar` procuram a nota nele. Comece a nota pela linha obrigatória `Fase atual: <fase>`, com a fase escrita como na coluna `phase` do log. Quando o trabalho termina, a linha vira `Fase atual: concluído`. Grave a nota concluída depois da última linha do log: o hook de parada cobra a nota concluída mais antiga que essa linha. Depois dessa linha, a nota tem estas seções:
   - O objetivo, nas palavras do usuário.
   - As decisões do usuário.
   - O plano, com as fases feitas e as que faltam. Dê a cada fase o nome que ela tem na coluna `phase` do log.
   - As convenções da tarefa.
   - O estado atual, com o que já está verificado.
   - As pendências.
   - O próximo passo.
   - O caminho do log de decisões, sem copiar as linhas dele.

   Depois da nota, o usuário pode digitar `/clear` em vez de compactar. Na sessão nova, ele digita `/alicerce:retomar`, e o agente retoma pela nota.

**Resposta:** onde você está no ciclo, o que está em disco e o que ainda está só na sua cabeça (caminhos, sem despejo de diff), os commits que fez e se a árvore está limpa, e a primeira ação na retomada. Isto é uma pausa, não um relatório final.
