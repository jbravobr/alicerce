### Pausar com segurança

**Objetivo:** deixar o trabalho num ponto do qual uma sessão nova consegue continuar. Vale quando o usuário pede uma pausa, pergunta se pode digitar `/clear` ou fala em abrir uma sessão nova. Diante de "continue" ou "não pare", não pause.

**Pronto quando:**

- O passo atual terminou ou foi desfeito, e nenhum subagente ficou rodando.
- Nada irreversível foi feito para pausar: sem push e sem PR novos.
- As edições estão num commit `chore(wip): <assunto>`, pelo playbook `antes-do-commit`. Com o teste vermelho, elas ficam sem commit, e a nota lista os arquivos e o teste que falha. Se o usuário quiser o commit mesmo assim, dê a ele o comando com `!` na frente.
- A nota de retomada está em `.audit/<slug>-resume.md`, na raiz do repositório ou, fora do git, na pasta de trabalho.

**O slug** é o nome da branch depois da última `/`, com hífen no lugar de cada caractere que não é letra, dígito, ponto, hífen ou sublinhado: `feat/a+b` dá `a-b`. Com o HEAD destacado ou fora do git, é `sessao-` e os 8 primeiros caracteres do id da sessão. A `/alicerce:retomar` procura a nota nesse caminho.

**A nota** começa com `Fase atual: <fase>`, que vira `Fase atual: concluído` no fim do trabalho. Depois traz o objetivo nas palavras do usuário, as decisões e o motivo de cada uma, o que está feito e verificado, as pendências e o próximo passo.

**Resposta:** o que está em disco, o que falta e a primeira ação da retomada. Depois disso, o usuário pode digitar `/clear` e `/alicerce:retomar`.
