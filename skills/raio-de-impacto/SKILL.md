---
name: raio-de-impacto
description: "Acha o que uma mudança pode quebrar fora do diff, antes de ela entrar, e prova rodando código real o fato de que a segurança dela depende. Use em /alicerce:raio-de-impacto, em 'o que isto pode quebrar', ou num diff pequeno de efeito amplo, como um hook ou uma regra, antes do commit."
---

# Raio de impacto

Ache o que uma mudança quebra em outro lugar, antes de ela entrar.

Listar quem chama não é o trabalho. Um agente acha quem chama com `grep` num segundo. O trabalho é a quebra que o `grep` não mostra.

## Não confie no seu próprio relatório

Um relatório de raio de impacto que soa certo não vale nada, porque ele convence esteja certo ou não. Por isso, não devolva só o relatório. Ache o fato, ou os dois fatos, de que tudo depende, e prove cada um rodando código.

### Quão certo você está

A segurança da mudança depende de alguns fatos. Leve cada fato ao maior número desta lista que sair barato, e diga em qual número ele parou.

1. Você disse. Sozinho, não vale nada.
2. Você apontou a linha: um `arquivo:linha` real, ou o código-fonte da própria biblioteca.
3. Você mostrou que o caso ruim não acontece. Você seguiu a falha passo a passo, e ela não chega.
4. Você rodou. Um script ou um teste chama o código real e falha alto se você estiver errado.
5. Você reproduziu no programa rodando de verdade.

O número 4 costuma ser um script pequeno que importa a mesma biblioteca que o programa usa e chama a função exata que preocupa você. Para um hook do Claude Code, é gravar a entrada JSON do caso com `Write` num arquivo fora do repositório, na pasta temporária, e ler a saída de `node <hook> < caso.json` no Bash ou de `Get-Content caso.json | node <hook>` no PowerShell.

## Passos

1. Leia a mudança: o diff, os símbolos que ela acrescenta, muda e apaga, e o que ela faz de diferente agora, inclusive o que o diff não mostra. Leia o PR e os commits com `gh pr view`, `gh pr diff` e `git log`.
2. Ache o fato de que a segurança dela depende. A maioria das mudanças que parecem arriscadas é segura por causa de um fato só, como "esta chamada só descarta entradas de cache que já estavam mortas e não faz mais nada". Se esse fato vale, a maior parte dos casos de risco cai de uma vez. Gaste o tempo aqui, não numa lista longa de talvez.
3. Olhe onde o `grep` para. Leia o código-fonte da biblioteca que a mudança chama, e confira a versão fixada e qualquer patch local. Descubra quando cada coisa roda: microtarefas, desmontagem, a ordem dos hooks do Claude Code e o shell que roda o comando. Siga o que uma busca por símbolo perde: o JSON que uma API devolve, uma coluna do banco, um formato serializado, outra linguagem que lê os mesmos bytes, uma feature flag e o código três chamadas adiante. Numa mudança de hook ou de regra, siga também o transcript JSONL que outro hook lê, o teto de 10.000 caracteres da saída de hook e o fim de linha CRLF.
4. Seja honesto sobre cada risco. Dê a ele uma chance real de acontecer e um custo real se acontecer. Mantenha os riscos que você confirmou. Liste à parte os que você conferiu e descartou. Cite um `arquivo:linha` real. Uma busca que não acha nada também é resposta. Nunca invente quem chama nem uma API.
5. Prove o fato. Escreva um script ou um teste que roda o código real, rode, e cole o que aconteceu.
6. Numa mudança grande ou ampla, rode o painel: duas chamadas `Agent` do tipo `general-purpose` com o mesmo prompt, uma com `model` igual a `fable` e outra com `opus`. O prompt abre com `Papel: revisao` e traz o objetivo, o diff e o caminho deste `SKILL.md`. Ele pede cada risco confirmado como um `### Achado`, porque o hook recusa o relatório de `revisao` fora do formato de achado. Espere os dois assentos e junte as respostas, porque modelos diferentes acham bugs reais diferentes. O Claude Code só oferece modelos Claude, então a garantia é mais fraca que a do original, que pede outro fornecedor. Diga isso ao relatar.

O hook do portão conta o par do passo 6 como painel. Mesmo assim, ele não substitui o painel do passo 2 do playbook **Antes do commit**, que revisa o diff inteiro.

## O que devolver

- **O que ela faz.** O que mudou, inclusive a parte que não é óbvia.
- **O fato de que a segurança depende.** Diga o fato, o número a que você o levou e a prova. Se não provou, escreva `não provado`.
- **Riscos.** Cada risco diz como quebra, o `arquivo:linha`, a chance, o custo e como conferir. Cole a prova dos que importam.
- **Descartados.** O que você conferiu e por que está certo.
- **Antes do merge.** O teste ou a reprodução mais barata que pega o bug real, com o script que você escreveu.

Escreva pela skill **alicerce:technical-writing** e cite código real. Tire tudo o que é privado antes de o texto ir para um lugar público.

Grave no log uma linha com o fato de segurança e o número a que ele chegou. A coluna `evidence` traz o caminho do script da prova.

**Resposta.** O relatório acima, com o fato de segurança provado ou marcado `não provado`.
