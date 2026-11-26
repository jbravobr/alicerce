---
name: setup
description: Configura o alicerce depois de instalar o plugin. Tira uma instalação antiga por script, soma a regra de leitura dos playbooks e confere o resultado. Use em /alicerce:setup.
disable-model-invocation: true
---

# Configurar o alicerce

Um plugin não declara permissões. Sem a regra de leitura, o agente não lê os playbooks do plugin, porque a leitura fora do projeto é negada. Rode os três comandos abaixo, nesta ordem, e mostre a saída de cada um ao usuário.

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

Se o passo 1 avisar que um arquivo está diferente do plugin, mostre o aviso e pergunte ao usuário o que fazer com ele. Diga que as mudanças valem a partir da próxima sessão.
