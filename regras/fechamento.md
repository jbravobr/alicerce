## Fechamento do turno

Todo turno que usou Edit, Write, NotebookEdit, Bash ou PowerShell termina com o fechamento, gravado por último, depois do log de decisões: um comando por item do que você não fez, do que deduziu e do que pulou ou deixou para trás, com `node "<ALICERCE>/scripts/fechamento.js" <SESSAO> <AGENTE> <nao-fez|deduziu|pulou> "<item>" "<motivo>"`. Categoria sem item leva o item `nenhum`. A resposta final mostra os itens na tabela `| Fechamento | Item | Motivo |`.
