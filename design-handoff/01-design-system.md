# Design system

Base: Bramble, com o letreiro e o mascote da Roots.

## Ideia

Cada tela é um pôster. Um campo de cor cheia, uma frase grande e o mascote interagindo com ela. O conteúdo vem abaixo, sobre creme, depois de uma linha ondulada que repete as faixas do corpo do mascote.

## Cores

| Token | Valor | Uso |
|---|---|---|
| `surface` | `#fcf4e2` | Fundo de todas as telas |
| `surface-raised` | `#fffaf0` | Cartões, campos e botão secundário |
| `ink` | `#282627` | Texto, bordas, menu e sombra dura |
| `ink-muted` | `#5e5459` | Texto de apoio |
| `line` | `#e6d9c3` | Divisórias de 2 px |
| `field-border` | `#8a7d80` | Borda dos campos |
| `berry` | `#653870` | Cartão de bowls, ação principal e mascote |
| `on-berry` | `#fcf4e2` | Texto sobre berry |
| `peach` | `#f4c19d` | Cartão de sanduíches e item ativo do menu |
| `terracotta` | `#e79473` | Prêmio pronto e mascote no café |
| `blush` | `#f4c6ce` | Cartão de café e avisos |
| `mauve` | `#b47c98` | Só ilustração ou texto de 24 px ou mais |
| `lilac` | `#b99bc0` | Botão de bowl no balcão |
| `error` | `#b42318` | Erro e ação destrutiva |

| Situação | Campo | Texto | Mascote |
|---|---|---|---|
| Café | blush | ink | terracotta |
| Bowls | berry | on-berry | peach |
| Sanduíches | peach | ink | on-berry |
| Prêmio pronto | terracotta | ink | on-berry |

Não há modo escuro neste design. Fixe o app em claro.

## Tipografia

| Estilo | Fonte | Tamanho / linha | Espaço entre letras | Uso |
|---|---|---|---|---|
| `display-xl` | Titan One | 64 / 61 | -0.01 em | Títulos de tela cheia |
| `poster` | Titan One | 40 / 40 | -0.01 em | Frase do pôster da home |
| `title` | Titan One | 44 / 44 | -0.01 em | Cabeçalho das telas do celular |
| `title-dashboard` | Titan One | 60 / 58 | -0.015 em | Cabeçalho do painel |
| `section` | DM Sans 700 | 22 / 28 | 0 em | Título de seção |
| `body-strong` | DM Sans 700 | 16 / 24 | 0 em | Nome de item |
| `body` | DM Sans 400 | 16 / 24 | 0 em | Texto |
| `small` | DM Sans 400 | 14 / 20 | 0 em | Apoio |
| `nav` | DM Sans 700 | 12 / 14 | 0 em | Rótulo do menu |
| `offer` | DM Serif Display | 28 / 30 | 0 em | Nome de oferta, em maiúsculas |
| `hand` | Patrick Hand | 24 / 28 | 0 em | Um recado curto por tela, no máximo |

- Titan One só a partir de 32 px e nunca em texto corrido.
- O número gigante do pôster tem 232 pt de altura no iPhone. Ele pode encolher, mas não cortar: 10 é mais largo que 3.
- Números em tabela ou lado a lado usam algarismos tabulares.
- No iOS, registre em `UIAppFonts`: `TitanOne-Regular`, `DMSans-Regular`, `DMSans-Bold`, `DMSerifDisplay-Regular` e `PatrickHand-Regular`. `DMSans-Variable` é para a web. Na web, use `next/font/local` com os arquivos de `fonts/`, no lugar do `@import` atual do Google Fonts.

## Espaço e forma

- Escala: 4, 8, 12, 16, 24, 32, 48, 64 px. Margem lateral de 20 no celular e 40 no painel.
- Raios: 8 em campos, 16 em cartões, 28 em painéis e folhas, total em tudo que se aperta.
- Bordas e divisórias de 2 px.
- `shadow-pop` (0 4px 0 ink) só no botão principal. `shadow-sticker` só em adesivos e fotos redondas.

## Componentes

| Componente | Medidas | Estados | Referência |
|---|---|---|---|
| Botão principal | altura 52 a 56, pílula, berry, borda ink 2, `shadow-pop` | pressionado: desce 4 px e perde a sombra em 100 ms; desativado: opacidade menor, sem sombra; carregando: mantém a largura e troca o texto | `Main` |
| Botão secundário | altura 44 a 52, `surface-raised`, borda ink 2 | pressionado: escala 0,97 | `Cartao` |
| Botão de texto | altura 44, sem borda | pressionado: escala 0,97 | `SignIn` |
| Chip | altura 44, borda line; ativo em peach ou berry com ✓ | alterna com `aria-pressed` | `Cardapio` |
| Campo | altura 48, raio 8, rótulo em cima | erro: texto em `error` embaixo, ligado ao campo | `StPhone` |
| Chave | 52 × 32 | ligada: fundo peach | `Perfil` |
| Aviso | raio 16, blush | `role="alert"` para erro, `status` para o resto | `StWrong` |
| Selo adesivo | 34 px no cartão de 10; 46 nos de 6 e 7 | ganho: adesivo com leve giro; vazio: círculo tracejado; último: presente | `Main` |
| Menu do celular | pílula ink flutuante, 64 de altura, a 16 da borda | ativo: peach | `NavCliente` |
| Cabeçalho-pôster | cor, mascote em pé sobre o título de 44, onda de 28 | — | `Cardapio` |
| Cabeçalho do painel | 248 de altura, título de 60, mascote de 176 à direita | some o mascote abaixo de 900 px | `PainelClientes` |
| Folha ou diálogo | raio 28; no celular, sobe da base | foco preso, fecha com Esc e devolve o foco | `PtFix`, `StDelete` |
| Botão de produto no balcão | coluna de 1/3, ícone de 60, `shadow-pop` | toque soma 1; o menos fica embaixo, desativado em 0 | `BalcaoConfirmar` |

Os botões da Apple e do Google seguem as regras visuais de cada empresa. Use o botão do SDK ou o logotipo oficial; o canvas mostra só a posição.

## Mascote

| Pose | Onde |
|---|---|
| Corre (6 quadros) | Home de café, carregando, avisos e entregas |
| Anda | Abertura, letreiro, histórico |
| Dança | Selo novo, cartão criado, sanduíches |
| Medita | QR, bowls, lista vazia |
| Garçom | Menu, produtos, bowl registrado |

Uma pose por cabeçalho. Ele é decorativo para leitores de tela.

## Texto

- Inglês da Irlanda, frases curtas, com verbo no botão. Sem ponto de exclamação, fora "New Roots stamp!" e "Free coffee!".
- Preço: €4.50. Hora: 2pm to 5pm. Data: 14 Dec.
- Singular e plural sempre: "1 coffee to your free one", "3 coffees to your free one".
- Erro diz o que houve e o que fazer. Não culpa a pessoa.
- Nome longo quebra linha no título e corta com reticências nas tabelas. "Marina Souza" cabe em uma linha; nomes de 40 letras precisam caber em duas.

## Responsivo

- iPhone: o pôster tem 636 pt de altura no desenho de 844. Em aparelhos baixos, reduza primeiro o número e o mascote, e depois o espaço; o botão "Show my code" precisa aparecer sem rolar.
- Use a área segura do sistema. As imagens reservam 48 pt no topo.
- Painel: grade fluida. Abaixo de 900 px, o menu vai para cima e as tabelas rolam na horizontal dentro do próprio quadro.

## Acessibilidade

- Ordem de foco igual à visual. Foco visível: contorno de 3 px, a 2 px do elemento.
- A fileira de selos é uma única imagem com o texto "7 of 10 stamps".
- O título do pôster é lido inteiro: "3 coffees to your free one".
- O deslize entre cartões sempre tem os botões Coffee, Bowls e Sandwiches como alternativa.
- O selo novo anuncia "Coffee stamp added. 7 of 10." uma vez.
- Em Dynamic Type grande, o número gigante para de crescer e o texto continua crescendo.
- O QR fica em fundo branco, com brilho da tela no máximo enquanto aparece.
