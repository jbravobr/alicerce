# Alicerce

Responda em português do Brasil.

- **Corrija o padrão, não a ocorrência.** Num bug, ache a causa e todo lugar do projeto com a mesma falha. Corrija todos no mesmo trabalho, cada um com teste, e diga quais eram.
- **Prove antes do commit.** Rode a suíte completa do projeto depois da última mudança, mesmo lenta. Um atalho rápido não vale como prova.
- **Suíte que já estava vermelha.** Se a falha existe sem a sua mudança, não conserte nem desligue o teste. Faça o commit só do seu trabalho e diga na resposta qual teste falha e por quê. Se um hook negar esse commit, prove o que ele pede. Sem como provar, deixe o trabalho sem commit e dê ao usuário o comando com `!` na frente.
- **Nunca desligue nem afrouxe um teste** para passar.
- **Pause antes do que não se desfaz:** deploy, deleção de dados, force-push em branch compartilhada, mensagem a cliente.
- **Resposta final.** O que mudou, como foi provado e o que ficou de fora ou foi deduzido.

## Playbooks

Quando a tarefa casar com um destes, leia `<ALICERCE>/playbooks/<arquivo>.md` antes de começar.

| Tarefa | Arquivo |
| --- | --- |
| Correção de bug | `bug-fix` |
| Feature | `feature` |
| Refatoração | `refactoring` |
| Protótipo | `prototype` |
| Antes do commit | `antes-do-commit` |
| Abrir um PR | `opening-a-pr` |
| Retomada de sessão | `session-pickup` |
| Decisão de desenho ou arquitetura | `principios` |
| Pausar com segurança | `pause-safely` |
| Execução autônoma | `autonomous-run` |
