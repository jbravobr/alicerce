### Pausar com segurança

**Uma parada limpa é sua. Deixe um checkpoint do qual um agente que começa a frio consiga retomar.** Só vale quando pedido de forma explícita. Diante de "continue", "vou dormir, continue" ou "não pare", não pause.

1. Pare em uma fronteira segura. Termine o passo atômico atual ou desfaça-o. Não comece nada novo e cancele os subagentes aninhados. A revisão do passo 3 é a única exceção.
2. Não tome nenhuma ação irreversível para pausar. Sem PR e sem push, a menos que já houvesse um aberto.
3. Torne o trabalho durável na branch atual, para nada se perder.
   - Com tempo para a revisão, rode o playbook **Antes do commit** e faça commit das edições pendentes como um único commit `chore(wip): <assunto>`. Se a árvore está quebrada, diga isso em uma linha no corpo do commit.
   - Sem tempo para a revisão, deixe as edições sem commit na árvore e registre isso na nota de retomada.
4. Escreva a nota de retomada fora do contexto. Registre intenção, o que você estava fazendo, progresso e o que está verificado, estado atual, próximos passos, arquivos-chave e armadilhas. Grave em `.audit/<slug>-resume.md` no diretório de trabalho. Se existe uma trilha de `decisions.tsv`, aponte para ela em vez de duplicá-la. Depois da nota, o usuário pode digitar `/clear` em vez de compactar, e a sessão nova recebe do hook de início de sessão o caminho da nota.

**Resposta:** onde você está no ciclo, o que está em disco e o que ainda está só na sua cabeça (caminhos, sem despejo de diff), os commits que fez e se a árvore está limpa, e a primeira ação na retomada. Isto é uma pausa, não um relatório final.
