---
name: travar
description: "Acha os erros que os agentes repetem neste repositório e torna cada um impossível, pela camada mais alta que funciona: arquitetura, tipos, hook ou lint cujo erro nomeia a correção, teste e, por último, texto nas regras. Prova cada trava contra um erro real do passado. Rode de novo a cada correção do operador. Use em /alicerce:travar."
disable-model-invocation: true
---

# Travar os erros repetidos

O operador corrige os agentes deste repositório pelos mesmos erros. Mude o repositório para que o próximo agente não consiga repeti-los.

Presuma que todo contribuidor é um agente. Ele vê só os arquivos que abriu, copia o exemplo mais próximo e pega o caminho mais curto que passa nas checagens. Desenhe o repositório para que uma mudança que parece certa vista de um arquivo seja certa no repositório inteiro.

## Ache as classes de erro

Leia estas fontes:

- O `decisions.tsv` e os `.audit/*.tsv` da raiz. Procure as linhas com `result` igual a `falhou`, que trazem o gate na `phase`. Procure os achados com `result` igual a `aceito` que voltam em revisões diferentes. Procure as reversões: o `result` igual a `revertido` e a linha que substitui outra. Leia os logs com `cat`, `grep`, `tail` ou `Get-Content`. Um hook nega outro programa que cita o log, como `awk`.
- Os commits recentes: os `fix`, os `revert` e o commit que corrige outro da mesma branch. Use `git log` e `git show`.
- As correções do operador: as mensagens em que ele desfaz ou refaz o trabalho de um agente. Elas estão nos transcripts deste workspace, na pasta do transcript que o hook de início de sessão informa. Leia só essa pasta. Não varra `~/.claude/projects/*/`, que guarda conversas privadas de outros projetos. Para muitos transcripts, dispare um `Agent` `general-purpose` com `model` igual a `opus` e `Papel: localizacao` na primeira linha do prompt, e peça cada correção com o caminho do transcript e a mensagem.
- Os comentários de revisão dos PRs, lidos com `gh`, os comentários do código que explicam uma gambiarra, os arquivos de instrução do projeto, os outros `.claude/rules/*.md` e a tabela de regras em `.claude/rules/travas.md`.

Agrupe os erros em classes. Uma classe conta a partir da segunda ocorrência.

## Trave cada classe na camada mais alta que funciona

Tente as camadas nesta ordem. Desça para a próxima só quando a camada atual não funciona para a classe.

1. **Arquitetura: elimine o erro.** Dê a cada estado um único dono e a cada tarefa um único jeito suportado. Esconda o interno, para que o import errado falhe. Troque a lista sincronizada à mão por uma fonte única de verdade. Apague o jeito antigo e o código morto que um agente copiaria.
2. **Tipos: torne o estado ruim impossível de escrever.** Modele o dado para que o código errado não compile.
3. **Hook ou lint: falhe com a correção na mensagem.** Quando o código errado ainda passa, acrescente um lint, uma checagem de CI ou um hook `PreToolUse` do Claude Code. O erro nomeia o arquivo, o tipo, a função ou o comando que se usa no lugar. A recusa do hook do log é o modelo: ela diz o comando que grava e os programas que leem. Se o padrão já é comum, falhe só quando a mudança acrescenta mais um.
4. **Teste: confira o comportamento.** Escreva o teste que falha quando o erro volta. Corrija ou apague o teste que continua passando quando o comportamento que ele confere quebra, e o que falha quando só o interno muda.
5. **Texto nas regras: por último, só para julgamento.** Nada falha quando um agente pula o texto. Escreva a regra na tabela, com um exemplo do erro.

## Corrija e prove

Corrija agora as classes mais frequentes, com um commit por classe.

Prove cada trava contra um erro real do passado:

1. Pegue o caso real da classe: o diff do commit que errou, a chamada que o operador corrigiu ou o comando da linha `falhou`.
2. Reproduza o caso contra a trava nova, numa worktree descartável, ou pela entrada do hook. Crie a worktree no commit que errou com `git worktree add <pasta> <sha>` e traga a trava do head com `git -C <pasta> checkout <head> -- <arquivos da trava>`. Para o hook, grave a entrada num arquivo fora do repositório, na pasta temporária, com `Write`. Um arquivo gravado no repositório conta como mudança, e o portão pede a revisão de novo. Rode `node <hook> < caso.json` no Bash ou `Get-Content caso.json | node <hook>` no PowerShell.
3. Confira que a trava falha no caso real, com a mensagem que nomeia a correção, e passa no head.
4. Guarde o comando e a saída das duas execuções.

Uma trava que nunca falhou num erro real não está provada.

Rode a trava pelo mesmo comando na máquina local e no CI. Uma exceção fica na linha que a pede, com o motivo, a data de validade e o nome de quem a aprovou. Só o operador aprova uma exceção.

Grave no log uma linha por trava. A coluna `evidence` traz o SHA do commit e o comando da prova.

## Mantenha a tabela

A tabela de regras fica em `.claude/rules/travas.md`, na raiz do repositório. O Claude Code carrega todo `.claude/rules/*.md` do projeto no início de cada sessão. Assim, a regra que só o texto impõe chega à sessão principal e aos subagentes `general-purpose`. Os subagentes `Explore` e `Plan` não recebem a memória do projeto. A tabela também não ocupa o teto de 10.000 caracteres das regras do alicerce. O Claude Code trata `.claude/rules/` como pasta sensível. Nos modos padrão e `acceptEdits`, cada edição da tabela pede aprovação, e uma regra de permissão não a libera. No modo `dontAsk`, a edição é negada. A tabela não vai no `decisions.tsv`. O log só cresce e guarda a história de cada trava. A tabela guarda o estado atual e perde a regra cujo erro não pode mais acontecer.

Cada linha liga uma regra ao que a impõe. A coluna da direita nomeia o arquivo e o caso, ou diz `só texto`:

```markdown
| Regra | O que impõe |
| --- | --- |
| A tabela de papéis das regras é igual à de `hooks/papeis.js`. | `tests/plugin.test.js`, caso `regras: tabela de papéis igual à de hooks/papeis.js` |
```

Quando o operador corrigir um agente, corrija o erro e acrescente a regra à tabela. Se a regra já estava lá e só o texto a impõe, o erro é uma repetição. Trave a classe na camada mais alta, na mesma mudança. Tire da tabela a regra cujo erro não pode mais acontecer.

**Resposta.** Cada classe com a evidência dela, a camada escolhida, a prova contra o erro real e o motivo de uma camada mais alta não funcionar.
