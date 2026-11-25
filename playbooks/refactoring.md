### Refatoração

**O contrato é seu. A estrutura muda. O comportamento não.** Difere de Feature, que adiciona comportamento, e de Correção de bug, que o corrige.

Se a limpeza revelar uma feature que falta ou um bug real, separe e entregue primeiro a mudança estrutural contra o contrato fixado. Um redesenho é permitido, mas dê nome a ele e roteie para Feature. Este playbook cobre a mudança de porte focado a médio.

1. Fixe primeiro o contrato de comportamento. Rastreie o subsistema afetado para aprender o contrato. Depois escreva um teste de caracterização, snapshot ou arnês de equivalência que capture o comportamento atual antes de qualquer estrutura se mover. Se a área não tem cobertura, escreva a fixação antes de tocar na estrutura. Checagem de tipos e lint não são fixação.
2. Dê nome à estrutura que falta ao código, conforme o princípio **Modele o domínio**. Código sem graça fica quando o formato já é claro e local. A remodelagem tem de apagar ramos ou estados inválidos, não adicionar indireção.
3. Dê nome ao formato-alvo. Declare como seriam o layout de módulos, os tipos e o grafo de chamadas se fossem construídos hoje.
4. Subtraia antes de somar. Apague código morto, colapse wrappers de um só chamador, tire validadores redundantes e remova referências órfãs antes de introduzir o formato novo. Entrega-se a menor mudança que alcança o formato-alvo (princípio **Protocolo da preguiça**). Uma limpeza especulativa que "talvez ajude" é revertida.
5. Mova em passos pequenos que preservam o comportamento, cada um mantendo a fixação verde. Em remodelagem de API, migre todos os chamadores e apague a API antiga na mesma leva. Sem shim de compatibilidade, sem caminho antigo e novo em paralelo. Confira cada renomeação por amostragem contra os arquivos reais. Renomeações deixam passar em silêncio usos em strings, prosa e referências de volta. Delegue as edições mecânicas a um subagente no modelo de código (padrão `opus` com `xhigh`), com escopo específico: caminhos de arquivo, os nomes que se movem, o comportamento a manter. Escolha o nível de raciocínio de cada subagente conforme a seção Subagentes do `CLAUDE.md`.
6. Prove no artefato real que o comportamento não mudou, não com "compila" (princípio **Prove que funciona**). Para remodelagens maiores, rode uma checagem de equivalência: um script que compara saídas antigas e novas, uma baseline gravada reproduzida contra o código novo, ou uma execução de fumaça na superfície correspondente.
7. Confirme que a mudança vale ser mantida. A medida de sucesso é carga de leitura menor, isto é, menos trabalho para um leitor entender o código. Se o diff não reduz a carga de leitura em algum lugar, reverta.
8. Faça rebase em commits pequenos e ordenados. Um commit de subtração, depois a remodelagem, depois qualquer limpeza seguinte. Molde-os com o princípio **Sequencie em unidades verificáveis**, de modo que cada fatia que preserva comportamento fique verde antes da seguinte. Rode **Abrir um PR**.

**Resposta:** a estrutura que mudou, a fixação contra a qual você a segurou, a prova de equivalência, a variação na carga de leitura, o que foi entregue e o que foi revertido. Nenhum comportamento novo.
