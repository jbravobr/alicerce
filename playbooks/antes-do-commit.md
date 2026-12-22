### Antes do commit

**O teste decide. Uma leitura não substitui um teste, e nenhuma mudança pede duas leituras.** Publicação é todo `git commit`, `merge`, `cherry-pick`, `revert`, `am` e `push`, e todo `gh pr create`, `gh pr merge` e `origin pr create`. Um hook confere a prova de cada publicação do agente principal.

O projeto declara a prova em `.claude/alicerce.json`:

```json
{
	"lint": "npm run lint",
	"teste": "npm run lint && npm test",
	"focado": "npx vitest run",
	"semTeste": ["docs"],
	"risco": ["src/pagamento", "migrations"],
	"aceite": ["features"]
}
```

- `teste` é o comando que prova o projeto, com lint e testes. Ele sai com 0 só quando tudo passa.
- `lint` é a parte de `teste` que roda o lint. O hook recusa um `teste` sem ela. Um projeto sem lint declara o motivo em `semLint`, no lugar de `lint`.
- `focado` é o começo do comando que roda um teste só. É opcional, e aceita uma lista quando o projeto tem mais de um executor, como um no front e outro no back.
- `semTeste` lista os caminhos que nenhum teste lê, como documentação. Mudança só neles não pede o teste e não derruba um teste verde. É opcional e não cruza com `risco`.
- `risco` lista os caminhos em que um erro custa caro. Sem essa lista, nenhuma mudança pede leitura.
- `aceite` lista os caminhos dos testes de aceite. Um teste de aceite verifica um critério de aceite do requisito, escrito na linguagem de quem pediu. Ele roda em qualquer camada e não precisa passar pela interface. Os caminhos ficam fora de `semTeste`, e o projeto precisa declarar `focado`. O hook recusa um arquivo sem `aceite` nem `semAceite`. Um projeto sem esses testes declara o motivo em `semAceite`, no lugar de `aceite`.

Sem o arquivo, o hook nega a publicação de código. Peça ao usuário que rode `/alicerce:setup`.

O hook exige a prova nestes casos:

- Um `commit`, `cherry-pick`, `revert` ou `am`, quando a janela tem mudança ou quando o commit leva arquivo fora dos logs.
- Um `push`, `merge` ou PR, quando a janela tem commit de subagente.

A janela começa na última publicação aceita do agente principal que tem mudança depois dela. Commits pequenos seguidos usam a mesma prova. Fora desses casos, pule para o passo 6.

**Não rode o `teste` completo a cada edição.** Enquanto desenvolve, rode só os testes da parte que você muda. Rode o completo uma vez, quando a mudança está pronta para o commit. Um verde vale para o conteúdo que a suíte leu. Enquanto os arquivos forem os mesmos, não o repita: nem antes do commit, do push, do PR ou do merge, nem depois que o usuário aprova um deles, nem em outra sessão ou worktree. Se a tarefa termina com a suíte completa, rode-a já na forma do passo 1, para a publicação seguinte usar a mesma prova. Não edite código enquanto a suíte roda: essa rodada não prova nenhum dos dois conteúdos.

1. Termine as mudanças primeiro. Depois rode o comando de `teste` na raiz da worktree em que você publica, depois da última mudança. Rode-o sozinho: com `cd`, pipe ou outro comando junto, o hook não o conta. Um teste em segundo plano conta quando a notificação traz o código de saída.
2. Se o teste já falhava sem a sua mudança, não conserte nem desligue nada fora do pedido: deixe o trabalho sem commit, diga qual teste falha e dê ao usuário o comando com `!` na frente. Se ele falhou por sua mudança, trate a falha: corrija o código e volte ao passo 1. Não publique, não chame revisor e não analise por leitura o que o teste já mostrou.
3. Numa correção, o hook exige também uma execução vermelha antes da verde. Correção é um commit `fix:` ou o trabalho de um subagente com `Papel: correcao`. Com `focado` declarado, rode só o teste do defeito, com o mesmo comando antes e depois da correção. O passo 1 continua valendo: o verde focado não prova o projeto. Escreva o teste, veja-o falhar pelo defeito, corrija e veja-o passar. Se a correção já está no código, desfaça-a, rode o teste, refaça-a e rode de novo. Se a suíte completa já passou com a correção, ela volta a valer quando você a refaz.
4. Se a mudança toca um caminho de `risco`, rode uma leitura: uma chamada `Agent` em `opus` com `Papel: revisao` na primeira linha do prompt, o objetivo, o intervalo de commits, os arquivos e a lista de propriedades do plano. É uma só por janela.
   - O revisor confere que cada propriedade da lista tem um teste que a prova, e que nenhuma regra que vale para toda entrada tem só exemplos fixos como teste. Cada falha é um achado `média` e fecha como os outros achados aceitos: um teste que falha e depois passa.
   - Um achado só vale com o comando que o prova e a saída dele. Nenhum achado é um resultado válido.
   - Feche cada achado aceito de gravidade `alta` ou `média` pelo passo 3: um teste que falha, a correção e o teste verde. Não rode outra leitura.
   - Um achado de gravidade `baixa` que você não corrige vai na resposta final.
   - Para delegar a correção, abra o prompt com `Papel: correcao` e copie os achados.
5. Num `feat:` ou `fix:`, avalie os testes caros. Um commit cujo assunto o hook não lê, como o de uma variável ou o do editor, conta como um deles. A decisão é sua, e o hook exige que ela fique no log, uma vez por janela.
   - **Propriedade**, sempre. A mudança tem uma regra que vale para toda entrada, como ida e volta, ordem, limite ou invariante? Se tem, escreva o teste.
   - **Mutação**, só quando a mudança toca um caminho de `risco`. Rode-a só nos arquivos alterados, nunca no projeto inteiro, e uma vez por janela. Cada mutante que sobrevive ganha um teste ou um motivo.
   - Grave uma linha para cada uma, num comando que só chama `node <raiz do plugin>/scripts/log.js <log> <phase> <decision> <why> <evidence> <result>`, com `phase` igual a `propriedade` ou `mutacao`. O `<log>` é o `decisions.tsv` da raiz do projeto. O `result` é `rodou`, com o arquivo ou o comando em `evidence`, ou `não vale`, com o motivo em `why`. "Demora" sozinho não é motivo: reduza o alcance.
   - **Aceite**, só num `feat:`. Confira que o diff, ou uma edição da janela, muda um teste sob `aceite`. Esse teste verifica um critério do requisito. Ele não precisa ser E2E. Confira também que um comando `focado` que cita esse teste rodou vermelho e que o mesmo comando rodou verde depois. Se nenhum critério de aceite cobre a mudança, grave a linha `não vale`: num comando que só chama o script do log, com `phase` igual a `aceite`, `result` igual a `não vale` e o motivo em `why`. Um projeto com `semAceite` não pede isto.
6. Não desligue teste para ganhar o verde. O hook nega o commit que acrescenta um teste desligado em arquivo de teste. Ele confere todo commit, também o de subagente e o que fica fora dos casos acima. Os marcadores incluem `it.skip`, `it.only`, `test.fixme`, `test.skipIf`, `test.describe.skip`, `xit`, `@pytest.mark.skip`, `@Disabled`, `#[ignore]` e as tags `@wip` e `@skip`. Religue o teste e corrija o código ou o próprio teste.
   - Se desligar é legítimo, como num teste que depende de um serviço fora do ar, grave o motivo antes do commit. Use um comando que só chama o script do log, com `phase` igual a `teste-desligado`, `result` igual a `justificado` e o motivo em `why`. Um `why` vazio não vale.
   - Uma linha por janela vale para todos os testes que o commit desliga. O subagente grava a própria linha.
   - O hook conta por arquivo e nega só quando o commit acrescenta mais marcadores do que remove. Mudar uma linha que já tinha o marcador passa. O diff detecta renomeação, então mover um arquivo de teste que já tinha skip também passa.
   - O hook nega o commit quando o mesmo comando escreve um arquivo do projeto antes dele, como em `sed -i ... && git commit -am "..."`. Ele roda antes do comando e não vê o que o commit levaria. Rode a escrita num comando e o commit em outro. A regra vale para o agente principal e para o subagente. Redirecionamento para fora do repositório, `/dev/null` e `git add` não contam. Nenhuma linha no log libera essa negação.
7. Publique, com uma publicação por comando: o hook nega o comando que publica em worktrees diferentes. Num commit, a primeira linha da mensagem segue `type(scope): subject`, e o corpo abre com o objetivo. Para PR, siga também **Abrir um PR**.

Um subagente faz `commit`, `cherry-pick`, `revert`, `am` e `merge` local sem esta prova. O hook nega push e PR de subagente, e a próxima publicação do agente principal prova o trabalho dele.

O hook prova que o teste rodou e passou. Ele não prova que o teste é bom: liste no plano as propriedades que o teste cobre. Ele compara os arquivos de agora com os do começo da suíte, e vê também a mudança feita por comando de shell. Ele não vê o que o git ignora, como as dependências instaladas e o banco: se isso mudou, rode o teste de novo.
