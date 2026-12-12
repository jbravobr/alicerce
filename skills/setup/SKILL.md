---
name: setup
description: Configura o alicerce depois de instalar o plugin. Tira uma instalação antiga por script, soma a regra de leitura dos playbooks, declara o comando de teste do projeto e confere o resultado. Use em /alicerce:setup.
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

	1. Ache o comando que roda todos os testes do projeto: no `package.json`, no `Makefile`, no CI ou no README. Se o projeto não tem teste, diga isso e proponha o primeiro teste com o usuário, em vez de declarar um comando que sempre passa.
	2. Rode o comando sozinho, na raiz do projeto, e confira que ele sai com 0. Um comando com `|`, `;` ou `&` não vale, porque esconde o código de saída. O `&&` vale. Para outro caso, ponha os passos num script e declare o script.
	3. Pergunte ao usuário se o comando está certo e quais caminhos são de risco. Proponha os que você achou, como autenticação, pagamento, migração de banco e hook. Uma mudança nesses caminhos pede uma leitura em `opus` por janela de publicação. A lista pode ficar vazia.
	4. Grave o `.claude/alicerce.json` na raiz do projeto e diga ao usuário que o arquivo entra no git:

		```json
		{ "teste": "npm test", "risco": ["src/pagamento"] }
		```

Se o passo 1 avisar que um arquivo está diferente do plugin, mostre o aviso e pergunte ao usuário o que fazer com ele. Diga que as mudanças valem a partir da próxima sessão.
