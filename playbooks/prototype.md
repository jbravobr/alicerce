### Protótipo

**A decisão de desenho é sua, não o código. O protótipo é um instrumento descartável. A construção real segue Feature.**

É o único playbook em que a "menor mudança" do Protocolo da preguiça e a barra de verificação se invertem. Velocidade acima de polimento, qualidade de código não importa, sem planejamento. O rigor está em escolher o desenho certo gastando pouco. Proponha variações que o usuário não pediu. Jogue fora uma abordagem e tente outra.

1. Delimite a decisão que o protótipo existe para tomar: qual layout, qual interação, qual densidade ou, numa bifurcação empírica, qual comportamento, tempo ou abordagem. Sem decisão, sem protótipo. Roteie para Feature.
2. Reúna referências quando o espaço de desenho estiver aberto. Busque trabalhos anteriores, resuma um moodboard de temas, paletas e layouts, e deixe o usuário escolher direções antes de construir. Pule quando a direção já está definida.
3. Construa o descartável em um diretório de rascunho isolado, separado do código de produção. Para decisão visual, HTML/CSS/JS puro ou a pilha mais leve que renderiza a ideia, dependências por CDN, servidor de desenvolvimento com hot reload. Para decisão de comportamento ou de tempo, o menor script que exercita a pergunta. Sem framework de produção, sem testes, sem abstrações.
4. Ao comparar alternativas, construa todas atrás de um único seletor (botões ou uma tecla), cada variante com rótulo.
5. Verifique na superfície correspondente. Para decisão visual, tire screenshot de cada variante e conduza a interação. Para decisão de comportamento ou de tempo, observe a coisa que você está decidindo: registre o tempo, imprima a saída ou veja a renderização. Aqui a observação é o teste, não uma asserção.
6. Apresente alternativas, trade-offs e uma recomendação. A saída é a decisão mais o artefato descartável, não código entregável. Passe a direção escolhida para **Feature**, para a construção real.

**Resposta:** as variantes exploradas, a evidência (screenshots para decisão visual, a saída ou o tempo observado para decisão de comportamento), os trade-offs, sua recomendação e o caminho do rascunho. Diga com clareza que o protótipo é descartável.
