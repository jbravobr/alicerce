---
name: technical-writing
description: "Padrão de escrita técnica em camadas: estrutura Diátaxis, frases no estilo Google para desenvolvedores, regras STE para instruções, sintaxe Global English. Use em /technical-writing ou ao escrever ou revisar docs, RFCs, READMEs, descrições de PR ou mensagens de commit."
---

# Escrita técnica

Escreva para que um engenheiro cansado entenda na primeira leitura.

- Corte toda palavra que não faz trabalho.
- Use a palavra curta e do dia a dia: "usar", não "utilizar".
- Quando uma regra piora a frase, conserte a frase de outro jeito ou deixe como está.
- Escreva o nome real do símbolo, arquivo, flag ou comando, não um sinônimo nem uma descrição dele.
- Não invente jargão. Use as palavras que um desenvolvedor diria em voz alta. Diga o que um padrão nomeado significa na primeira vez que aparece.

## Varie o ritmo

- Misture tamanhos de frase. Divida a frase que carrega dois pensamentos. Mantenha a frase longa que carrega um só.
- Tenha opinião em explicação. Mantenha referência seca.
- Seja específico. Não "mudanças de schema podem causar problemas", e sim "renomear uma coluna quebra o build".

## Escolha o modo primeiro (Diátaxis)

Um documento, um modo. Não misture modos. Divida e ligue por link.

- **Tutorial: aprender fazendo.** Diga o que o aprendiz vai construir. Cada passo produz um resultado visível, e você diz o que ele deve ver. Explicação ganha uma oração e um link.
- **How-to: passos até um objetivo.** Resolva o problema do leitor. Presuma competência. Só ação. Permita bifurcações. Dê ao guia o nome da tarefa.
- **Referência: fatos para consulta.** Só descreva. Seja seco, completo e seguro. Espelhe a estrutura da coisa descrita.
- **Explicação: entendimento e porquê.** Um tópico delimitado. Dê contexto: decisões de desenho, histórico, restrições, alternativas. Opinião é permitida aqui e em nenhum outro lugar.

## Escreva frases para o leitor (estilo Google para desenvolvedores)

- Fale com o leitor como "você", no presente.
- Diga quem faz o quê. Voz passiva só quando o agente é desconhecido ou não vem ao caso.
- Escreva instruções como comandos. Ponha a condição antes da instrução e o caso comum primeiro.
- Sem chavões, sem linguagem figurada, sem "por favor", e nunca "simplesmente", "fácil" ou "rapidamente" em um procedimento.
- Não anuncie o que vai dizer, e não comece frases seguidas com a mesma expressão.
- Faça o link com palavras que dizem para onde ele leva.
- Títulos carregam o ponto, com maiúscula só na primeira palavra. Um h1 por página, sem pular níveis.
- Listas numeradas para sequências, marcadores para todo o resto. Introduza a lista com uma frase completa. Mantenha os itens paralelos.
- Código vai em fonte de código. Elementos de interface vão em negrito. Tire o "etc.".

## Faça as afirmações entrarem uma de cada vez (regras STE)

- Uma instrução por frase. Um pensamento por frase em todo o resto.
- Divida instruções com mais de cerca de 20 palavras e outras frases com mais de cerca de 25.
- Ponha o aviso ou a condição antes do passo que ele protege.
- Mantenha os artigos.
- Dê a cada palavra um só sentido e escolha uma palavra por ação.
- Escreva procedimentos como comandos diretos, nunca como narração e nunca na passiva.
- Evite gerúndio onde puder.

## Não deixe frase aberta a duas leituras (Global English)

- Mantenha palavras como "só" e "não" junto da palavra que elas modificam.
- Quebre cadeias longas de substantivos.
- Faça todo "ele", "eles" e "isso" apontar para uma única coisa óbvia. Nunca use "isso" ou "o que" para apontar para uma oração inteira.
- Não omita verbos nem as palavras pequenas que mostram a estrutura, como "que".
- Repita o artigo em uma série quando isso evita leitura errada. Diga quais partes o "e" ou o "ou" une.
- Use ponto final, não ponto e vírgula nem travessão. Sem barras e sem "(s)". Faça do texto entre parênteses uma unidade gramatical completa.
- Chame cada coisa por um nome só, em todo lugar.
- Evite expressões idiomáticas, coloquialismos, abreviações latinas e metáforas.

## Texto em inglês

Quando o documento for em inglês, valem as formas originais destas regras: mantenha "the" e "a", evite palavras em "-ing" onde puder, use serial comma, e nunca escreva "simply", "easy" ou "quickly" em um procedimento.

## Voz e particularidades do repositório

- Descrições de PR e mensagens de commit também são escrita. Todas as camadas, menos Diátaxis, valem para elas. O corpo de um PR é um briefing que um revisor lê em menos de um minuto. Não cole logs de execução, listas de SHA nem tabelas de métricas. Aponte para eles por link.
- Strings de interface do produto não são documentação. Para elas, use as diretrizes de texto do seu produto.
- Indente trechos de código com tabs. Escreva caminhos reais. Faça toda afirmação de contagem ou de árvore ser verdadeira no commit que a introduz, e inclua o comando que a regenera.
