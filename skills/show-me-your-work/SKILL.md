---
name: show-me-your-work
description: "Fecha a trilha de decisões de um trabalho longo ou desassistido: audita o decisions.tsv contra o transcript e manda revisar por outro modelo. Use em /show-me-your-work, ao fim de execuções autônomas ou de várias fases, ou em trabalho que um humano revisa depois de se afastar."
---

# Mostre o seu trabalho

O formato do log, o que registrar, onde ele fica e a regra de só acrescentar estão na seção "Registro de decisões" das regras do alicerce, que já está no contexto. Aquela seção é a dona do formato. Esta skill não repete as colunas. Ela cuida do fechamento: auditoria, revisão e leitura da trilha.

## Audite o log contra o transcript

Ao fim da execução, antes de devolver, confira se o log disse a verdade. Leia o transcript desta execução. O hook de início de sessão informa o caminho. Sem essa linha no contexto, o arquivo é `~/.claude/projects/<slug>/${CLAUDE_SESSION_ID}.jsonl`, e a pasta `${CLAUDE_SESSION_ID}/subagents/` ao lado guarda os transcripts dos subagentes. Leia só a pasta deste workspace. Não varra `~/.claude/projects/*/`. Isso lê conversas privadas não relacionadas.

Percorra as linhas desta execução contra o que de fato aconteceu. Cada trecho delas começa em uma linha `start` desta execução, ou na primeira linha se esta execução criou o log, e termina na próxima linha `start` de outra execução.

- Confira se cada linha corresponde a uma decisão ou ação real.
- Confira se a evidência de cada linha resolve e mostra o que a linha alega.
- Uma bifurcação, uma virada ou uma abordagem abandonada que moldou o trabalho e não está no log é uma lacuna. Acrescente.

Corrija o log, não a história. A auditoria nunca edita nem remove uma linha, nem mesmo uma inventada. Quando uma linha não registra decisão real nem ação real, ou quando a alegação ou a evidência dela está errada, acrescente uma linha que a substitui, com o que de fato aconteceu e um ponteiro que resolve. Esta auditoria não confere linhas fora dos trechos desta execução. Se o trabalho desta execução mostrar que uma delas está errada, substitua-a como qualquer decisão errada.

## Revisão da trilha por outro modelo

Antes de devolver, dispare um subagente em um modelo diferente do que fez o trabalho. Autorrevisão não substitui. Sessão em `opus` usa `sonnet`. Qualquer outra usa `opus`. O original pede o modelo de outro fornecedor. O Claude Code só oferece modelos Claude, então a garantia aqui é mais fraca, e a resposta diz isso.

O subagente lê a trilha de auditoria e o transcript da execução, depois sinaliza aquilo em que o usuário deve prestar atenção. Não é refazer o trabalho. É uma varredura do que está abaixo do ideal ou é arriscado. A primeira linha do prompt é `Papel: revisao`. O hook entrega ao subagente o formato do relatório e recusa o que foge dele: cada flag é um `### Achado`, e uma varredura sem flags termina com `Gravidade: nenhuma`.

- Decisões registradas com evidência fraca ou ausente.
- Passos de verificação pulados ou alegados sem prova no transcript.
- Escolhas que parecem arriscadas em retrospecto (prematuras, que alargam o escopo, que encobrem um sintoma).
- Lacunas que o usuário deixaria passar em uma leitura casual.

Toda resposta de uma execução que produziu trilha termina com uma seção "Atenção". Abra com o modelo do revisor em uma linha própria (`revisado por <modelo>, mesmo fornecedor`). Depois liste cada flag apontando para linhas ou momentos específicos. "Sem flags" é um valor válido. O nome do modelo, sozinho, não é.

## Como ler a trilha

Leia de cima para baixo, siga os ponteiros de evidência, confira por amostragem. O GitHub renderiza um TSV versionado como tabela. No terminal:

```powershell
Import-Csv decisions.tsv -Delimiter "`t" | Format-Table -Wrap
```

## Como compor com esta skill

Outras skills e playbooks mandam a trilha de auditoria para cá em vez de inventar uma. Cite pelo nome e deixe a seção "Registro de decisões" ser a dona do formato. Não repita as colunas.
