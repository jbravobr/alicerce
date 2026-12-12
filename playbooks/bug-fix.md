### Correção de bug

**A tarefa é sua. Planeje, revise, verifique.** Delegue a investigação e a correção a subagentes e continue na liderança. Declare o papel de cada subagente pela tabela da seção Subagentes das regras do alicerce.

Seja científico. Cada linha entregue tem origem em evidência de execução. Reforço que "talvez ajude" é hipótese, não correção, e não é entregue. Quando a evidência refuta uma hipótese, reverta o que ela motivou. Entrega-se a menor mudança que a evidência justifica, e nada além.

1. Reproduza você mesmo, na superfície onde o bug aparece, mesmo quando um protocolo de debug ou de instrumentação manda pedir ao usuário que reproduza. Peça ao usuário só com um motivo declarado e específico de por que você não alcança o alvo, e só depois de ir até onde dá. Se não reproduzir direto, sintetize o gatilho, aperte as condições ou instrumente até disparar.
2. Faça busca binária da causa. Monte as hipóteses candidatas e elimine até sobrar uma. Parta de um rastreio do subsistema afetado. A cada passada, escolha o corte que elimina a maior parte do espaço restante, colha evidência de execução e descarte. Quando o estado do programa não estiver claro, adicione instrumentação ou log e leia enquanto o código roda. Não adivinhe. Para uma caçada longa ou teimosa, use o comando `/loop` do Claude Code. Confirme o *mecanismo* sobrevivente com evidência de execução antes do passo 3. A investigação delegada usa o papel `diagnostico`.
3. Planeje a correção. Delegue a implementação a um subagente com o papel `correcao`. O brief traz o defeito no formato de achado: `### Achado`, `Local`, `Comando`, `Saída`, `Correção`, `Teste` e `Gravidade`. Escreva `Correção: em aberto` quando ela pede uma escolha de desenho. Cite entre crases o código ou o arquivo na `Correção` e no `Teste`. O hook escolhe o modelo por esses campos.
4. Verifique na mesma superfície. O repro original agora passa. "Inconclusivo" ou superfície errada não é aprovação. Sinalize. Teste unitário mostra comportamento de ramo, não ausência de bug.
5. Organize os commits para que o repro que falha entre no histórico antes da correção. Este é o caso canônico do princípio **Sequencie em unidades verificáveis**: primeiro o teste que falha, depois a correção por cima. Antes de cada commit do agente principal, rode **Antes do commit**.
6. No agente principal, rode **Antes do commit** e depois **Abrir um PR**. Um subagente dono da fase para no commit e devolve a branch no relatório.

**Resposta:** o que estava quebrado, a causa raiz, a correção, como você verificou. Cole literalmente a saída do repro falhando e depois passando.
