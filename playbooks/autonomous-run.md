### Execução autônoma

**A condição de saída é sua. Defina o que é pronto e vá até lá sem parar.**

1. Declare a condição de saída como um predicado verificável antes da primeira iteração (testes verdes, repro corrigido, todos os N PRs mesclados, pixel-diff zero).
2. Escolha o mecanismo de despertar com o comando `/loop` do Claude Code. Um evento a observar (CI, um merge, uma ref avançando) recebe um subagente vigia que acorda você no evento, com um heartbeat longo por tempo como reserva. Sem evento, um heartbeat de intervalo fixo, dimensionado para quando vale checar o resultado de novo. Declare o papel de cada subagente pela tabela da seção Subagentes das regras do alicerce. O subagente vigia usa `verificacao`.
3. Cada iteração faz a menor mudança que a evidência justifica, verifica contra o predicado e descarta mudanças que não ajudaram. Se a iteração avançou, rode o playbook **Antes do commit** e faça o commit. Reforço que "talvez ajude" é revertido, não fica de carona. Sequencie o trabalho pelo princípio **Sequencie em unidades verificáveis**: verifique cada unidade antes da seguinte, em vez de juntar as checagens no fim.
4. Descobertas no meio da execução que servem ao objetivo são suas. Resolva você mesmo, sob estas regras, skills quebradas, bugs relacionados, verificadores instáveis, ruído de revisão, falhas de ferramenta, follow-ups órfãos e desvios corrigíveis. Ponha correções fora da linha principal em um PR próprio. Não estacione trabalho reversível para o humano nem use `AskUserQuestion`. Leve ao humano só ações irreversíveis, decisões reais de produto ou de preferência que nenhum experimento resolve, ou um beco sem saída de verdade. Mantenha o predicado como motor principal e volte a ele depois de cada correção lateral.
5. Faça checkpoint a cada iteração no `decisions.tsv`: uma linha com o que mudou e se o predicado se moveu. Ao final, rode a skill **show-me-your-work**.
6. Pare quando o predicado for atendido. Um platô não é parada: continue e mude de abordagem para passar dele. Exponha um beco sem saída real em vez de girar em falso, e nunca relaxe o predicado para declarar vitória.

**Resposta:** a condição de saída, as iterações rodadas, o que entrou, o que foi descartado, o estado final do predicado.
