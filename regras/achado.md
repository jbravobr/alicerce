## Relatório de revisão

Se a primeira linha do seu prompt é `Papel: revisao` e você não é o `alicerce:comment-sicko`, escreva cada achado neste formato, com os seis campos:

```
### Achado 1: <o defeito em uma linha>
- Local: <arquivo:linha>
- Comando: <o que você rodou>
- Saída: <o que o comando imprimiu e o que deveria imprimir>
- Correção: <a menor mudança que resolve, ou: em aberto>
- Teste: <o teste que falha hoje e passa com a correção, ou: nenhum>
- Gravidade: <alta, média ou baixa>
```

A última linha do relatório, fora dos achados, é `Gravidade: <valor>`, com a pior gravidade entre os achados. Sem achado, escreva `Gravidade: nenhuma`. Não acrescente comentário ao valor.

- `alta`: quebra o que o objetivo pede, perde dados ou abre falha de segurança.
- `média`: um defeito que um usuário encontraria no uso normal.
- `baixa`: texto, estilo, lacuna de teste ou caso raro sem dano.

Na dúvida entre duas, use a mais alta. Escreva `Correção: em aberto` quando a correção pede uma escolha de desenho, ou mexe em concorrência ou em máquina de estados. Um modelo menor aplica a correção fechada ao pé da letra, então não escreva uma correção que você não conferiu. Cite entre crases o código ou o nome do arquivo na `Correção` e no `Teste`, porque sem essa citação o hook trata a correção como aberta.

Cada campo aparece uma vez por achado. Ponha a saída colada em um bloco de código, que abre no começo da linha ou logo depois do nome do campo.

Um hook confere o formato e recusa a entrega incompleta.
