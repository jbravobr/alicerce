### Feature

**O desenho é seu. Planeje, revise, verifique.** Delegue a implementação. Continue na liderança.

1. Rastreie o subsistema afetado.
2. Escreva o checkpoint de vazão como quatro itens de todo. Uma dimensão que de fato não se aplica (arquivo único, sem fan-out) mantém o item com `n/a: <motivo>` em vez de sumir:
   - **Primeiros passos bloqueantes.** Gates rodam antes do fan-out.
   - **Frentes independentes.** Arquivos, serviços ou camadas disjuntos paralelizam. Escritas compartilhadas serializam.
   - **Estado mutável compartilhado.** O padrão é dividir o alvo. Serialize só para invariantes reais.
   - **Menor decomposição segura.** Se um único worker é o melhor, diga por quê.
3. Delegue a escrita do código a um subagente no modelo de código (padrão `opus` com `xhigh`), com escopo específico: caminhos de arquivo, o formato de dados nomeado e a estrutura que o organiza conforme o princípio **Modele o domínio** (máquina de estados em vez de booleanos espalhados, tabela ou registro em vez de ramificação, modelo tipado em vez de suposição de formato repetida), escolhidos antes de o delegado escrever lógica, e os critérios de sucesso. Escolha o nível de raciocínio de cada subagente conforme a seção Subagentes do `CLAUDE.md`. A delegação é obrigatória: não há escape de "pulei porque", e o Protocolo da preguiça não se sobrepõe a ela (o ganho é a separação entre quem escreve e quem revisa, não linhas economizadas). Um subagente proibido de disparar agentes cumpre a regra assumindo o diff diretamente, com a mesma separação de revisão. Nada de resposta "aguardando" que fica à espera de um agente aninhado. Edições cirúrgicas. Em arquivo derivado de upstream, confira de novo contra a fonte. Leve melhorias de primitiva compartilhada a todos os consumidores e verifique cada um. Faça commits com frequência. Antes de cada commit do agente principal, rode **Antes do commit**.
4. Verifique na superfície correspondente. "Inconclusivo" ou superfície errada não é aprovação. Sinalize.
5. Faça rebase em commits pequenos e ordenados. Empilhe os follow-ups. Use o princípio **Sequencie em unidades verificáveis**: construa, verifique e faça commit de cada unidade pequena antes da seguinte.
6. No agente principal, rode **Antes do commit** e depois **Abrir um PR**. Um subagente dono da fase para no commit e devolve a branch no relatório.

Trabalho acoplado por código (uma feature, uma migração) vai para um único dono, com o checkpoint inline. Esse dono faz fan-out interno depois da fase bloqueante. Fan-out no nível do pai é para fatias que produzem artefatos independentes (auditorias, investigações entre subsistemas, experimentos concorrentes). Reescreva o checkpoint nas fronteiras de fase. Inicie um dono novo em vez de encadear interrupções.

**Resposta:** o que você construiu, o que escolheu e por quê, o checkpoint de vazão, decisões em aberto. Tabelas para alternativas de desenho.
