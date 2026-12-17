# alicerce

Plugin do Claude Code com regras de engenharia, playbooks e guardrails para agentes de código.

Um agente de código lê as suas instruções e decide, a cada passo, se vai segui-las. Uma regra que protege algo caro, como o histórico de decisões ou uma branch compartilhada, não pode depender dessa decisão. O alicerce põe cada regra no mecanismo que dá a garantia que ela pede. Os princípios chegam por hook no início de toda sessão e de todo subagente. Os procedimentos ficam em playbooks e skills, lidos quando a tarefa pede. As proteções que não podem falhar são hooks em Node que o Claude Code executa sempre, e cada uma tem teste.

## Uso rápido

A tabela traz o que você digita para cada tarefa comum. Os comandos sem o prefixo `alicerce:` são do próprio Claude Code.

| Quero | Digite |
| --- | --- |
| Configurar o plugin depois de instalar | `/alicerce:setup` |
| Publicar com prova de teste | O agente roda o comando de teste do projeto pelo playbook **Antes do commit**. O `/alicerce:setup` declara esse comando no `.claude/alicerce.json`. |
| Limpar comentários de um diff | `/alicerce:no-comments` |
| Fechar um trabalho longo ou desassistido | `/alicerce:show-me-your-work` |
| Travar um erro que os agentes repetem | `/alicerce:travar` |
| Ver o que uma mudança pode quebrar fora do diff | `/alicerce:raio-de-impacto` |
| Escrever documentação, mensagem de commit ou descrição de PR | `/alicerce:technical-writing` |
| Pausar e salvar o plano | "pause com segurança", ou pergunte se pode digitar `/clear` |
| Limpar o contexto | `/clear` |
| Retomar depois do `/clear` | `/alicerce:retomar` |
| Voltar à conversa anterior inteira | `/resume` |
| Compactar e manter a conversa | `/compact <foco>` |
| Publicar sem a prova do `portao.js` | `! git commit -m "<mensagem>"` |

Num trabalho com fases, o `stop.js` cobra a nota de retomada quando a fase muda, e o agente atualiza a nota antes de parar. A nota traz a linha `Fase atual: <fase>`, e é essa linha que o `stop.js` confere. Quando o trabalho termina, a linha vira `Fase atual: concluído`. Com a nota em dia, você digita `/clear`. Na sessão nova, você digita `/alicerce:retomar`. A seção [Hooks](#hooks) diz quando o `stop.js` cobra a nota. O playbook [Pausar com segurança](playbooks/pause-safely.md) diz o que a nota traz.

## O que o plugin entrega

### Regras

As regras ficam em quatro arquivos, porque cada saída de hook tem teto de 10.000 caracteres:

- `regras/sessao-1.md`: os gatilhos (seção Inegociáveis), os princípios, a autonomia, o formato da resposta e a tabela de playbooks.
- `regras/sessao-2.md`: a política de subagentes e o registro de decisões.
- `regras/fechamento.md`: o fechamento do turno.
- `regras/achado.md`: o formato do relatório de um subagente com `Papel: revisao`. Cada achado vem sob `### Achado`, com `Local`, `Comando`, `Saída`, `Correção`, `Teste` e `Gravidade`. A última linha do relatório é `Gravidade:` com a pior gravidade. Só os subagentes recebem este arquivo.

O hook `hooks/regras.js` entrega `regras/sessao-1.md`, `regras/sessao-2.md` e `regras/fechamento.md` no início de cada sessão, inclusive depois de `resume` e `compact`. Ele entrega os mesmos três arquivos no início de cada subagente, junto com o `worker.md`, o contrato do subagente, e com o `regras/achado.md`. O hook garante a entrega. O modelo ainda decide se segue as regras.

Os oito princípios são Protocolo da preguiça, Ataque a premissa, Codifique a lição na estrutura, Modele o domínio, Disciplina de fronteira, Prove que funciona, Corrija a causa raiz e Sequencie em unidades verificáveis.

### Hooks

O `hooks/hooks.json` registra estes hooks:

| Hook | Quando roda | O que garante |
| --- | --- | --- |
| `regras.js` | `SessionStart` e `SubagentStart` | Toda sessão e todo subagente recebem as regras inteiras. |
| `session-start.js` | `SessionStart` | O agente recebe o id da sessão, o caminho do transcript e o caminho do log. Numa sessão nova, aberta ao iniciar o Claude Code ou por `/clear`, o hook grava a linha `start` quando o log já tem linhas. Nessa sessão, ele também informa o caminho e a data da nota `.audit/*-resume.md` mais recente, sem o conteúdo dela. O aviso diz que você pode retomar com `/alicerce:retomar`. |
| `pre-compact.js` | `PreCompact`, na compactação manual e na automática | O resumo da compactação recebe instruções para guardar o objetivo, a condição de saída, os arquivos editados com a verificação de cada um, as pendências e o próximo passo. As instruções apontam pelo caminho os logs de decisões e o transcript. O hook não repete o texto que você passa em `/compact <texto>`, porque o próprio Claude Code junta esse texto às instruções do hook. O hook nunca bloqueia a compactação. |
| `guard.js` | Antes de `Read`, `Grep`, `Edit`, `Write`, `Bash`, `PowerShell` e `Agent` | `Edit` e `Write` não alteram o log. Um comando de shell que cita o log é negado, a não ser que só leia o log ou chame o `scripts/log.js` ou o `scripts/fechamento.js` pelo caminho literal. Uma chamada `Agent` sem `Papel:` conhecido na primeira linha do prompt ou sem `model` da política é negada. No `alicerce:technical-writer`, o hook troca o `model` por `sonnet`, mesmo ausente ou fora da política, antes dessa conferência. No papel `correcao`, o hook também define o `model` e o `effort` antes dessa conferência, como o parágrafo abaixo da tabela explica. Nas chamadas aceitas, o hook troca o `effort` pelo do papel e avisa você. Cinco casos pedem a sua confirmação. O primeiro é o push forçado. O segundo é um comando do git que descarta trabalho: `reset --hard`, `clean` sem `-n` nem `--dry-run`, `checkout` com `--`, `.`, `-f` ou `--force`, `switch` com `-f`, `--force` ou `--discard-changes`, `restore` sem `--staged` nem `-S`, `restore` com `--worktree` ou `-W`, `stash drop` e `stash clear`. O `checkout` também pede confirmação quando um argumento sem `-` existe como arquivo na pasta do comando. Com `-b`, `-B` ou `--orphan`, o hook não faz a checagem do arquivo. O terceiro é um arquivo de segredo: `Read`, `Grep` (pelo `path` e pelo `glob`), `Edit` e `Write` em `.env` ou `.env.<sufixo>`. O `glob` do `Grep` pede confirmação em dois casos. No primeiro, o `glob` inteiro, lido como caminho, é um arquivo de segredo pela mesma regra do `Read`, como `src/.env`, `src/**/.env` e `.env.prod`. No segundo, o hook converte o `glob` em expressão regular, com a regra do `rg`: `*` e `?` também casam o ponto inicial do nome. Ele pede confirmação quando a expressão casa `.env` na raiz ou numa subpasta, sem sufixo ou com um destes sufixos: `.local`, `.production`, `.development`, `.staging`, `.test`, `.prod` ou `.dev`. O hook também pede confirmação quando o último segmento do `glob` começa com `.env.`, qualquer que seja o sufixo, salvo nos modelos `.example`, `.sample`, `.template` e `.dist`. Pedem confirmação `*.env`, `*.production`, `**/.env.stag*`, `?env`, `.e*`, `{*.ts,*.env}`, `*`, `**/*`, `.env.c?`, `**/.env.qa*` e `.env.e2e*`. Passam `**/*.ts`, `**/.envrc`, `.env.example`, `**/.env.example`, `**/*-*`, `*1` e `*.zzz`. Um `glob` que o hook não consegue converter também pede confirmação. No shell, só a leitura do conteúdo pede confirmação: um redirecionamento de entrada, como `< .env`, ou um programa que mostra o conteúdo, como `cat`, `grep`, `rg`, `sed`, `jq`, `source` e `Get-Content`. Em `grep`, `egrep`, `fgrep`, `rg`, `sed` e `awk` sem `-e` nem `-f`, o primeiro argumento sem `-` é o padrão, não um arquivo. No `jq`, o primeiro argumento sem `-` é o filtro, e só `-f` e `--from-file` tiram dele esse papel. O `-e` do `jq` é `--exit-status` e não muda isso. Então `grep -n .env README.md`, `jq .env config.json` e `jq -e .env config.json` não pedem confirmação, e `grep KEY .env`, `jq .x .env` e `jq -f filtro.jq .env` pedem. Citar o nome sem ler passa, como em `echo .env >> .gitignore`, `git rm --cached .env` e `test -f .env`. `.env.example`, `.env.sample`, `.env.template` e `.env.dist` ficam livres. O quarto é a prova do projeto: `Edit` e `Write` em `.claude/alicerce.json`. O hook normaliza o caminho antes de comparar, então `.claude/./alicerce.json` e `.claude//alicerce.json` também pedem confirmação. No shell, só a escrita pede confirmação: um redirecionamento de saída para um `alicerce.json`, ou um programa que escreve no argumento, como `tee`, `rm`, `touch`, `sed -i`, o destino de `cp` e a origem ou o destino de `mv` (o `mv` apaga a origem), `Set-Content`, `Add-Content`, `Out-File`, `Remove-Item` e `New-Item`. Uma busca, `jq`, `node -p` ou a mensagem de um commit que cita o nome não pede confirmação. Mudar o comando de teste muda o que o portão conta como verde. O hook acha os comandos de shell do segundo, do terceiro e do quarto caso também depois de `&&`, dentro de `$(...)` e em `sh -c` ou `pwsh -Command`, até 4 níveis. O quinto é o comando que o hook não consegue ler. São dois casos: `env -S` e um shell aninhado além de 4 níveis. O hook pede confirmação porque não sabe se o comando descarta trabalho, lê segredo ou muda a prova. |
| `portao.js` | Antes de `Bash` e `PowerShell` | Toda publicação do agente principal tem prova de teste. Publicação é `git commit`, `merge`, `cherry-pick`, `revert`, `am` e `push`, e também `gh pr create`, `gh pr merge` e `origin pr create`. A prova é o comando `teste` do `.claude/alicerce.json`, que terminou com 0 depois da última mudança. O último resultado é o que vale. O comando conta só sozinho, porque um pipe esconde o código de saída, e só na raiz da worktree em que a publicação roda. Uma publicação em outro repositório segue o `.claude/alicerce.json` dele. O vermelho de uma correção pode vir de outra worktree. Um `2>&1` no fim pode ficar. Em segundo plano, vale o código de saída da notificação. Uma correção pede também uma execução vermelha antes da verde. Correção é um commit `fix:` ou o trabalho de um subagente com `Papel: correcao`. Uma mudança num caminho de `risco` pede uma leitura por janela: uma chamada `Agent` em `opus` ou `fable`, com `Papel: revisao`, lançada depois da primeira mudança de risco e concluída. Uma mudança depois da leitura não pede outra. O portão lê o `model` e o `effort` que rodaram, no transcript do subagente, e não os pedidos. Um projeto sem `.claude/alicerce.json` válido tem a publicação de código negada. A janela começa na última publicação aceita do agente principal que tem mudança depois dela, então commits pequenos seguidos usam a mesma prova. Mudança é um `Edit`, `Write` ou `NotebookEdit` sem erro, do agente principal ou de subagente, em arquivo fora dos logs, em qualquer worktree do repositório, ou um commit de subagente. O commit de um subagente com `Papel: revisao` que não é o `alicerce:comment-sicko` não conta como mudança. Para o portão, a nota de retomada `.audit/*-resume.md` e os arquivos `.audit/*.jsonl` contam como log. Um commit, `cherry-pick`, `revert` ou `am` exige a prova quando a janela tem mudança ou quando o commit leva arquivo fora dos logs. Um push, merge ou PR exige a prova só quando a janela tem commit de subagente. O hook nega push e PR de subagente e deixa passar as outras chamadas de subagente. Ele também nega o `git commit` cuja mensagem não começa com `type(scope): subject`, `fixup!`, `squash!`, `amend!`, `Merge ` ou `Revert "`. Ele lê a mensagem do primeiro `-m`, do heredoc e do arquivo do `-F`. O portão não vê mudança feita por comando de shell depois do teste, e não julga se o teste é bom. |
| `relatorio.js` | `PreToolUse` da ferramenta `SubagentHandback` e `SubagentStop` | O relatório de um subagente com `Papel: revisao` segue o formato de `regras/achado.md`. Fora do formato, o hook recusa a entrega e pede o relatório inteiro de novo. Ele também recusa o relatório com uma forma ambígua, que a lista abaixo da tabela define. Ele recusa até 2 vezes por subagente. Depois da segunda recusa, o hook deixa passar e avisa você. O hook cobra o formato só até a primeira entrega aceita. A resposta de um revisor retomado passa quando a entrega foi pela `SubagentHandback`. Não vale para o `alicerce:comment-sicko` nem para o agente do tipo `fork`. |
| `integrity.js` | Depois de `Bash` e `PowerShell` | O log ainda começa com a cópia guardada antes do comando. Se não começa, o hook restaura a cópia, explica o motivo ao agente e avisa você. |
| `stop.js` | No fim de cada turno | Uma sessão que editou o projeto deixa uma linha no log. Sem ela, o hook devolve o turno uma vez. Na segunda tentativa, ele mesmo grava uma linha com `result` igual a `open`. O hook também devolve o turno uma vez quando a sessão gravou uma linha `open`, no trecho do log que começa na linha `start` dela, e nenhuma linha posterior cita o `ts` completo dela. O motivo traz a lista dessas linhas. O hook ainda devolve o turno uma vez para cobrar a nota de retomada, no mesmo bloqueio das outras regras. A nota é só o `.audit/<slug>-resume.md` da raiz, com o `<slug>` tirado da branch como no passo 4 do playbook **Pausar com segurança**. Com HEAD destacado ou fora de git, o `<slug>` é `sessao-` seguido dos 8 primeiros caracteres do id da sessão. Se o git falha de outro jeito, o hook não cobra a nota e avisa você. Para essa cobrança, as linhas da sessão são as do mesmo trecho do log, sem a fase `registro-automático` e sem `phase` vazia. Sem linhas da sessão ou sem id da sessão, o hook nunca cobra a nota. Na nota, o hook lê só a primeira linha `Fase atual: <fase>`, que pode vir com `**`, crase ou marcador de lista. A nota ausente é cobrada quando as linhas da sessão têm duas ou mais fases distintas. A nota com `Fase atual: concluído` é cobrada nesse mesmo caso, e só quando o arquivo foi gravado antes do `ts` da linha mais nova da sessão ou quando uma linha da sessão tem `ts` inválido. A nota marcada depois da última decisão encerra o trabalho. A nota com outra fase é cobrada quando essa fase não é a `phase` da linha mais nova da sessão. A comparação não diferencia maiúsculas de minúsculas e junta espaços seguidos. A nota sem a linha é sempre cobrada. Uma linha do log com `ts` inválido conta como a mais antiga. O motivo traz o caminho da nota e aponta para o passo 4 do playbook. Ele cita a `phase` só quando ela tem até 40 caracteres entre letras, dígitos, espaços, pontos, hífens e sublinhados. Senão, cita o `ts` da linha. O hook não escreve a nota. |
| `fechamento.js` | `Stop` e `SubagentStop` | Um turno que usou `Edit`, `Write`, `NotebookEdit`, `Bash` ou `PowerShell` termina com o fechamento do agente. Sem o fechamento, o hook devolve o turno no máximo duas vezes. A seção [Fechamento do turno](#fechamento-do-turno) traz os detalhes. |

A política do `Agent` aceita `model` igual a `opus`, `fable` ou `sonnet`. O `alicerce:technical-writer` roda sempre em `sonnet`. O hook troca o `model` da chamada pelo da tabela `MODELO_DO_TIPO`, em `hooks/papeis.js`, e você não configura nada. O hook tira o `effort` do papel, pela tabela de `hooks/papeis.js`, e ignora o valor passado. No papel `correcao`, o hook define o `model` e o `effort` pelo prompt e ignora o pedido. Um achado está completo quando traz os seis campos de `regras/achado.md`, cada um com valor. A chamada roda em `opus` com `high` quando aparece um destes sinais:

- Um achado incompleto, ou nenhum achado no prompt.
- Uma `Correção` ou um `Teste` sem citação de código. Vale um trecho entre crases ou um bloco de código. O nome de um arquivo sem crases não vale. Um valor que começa com uma palavra de ausência, como `nenhum`, `não` ou `sem`, também conta como aberto, mesmo com a citação.
- `em aberto` em qualquer ponto do prompt.
- Uma forma ambígua.
- A reprovação da última correção pela revisão.

Sem nenhum desses sinais, a chamada roda em `sonnet` com `medium`. Uma forma ambígua é uma destas, e o `relatorio.js` também recusa o relatório que traz uma delas:

- Um campo repetido no mesmo achado.
- `Local:`, `Saída:` ou `Correção:` fora de um título `### Achado`.
- Mais de uma linha `Gravidade:` fora dos achados.
- Um bloco de código sem fechamento.
- Uma marca de bloco, como três crases, no meio de uma frase.
- `### Achado` ou `Correção:` dentro de um bloco de código.
- `Gravidade:` com `alta` ou `média` num título ou no meio de um texto, a não ser que a frase inteira esteja entre crases.

A revisão reprova a correção quando um revisor lançado depois da conclusão dela entrega relatório fora do formato ou com gravidade `alta` ou `média`. A reprovação termina quando uma correção lançada depois dessa revisão recebe uma revisão no formato com gravidade `baixa` ou `nenhuma`. Para a reprovação, o hook só considera as chamadas `Agent` lançadas depois do último `commit`, `cherry-pick`, `revert` ou `am` do agente principal. Push, merge e PR não apagam a reprovação. Se o hook não consegue ler o transcript, a chamada roda em `opus` com `high`. A linha `Escala:` leva a `correcao` a `xhigh` quando cita o `ts` de duas linhas do log com `result` igual a `falhou` na mesma `phase`. Com `Escala:` válida, a chamada roda em `opus`, ou em `fable` se ela pediu `fable`. Um fork fica de fora. O `hooks/logs.js` é o código comum dos hooks do log.

Nenhum hook dispara `/compact` nem `/clear`. Você digita os dois.

### Playbooks

Um playbook é um arquivo com os passos de um tipo de tarefa. O agente lê o playbook pelo caminho quando a tarefa casa com ele. Essa leitura precisa da regra de permissão que o `/alicerce:setup` soma.

| Tarefa | Arquivo | O que o distingue |
| --- | --- | --- |
| Correção de bug | `playbooks/bug-fix.md` | O agente reproduz o bug e faz busca binária da causa. |
| Feature | `playbooks/feature.md` | O plano lista as propriedades do requisito e o teste que prova cada uma, antes do código. Num caminho de `risco`, a lista é obrigatória e vai no brief da leitura de risco. Um checkpoint de vazão vem antes de dividir o trabalho. Só uma frente grande e independente vai para subagente. |
| Refatoração | `playbooks/refactoring.md` | Um teste de caracterização fixa o comportamento antes de a estrutura mudar. |
| Protótipo | `playbooks/prototype.md` | Código descartável num diretório isolado. A saída é uma decisão de desenho. |
| Antes do commit | `playbooks/antes-do-commit.md` | O teste do projeto passa depois da última mudança. Uma correção mostra antes o teste que falha. Um caminho de risco pede uma leitura por janela, que confere se cada propriedade do plano tem um teste. O `portao.js` confere. |
| Abrir um PR | `playbooks/opening-a-pr.md` | Título `type(scope): subject`, corpo com menos de 40 linhas e PR pronto para revisão. |
| Retomada de sessão | `playbooks/session-pickup.md` | O agente lê a trilha anterior e não refaz trabalho concluído. |
| Pausar com segurança | `playbooks/pause-safely.md` | Vale quando você pede uma pausa, pergunta se pode digitar `/clear` ou fala em sessão nova. Um commit `chore(wip):`, quando o teste passa, e uma nota de retomada em `.audit/<slug>-resume.md`. |
| Execução autônoma | `playbooks/autonomous-run.md` | Uma condição de saída verificável, definida antes da primeira iteração. |

### Skills e agentes

Skills e agentes levam o prefixo `alicerce:`.

| Nome | Tipo | O que faz |
| --- | --- | --- |
| `/alicerce:technical-writing` | Skill | O padrão de escrita para documentação, PR e commit: Diátaxis, estilo Google para desenvolvedores, regras STE e Global English. |
| `/alicerce:no-comments` | Skill | Dispara o `alicerce:comment-sicko` sobre um diff e corrige os achados aceitos. Roda uma vez por PR, antes de abrir, e quando você pede. Nenhum hook exige essa passada. |
| `/alicerce:show-me-your-work` | Skill | No fim de trabalho longo ou desassistido, audita o log contra o transcript e manda outro modelo revisar a trilha. |
| `/alicerce:travar` | Skill | Acha os erros que os agentes repetem no repositório, pelo `decisions.tsv`, pelos commits e pelas suas correções. Trava cada erro na camada mais alta que funciona: arquitetura, tipos, hook ou lint, teste e, por último, texto. Prova cada trava contra um erro real do passado. Mantém a tabela que liga cada regra ao que a impõe em `.claude/rules/travas.md`, que o Claude Code carrega em toda sessão do projeto. Nos modos padrão e `acceptEdits`, cada edição dessa tabela pede a sua aprovação. Roda só quando você chama. |
| `/alicerce:raio-de-impacto` | Skill | Acha o que uma mudança pode quebrar fora do diff e prova, rodando código real, o fato de que a segurança dela depende. Numa mudança grande, roda uma leitura em `opus`. |
| `/alicerce:setup` | Skill | Configura o plugin depois de instalar e declara o comando que prova o projeto, com lint e testes, e os caminhos de risco dele no `.claude/alicerce.json`. Num projeto vazio, monta antes a base de testes e lint. Roda só quando você chama. |
| `/alicerce:retomar [caminho da nota]` | Skill | Retoma o trabalho pela nota de retomada, depois de um `/clear`. Escolhe a nota nesta ordem: o caminho passado, a nota do `<slug>` da branch e a nota que o `session-start.js` informou. Lê a nota, as últimas 20 linhas do `decisions.tsv` e dos `.audit/*.tsv` da raiz, o `git status` e o `git log`, e segue o playbook `session-pickup`. Não abre log por um caminho tirado da nota. Responde com o objetivo, a fase, o próximo passo e as divergências entre a nota e o repositório. Sempre pergunta antes de continuar o trabalho. Roda só quando você chama. |
| `alicerce:technical-writer` | Agente | O dono da documentação. Carrega a skill `technical-writing` e tem `Bash` e `PowerShell` para rodar o que documenta. Roda sempre em `sonnet`, e o `guard.js` troca o `model` da chamada. |
| `alicerce:comment-sicko` | Agente | Apaga comentários e marca com `MUST KILL` o código que precisa mudar para dispensar o comentário. Não escreve código de aplicação. |

### Log de decisões

Cada decisão vira uma linha no `decisions.tsv`, na raiz do repositório de trabalho. A raiz é a pasta mais próxima com `.git`, subindo a partir da pasta da sessão. Fora de um repositório, o log fica na pasta da sessão. Com vários esforços ao mesmo tempo, cada um usa um `.audit/<slug-da-tarefa>.tsv`.

Cada linha tem seis colunas: `ts`, `phase`, `decision`, `why`, `evidence` e `result`. O log é só de acréscimo. Uma decisão errada recebe uma linha nova que a substitui. Uma pendência é uma linha com `result` igual a `open`, e outra linha a fecha citando o `ts` completo dela.

O `scripts/log.js` é o único escritor do log:

```text
node <plugin>/scripts/log.js decisions.tsv <phase> <decision> <why> <evidence> <result>
```

`<plugin>` é a raiz do plugin. O caminho dela muda a cada versão instalada. As regras entregues já trazem o comando com o caminho certo. O script carimba o `ts`, escreve o cabeçalho no primeiro uso e põe cada célula numa linha só.

No primeiro uso num repositório, as regras mandam o agente acrescentar estas linhas ao `.gitattributes`. Com elas, branches que acrescentam linhas ao log se juntam sem conflito:

```text
decisions.tsv text eol=lf merge=union
.audit/*.tsv text eol=lf merge=union
```

### Fechamento do turno

Todo turno que usa `Edit`, `Write`, `NotebookEdit`, `Bash` ou `PowerShell` termina com o fechamento. O fechamento diz o que o agente não fez (`nao-fez`), o que deduziu (`deduziu`) e o que pulou ou deixou para trás (`pulou`). Cada item vira uma linha. Uma categoria sem item leva o item `nenhum`. O agente grava o fechamento por último, depois do log de decisões. A resposta final mostra os itens na tabela `| Fechamento | Item | Motivo |`.

O agente grava cada item com o `scripts/fechamento.js`. Cada chamada acrescenta uma linha e cria a pasta quando ela falta:

```text
node <plugin>/scripts/fechamento.js <sessao> <agente> <nao-fez|deduziu|pulou> <item> <motivo>
```

O agente principal usa `principal` como `<agente>`, e um subagente usa o `agent_id` dele. As regras entregues já trazem o comando com a sessão e o agente preenchidos. O arquivo é o `.audit/fechamento.jsonl` na raiz do checkout principal do repositório, mesmo dentro de uma worktree. Fora de git, ele fica na pasta onde o comando roda. Cada linha é um objeto JSON com `ts`, `sessao`, `agente`, `categoria`, `item` e `motivo`.

O `hooks/fechamento.js` confere o fechamento em `Stop` e em `SubagentStop`, quando o agente usou uma dessas cinco ferramentas. O fechamento atual são os itens deste agente nesta sessão gravados depois da última chamada a essas ferramentas que não gravou item. Uma chamada gravou item quando um item deste agente foi gravado entre ela e a próxima chamada a essas ferramentas. Se falta uma das três categorias no fechamento atual, o hook devolve o turno. O motivo traz o comando e pede a tabela. Na tentativa seguinte ao próprio bloqueio, com `stop_hook_active` e o motivo do `fechamento.js` como o feedback de parada mais recente do transcript, o hook grava `não declarado` nas categorias que faltam e avisa você. O hook devolve o turno no máximo duas vezes. A segunda acontece quando o `stop.js` bloqueia na mesma parada e termina depois do `fechamento.js`: o feedback do `stop.js` fica por último, e o `fechamento.js` cobra mais uma vez. A terceira parada sempre libera. Um turno só de texto depois do fechamento passa.

Para que branches que acrescentam itens se juntem sem conflito, ponha a linha `.audit/*.jsonl text eol=lf merge=union` no `.gitattributes`. As regras não pedem essa linha ao agente.

### Scripts

- `scripts/install.js`: os três comandos do `/alicerce:setup`. O `--migrar-para-plugin` tira a versão 2, o `--permissao` soma a regra de leitura e o `--check-plugin` confere o que sobrou.
- `scripts/adesao.js`: conta nos transcripts quanto as regras são cumpridas, quanto os hooks agiram e quantos tokens cada papel gastou em cada modelo.
- `scripts/mede-inicio.js`: mede o tempo do hook de início em 10 execuções.

## Requisitos

- Claude Code, com a CLI `claude`.
- `node` no `PATH`. Os hooks e os scripts são em Node.
- `git`. O Claude Code clona o marketplace pelo git. O repositório é público e não pede credenciais.
- A CLI do GitHub (`gh`) autenticada, se você quer que o playbook `opening-a-pr` abra PR.

O alicerce foi instalado e medido em Windows 11, com Claude Code 2.1.332 e Node 26.13.1.

## Instalar

1. Adicione o marketplace:

	```text
	claude plugin marketplace add jbravobr/alicerce
	```

2. Instale o plugin:

	```text
	claude plugin install alicerce@alicerce
	```

3. Confira a instalação:

	```text
	claude plugin list
	```

	A lista traz `alicerce@alicerce` com a versão do `plugin.json` e o status `enabled`.

4. Numa sessão do Claude Code, rode `/alicerce:setup`. Um plugin não declara permissões, e sem a regra de leitura o agente não lê os playbooks. O `/alicerce:setup` roda três comandos do `scripts/install.js` e mostra a saída de cada um. Numa máquina sem a versão 2, as saídas são estas:

	```text
	nada a migrar
	somada: Read(~/.claude/plugins/cache/alicerce/**)
	nada da v2 fora do plugin
	```

	Com `CLAUDE_CONFIG_DIR` definido, o `/alicerce:setup` grava a regra no `settings.json` dessa pasta.

	Depois, o `/alicerce:setup` pergunta qual é o comando que prova o projeto aberto, com lint e testes, e quais caminhos são de risco, e grava o `.claude/alicerce.json`. Num projeto vazio, ele pergunta a linguagem e o gerenciador de pacotes e monta a base de testes e lint antes de gravar, e depois faz o commit dela. Rode-o em cada projeto e ponha o arquivo no git. Sem ele, o agente não faz commit de código:

	```json
	{ "teste": "npm run lint && npm test", "risco": ["src/pagamento"] }
	```

5. Abra uma sessão nova. A regra de leitura vale a partir dela.

## Atualizar

A atualização automática vem desligada para marketplaces de fora da Anthropic. Para atualizar à mão, siga estes passos:

1. Busque a versão nova do marketplace:

	```text
	claude plugin marketplace update alicerce
	```

2. Atualize o plugin:

	```text
	claude plugin update alicerce@alicerce
	```

	Se você já tem a versão mais nova, a saída diz `alicerce is already at the latest version`.

3. Abra uma sessão nova. As regras da versão nova chegam a partir dela.

Para atualizar da versão 3 para a 4, rode `/alicerce:setup` uma vez em cada projeto. A versão 4 nega o commit de código do agente até o projeto declarar o comando de teste no `.claude/alicerce.json`. Nas outras atualizações, você não precisa rodar o `/alicerce:setup` de novo, porque a regra de leitura cobre todas as versões no cache. Para receber as versões novas sem esses comandos, ligue a atualização automática do marketplace `alicerce` em **Marketplaces**, dentro do `/plugin`.

## Migrar da versão 2

A versão 2 se instalava por script e copiava regras, skills, agentes e hooks para `~/.claude`. Junto com o plugin, cada hook dessa cópia rodaria em dobro. Para migrar, siga estes passos:

1. Siga os passos de [Instalar](#instalar). O primeiro comando do `/alicerce:setup` tira a versão 2.
2. Se a saída tiver uma linha `aviso:`, um arquivo seu está diferente do plugin e ficou no lugar. Compare esse arquivo com o do plugin. Apague o arquivo à mão. Rode o `/alicerce:setup` de novo.
3. Confira que o último comando imprimiu `nada da v2 fora do plugin`.
4. Abra uma sessão nova.

Antes de mudar um arquivo, o `install.js` guarda a versão anterior com o sufixo `.antes-do-plugin`.

## Rodar os testes

1. Clone o repositório:

	```text
	git clone https://github.com/jbravobr/alicerce.git
	```

2. Na pasta `alicerce` do clone, rode as suítes de unidade:

	```text
	node tests/run.js
	```

	O comando imprime a contagem de cada uma das nove suítes e sai com 1 se um caso falha. Na versão 4.0.2, a última linha é `total: 1267 ok, 0 falha(s)`.

As suítes chamam os hooks e os scripts com entradas fixas. A `propriedade.test.js` gera as entradas a partir de uma semente fixa, que a variável `ALICERCE_SEMENTE` troca. Nenhuma suíte abre sessão nem chama modelo.

> **Atenção.** O `tests/e2e.js` custa tokens. Ele abre dezessete sessões reais com `claude -p --model sonnet`, na sua máquina e fora de contêiner. Cada sessão roda no modo de permissão `default` e libera só as ferramentas do caso.

Para conferir o plugin instalado em sessões reais, siga estes passos:

1. Siga os passos de [Instalar](#instalar).
2. Na pasta do clone, rode `node tests/e2e.js`. Cada linha da saída começa com `ok` ou `FALHA`, seguida do nome do caso e da prova.

Para repetir um caso só, passe o nome dele, como em `node tests/e2e.js regras-na-sessao`.

Para provar a versão de uma branch antes de ela chegar à `master`, defina `ALICERCE_PLUGIN_DIR` com a pasta do clone. A sessão carrega o plugin dessa pasta, com `--plugin-dir`, e desliga o plugin instalado.

## Limites conhecidos

- O hook entrega as regras, mas o modelo decide se segue. As regras novas valem só numa sessão nova.
- Os hooks falham abertos. Uma falha libera a chamada que o hook devia conferir e mostra um aviso. No `portao.js`, um transcript ausente ou ilegível libera a publicação sem prova.
- O `portao.js` prova que o comando de teste rodou e passou. Ele não prova que o teste é bom, nem que ele cobre a mudança. Uma execução vermelha por outro motivo também conta como o vermelho de uma correção.
- O `portao.js` confia no comando do `.claude/alicerce.json`. Quem troca esse comando por um que sempre passa desliga a prova. Confira esse arquivo no diff, ou ponha `.claude/alicerce.json` na lista `risco`.
- O `portao.js` só vê mudança feita por `Edit`, `Write` e `NotebookEdit`, e commit de subagente. Um arquivo mudado por comando de shell depois do teste verde vai ao commit sem teste novo. O mesmo vale para o resultado de um `merge` seguido de push.
- O `portao.js` reconhece a correção pelo type `fix` da mensagem e pelo `Papel: correcao`. Uma correção com outro type, feita pelo agente principal, passa sem a execução vermelha.
- Nenhum hook confere que a correção proposta esteja certa. O `relatorio.js` só confere que o campo `Correção` existe. Uma correção fechada e errada vai para o `sonnet`, e o teste do projeto é que pode achar o erro.
- O `guard.js` escolhe o `model` da `correcao` só pelos achados e pelos sinais que a seção [Hooks](#hooks) lista. Ele ignora o resto do prompt. Uma tarefa de desenho escrita em prosa, ao lado de achados fechados, vai para o `sonnet`.
- Nenhum hook obriga o agente principal a delegar a correção. Se ele corrige no modelo da própria sessão, a escolha de `model` e `effort` do `guard.js` não roda, e o `portao.js` só confere a prova.
- Depois das 2 recusas, o `relatorio.js` deixa passar o relatório fora do formato. Para o `portao.js`, essa leitura conta, porque ele não lê o que a leitura achou.
- O `portao.js` conta como leitura qualquer chamada `Agent` em `opus` ou `fable` com `Papel: revisao` que não é o sicko. A auditoria de trilha da `/alicerce:show-me-your-work` e a leitura da `/alicerce:raio-de-impacto` usam esse papel e contam.
- Gravar os achados de gravidade baixa como linhas `open`, em vez de corrigir, é instrução do playbook **Antes do commit** e das regras. Nenhum hook confere.
- Uma leitura ou um teste em segundo plano conta para o `portao.js` só depois da notificação de conclusão. Uma publicação feita antes dessa notificação é negada.
- O `portao.js` nega o comando que publica em duas worktrees, mas não vê a segunda quando a pasta dela vem de variável ou de laço, ou quando o `git` roda atrás de `timeout` ou `env -C`. Faça uma publicação por comando.
- Duas frentes de trabalho na mesma sessão usam a mesma prova. Uma mudança da frente B depois do teste da frente A pede o teste de novo antes da publicação de A, porque o `portao.js` não separa as frentes.
- O `portao.js` confere a mensagem de todo `git commit` que ele consegue ler: `-m`, heredoc e arquivo do `-F`. Num repositório com convenção própria de mensagem, faça o commit você mesmo, com `!`.
- O `portao.js` não confere a mensagem montada por variável, como `-m "$MSG"`, nem a escrita no editor.
- Um commit do agente principal que o `portao.js` só reconhece pelo texto bruto, como `timeout 60 git commit`, passa pela prova mas não recomeça a janela.
- O `portao.js` não reconhece a publicação feita por alias do git (`git ci`), por `gh api`, por um script em arquivo (`bash deploy.sh`) ou por texto ofuscado.
- O motivo do `stop.js` traz até 60 caracteres da decisão de cada pendência. Esse texto vem do log, que pode chegar de uma branch de terceiros.
- Um commit que você faz com `!` não recomeça a janela do `portao.js`. A próxima publicação do agente ainda vê as mudanças anteriores e pede a prova delas.
- Para publicar sem a prova, rode o comando você mesmo no prompt, com `!` na frente, como em `! git commit -m "docs(readme): corrige link"`. O `portao.js` confere só os comandos que os agentes chamam.
- O `guard.js` nega por engano um comando que cita o log sem escrever nele, como um `node -e` com o nome do log no texto. Ele também nega o `log.js` chamado por variável ou por caminho relativo depois de um `cd`. Para seguir, leia o log com `cat`, `grep` ou `Get-Content`, e grave pelo `log.js` com o caminho literal.
- O `guard.js` confere a família do modelo, não o papel do subagente. O hook escolhe o modelo só da `correcao` e do `alicerce:technical-writer`. Nos outros papéis, uma tarefa de julgamento em `sonnet` com `low` passa, e o hook só troca o `effort`.
- A trava de push forçado é uma expressão regular. Um alias do git passa por ela.
- No `git checkout <nome>` sem `--`, o `guard.js` separa arquivo de branch só pelo disco. Um arquivo que ainda não existe no disco não pede confirmação. Uma branch com o nome de um arquivo existente pede.
- No shell, o `guard.js` olha só o nome `alicerce.json`, não a pasta. Um `cd .claude` seguido de uma escrita por outro nome passa. Uma escrita num `alicerce.json` de outra pasta pede confirmação.
- O `guard.js` não pede confirmação para um programa que lê o `.env` ou escreve no `alicerce.json` por código, como `node -e` ou `python -c`.
- No `glob` do `Grep`, um sufixo de `.env` fora da lista da seção [Hooks](#hooks) só pede confirmação quando o último segmento do `glob` começa com `.env.`. `.env.qa` e `.env.qa*` pedem confirmação. `*.qa` passa.
- Num comando com aspas sem fechamento, o `guard.js` lê o resto do comando depois da aspa como uma palavra só. Um comando do git que descarta trabalho, uma leitura de `.env` ou uma escrita no `alicerce.json` nesse resto passa. A trava do log e a do push forçado leem o texto bruto e seguem valendo.
- O `/alicerce:setup` grava o `.claude/alicerce.json`. O `guard.js` pede uma confirmação nessa gravação.
- O `integrity.js` aceita qualquer acréscimo, mesmo fora do formato. Ele roda só depois de `Bash` e `PowerShell`, então uma alteração feita por outra ferramenta só volta no próximo comando de shell.
- O `stop.js` conta só edições feitas por `Edit`, `Write` e `NotebookEdit`. Um arquivo mudado pelo shell não conta.
- A regra do `stop.js` vale em todo repositório onde a sessão edita, e o hook cria o `decisions.tsv` quando ele não existe.
- O `stop.js` confere só a linha `Fase atual:` da nota de retomada. Ele não confere o resto do conteúdo, e uma nota que só tem essa linha, com a fase certa, passa.
- Sem nota, ou com a nota em `Fase atual: concluído`, o `stop.js` não cobra uma sessão que gravou linhas de uma fase só. Um `/clear` depois dessa sessão perde o plano que estava só no contexto.
- O `stop.js` compara a data de modificação da nota em `Fase atual: concluído` com o `ts` do log. Um `git checkout` que reescreve uma nota antiga dá a ela a hora do checkout, e o hook deixa de cobrar essa nota.
- A nota de retomada é versionada e pode chegar de uma branch de terceiros. A `/alicerce:retomar` lê essa nota como texto do projeto. Por isso, a skill sempre pergunta antes de continuar, mesmo quando a nota registra uma autorização.
- No modo sem linha `start` desta sessão num log, linhas de outra execução gravadas depois do início desta contam como desta sessão, para as pendências e para a nota.
- Com HEAD destacado ou fora de git, o slug muda a cada sessão. Nesse caso, a `/alicerce:retomar` não acha a nota pelo slug e usa a nota que o `session-start.js` informou.
- Os hooks do log valem só para `decisions.tsv` e `.audit/*.tsv`.
- As cópias do log ficam na pasta temporária do usuário, ao alcance de qualquer processo dele. Contra adulteração deliberada, a barreira é o histórico no servidor git. Neste repositório, a branch `master` recusa push forçado e deleção e exige histórico linear.
- A segunda opinião usa outro modelo do mesmo fornecedor, porque o Claude Code só oferece modelos Claude. A garantia é mais fraca que a revisão por outro fornecedor, pedida no original.
- O `tests/e2e.js` lê os transcripts em `~/.claude/projects` e não segue o `CLAUDE_CONFIG_DIR`.
- Os casos que leem o transcript e o log reais do pm-interview rodam só na máquina onde esses arquivos existem. Em outra máquina, eles pulam: três casos no `tests/portao.test.js` e um no `tests/hooks.test.js`. Ali, o total do `node tests/run.js` fica quatro abaixo do número citado em **Rodar os testes**.
- A recusa de `Edit` e `Write` no log e as confirmações de push forçado, de git que descarta trabalho, de segredo e de prova têm só testes de unidade, sem caso de ponta a ponta. O mesmo vale para a linha `open` automática e para os eventos `resume` e `compact`. Nenhum teste cobre o `/alicerce:setup` como skill, o agente `alicerce:comment-sicko` e a junção de branches com `merge=union`.
- O `pre-compact.js` e o aviso da nota de retomada têm só testes de unidade. Nenhum teste de ponta a ponta prova que o Claude Code segue no resumo as instruções do hook.
- O `session-start.js` e o `pre-compact.js` ignoram um arquivo de `.audit/` cujo nome tem espaço ou outro caractere que não seja letra, dígito, ponto, hífen ou sublinhado. Esse arquivo não aparece no aviso da sessão nova nem nas instruções da compactação, porque o nome dele entraria no contexto do modelo.
- A [documentação oficial dos hooks do Claude Code](https://code.claude.com/docs/en/hooks) não diz como o stdout do `PreCompact` se combina com o texto de `/compact <texto>`. No Claude Code 2.1.332, o código junta os dois, separados por uma linha em branco. Uma versão futura pode mudar isso.
- Linux e macOS não foram testados.

## Licença e crédito

O alicerce adapta e traduz o plugin [pstack, de Lauren Tan](https://github.com/cursor/plugins/tree/main/pstack), publicado sob licença MIT no repositório de plugins do Cursor. A adaptação manteve oito dos princípios do original e trocou a revisão por outro fornecedor pela revisão por outro modelo. Ela também acrescentou os hooks, as suítes de teste e o registro de decisões em toda sessão.

O plugin é distribuído sob a licença MIT. O arquivo [`LICENSE-MIT`](LICENSE-MIT) traz o aviso de copyright e o texto da licença. Quem redistribuir os arquivos deve manter os dois.
