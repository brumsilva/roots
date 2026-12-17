# Regras, dados e API

## Regras de negócio

| Cartão | Selos | Prêmio | Preço médio | Retorno |
|---|---|---|---|---|
| Café | 10 | 1 café regular | €4.50 | 10,0% |
| Bowls | 7 | 1 açaí pequeno | €9.90 | 10,0% |
| Sanduíches | 6 | 1 açaí pequeno | €12.00 | 9,6% |

- Conta do retorno: preço do prêmio ÷ (preço médio × selos). O açaí pequeno vale €6.90.
- O painel sugere o menor número de selos que mantém o retorno em até 10%. O dono pode publicar outro número.
- Qualquer café rende 1 selo. Qualquer bowl de açaí ou granola rende 1 selo de bowl. Qualquer sanduíche rende 1 selo de sanduíche.
- Os selos não vencem. O que passa da meta continua no cartão seguinte.
- Um resgate por vez, por cartão. Extras do café grátis são pagos à parte.
- Uma regra nova só vale para o próximo cartão de cada pessoa. Quem já começou termina com a antiga (`member_programs.version_id`, atualizado no resgate).
- Os selos que já existem hoje viram selos de café.

### Papéis

| Ação | Dono | Gerente | Barista |
|---|---|---|---|
| Somar selos e resgatar | sim | sim | sim |
| Contar estoque e marcar tarefas | sim | sim | sim |
| Corrigir saldo, com motivo | sim | sim | não |
| Produtos, preços e ofertas | sim | sim | não |
| Enviar avisos, sem aprovação | sim | sim | não |
| Convidar e desativar pessoas | sim | sim | não |
| Regras de fidelidade e configurações | sim | não | não |

Gerente não convida nem desativa dono. O último dono não pode ser desativado.

### Avisos e ofertas

- Ofertas e novidades só vão para quem marcou "News and offers". O aviso de selo não depende disso.
- No máximo 2 por pessoa por semana, e nada entre 21h e 8h no horário de Dublin. Quem passaria do limite fica de fora, e o alcance mostrado já desconta essas pessoas.
- Selo em dobro é calculado no servidor, na hora do registro. Grave em `loyalty_events.items` quantos itens foram comprados e em `stamps_delta` quantos selos entraram.
- Duas ofertas de selo no mesmo horário não somam: vale a maior.

## Banco

`database/01_programs.sql` e `02_accounts.sql` são rascunhos que rodam sobre o schema atual. Para as fases 6 e 8, o modelo sugerido:

| Fase | Tabelas | Regra |
|---|---|---|
| 6 | `products`, `product_allergens` | Preço em centavos. Sem alérgeno confirmado, o app manda perguntar à equipe. |
| 6 | colunas em `promotions`: tipo, programa, dias, hora de início e fim, limite por pessoa, público | Datas em UTC, regra no horário de Dublin |
| 6 | `campaigns`, `push_queue`, `customer_notifications` | Mesmo modelo de trava e nova tentativa de `wallet_sync_queue` |
| 8 | `stock_items`, `stock_movements`, `product_recipes` | Estoque é a soma dos movimentos, como os selos |
| 8 | `shifts`, `tasks`, `staff_audit` | O registro não é editado nem apagado |

## API

As rotas atuais continuam iguais para o app antigo. `balance` e `rewardStamps` seguem sendo os do café. Campos novos:

```jsonc
// GET /api/customer/me, dentro de member
"programs": [
  { "key": "coffee", "name": "Coffee club", "balance": 7, "goal": 10, "rewardsReady": 0, "reward": "1 regular coffee", "color": "blush" },
  { "key": "bowl", "name": "Bowl club", "balance": 2, "goal": 7, "rewardsReady": 0, "reward": "1 small açaí", "color": "berry" },
  { "key": "sandwich", "name": "Sandwich club", "balance": 3, "goal": 6, "rewardsReady": 0, "reward": "1 small açaí", "color": "peach" }
],
"lastEventId": "…"
```

`balance` é o total, inclusive acima da meta. `rewardsReady` é a divisão inteira pela meta. Com 12 selos de café, a home mostra "FREE" e 2 selos no próximo cartão.

```jsonc
// POST /api/staff/purchase, com Idempotency-Key
{ "code": "…", "items": [{ "program": "coffee", "quantity": 1 }, { "program": "bowl", "quantity": 1 }] }
// O formato antigo { code, quantity } continua valendo e significa café.
// Tudo em uma transação. Uma linha por programa, com a chave "<chave>:<programa>".
// No máximo 20 itens no total.
{ "programs": [{ "key": "coffee", "balance": 8, "goal": 10, "awarded": 1, "rewardReady": false, "rewardUnlocked": false }] }

// POST /api/staff/redeem
{ "code": "…", "program": "coffee" }   // sem program, café

// POST /api/staff/adjust
{ "code": "…", "program": "bowl", "delta": -1, "note": "Scanner failed, receipt checked" }
```

| Situação | Código | Texto |
|---|---|---|
| Sem sessão | 401 | Please sign in again. |
| Papel não permite | 403 | Only a manager can do this. |
| Cartão não existe | 404 | No card with that code. Check it and scan again. |
| Prêmio indisponível | 409 | This card isn’t full yet. |
| Saldo ficaria negativo | 409 | A balance can’t go below zero. |
| Chave usada em outra operação | 409 | That was already used for something else. Find the card again. |
| Sem resposta | — | No answer from the server. Try again: it won’t count twice. |

## Contas

- **Apple ou Google:** valide o token no servidor. Se o e-mail já tem conta com senha, peça a senha antes de vincular. Nunca crie uma segunda conta. O e-mail oculto da Apple é um e-mail válido.
- **Senha nova:** a resposta é a mesma exista ou não o e-mail. Guarde só o hash do token. Trocar a senha derruba as outras sessões: compare a emissão do token da sessão com `sessions_valid_after`.
- **Trocar e-mail:** confirme o novo antes de trocar.
- **Apagar conta:** remove os dados pessoais, desvincula o cartão e invalida o QR e o passe. Os eventos ficam sem dono, para as contas da loja fecharem. Com login da Apple, revogue também o token.
- Todas essas rotas usam o limite de tentativas que já existe em `src/server/rate-limit.ts`.

## Wallet

O passe atual mostra só café, com arte de xícaras. Primeira entrega: o passe continua com café e ganha os outros dois saldos no verso. A arte nova depende do modelo no PassEntry, que é editado no painel deles.
