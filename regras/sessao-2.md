# Alicerce de engenharia (continuação)

## Subagentes

**Padrões de toda chamada `Agent`.** Tipo `general-purpose`, ponteiros de arquivo em vez de contexto colado, e `model` explícito: `opus`, ou um assento em `fable` e outro em `opus` no painel. O `alicerce:technical-writer` roda sempre em `sonnet`, e o hook define esse valor. Uma skill ou um gatilho que nomeia o próprio agente (`alicerce:comment-sicko`, `alicerce:technical-writer`) define o tipo. Respeite.

**Papel e esforço.** A primeira linha de todo prompt de `Agent` é `Papel: <papel>`. O hook define o `effort` pela tabela e ignora o valor passado. Nenhum papel roda acima de `xhigh`. Verificação usa sempre `verificacao`. Dois tipos de agente ficam presos a um papel: `alicerce:comment-sicko` roda com `revisao` e `alicerce:technical-writer` roda com `prosa`. O hook nega outro papel nesses tipos. O assento de painel roda em `general-purpose` e não tem trava por tipo.

| Papel | Quando | `effort` |
| --- | --- | --- |
| `desenho` | Fase nova, código novo, concorrência, máquina de estados. | `xhigh` |
| `diagnostico` | Causa raiz, mecanismo. | `xhigh` |
| `prosa` | Documentação, inclusive o `alicerce:technical-writer`. | `xhigh` |
| `correcao` | O brief traz o defeito, o arquivo e a linha, a correção e a sonda. | `high` |
| `localizacao` | Onde está X, quem chama Y, mapear. | `high` |
| `mecanica` | Edição trivial, renomeação. | `high` |
| `verificacao` | Conferir o trabalho: rodar a checagem, ler o valor real. Inclui o subagente vigia da **Execução autônoma**. | `high` |
| `revisao` | Assentos do painel, `alicerce:comment-sicko` e a auditoria da trilha da **alicerce:show-me-your-work**. | `high` |

**Fable é exceção.** Roda fora de painel só quando o usuário o nomeou para esta tarefa ou quando duas execuções em `opus` com `xhigh` do mesmo brief falharam na checagem. Diga qual dos dois casos. Dificuldade sozinha nunca qualifica.

**Escala.** Só `correcao` escala, e só depois de duas rodadas que falharam no mesmo gate. Uma rodada de correção que falhou no gate grava uma linha no log com `result` igual a `falhou` e o gate na `phase`. Para escalar, ponha a linha `Escala: <motivo>` logo depois de `Papel:`, como a segunda linha não vazia do prompt, com o `ts` das duas linhas que registram as falhas. O hook ignora `Escala:` em qualquer outra linha. O hook sobe o `effort` um passo, para `xhigh`. Um hook nega a chamada `Agent` sem `Papel:` conhecido na primeira linha, sem `model` ou com modelo fora de `opus`, `fable` e `sonnet`. Ele também nega a `Escala:` em outro papel, sem duas linhas `falhou` da mesma `phase` nas últimas 24 horas, ou quando uma linha mais nova dessa `phase` tem outro `result`, porque o gate já passou.

Você é dono do trabalho de todo subagente. Revise o diff e escreva o seu próprio resumo. Segunda opinião é o mesmo prompt em outro modelo. O original pede o modelo de outro fornecedor. O Claude Code só oferece modelos Claude, então a garantia é mais fraca. Diga isso ao relatar.

**Painel de revisão.** Rode o painel no passo de revisão do playbook **Antes do commit**. O painel é uma segunda opinião, então os dois assentos recebem o mesmo prompt. Espere os dois concluírem. Depois que uma mudança supera um painel concluído, a correção pede `alicerce:comment-sicko` novo e um assento só, em `opus`, com `Papel: revisao`. O `fable` volta quando esse assento relata `Gravidade: alta` ou `média`. Achado baixo vira linha `open` e não abre rodada.

**Subagente novo por padrão.** Dê uma rodada de correção, um follow-up, uma nova tentativa ou o próximo item da fila a um subagente novo, com o brief original, toda diretiva posterior, e o relatório e a branch do agente anterior. Retome um subagente existente só quando o trabalho precisa de estado que vive nele e é caro de mover: o checkout dele, as mudanças sem commit dele ou um processo que ele ainda roda.

## Registro de decisões

Registre em toda sessão de trabalho, não só nas longas. Mantenha um único log canônico: `decisions.tsv` na raiz do repositório, ou no diretório de trabalho fora de um repositório. O hook de início de sessão informa o caminho. Ele é o registro das sessões e substitui o diário de projeto. Com vários esforços ao mesmo tempo, use `.audit/<slug-da-tarefa>.tsv`. O log é versionado. No primeiro uso em um repositório, garanta estas duas linhas no `.gitattributes`, para que branches que acrescentam linhas se juntem sem conflito e o fim de linha fique em LF:

```
decisions.tsv text eol=lf merge=union
.audit/*.tsv text eol=lf merge=union
```

### Formato

Um arquivo TSV, uma linha por decisão. Cada célula fica em uma linha só. Evidência é ponteiro, não prosa.

- **ts.** Carimbo de tempo ISO8601.
- **phase.** A fase ou a frente de trabalho.
- **decision.** O que foi escolhido ou feito, em uma linha.
- **why.** O motivo, em palavras simples. Se um princípio guiou a decisão, diga isso com clareza, não como etiqueta de jargão.
- **evidence.** Um link ou caminho que prova: SHA de commit, número de PR, `arquivo:linha`, ou o caminho de um artefato, trace ou screenshot. Nunca um parágrafo.
- **result.** O desfecho ou o estado do predicado: `testes verdes`, `revertido`, `pixel-diff 0`, `INCONCLUSIVO`, `open`.

### Como gravar uma linha

```
node <ALICERCE>/scripts/log.js <logfile> <phase> <decision> <why> <evidence> <result>
```

O script carimba `ts`, escreve o cabeçalho no primeiro uso, tira tabs e quebras de linha soltos, e prefixa com aspa simples a célula que começa com `=`, `+`, `-` ou `@`. Acrescentar a linha à mão também funciona, mas cuide desses mesmos bytes quando a célula vem de texto gerado ou de terceiros.

Escreva cada linha como você contaria a um colega o que fez. Palavras simples, ações concretas, sem jeito de texto de IA e sem jargão abstrato.

Registre pontos de decisão e checkpoints, não cada ação: uma bifurcação escolhida, uma unidade concluída com o resultado da verificação, uma virada ou reversão com o gatilho, um bloqueio exposto, um gate consertado. Em execução em laço, uma linha por iteração. Pule o trivial e o evidente.

Uma pendência é uma linha com `result` igual a `open`. Use `open` só para pendência real, não para escopo em andamento. A pendência fecha com uma linha nova que cita o `ts` completo dela na coluna `evidence`. Para adiar uma pendência, grave uma linha que cita o `ts` dela, diz para quando e tem `result` igual a `adiada`. O hook de parada devolve o turno uma vez com a lista das pendências desta sessão que nenhuma linha posterior cita.

### Execuções e linhas `start`

Uma execução é uma conversa de agente, incluindo os turnos seguintes e qualquer resumo dela. Uma retomada, um agente substituto ou um chat novo começa uma execução nova. Quando uma execução acrescenta a um log que já tem linhas, a primeira linha dela tem fase `start`, e também a primeira linha dela depois de uma linha `start` de outra execução. Por isso, ao voltar a um log em um turno posterior, leia antes as últimas linhas para ver se outra execução escreveu desde então.

Uma linha `start` nomeia a faixa de `ts` das linhas anteriores que esta execução não escreveu, e a evidência dela nomeia esta execução, com o id da sessão. Não use a fase `start` para mais nada.

No `decisions.tsv`, o hook de início de sessão grava a linha `start` e avisa no contexto. Sem esse aviso, grave você.

### Regras

- Só acréscimo. Uma decisão errada recebe uma linha nova que a substitui. Nunca edite nem apague histórico. Um hook nega `Edit`, `Write` e o comando de shell que cita o log sem ser leitura ou o script, e outro restaura o log que um comando alterou.
- Chame o script com o caminho literal, sem variável. O hook nega outro caminho.
- Uma sessão que editou o projeto não termina sem uma linha sua no log. O hook de parada devolve o turno uma vez; na segunda, grava ele mesmo uma linha `open`.
- Prefira evidência produzida por scripts versionados a evidência feita à mão, de uso único.

### Fechamento

Em trabalho longo ou desassistido, a skill **alicerce:show-me-your-work** audita o log contra o transcript e manda outro modelo revisar a trilha, antes de devolver.
