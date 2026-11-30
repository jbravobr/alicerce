# alicerce

Plugin do Claude Code com regras de engenharia, playbooks e guardrails para agentes de código.

Um agente de código lê as suas instruções e decide, a cada passo, se vai segui-las. Uma regra que protege algo caro, como o histórico de decisões ou uma branch compartilhada, não pode depender dessa decisão. O alicerce põe cada regra no mecanismo que dá a garantia que ela pede. Os princípios chegam por hook no início de toda sessão e de todo subagente. Os procedimentos ficam em playbooks e skills, lidos quando a tarefa pede. As proteções que não podem falhar são hooks em Node que o Claude Code executa sempre, e cada uma tem teste.

## O que o plugin entrega

### Regras

As regras ficam em dois arquivos, porque cada saída de hook tem teto de 10.000 caracteres:

- `regras/sessao-1.md`: os gatilhos (seção Inegociáveis), os princípios, a autonomia, o formato da resposta e a tabela de playbooks.
- `regras/sessao-2.md`: a política de subagentes e o registro de decisões.

O hook `hooks/regras.js` entrega as duas partes no início de cada sessão, inclusive depois de `resume` e `compact`. Ele também as entrega no início de cada subagente, junto com o `worker.md`, o contrato do subagente. O hook garante a entrega. O modelo ainda decide se segue as regras.

Os sete princípios são Protocolo da preguiça, Ataque a premissa, Modele o domínio, Disciplina de fronteira, Prove que funciona, Corrija a causa raiz e Sequencie em unidades verificáveis.

### Hooks

O `hooks/hooks.json` registra estes hooks:

| Hook | Quando roda | O que garante |
| --- | --- | --- |
| `regras.js` | `SessionStart` e `SubagentStart` | Toda sessão e todo subagente recebem as regras inteiras. |
| `session-start.js` | `SessionStart` | O agente recebe o id da sessão, o caminho do transcript e o caminho do log. Numa sessão nova, aberta ao iniciar o Claude Code ou por `/clear`, o hook grava a linha `start` quando o log já tem linhas. Nessa sessão, ele também informa o caminho e a data da nota `.audit/*-resume.md` mais recente, sem o conteúdo dela. |
| `pre-compact.js` | `PreCompact`, na compactação manual e na automática | O resumo da compactação recebe instruções para guardar o objetivo, a condição de saída, os arquivos editados com a verificação de cada um, as pendências e o próximo passo. As instruções apontam pelo caminho os logs de decisões e o transcript. O hook não repete o texto que você passa em `/compact <texto>`, porque o próprio Claude Code junta esse texto às instruções do hook. O hook nunca bloqueia a compactação. |
| `guard.js` | Antes de `Edit`, `Write`, `Bash`, `PowerShell` e `Agent` | `Edit` e `Write` não alteram o log. Um comando de shell que cita o log é negado, a não ser que só leia o log ou chame o `scripts/log.js` pelo caminho literal. Uma chamada `Agent` sem `model` e `effort` da política é negada. Um push forçado pede a sua confirmação. |
| `integrity.js` | Depois de `Bash` e `PowerShell` | O log ainda começa com a cópia guardada antes do comando. Se não começa, o hook restaura a cópia, explica o motivo ao agente e avisa você. |
| `stop.js` | No fim de cada turno | Uma sessão que editou o projeto deixa uma linha no log. Sem ela, o hook devolve o turno uma vez. Na segunda tentativa, ele mesmo grava uma linha com `result` igual a `open`. |

A política do `Agent` aceita `model` igual a `opus`, `fable` ou `sonnet`, e `effort` igual a `low`, `medium`, `high` ou `xhigh`. Um fork fica de fora. O `hooks/logs.js` é o código comum dos hooks do log.

Nenhum hook dispara `/compact` nem `/clear`. Você digita os dois.

### Playbooks

Um playbook é um arquivo com os passos de um tipo de tarefa. O agente lê o playbook pelo caminho quando a tarefa casa com ele. Essa leitura precisa da regra de permissão que o `/alicerce:setup` soma.

| Tarefa | Arquivo | O que o distingue |
| --- | --- | --- |
| Correção de bug | `playbooks/bug-fix.md` | O agente reproduz o bug e faz busca binária da causa. |
| Feature | `playbooks/feature.md` | Um checkpoint de vazão antes de dividir o trabalho. A implementação vai para subagentes. |
| Refatoração | `playbooks/refactoring.md` | Um teste de caracterização fixa o comportamento antes de a estrutura mudar. |
| Protótipo | `playbooks/prototype.md` | Código descartável num diretório isolado. A saída é uma decisão de desenho. |
| Abrir um PR | `playbooks/opening-a-pr.md` | Título `type(scope): subject`, corpo com menos de 40 linhas e PR pronto para revisão. |
| Retomada de sessão | `playbooks/session-pickup.md` | O agente lê a trilha anterior e não refaz trabalho concluído. |
| Pausar com segurança | `playbooks/pause-safely.md` | Só quando você pede. Um commit `wip:` e uma nota de retomada em `.audit/`. |
| Execução autônoma | `playbooks/autonomous-run.md` | Uma condição de saída verificável, definida antes da primeira iteração. |

### Skills e agentes

Skills e agentes levam o prefixo `alicerce:`.

| Nome | Tipo | O que faz |
| --- | --- | --- |
| `/alicerce:technical-writing` | Skill | O padrão de escrita para documentação, PR e commit: Diátaxis, estilo Google para desenvolvedores, regras STE e Global English. |
| `/alicerce:no-comments` | Skill | Antes de revisão, dispara o `alicerce:comment-sicko` e corrige os achados aceitos. |
| `/alicerce:show-me-your-work` | Skill | No fim de trabalho longo ou desassistido, audita o log contra o transcript e manda outro modelo revisar a trilha. |
| `/alicerce:setup` | Skill | Configura o plugin depois de instalar. Roda só quando você chama. |
| `alicerce:technical-writer` | Agente | O dono da documentação. Carrega a skill `technical-writing` e tem `Bash` e `PowerShell` para rodar o que documenta. |
| `alicerce:comment-sicko` | Agente | Apaga comentários e marca com `MUST KILL` o código que precisa mudar para dispensar o comentário. Não escreve código de aplicação. |

### Log de decisões

Cada decisão vira uma linha no `decisions.tsv`, na raiz do repositório de trabalho. A raiz é a pasta mais próxima com `.git`, subindo a partir da pasta da sessão. Fora de um repositório, o log fica na pasta da sessão. Com vários esforços ao mesmo tempo, cada um usa um `.audit/<slug-da-tarefa>.tsv`.

Cada linha tem seis colunas: `ts`, `phase`, `decision`, `why`, `evidence` e `result`. O log é só de acréscimo. Uma decisão errada recebe uma linha nova que a substitui. Uma pendência é uma linha com `result` igual a `open`, e outra linha a fecha.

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

### Scripts

- `scripts/install.js`: os três comandos do `/alicerce:setup`. O `--migrar-para-plugin` tira a versão 2, o `--permissao` soma a regra de leitura e o `--check-plugin` confere o que sobrou.
- `scripts/adesao.js`: conta nos transcripts quanto as regras são cumpridas e quanto os hooks agiram.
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

Você não precisa rodar o `/alicerce:setup` de novo, porque a regra de leitura cobre todas as versões no cache. Para receber as versões novas sem esses comandos, ligue a atualização automática do marketplace `alicerce` em **Marketplaces**, dentro do `/plugin`.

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

	O comando imprime a contagem de cada uma das cinco suítes e sai com 1 se um caso falha. Na versão 3.1.1, a última linha é `total: 280 ok, 0 falha(s)`.

As suítes chamam os hooks e os scripts com entradas fixas. Elas não abrem sessão nem chamam modelo.

> **Atenção.** O `tests/e2e.js` custa tokens. Ele abre dez sessões reais com `claude -p --model sonnet`, na sua máquina e fora de contêiner. Cada sessão roda no modo de permissão `default` e libera só as ferramentas do caso.

Para conferir o plugin instalado em sessões reais, siga estes passos:

1. Siga os passos de [Instalar](#instalar).
2. Na pasta do clone, rode `node tests/e2e.js`. Cada linha da saída começa com `ok` ou `FALHA`, seguida do nome do caso e da prova.

Para repetir um caso só, passe o nome dele, como em `node tests/e2e.js regras-na-sessao`.

## Limites conhecidos

- O hook entrega as regras, mas o modelo decide se segue. As regras novas valem só numa sessão nova.
- Os hooks falham abertos. Uma falha libera a chamada que o hook devia conferir e mostra um aviso.
- O `guard.js` nega por engano um comando que cita o log sem escrever nele, como um `node -e` com o nome do log no texto. Ele também nega o `log.js` chamado por variável ou por caminho relativo depois de um `cd`. Para seguir, leia o log com `cat`, `grep` ou `Get-Content`, e grave pelo `log.js` com o caminho literal.
- O `guard.js` confere a família do modelo e o teto do esforço, não o papel do subagente. Uma tarefa de julgamento em `sonnet` com `low` passa.
- A trava de push forçado é uma expressão regular. Um alias do git passa por ela.
- O `integrity.js` aceita qualquer acréscimo, mesmo fora do formato. Ele roda só depois de `Bash` e `PowerShell`, então uma alteração feita por outra ferramenta só volta no próximo comando de shell.
- O `stop.js` conta só edições feitas por `Edit`, `Write` e `NotebookEdit`. Um arquivo mudado pelo shell não conta.
- A regra do `stop.js` vale em todo repositório onde a sessão edita, e o hook cria o `decisions.tsv` quando ele não existe.
- Os hooks do log valem só para `decisions.tsv` e `.audit/*.tsv`.
- As cópias do log ficam na pasta temporária do usuário, ao alcance de qualquer processo dele. Contra adulteração deliberada, a barreira é o histórico no servidor git. Neste repositório, a branch `master` recusa push forçado e deleção e exige histórico linear.
- A segunda opinião usa outro modelo do mesmo fornecedor, porque o Claude Code só oferece modelos Claude. A garantia é mais fraca que a revisão por outro fornecedor, pedida no original.
- O `tests/e2e.js` lê os transcripts em `~/.claude/projects` e não segue o `CLAUDE_CONFIG_DIR`.
- A recusa de `Edit` e `Write` no log e a confirmação de push forçado têm só testes de unidade, sem caso de ponta a ponta. O mesmo vale para a linha `open` automática e para os eventos `resume` e `compact`. Nenhum teste cobre o `/alicerce:setup` como skill, o agente `alicerce:comment-sicko` e a junção de branches com `merge=union`.
- O `pre-compact.js` e o aviso da nota de retomada têm só testes de unidade. Nenhum teste de ponta a ponta prova que o Claude Code segue no resumo as instruções do hook.
- O `session-start.js` e o `pre-compact.js` ignoram um arquivo de `.audit/` cujo nome tem espaço ou outro caractere que não seja letra, dígito, ponto, hífen ou sublinhado. Esse arquivo não aparece no aviso da sessão nova nem nas instruções da compactação, porque o nome dele entraria no contexto do modelo.
- A [documentação oficial dos hooks do Claude Code](https://code.claude.com/docs/en/hooks) não diz como o stdout do `PreCompact` se combina com o texto de `/compact <texto>`. No Claude Code 2.1.332, o código junta os dois, separados por uma linha em branco. Uma versão futura pode mudar isso.
- Linux e macOS não foram testados.

## Licença e crédito

O alicerce adapta e traduz o plugin [pstack, de Lauren Tan](https://github.com/cursor/plugins/tree/main/pstack), publicado sob licença MIT no repositório de plugins do Cursor. A adaptação manteve sete dos princípios do original e trocou a revisão por outro fornecedor pela revisão por outro modelo. Ela também acrescentou os hooks, as suítes de teste e o registro de decisões em toda sessão.

O plugin é distribuído sob a licença MIT. O arquivo [`LICENSE-MIT`](LICENSE-MIT) traz o aviso de copyright e o texto da licença. Quem redistribuir os arquivos deve manter os dois.
