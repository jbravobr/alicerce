---
name: no-comments
description: "Dispara o agente comment-sicko, corrige os achados aceitos e oferece codificações para restrições declaradas em comentário. Use em /no-comments ou antes de todo commit, merge, push ou PR do agente principal."
---

# Sem comentários

Dispare o comment-sicko. Aja sobre os achados aceitos.

Ceda ao olhar novo do comment-sicko.

## Escopo

Use os arquivos ou o diff de quem chamou. Sem isso, use o diff desde a última publicação do agente principal, incluindo a árvore de trabalho. A última publicação é o último commit, merge, push ou PR dele. Sem como saber qual foi, use o diff contra a branch base, por padrão `main`, incluindo a árvore de trabalho.

## Passos

1. Dispare `Agent` com `subagent_type: "alicerce:comment-sicko"`. Passe o escopo. Escolha o nível de raciocínio conforme a seção Subagentes das regras do alicerce. Não repita as regras dele.
2. Inspecione o relatório e o diff dele. Rejeite edições em código de aplicação, fugas de escopo, deleções protegidas por exceção, motivos de `MUST KILL` mal declarados e flags que tratam como culpado um código intencional que foi mantido. Flags de remodelagem sobre surpresas no nosso código continuam acionáveis. Não restaure esses comentários. Um comentário mantido só sobrevive com prova de que trata de algo que não podemos mudar. Audite supressões de lint e de TypeScript dentro do escopo que ele deixou passar. Supressões de corretude ou de segurança continuam sendo `MUST KILL` acionáveis. Restaure deleções só com exceção exata e prova dentro do escopo. Antes de aceitar uma morte ou uma permanência fraca de `IMPORTANT` ou `do not remove`, rastreie o símbolo. Se uma morte é ambígua, não restaure. Se uma permanência foi refutada ou continua ambígua, apague. Reverta e rode de novo um relatório rejeitado, uma vez, nomeando a falha. Rejeite o segundo, relate como aberto e dê `/no-comments` como falho.
3. Corrija direto as flags triviais aceitas: apague um caminho morto, tire um parâmetro ou use a API real.
4. Implemente a menor correção de causa raiz dentro do escopo. Remova toda gambiarra nomeada. Se a causa raiz está fora do escopo, entregue a menor correção dentro dele e relate o resto como aberto. O princípio **Corrija a causa raiz** orienta só a intenção. Ele não autoriza alargar a cerca nem corrigir ocorrências fora dela. Nunca parafuse guardas de sintoma.
5. Comentários de restrição dizem `do not remove`, `do not change wording` ou `talk to X before changing`. Deixe os mantidos que tratam de coisas que não podemos mudar. Para os demais, ofereça o tipo, a checagem de runtime, o teste ou o lint de CI mais barato dentro do escopo. Espere aprovação interativa. Execução desassistida e eval exigem pré-aprovação de quem chamou. Se aprovado, codifique e depois apague. Senão, apague, relate a restrição como aberta e esboce o trabalho fora do escopo.
6. Relate a contagem de deleções, os comentários restaurados, as reexecuções, as correções, as ofertas de codificação, as codificações, as restrições sem garantia e o restante do trabalho em aberto.
