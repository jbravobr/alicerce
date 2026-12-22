### Feature

**Objetivo:** entregar o que o requisito pede, com a menor mudança, e deixar testes que o protegem.

**Antes do código:**

- Escreva o critério de aceite na linguagem de quem pediu: dado isto, quando aquilo, então aquilo outro. Ele vira o teste de aceite, no caminho `aceite` do `.claude/alicerce.json`. Veja-o falhar. Num projeto com `semAceite`, pule este teste.
- Liste as regras que o código precisa manter e o teste que prova cada uma: caso fixo ou, se a regra vale para toda entrada, propriedade.
- Dê nome ao formato dos dados (princípio **Modele o domínio**).

**Pronto quando:**

- O teste de aceite passa com o mesmo comando que falhou.
- Cada regra da lista tem um teste que falha quando você a quebra.
- Você usou a feature de verdade, na superfície do usuário, e viu o resultado.
- Todo consumidor de uma parte compartilhada que mudou continua certo.

**Armadilhas:** o critério que o pedido só sugere, como entrada vazia, limite e erro. A escolha que o requisito não define: decida, siga e diga na resposta.

Escreva você mesmo. Delegue só uma frente grande e independente, com os arquivos, o formato dos dados e o critério de pronto no pedido. No fim, siga `antes-do-commit`.
