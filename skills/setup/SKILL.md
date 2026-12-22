---
name: setup
description: Configura o alicerce depois de instalar o plugin. Tira uma instalação antiga por script, soma a regra de leitura dos playbooks, declara o comando de teste do projeto ou monta a base de testes e lint num projeto vazio, e confere o resultado. Use em /alicerce:setup.
disable-model-invocation: true
---

# Configurar o alicerce

Um plugin não declara permissões. Sem a regra de leitura, o agente não lê os playbooks do plugin, porque a leitura fora do projeto é negada. Rode os três comandos abaixo, nesta ordem, e mostre a saída de cada um ao usuário. Depois declare o comando de teste do projeto aberto.

1. Tire a instalação por script, se houver. Ela rodaria em dobro com o plugin:

	```
	node "${CLAUDE_PLUGIN_ROOT}/scripts/install.js" --migrar-para-plugin
	```

2. Some a regra de leitura dos arquivos do plugin:

	```
	node "${CLAUDE_PLUGIN_ROOT}/scripts/install.js" --permissao
	```

3. Confira que nada da instalação antiga sobrou:

	```
	node "${CLAUDE_PLUGIN_ROOT}/scripts/install.js" --check-plugin
	```

4. Declare a prova do projeto. O hook do portão nega commit de código em projeto sem este arquivo.

	Se o projeto não tem código, não procure comando: não há o que achar. Monte a base de qualidade antes da primeira feature:

	1. Pergunte ao usuário, numa pergunta só, a linguagem e o gerenciador de pacotes. Se ele já disse na conversa, não pergunte.
	2. Crie o mínimo. Configure o executor de testes da linguagem e escreva um teste que passa. Configure o lint. Adicione a biblioteca de testes de propriedade e escreva uma propriedade de exemplo. As bibliotecas são `fast-check` em JS e TS, `Hypothesis` em Python, `FsCheck` em .NET, `rapid` ou `testing/quick` em Go e `jqwik` em Java. Junte o lint e os testes num único comando com `&&`, como `npm run lint && npm test`. O lint precisa aparecer no comando: dentro de um script, o hook não o vê. Crie a pasta dos testes de aceite, como `tests/aceite` ou `features`, e escreva nela um primeiro teste de aceite que passa. Ele verifica um critério de aceite do requisito, roda pelo `focado` e não precisa passar pela interface.
	3. Rode esse comando sozinho, na raiz do projeto, e confira que ele sai com 0.
	4. Grave o `.claude/alicerce.json` como no passo 8 da lista abaixo, com esse comando, o `lint`, o `focado` e o `aceite`. Se o usuário não quer testes de aceite, grave o motivo dele em `semAceite`, no lugar de `aceite`. O `risco` pode ficar vazio ou listar caminhos que ainda não existem. Um caminho declarado passa a valer quando a pasta é criada.
	5. Faça o commit da base. Assim o primeiro commit de feature roda num clone. Confira que o `.gitignore` exclui a pasta de dependências, como `node_modules`. Se não exclui, acrescente-a. Rode o comando de teste outra vez, sozinho, na raiz do projeto. O portão só aceita o commit com um teste verde depois da última mudança, e o `.claude/alicerce.json` conta como mudança. Adicione as configurações, o `.gitignore`, o teste de exemplo, o teste de aceite, o lockfile e o `.claude/alicerce.json`. Faça o commit com a mensagem `chore: base de testes e lint`.

	Não instale ferramenta de mutação nesse ramo. A mutação fica no playbook `antes-do-commit`.

	1. Se o projeto já tem o `.claude/alicerce.json`, confira cada campo contra os passos abaixo e complete o que falta. Um arquivo antigo pode não ter `lint`, nem `aceite` ou `semAceite`.
	2. Num projeto com código, ache o comando que prova o projeto inteiro, com lint e testes: no `package.json`, no `Makefile`, no CI ou no README. Se o projeto não tem teste, diga isso e proponha o primeiro teste com o usuário, em vez de declarar um comando que sempre passa. Se o projeto tem lint, como `eslint`, `ruff`, `golangci-lint` ou `dotnet format --verify-no-changes`, e o comando de teste não o roda, proponha encadear os dois com `&&`, como `npm run lint && npm test`. Declare em `lint` a parte do comando que roda o lint, com o mesmo texto que ela tem em `teste`. Se o projeto não tem lint, proponha um ao usuário. Se ele recusar, grave o motivo dele em `semLint`, no lugar de `lint`.
	3. Rode o comando sozinho, na raiz do projeto, e confira que ele sai com 0. Um comando com `|`, `;` ou `&` não vale, porque esconde o código de saída. O `&&` vale. Para outro caso, ponha os passos num script e declare o script.
	4. Meça quanto o comando leva. Se passa de 2 minutos, ache a etapa lenta e proponha o modo paralelo da ferramenta, como `pytest -n` com `pytest-xdist`, `go test -parallel`, `vitest` com mais workers ou `dotnet test` com projetos em paralelo. Rode o modo paralelo três vezes seguidas e declare-o só se as três passarem com a mesma contagem de testes. Teste que falha só em paralelo divide porta, banco ou arquivo com outro: mostre qual é ao usuário e mantenha o comando em série.
	5. Ache o começo do comando que roda um teste só, como `uv run pytest`, `npx vitest run`, `go test` ou `dotnet test --filter`, e declare-o em `focado`. Se o projeto tem mais de um executor, como um no front e outro no back, declare uma lista. Confira que ele sai com 0 num teste que passa e com outro código num teste quebrado de propósito. Desfaça a quebra.
	6. Ache os caminhos que nenhum teste nem o build lê, como `docs`, e proponha-os em `semTeste`. Procure o nome deles nos testes antes. Um `.md` que é entrada do produto, como um prompt, não entra.
	7. Pergunte ao usuário se o comando está certo e quais caminhos são de risco. Proponha os que você achou, como autenticação, pagamento, migração de banco e hook. Num `feat:` ou `fix:` nesses caminhos, o agente quebra o código de propósito para ver um teste falhar. A lista pode ficar vazia. Se há caminho de risco, pergunte também se o projeto quer uma revisão por outro agente em `opus` antes de publicar uma mudança neles. Diga que ela custa tokens a cada publicação. Só com um sim, declare `revisao` como `true`.

		Pergunte também onde ficam os testes de aceite. Um teste de aceite verifica um critério de aceite do requisito, escrito na linguagem de quem pediu: dado isto, quando aquilo, então aquilo outro. Ele roda em qualquer camada e não precisa passar pela interface. E2E é outro eixo, o alcance do teste: a pilha inteira. Um teste pode ser os dois, só um ou nenhum. Declare os caminhos em `aceite`. Eles ficam dentro do projeto e fora de `semTeste`. O `focado` do passo 5 precisa rodar um deles. Confira que ele sai com 0 num teste de aceite que passa. Se o projeto não tem teste de aceite, proponha criar a pasta, como `tests/aceite` ou `features`, e escrever o primeiro. Se o usuário recusar, grave o motivo dele em `semAceite`, no lugar de `aceite`. Os dois campos juntos, ou nenhum dos dois, são erro de configuração. O portão nega os commits de código nesse caso.
	8. Grave o `.claude/alicerce.json` na raiz do projeto e diga ao usuário que o arquivo entra no git:

		```json
		{ "lint": "npm run lint", "teste": "npm run lint && npm test", "focado": "npx vitest run", "semTeste": ["docs"], "risco": ["src/pagamento"], "revisao": false, "aceite": ["features"] }
		```

Se o passo 1 avisar que um arquivo está diferente do plugin, mostre o aviso e pergunte ao usuário o que fazer com ele. Diga que as mudanças valem a partir da próxima sessão.
