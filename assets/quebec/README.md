# assets/quebec

Base visual da marca quebec, copiada do design system **quebec — Design System**, versão **3.4.0** do site, vitrine sobre a B.1, ainda não publicada no design system (veja `VERSION`).

| Arquivo | Origem no design system | Observação |
| --- | --- | --- |
| `tokens.css` | gerado de `tokens.json` | Não editar à mão. `@font-face` aponta para `fonts/` ao lado. |
| `bundle.css` | `components/bundle.css` | Classes `qb-*`. Carregar depois de `tokens.css`. |
| `quebec.js` | `scripts/quebec.js` | Tema, menu do celular, busca/filtro do catálogo e janela de busca (`data-qb-*`). Sem dependências; carregar com `defer`. |
| `icons.svg` | grupo Ícones (1.2.0) | Sprite com 42 ícones, gerado do grupo Ícones do design system (grade 24, traço 2). Uso: `<svg class="qb-i"><use href="…/icons.svg?v=1.2.0#nome"/></svg>`. |
| `theme-head.html` | `scripts/theme-head.html` | Trecho para colar no `<head>`, antes dos CSS. |
| `fonts/` | `fonts/` | Só os pesos usados: Adventor 700, Inter 400/500/600, JetBrains Mono 400/600. Licenças incluídas. |
| `logos/` | grupo Logos (aprovado em 22/11/2026) | Nome, monograma, favicons 16/24/32, ícone 180 e 512 px. |

Para atualizar: altere o design system, gere uma nova versão, copie os arquivos para cá, atualize `VERSION` e o parâmetro `?v=` dos `<link>`/`<script>` nas páginas.

## 1.2.0 (23/11/2026)

- **Correções:** tokens `--space-5`, `--space-10` e `--space-20` (faltavam e derrubavam o espaçamento da home, do PDF e do Diceware); `.qb-foot-title` no bundle e rodapé com `repeat(auto-fit, minmax(160px, 1fr))`.
- **Tokens novos:** `--accent`/`--accent-tint` (realce por ferramenta, presets `violeta` e `ciano`), `--band-border`, `--band-border-strong`, `--on-success`, `--dur-1`, `--dur-2`, `--ease`.
- **Componentes novos:** `qb-page`, `qb-page-head`, `qb-panel`, `qb-label`, `qb-control`, `qb-select`, `qb-checks`/`qb-check`, `qb-status`, `qb-output`, `qb-disclosure`, `qb-grid--2`/`--4`, `qb-drop-text`, `qb-i` e `icons.svg`.
- **quebec.js:** ano do rodapé (`[data-qb-year]`) e `window.QB` (`status`, `drop`, `copy`).
- `tool-pages.css` foi absorvido pelo bundle e removido.
- Ícone `compress` (documento com setas convergentes) acrescentado ao `icons.svg` para a ferramenta Comprimir PDF. Replique-o no grupo Ícones do design system.
- Atenção: `tokens.css` declara ser gerado de `tokens.json`. Aplique as mesmas adições no `tokens.json` do design system antes de gerar a próxima versão, ou elas serão perdidas.

Cabeçalho, rodapé e `<head>` das páginas vêm de `_partials/` via `node tools/shell.mjs`. Guia para novas ferramentas: `_partials/NOVA-FERRAMENTA.md`.

## 1.2.1 (23/11/2026)

- `tokens.json` e grupo Ícones do design system passam a conter tudo o que a 1.2.0 tinha escrito à mão aqui; a próxima versão gerada não apaga nada.
- `bundle.css`: `.qb-result > div > span` (antes `.qb-result span`, que esmaecia o rótulo de um `.qb-btn` dentro do resultado e o `qb-icon-tile`). Presets `[data-qb-accent]` e `prefers-reduced-motion` também no bundle, porque o `tokens.css` gerado não expressa seletores nem media queries.
- `icons.svg`: +9 ícones (external, gauge, wallet, api, code, info, chevron-up, chevron-down, alert). Conjunto único com o design system.

## 1.3.0 (01/01/2027)

- **Janela de busca** em todas as páginas: botão no cabeçalho, `Ctrl+K` e `/`. Acha ferramentas e tarefas, com sinônimos e um erro de digitação. Lista em `_partials/busca.json`.
- **Abertura:** a busca usa sempre a mesma aba, como os outros links do site. Quem quer outra aba usa `Ctrl`/`Cmd` + clique. O PDF pede confirmação antes de descartar páginas que ainda não foram baixadas, qualquer que seja o link usado.
- **Catálogo:** o campo da página entende os mesmos sinônimos. O que ele já achava continua sendo achado.
- Sem mudança de cor, letra ou logotipo.
- Escrito aqui: replique `quebec.js` e o bloco "v1.3" do `bundle.css` no design system antes de gerar a próxima versão.

## 1.3.1 (01/01/2027)

- Dias Úteis e Matriz de Eisenhower entram no catálogo, na busca, no rodapé e no menu do celular. `"menu": "celular"` em `site.json` deixa um item fora do menu do computador.

## 3.0.0 (01/01/2027)

- Base visual B.1, aprovada por Roberto em 01/01/2027: tokens, Schibsted Grotesk, cabeçalho, menu do celular, rodapé e componentes. Regras em `DESIGN.md`, conferidas por `tools/check-design.mjs`.
- O nome e o símbolo continuam separados, como no guia de marca de 22/11/2026. O símbolo volta ao rodapé.

## 3.1.0 (01/01/2027)

- Catálogo: lista com as tarefas que abrem direto, gerada de `_partials/busca.json` no bloco `qb:catalogo`.
- `.qb-simbolo` alinha o símbolo ao texto da abertura.

## 3.2.0 (01/01/2027)

- Janela de busca com imagem da ferramenta ao lado da lista. Imagens em `telas/`, 720 x 540, uma por ferramenta.
- Estado inicial com exemplos do que escrever e estado sem resultado com a palavra digitada e volta à lista completa.

## 3.3.0 (01/01/2027)

- `.qb-split`: entrada à esquerda e resultado à direita no conversor e nas senhas.

## 3.4.0 (01/01/2027)

- `apps.svg` e `apps/klipper.webp`: ícones de produto, na classe `.qb-app`. Aparecem no catálogo, no título de cada ferramenta e na busca.
- Cabeçalho azul nos dois temas, só com o nome branco.
- Tokens de produto (`--p-*`), de cena (`--cena-*`), de título (`--title`) e canto de 28 px (`--radius-2xl`).
- `--surface-sunken` passa de #F5F5F5 para #F4F6F9.
- Arquivos iguais aos de `site/assets/quebec/` no repositório `quebec-web`. Mudança em um entra nos dois.
