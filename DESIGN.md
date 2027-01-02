# DESIGN.md: quebec, direção B.1

Situação em 1º/01/2027: direção B.1 aprovada por Roberto como base. Entra em PRs incrementais, e cada um espera a aprovação dele antes de ir para a `main`. Este arquivo descreve o conjunto completo; catálogo, janela de busca com prévia e disposição do conversor e das senhas entram depois da base visual.

## Princípio
A casa é neutra. O produto e o resultado aparecem grandes. O azul quebec assina e indica o que fazer.

## Marca
- **Nome** (`nome_quebec.svg`, `nome_quebec_branco.svg`): cabeçalho, 40 px de altura no computador e 34 px no celular.
- **Símbolo qb** (`simbolo_qb.svg`, `simbolo_qb_invertido.svg`): abertura da página inicial e do catálogo, e rodapé, de 72 a 112 px.
- Posição na abertura: à direita do texto, com a borda visível fechando na margem da coluna. O quadrado vai do topo da maiúscula da primeira linha até a base da última. Mede 163 px na página inicial e 105 px no catálogo, no computador. Até 600 px, na página inicial, acompanha três linhas do texto de apoio, para não ficar logo abaixo do nome. O cálculo está em `.qb-simbolo`.
- Nome e símbolo não ficam lado a lado na interface. Regra do design system, aprovada em 22/11/2026.
- Arquivos originais, sem recolorir nem redesenhar. Só #102D50 e branco.
- Produtos: quebec (marca-mãe), quebec ferramentas (mesma identidade), Klipper (identidade própria), FlowCalc (a definir).

## Azul #102D50
Cinco usos: ação principal, links, item escolhido, resultado e assinatura no rodapé. Não usar em fundo de abertura, ícone decorativo ou título. No tema escuro vira #B4D0EE, menos no rodapé, que continua #102D50.

## Cores
Valores em `assets/quebec/tokens.css`. Base: branco, #F5F5F5 para resultado e imagem, #141414 para texto, #5C5C5C para apoio, #808080 para contorno de controle. Cor de produto só dentro da imagem do produto.

## Letra
Schibsted Grotesk (OFL) em tudo. JetBrains Mono em senhas e código. Oito tamanhos, os de `--size-*`: 14, 16, 18, 22 e 28 px fixos; seção 34 a 60, resultado 40 a 80 e abertura 46 a 96. `tools/check-design.mjs` recusa tamanho ou cor fora dos tokens.

## Forma
Controles com canto de 10 px, na proporção do quadrado do símbolo. Janela com 16 px. Imagens e áreas de resultado com canto reto. Linha e espaço separam; painel com borda só na área de trabalho do PDF.

## Cabeçalho e menu
- Acima de 1100 px: nome, links, busca e tema.
- Até 1100 px: nome, busca e menu, presos ao topo. O menu traz as oito ferramentas com os nomes inteiros, marca a página atual em azul e inclui o tema.

## Primeira tela
Na página inicial, uma ação principal (Ver ferramentas) e uma secundária (Conhecer o Klipper), visíveis sem rolar em 1440 x 900 e 390 x 844.

## Busca
- Computador: janela de 960 px com altura fixa. Lista à esquerda, resultado real da ferramenta à direita.
- Sem texto: a lista mostra todas as ferramentas e o lado direito traz três exemplos do que escrever. Nenhuma ferramenta aparece como escolhida.
- Sem resultado: a mensagem repete o que foi digitado, sugere uma palavra só e oferece "Ver todas as ferramentas". Nunca fica a imagem da busca anterior, e a dica do Enter some.
- Celular: presa ao topo, largura total, sem imagem.
- Abre sempre na mesma aba. Quem tem trabalho a perder avisa com `beforeunload` (ver `pdf/app.js`).
- Itens em `_partials/busca.json`.

## Movimento
Só `transform` e `opacity`. Botão pressionado a 97% em 160 ms. Janela em 200 ms por clique ou toque, sem animação pelo teclado. Com movimento reduzido, nada se desloca.

## Não fazer
Rótulo acima de título, numeração decorativa, selos, trio de cartões, sombra decorativa, gradiente, busca de ferramentas como protagonista da página inicial da quebec.
