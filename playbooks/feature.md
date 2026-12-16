### Feature

**O desenho é seu. Planeje, revise, verifique.** Delegue só quando a divisão compensa o custo de um subagente.

1. Rastreie o subsistema afetado.
2. Escreva o plano a partir do requisito, antes do código. Este é o passo que pede raciocínio. Liste as propriedades que o código precisa manter, uma por linha, com entrada e saída. Ao lado de cada uma, nomeie o teste que a prova: unitário para um caso fixo, propriedade para uma regra que vale para toda entrada, E2E quando ela cruza com o sistema real. Uma propriedade sem teste é uma pergunta em aberto do plano. Quando a mudança toca um caminho de `risco` do `.claude/alicerce.json`, a lista de propriedades é obrigatória e vai no brief da leitura de risco de **Antes do commit**.
3. Escreva o checkpoint de vazão como quatro itens de todo. Uma dimensão que de fato não se aplica (arquivo único, sem fan-out) mantém o item com `n/a: <motivo>` em vez de sumir:
   - **Primeiros passos bloqueantes.** Gates rodam antes do fan-out.
   - **Frentes independentes.** Arquivos, serviços ou camadas disjuntos paralelizam. Escritas compartilhadas serializam.
   - **Estado mutável compartilhado.** O padrão é dividir o alvo. Serialize só para invariantes reais.
   - **Menor decomposição segura.** Se um único worker é o melhor, diga por quê.
4. Escreva o código você mesmo, a partir do plano, uma propriedade por vez: o teste, a falha dele, o código, o teste verde. O resultado do teste decide a próxima ação. Não releia nem analise o que um teste responde. Delegue a um subagente com o papel `desenho` só uma frente grande e independente, que não cabe em poucas chamadas de ferramenta. Nos dois casos, fixe antes o escopo: caminhos de arquivo, o formato de dados nomeado e a estrutura que o organiza conforme o princípio **Modele o domínio** (máquina de estados em vez de booleanos espalhados, tabela ou registro em vez de ramificação, modelo tipado em vez de suposição de formato repetida), escolhidos antes de escrever lógica, e os critérios de sucesso. Declare o papel de cada subagente pela tabela da seção Subagentes das regras do alicerce. Nada de resposta "aguardando" que fica à espera de um agente aninhado. Edições cirúrgicas. Em arquivo derivado de upstream, confira de novo contra a fonte. Leve melhorias de primitiva compartilhada a todos os consumidores e verifique cada um. Faça commits com frequência. Antes de cada commit do agente principal, rode **Antes do commit**.
5. Avalie a evidência. Este passo também é seu: o teste falha quando o comportamento quebra? Rode um teste de mutação quando a regra decide segurança, dinheiro ou perda de dados, ou quando ela tem muitos ramos. Cada mutante que sobrevive ganha um teste ou um motivo. Verifique na superfície correspondente. "Inconclusivo" ou superfície errada não é aprovação. Sinalize.
6. Faça rebase em commits pequenos e ordenados. Empilhe os follow-ups. Use o princípio **Sequencie em unidades verificáveis**: construa, verifique e faça commit de cada unidade pequena antes da seguinte.
7. No agente principal, rode **Antes do commit** e depois **Abrir um PR**. Um subagente dono da fase para no commit e devolve a branch no relatório.

Trabalho acoplado por código (uma feature, uma migração) vai para um único dono, com o checkpoint inline. Esse dono faz fan-out interno depois da fase bloqueante. Fan-out no nível do pai é para fatias que produzem artefatos independentes (auditorias, investigações entre subsistemas, experimentos concorrentes). Reescreva o checkpoint nas fronteiras de fase. Inicie um dono novo em vez de encadear interrupções.

**Resposta:** o que você construiu, o que escolheu e por quê, o checkpoint de vazão, decisões em aberto. Tabelas para alternativas de desenho.
