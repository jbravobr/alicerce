### Antes do commit

**Objetivo:** publicar só o que o teste provou. Publicação é commit, merge, cherry-pick, revert, am, push ou PR. Um hook confere cada uma e, quando nega, diz o que falta e o comando.

A prova do projeto está em `.claude/alicerce.json`: `teste` prova tudo, `focado` roda um teste só, `risco` lista onde um erro custa caro, `revisao` diz se esses caminhos pedem revisão e `aceite` lista os testes de aceite. Sem o arquivo, peça ao usuário que rode `/alicerce:setup`.

**Pronto quando:**

1. O `teste` passou depois da última mudança, sozinho no comando, na raiz da worktree. Rode-o uma vez, no fim. Enquanto os arquivos forem os mesmos, o verde vale também para o push, o PR e o merge.
2. **Correção (`fix:`):** o teste do defeito falhou antes da correção e passou depois, com o mesmo comando.
3. **Feature (`feat:`):** o teste de aceite falhou antes do código e passou depois, com o mesmo comando `focado`.
4. **`feat:` ou `fix:`:** você decidiu se a mudança tem uma regra que vale para toda entrada, como ida e volta, ordem ou limite. Se tem, há um teste de propriedade. Grave a decisão num comando só dela: `node <raiz do plugin>/scripts/log.js <raiz do projeto>/decisions.tsv propriedade "<decisão>" "<motivo>" "<arquivo do teste>" "<rodou ou não vale>"`.
5. **Caminho de `risco`:** quebre você mesmo cada regra que mudou e veja um teste falhar. A quebra que passa ganha um teste. Num `feat:` ou `fix:`, grave a linha `mutacao` do mesmo jeito.
6. **Caminho de `risco` com `revisao` igual a `true`:** depois do item 5, peça uma revisão, como abaixo. Sem esse campo, não peça revisão: os testes decidem.

**A revisão** é uma chamada `Agent` em `opus`, uma só por publicação. O prompt começa com `Papel: revisao` e traz o objetivo, os arquivos, as regras que não podem mudar e o que você já provou, com o comando. Peça só defeito de comportamento, com o comando que o mostra, e diga que a suíte e as quebras do item 5 não se repetem. "Nenhum achado" é resposta válida. Feche cada achado aceito com um teste que falha e depois passa, sem nova revisão.

**Armadilhas:**

- Teste que já falhava sem a sua mudança: não conserte nem desligue. O hook aceita o commit com quatro provas: a suíte rodada sem a mudança, a suíte rodada com ela, o teste focado verde e a linha `suite-vermelha` no log, com o nome do teste que falha na evidência. Rode a suíte em primeiro plano: em segundo plano ou com a saída cortada, ela não serve de prova. O jeito barato é rodar o `teste` antes de editar. Sem as provas, deixe o trabalho sem commit e dê ao usuário o comando com `!` na frente.
- Escrever arquivo e fazer o commit no mesmo comando: o hook nega. Use dois comandos.
- Mudança no que o git ignora, como dependências ou banco: o hook não vê. Rode o `teste` de novo.

A mensagem segue `type(scope): subject`, e o corpo abre com o objetivo. Um subagente faz commit sem esta prova. Push e PR são do agente principal.
