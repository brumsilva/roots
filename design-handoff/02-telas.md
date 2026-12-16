# Telas

Cada linha liga uma tela do design ao arquivo do código que ela muda.

- **Imagem:** `screens/<Nome>.png`. Os celulares estão em 2x (390 × 844 pt); o painel e a web, em 1x. `-full.png` mostra a tela rolada inteira.
- **Medidas e textos exatos:** `source/<Nome>.dc.html`, com as classes em `source/roots.css`. Os estados (`St…`, `Bt…`, `Pt…`) só chamam a tela principal com uma `view`; a lógica fica no arquivo da principal.
- **`…/`** é `ios/RootsLoyalty/RootsLoyalty/`.
- **Fase:** quando construir, conforme `05-plano.md`.
- **(novo)** e **(criar):** ainda não existem no repositório. Os caminhos novos são sugestões.

## App do cliente (iOS)

| Tela | O que faz | Arquivo no repositório | Dados | Fase | Estados |
|---|---|---|---|---|---|
| `Abertura` | Primeira tela. Três jeitos de entrar. | `…/OnboardingView.swift` | Nenhum | 5 | — |
| `BoasVindas` | Cadastro em dois passos. Com Apple ou Google, pede só o celular. | `…/OnboardingView.swift` | POST /api/customer/auth/register (existe, aceitar marketingOptIn) | 5 | `StClaim`: cartão antigo no aparelho (claimMemberCode)<br>`StTaken`: e-mail ou celular já usado<br>`StPhone`: celular inválido<br>`StClaimFail`: cartão antigo recusado<br>`StGoogle`: veio da Apple ou do Google |
| `SignIn` | Entrar | `…/OnboardingView.swift` | POST /api/customer/auth/login (existe) | 5 | `StWrong`: senha errada<br>`StLocked`: muitas tentativas |
| `Forgot` | Pedir link de nova senha | `…/OnboardingView.swift` | POST /api/customer/auth/forgot (criar) | 5 | `StSent`: link enviado |
| `EmailReset` | E-mail com o link | `src/server/email/ (novo)` | email_queue, modelo password_reset | 5 | — |
| `NewPassword` | Definir a nova senha. É uma página web, para o link abrir em qualquer aparelho. | `src/app/reset/[token]/page.tsx (novo)` | POST /api/customer/auth/reset (criar) | 5 | `StExpired`: link vencido<br>`StDone`: senha salva |
| `CardReady` | Comemora o cartão criado e oferece a Wallet | `…/OnboardingView.swift` | GET /api/wallet/status (existe) | 3 | — |
| `PushAsk` | Explica os avisos antes do pedido do sistema | `…/RootsLoyaltyApp.swift` | AppModel.enablePushNotifications (existe) | 3 | — |
| `Main` | Início. Um pôster por cartão, com deslize entre os três. | `…/HomeView.swift` | GET /api/customer/me (estender com programs[]), GET /api/customer/promotions | 3 | `StLoading`: carregando<br>`StOffline`: sem internet, com o último saldo salvo<br>`StHomeReward`: prêmio pronto<br>`StBowls`: cartão de bowls<br>`StSandwiches`: cartão de sanduíches |
| `Cartao` | QR e os três cartões | `…/MemberCardView.swift` | GET /api/customer/me, rotas de Wallet (existem) | 3 | `StNoWallet`: Wallet não configurada |
| `StampIn` | Selo novo. A animação principal do produto. | `…/StampCelebrationView.swift (novo)` | push com celebrate, ou consulta de /me com o QR aberto | 3 | `StStampBowl`: bowl<br>`StStampSand`: sanduíche<br>`StReward`: cartão completo |
| `Premios` | Os três cartões, como funciona e prêmios já usados | `…/RewardsView.swift` | GET /api/customer/me, GET /api/customer/activity | 3 | — |
| `Cardapio` | Menu com filtro | `…/MenuView.swift (novo)` | GET /api/customer/menu (criar) | 6 | — |
| `Produto` | Detalhe, selo que rende e alérgenos | `…/MenuView.swift (novo)` | GET /api/customer/menu (criar) | 6 | — |
| `Avisos` | Lista de avisos | `…/NotificationsView.swift (novo)` | GET /api/customer/notifications (criar) | 6 | `StNotifEmpty`: vazio |
| `Atividade` | Histórico. Sai do menu e entra pela tela Card. | …/CustomerTabsView.swift (CustomerActivityView) | GET /api/customer/activity (estender com programa, equipe e saldo) | 3 | `StHistEmpty`: vazio<br>`StHistError`: erro |
| `Perfil` | Preferências e conta | `…/ProfileView.swift` | PATCH /api/customer/me (criar) | 5 | — |
| `EditDetails` | Editar dados e pedir nova senha | `…/ProfileView.swift` | PATCH /api/customer/me (criar) | 5 | — |
| `YourData` | Baixar e apagar os dados | `…/ProfileView.swift` | POST /api/customer/export, DELETE /api/customer/me (criar) | 5 | `StDelete`: confirmar exclusão |
| `LockPush` | Textos dos avisos na tela de bloqueio | `src/server/push-notifications.ts` | APNs (existe, trocar textos para inglês) | 3 | — |

## App do balcão (iOS, modo equipe)

| Tela | O que faz | Arquivo no repositório | Dados | Fase | Estados |
|---|---|---|---|---|---|
| `StaffSignIn` | Entrar da equipe | `…/StaffPortalView.swift` | POST /api/auth/login (existe) | 4 | `BtWrong`: acesso desativado |
| `InviteAccept` | Aceitar convite | `src/app/staff/invite/[token]/page.tsx (novo)` | POST /api/auth/invite (criar) | 5 | `BtInvite`: convite vencido |
| `BalcaoEscanear` | Ler o QR ou digitar o código | …/QRScannerView.swift e StaffPortalView.swift | GET /api/staff/member (existe, estender com programs[]) | 4 | `BtDenied`: câmera negada<br>`BtNoScan`: aparelho sem leitor<br>`BtNotFound`: cartão não achado |
| `BalcaoConfirmar` | Somar itens, resgatar e comemorar | `…/StaffPortalView.swift` | POST /api/staff/purchase e /redeem (existem, estender) | 4 | `BtReward`: prêmio pronto<br>`BtRedeemed`: resgate feito<br>`BtFailed`: sem resposta, repetir com a mesma chave |
| `BalcaoAjuste` | Corrigir saldo, só gerente e dono | `…/StaffPortalView.swift` | POST /api/staff/adjust (existe, estender com programa e papel) | 4 | `BtNoAdj`: barista sem permissão |
| `BalcaoTarefas` | Tarefas do turno | `…/StaffTasksView.swift (novo)` | GET e PATCH /api/staff/tasks (criar) | 8 | — |
| `BalcaoEstoque` | Contagem de estoque | `…/StaffStockView.swift (novo)` | POST /api/staff/stock/count (criar) | 8 | — |
| `BalcaoEntrega` | Receber entrega | `…/StaffStockView.swift (novo)` | POST /api/staff/stock/delivery (criar) | 8 | — |
| `BalcaoMais` | Quem está no turno, o que registrei e ofertas do dia | `…/StaffPortalView.swift` | GET /api/staff/dashboard e /promotions (existem) | 4 | — |

## Painel de gestão (Next.js, /staff)

| Tela | O que faz | Arquivo no repositório | Dados | Fase | Estados |
|---|---|---|---|---|---|
| `PainelEntrar` | Entrar no painel | `src/app/staff/login/page.tsx` | POST /api/auth/login (existe) | 7 | — |
| `PainelGeral` | Visão geral | src/app/staff/page.tsx e src/components/staff-dashboard.tsx | GET /api/staff/dashboard (estender com série diária) | 7 | `PtEmpty`: primeiro dia |
| `PainelClientes` | Busca e grupos | `src/app/staff/customers/page.tsx (novo)` | GET /api/staff/customers (criar) | 7 | — |
| `PainelCliente` | Detalhe e correção | `src/app/staff/customers/[id]/page.tsx (novo)` | GET /api/staff/customers/[id] (criar), POST /api/staff/adjust | 7 | `PtFix`: corrigir saldo |
| `PainelFidelidade` | Regras dos três cartões, com cálculo do retorno | `src/app/staff/loyalty/page.tsx (novo)` | GET e POST /api/staff/programs (criar), só dono publica | 7 | `PtPublish`: confirmar regra |
| `PainelPromocoes` | Semana de ofertas e conflitos | `src/app/staff/offers/page.tsx (novo)` | GET e PATCH /api/staff/promotions (existe, estender) | 6 | — |
| `PainelPromocao` | Criar oferta | `src/app/staff/offers/new/page.tsx (novo)` | POST /api/staff/promotions (existe, estender) | 6 | — |
| `PainelNotificacoes` | Escrever, prever e enviar | `src/app/staff/messages/page.tsx (novo)` | GET e POST /api/staff/campaigns (criar) | 6 | `PtSend`: confirmar envio |
| `PainelProdutos` | Produtos do menu | `src/app/staff/products/page.tsx (novo)` | GET e PATCH /api/staff/products (criar) | 6 | — |
| `PainelProduto` | Editar produto, alérgenos e receita | `src/app/staff/products/[id]/page.tsx (novo)` | PATCH /api/staff/products/[id] (criar) | 6 | — |
| `PainelEquipe` | Pessoas, papéis e turnos | `src/app/staff/team/page.tsx (novo)` | GET /api/staff/team, POST /invites, PATCH /[id] (criar) | 7 | `PtInvite`: convidar<br>`PtOff`: desativar acesso |
| `PainelAjustes` | Loja, conexões e limites | `src/app/staff/settings/page.tsx (novo)` | GET e PATCH /api/staff/settings (criar), só dono | 7 | — |
| `PainelAtividades` | Tarefas e registro | `src/app/staff/activity/page.tsx (novo)` | GET /api/staff/log, /tasks (criar) | 8 | `PtTask`: nova tarefa |
| `PainelEstoque` | Estoque e pedido sugerido | `src/app/staff/stock/page.tsx (novo)` | GET /api/staff/stock (criar) | 8 | — |

## Web do cliente (Next.js)

| Tela | O que faz | Arquivo no repositório | Dados | Fase | Estados |
|---|---|---|---|---|---|
| `WebHome` | Página inicial | `src/app/page.tsx` | Nenhum | 9 | — |
| `WebJoin` | Criar conta ou entrar | `src/app/join/page.tsx` | POST /api/customer/auth/register e /login (existem) | 9 | — |
| `WebCard` | Cartão no navegador, para Android | src/app/card/[code]/page.tsx e src/components/member-wallet-card.tsx | GET /api/members/[code] (existe, estender com programs[]) | 9 | — |

## Componentes e documentos

| Tela | O que faz | Arquivo no repositório | Dados | Fase | Estados |
|---|---|---|---|---|---|
| `IconeApp` | Ícone do app em todos os formatos | Assets.xcassets/AppIcon.appiconset e src/app | Nenhum | 1 | — |
| `NavCliente` | Menu do cliente | `…/CustomerTabsView.swift` | Nenhum | 1 | — |
| `NavBalcao` | Menu do balcão | `…/StaffPortalView.swift` | Nenhum | 4 | — |
| `MenuPainel` | Menu do painel | `src/app/staff/layout.tsx (novo)` | Nenhum | 7 | — |
| `Arquitetura` | Desenho do sistema | — | — | — | — |
| `Dados` | Modelo de dados por tela | — | — | — | — |
| `Cobertura` | Fluxos e telas | — | — | — | — |
