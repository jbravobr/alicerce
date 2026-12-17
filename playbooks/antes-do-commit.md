### Antes do commit

**O teste decide. Uma leitura não substitui um teste, e nenhuma mudança pede duas leituras.** Publicação é todo `git commit`, `merge`, `cherry-pick`, `revert`, `am` e `push`, e todo `gh pr create`, `gh pr merge` e `origin pr create`. Um hook confere a prova de cada publicação do agente principal.

O projeto declara a prova em `.claude/alicerce.json`:

```json
{ "teste": "npm run lint && npm test", "risco": ["src/pagamento", "migrations"] }
```

- `teste` é o comando que prova o projeto, com lint e testes. Ele sai com 0 só quando tudo passa.
- `risco` lista os caminhos em que um erro custa caro. Sem essa lista, nenhuma mudança pede leitura.

Sem o arquivo, o hook nega a publicação de código. Peça ao usuário que rode `/alicerce:setup`.

O hook exige a prova nestes casos:

- Um `commit`, `cherry-pick`, `revert` ou `am`, quando a janela tem mudança ou quando o commit leva arquivo fora dos logs.
- Um `push`, `merge` ou PR, quando a janela tem commit de subagente.

A janela começa na última publicação aceita do agente principal que tem mudança depois dela. Commits pequenos seguidos usam a mesma prova. Fora desses casos, pule para o passo 5.

1. Rode o comando de `teste` na raiz da worktree em que você publica, depois da última mudança. Rode-o sozinho: com `cd`, pipe ou outro comando junto, o hook não o conta. Um teste em segundo plano conta quando a notificação traz o código de saída.
2. Se o teste falhou, trate a falha: corrija o código e volte ao passo 1. Não publique, não chame revisor e não analise por leitura o que o teste já mostrou.
3. Numa correção, o hook exige também uma execução vermelha antes da verde. Correção é um commit `fix:` ou o trabalho de um subagente com `Papel: correcao`. Escreva o teste, veja-o falhar pelo defeito, corrija e veja-o passar. Se a correção já está no código, desfaça-a, rode o teste, refaça-a e rode de novo.
4. Se a mudança toca um caminho de `risco`, rode uma leitura: uma chamada `Agent` em `opus` com `Papel: revisao`, o objetivo, o intervalo de commits, os arquivos e a lista de propriedades do plano. É uma só por janela.
   - O revisor confere que cada propriedade da lista tem um teste que a prova, e que nenhuma regra que vale para toda entrada tem só exemplos fixos como teste. Cada falha é um achado `média` e fecha como os outros achados aceitos: um teste que falha e depois passa.
   - Um achado só vale com o comando que o prova e a saída dele. Nenhum achado é um resultado válido.
   - Grave no log uma linha por achado, com `result` igual a `aceito` ou `recusado` e o motivo em `why`.
   - Feche cada achado aceito de gravidade `alta` ou `média` pelo passo 3: um teste que falha, a correção e o teste verde. Não rode outra leitura.
   - Um achado `baixa` vira uma linha `open`.
   - Para delegar a correção, use o papel `correcao` e copie os achados no prompt, sem mudar os campos. O hook escolhe o modelo.
5. Publique, com uma publicação por comando: o hook nega o comando que publica em worktrees diferentes. Num commit, a primeira linha da mensagem segue `type(scope): subject`, e o corpo abre com o objetivo. Para PR, siga também **Abrir um PR**.

Um subagente faz `commit`, `cherry-pick`, `revert`, `am` e `merge` local sem esta prova. O hook nega push e PR de subagente, e a próxima publicação do agente principal prova o trabalho dele.

O hook prova que o teste rodou e passou. Ele não prova que o teste é bom, e não vê mudança feita por comando de shell. As duas coisas são suas: liste no plano as propriedades que o teste cobre, e rode o teste de novo depois de mudar um arquivo pelo shell.
