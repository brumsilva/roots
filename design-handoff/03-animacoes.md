# Animações

## Princípios

- A resposta ao toque começa quando o dedo encosta, não quando solta.
- Nada bloqueia: todos os botões funcionam durante qualquer animação.
- Nenhuma animação fica em repetição, com exceção de "Fetching your stamps".
- O painel não anima números nem tabelas.
- Com Reduzir Movimento, tudo aparece no estado final, com no máximo um esmaecer de 200 ms.

## Selo novo

A animação mais importante do produto. Veja `screens/_stamp-sequence.png` e `source/StampIn.dc.html`.

| Passo | Início | Duração | O que acontece | Curva |
|---|---|---|---|---|
| 1 | 0 ms | 420 | O produto cai de 420 pt acima, girando de −120° a 8°, em 1,5x | acelera, (.6, 0, .9, .5) |
| 2 | 400 | 500 | A poça abre do centro | passa um pouco, (.2, 1.5, .4, 1) |
| 3 | 460 + 22 por peça | 750 | Folhas, grãos e frutas voam da poça e ficam | desacelera, (.12, .8, .3, 1) |
| 4 | 520 | 620 | O mascote salta: largo e baixo, alto e fino, normal | (.2, 1.45, .35, 1) |
| 5 | 780 | 360 | "+1" bate, de 2,2x e −10° | (.2, 1.5, .4, 1) |
| 6 | 950 | 400 | Título sobe 18 pt | (.2, .8, .2, 1) |
| 7 | 1050 | 400 | O produto reaparece ao lado | (.2, 1.5, .4, 1) |
| 8 | 1250 | 420 | O selo carimba no cartão, de 4x e −40° | (.3, 1.6, .4, 1) |
| 9 | 900 | 2500 | O mascote dança 5 meias-voltas e para | suave |

- **Vibração no iOS:** impacto médio no passo 2, impacto forte no passo 8 e sucesso se o cartão completou. No mesmo instante da imagem.
- **Som:** só o do sistema, no passo 8, e respeitando o modo silencioso.
- Tocar no mascote repete. A repetição não chama a API.
- Mais de um produto na mesma compra: uma tela por produto, na ordem café, bowl, sanduíche. Mais de um selo do mesmo produto: "+2" e os selos carimbam com 120 ms entre eles.
- Cartão completo: campo terracotta, "FREE" no lugar do "+1" e os selos cheios.

### Quando ela abre

1. O push de selo já chega com `celebrate: true` e o app já chama `celebratePushStamp()`. Troque o confete atual por `StampCelebrationView` em tela cheia e acrescente ao payload: `program`, `added`, `balance`, `goal`, `rewardReady` e `eventId`.
2. Nem todo mundo aceita push. Com a tela do QR aberta, consulte `/api/customer/me` a cada 3 segundos e compare o saldo. Pare ao sair da tela ou depois de 3 minutos.
3. Guarde o último `eventId` comemorado, para não repetir.

No SwiftUI, dispare os passos a partir de um único valor de fase, com `keyframeAnimator` ou `PhaseAnimator`. Evite uma corrente de `asyncAfter`.

## Outras

| Elemento | Gatilho | Movimento | Tempo |
|---|---|---|---|
| Botões | toque | escala 0,97; o principal desce 4 px | 100 ms |
| Mascote | toque | amassa e volta | 80 ms e mola de 450 |
| Cartões da home | deslizar | segue o dedo 1 para 1; resiste nas pontas; ao soltar, projeta a velocidade e vai ao cartão mais próximo, no máximo um por gesto | mola, resposta 0,38 s; amortecimento 1, ou 0,84 se veio com velocidade |
| Corrida | tela abre | 6 quadros, 4 voltas, para no último | 660 ms por volta |
| Cabeçalho | tela abre | mascote entra andando, 150 pt | 700 ms |
| Conteúdo do app do cliente | tela abre | sobe 18 pt, com 50 ms entre blocos | 380 ms |
| Selos da home | tela abre | colam um por um, 35 ms entre eles | 320 ms |
| Meditação | tela abre | flutua 7 pt, 4 meias-voltas | 1,6 s |
| Tarefas do turno | marcar | o mascote anda pela barra | 500 ms |
| Abertura | tela abre | o mascote chuta o primeiro O, que volta | 800 ms, depois de 350 |
| Balcão, confirmação | registrar | poça e mascote, sem queda do produto | menos de 700 ms |

O balcão é mais curto de propósito: o barista vê isso dezenas de vezes por turno.
