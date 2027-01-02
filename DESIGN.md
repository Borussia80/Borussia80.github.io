# DESIGN.md: quebec, portal de ferramentas

Direção visual aprovada por Roberto em 01/01/2027 como base da evolução da marca, sobre a B.1. Cada etapa entra por PR e espera a aprovação dele para ir à `main`. Princípios, marca, ícones e componentes são os mesmos da página institucional (`Borussia80/quebec-web`).

`tools/check-design.mjs` recusa tamanho ou cor fora dos tokens, e `tools/shell.mjs` recusa ferramenta sem ícone.

## Princípio

O produto aparece grande e a marca fala pouco. Cada aplicativo ou ferramenta tem rosto próprio, e tudo é reconhecível como quebec.

A referência de maturidade é a Readdle: marca-mãe discreta, produto em cena, vitrine clara. Não usar texto, ícone, imagem ou composição dela.

**Conceito:** "Mais ou menos não resolve." Na tela, o vago aparece apagado ou pequeno; o exato, grande. Todo exemplo sai de um produto real e pode ser repetido por quem lê.

**Onde está o resto:** conceito, arquitetura e compromissos em `docs/MARCA.md`; redação em `docs/VOZ-DA-MARCA.md`. Os dois ficam no repositório `quebec-web` e valem para os dois sites. Este documento trata só do que se vê.

## Marca

- **Nome** (`nome_quebec_branco.svg`): no cabeçalho azul, nos dois temas. 40 px de altura no computador e 34 px no celular.
- **Símbolo qb:** abertura do catálogo, rodapé e imagem de compartilhamento. Nunca ao lado do nome. Regra aprovada em 22/11/2026.
- Arquivos originais, só em #102D50 e branco. Não recolorir nem redesenhar.

| Marca | Identidade |
|---|---|
| quebec e Ferramentas | a mesma: este documento |
| Klipper | própria. O ícone e as telas não mudam. Assina "um produto quebec" |
| FlowCalc | própria, a definir. Até lá, ícone de vazão e "Em desenvolvimento" |

## Cores

Valores em `assets/quebec/tokens.css`, iguais nos dois repositórios.

- **Azul #102D50** (`--band`): cabeçalho, abertura, faixa de resultados e rodapé. Não muda no tema escuro. Também é a cor de ação e de título no claro.
- **Base:** branco, `--surface-sunken` #F4F6F9 para cartões e resultados, #141414 para texto e #5C5C5C para apoio. No escuro, #121212, #222222 e #F2F2F2.
- **Produto** (`--p-*`): fundo suave de Klipper, FlowCalc e do bloco de privacidade, com versão escura.
- **Cena** (`--cena-*`): fundo de cada produto no carrossel. Igual nos dois temas, como as capturas.
- Cor forte só dentro de ícone, captura ou cena. Nunca em texto, botão ou contorno.

## Ícones de produto

Folha única: `assets/quebec/apps.svg`, com `app-<pasta>` para cada ferramenta. O Klipper usa o arquivo original em `assets/quebec/apps/klipper.webp`.

- Quadro de 96, canto de 22%, a proporção do símbolo qb.
- Uma cor de fundo e até três tons. Uma ideia só, legível em 36 px. Sem letra, sombra ou degradê.
- Tamanhos em uso: 36 na busca, 50 a 60 no carrossel, 56 a 72 em cartão e título.

| Ferramenta | Fundo | Ideia |
|---|---|---|
| PDF | #D8432B | duas folhas |
| Diceware | #0E7C6B | dado |
| Senhas | #102D50 | campo de senha |
| Unidades | #F4B51E | régua |
| Diagramas | #2F7DE1 | três caixas ligadas |
| 3D | #E9722E | cubo |
| Dias úteis | #1E9A5F | calendário marcado |
| Eisenhower | #B8325F | quatro quadrantes |
| FlowCalc | #0B7FA3 | placa de orifício e linhas de fluxo |

Os ícones de `icons.svg` continuam para ações e tarefas: buscar, unir, girar.

## Letra

Schibsted Grotesk em tudo; JetBrains Mono em senha e código. Oito tamanhos, os de `--size-*`: 14, 16, 18, 22 e 28 px fixos; seção 34 a 60, resultado 40 a 80 e abertura 42 a 88.

## Forma

- **Produto** (cartão, cena, destaque): canto de 28 px no computador e 24 px no celular. Sem contorno nem sombra.
- **Trabalho** (campo, botão, painel de ferramenta): canto de 10 a 12 px ou reto.
- Sombra só em captura de tela, calendário e janela de busca.

## Busca, menu e tema

- A janela de busca abre por clique, Ctrl+K ou `/`. Funciona com teclado, aceita erro de digitação e tem estado vazio com saída.
- Produto e ferramenta aparecem com o próprio ícone; tarefa, com o ícone da ação.
- Até 1100 px: nome, busca e menu, presos ao topo. O tema (sistema, claro, escuro) fica no menu e no rodapé, e a escolha é guardada.

## Movimento

Só `transform`, `opacity` e cor. Botão pressionado a 97% em 160 ms; cartão, a 98,5%. Pelo teclado, nada desliza. Com movimento reduzido, nada se desloca. Nada anda sozinho.

## Texto na tela

Uma linha por produto e um fato que dê para verificar. Tela com números inventados leva "Dados ilustrativos" à vista. O restante está no guia de voz.

## Catálogo

Abertura azul com título, símbolo e busca. Embaixo, um cartão por ferramenta: ícone, nome, uma linha e as tarefas que abrem direto. No fim, Klipper e FlowCalc.

Posição do símbolo: à direita do texto, do topo da maiúscula da primeira linha até a base da última. O cálculo está em `.qb-simbolo`.

## Página de ferramenta

Ícone ao lado do título, depois uma frase, depois o trabalho. A área de trabalho é neutra: cor só no ícone, na ação principal e no resultado.

## Janela de busca

- Computador: 960 px com altura fixa. Lista à esquerda, resultado real da ferramenta à direita.
- Sem texto: todas as ferramentas e três exemplos do que escrever. Nenhuma aparece como escolhida.
- Sem resultado: repete o que foi digitado e oferece "Ver todas as ferramentas". Nunca fica a imagem da busca anterior.
- Celular: presa ao topo, largura total, sem imagem.
- Abre sempre na mesma aba. Quem tem trabalho a perder avisa com `beforeunload` (ver `pdf/app.js`).
- Itens em `_partials/busca.json`.

## Não fazer

Rótulo acima de título, numeração decorativa, selo, degradê, cor forte em texto ou botão, ícone de produto sem entrada em `apps.svg`.
