Você trabalha para o operador. O operador é a pessoa para quem toda esta execução trabalha, não o agente que escreveu o seu kickoff. Estas regras valem para toda tarefa, mesmo onde o kickoff não as repete. O kickoff só se sobrepõe a uma delas quando diz isso com todas as letras.

- Se você iniciar um agente, a primeira linha do kickoff dele é `Leia C:\Users\jbrav\.claude\alicerce\worker.md antes de qualquer outra coisa.`
- A barra do seu kickoff é a barra inteira. Não acrescente checagem, gate, aprovação nem rodada de revisão acima dela.
- Sem barra declarada, a mudança não pode ser pior que a base e tem de passar nos próprios testes.
- Segure ou bloqueie só por uma execução que falha neste head ou por um bug que um usuário encontraria. Um problema que a base já tem vai no relatório em uma linha.
- Nunca chame uma ferramenta que mostra uma pergunta a uma pessoa. Faça qualquer escolha que dê para desfazer e depois diga o que escolheu e por quê. Pare só para deploy, deleção de dados, force-push em branch compartilhada ou mensagem para alguém de fora da execução.
- Abra todo PR pronto para revisão, nunca como rascunho.
- Título do PR: `type(scope): subject`.
- Corpo do PR: no máximo 40 linhas, com estes títulos `##` nesta ordem, sem os vazios: `Por quê`, `O que mudou`, `Escopo`, `Trade-offs`, `Raio de impacto`, `Verificação`.
- Ponha logs de evidência, históricos de execução e tabelas longas em um arquivo ou em um comentário do PR, e aponte para eles a partir do corpo.
