# App iOS: decisões e plano

Este documento registra as decisões técnicas do app nativo (spec §7 e handoff, fases 3, 4, 5, 6 e 8 do lado iOS). Os desvios em relação à spec também estão em `docs/implementation-plan.md` (I1 a I15).

## Decisões

| # | Decisão | Por quê |
|---|---|---|
| 1 | **Mesmo repositório**, em `ios/RootsLoyalty`. Não há repositório novo. | A spec e o handoff já apontam para `ios/`. A API e o app mudam juntos no mesmo PR, o que protege a compatibilidade (AG-06). Os assets da marca e os textos ficam num lugar só. O CI compila o iOS só quando `ios/**` muda. |
| 2 | **Reescrever**, sem portar o app de `brumsilva/roots-cafe-club`. | O app antigo tem 2,7 mil linhas no visual antigo, e o portal da equipe está em português e só conta café. O handoff troca quase todas as telas. |
| 3 | **Manter a identidade do app instalado**: bundle `ie.roots.loyalty`, nome "Roots Café", team `JK47XU8QX8` e o item do Keychain `ie.roots.cafe-loyalty` / `member-code`. | A loja trata o novo app como atualização do antigo, e o cartão anônimo guardado no aparelho continua sendo enviado como `claimMemberCode`. |
| 4 | **SwiftUI nativo, só iPhone, iOS 17+.** Android usa a web (PWA). | É o que a spec pede (§7.1). O handoff diz que o ícone Android "só serve se um dia houver app nativo". |
| 5 | **Swift 6 com concorrência estrita**, `MainActor` como isolamento padrão, `@Observable` e `async/await`. | São as práticas atuais e evitam condições de corrida sem trabalho extra. |
| 6 | **Nenhuma dependência de terceiros.** QR com CoreImage, leitura com VisionKit (`DataScannerViewController`), Wallet com PassKit e push com UserNotifications. | Menos risco de cadeia de suprimentos e nada para atualizar. |
| 7 | **Projeto Xcode com pastas sincronizadas** (`objectVersion 77`). | Um arquivo `.swift` novo entra no target sem editar o `project.pbxproj`. Isso substitui a regra AG-08 e evita conflitos de merge. |
| 8 | **Sessão por cookie**, a mesma da web (`HTTPCookieStorage`). | A API não muda. Testado: o `URLSession` envia os cookies `SameSite=Strict` (`reading-room-staff`, `roots-customer`). |
| 9 | **`API_BASE_URL` por configuração.** Debug aponta para `http://localhost:3000` e Release para `https://roots-phi-eight.vercel.app`. Uma build phase falha se a Release não for `https://`. | Spec §7.1. |
| 10 | **Fontes em `UIAppFonts`** (Titan One, DM Sans, DM Serif Display e Patrick Hand). | O handoff (01-design-system) vence a spec em visual. |
| 11 | **Barra de abas chapada** (pílula ink, item ativo peach), sem vidro. | Handoff: "Nada de cor solta, gradiente, brilho ou vidro". A spec pedia `glassEffect`. |
| 12 | **Entrar com Apple e Google: escondido**, como na web (H7). | Precisa das chaves das contas de desenvolvedor. A regra 4.8 da App Store obriga a ter Apple se houver Google, então os dois entram juntos. |
| 13 | **Selo novo com dois gatilhos**: push com `celebrate` e, com o QR aberto, consulta a `/api/customer/me` a cada 3 s por até 3 min. Fora disso, a consulta é a cada 15 s. O último `eventId` comemorado fica guardado. | Handoff 03-animacoes. |
| 14 | **Testes com Swift Testing** (`RootsLoyaltyTests`): decodificação de respostas reais da API, `PendingOperation`, plurais, a fila de comemoração e a ordem dos cartões. | Cobrem as regras do app sem depender do servidor. |

## Estrutura

```
ios/RootsLoyalty/
  RootsLoyalty.xcodeproj
  RootsLoyalty/
    App/            entrada, AppDelegate (APNs), AppModel e roteamento
    Core/           APIClient, modelos, PendingOperation, Keychain, armazenamento e formatação
    DesignSystem/   tokens, fontes, botões, chip, campo, chave, selos, onda, cabeçalho-pôster, mascote e barra de abas
    Features/       Onboarding, Home, Card, StampIn, Rewards, Activity, Menu, Notifications, Profile, Staff
    Resources/      Assets.xcassets (do handoff) e Fonts
  RootsLoyaltyTests/
```

## Telas

| Área | Telas do handoff |
|---|---|
| Entrada | Abertura, BoasVindas (StClaim, StTaken, StPhone, StClaimFail), SignIn (StWrong, StLocked), Forgot (StSent), CardReady e PushAsk |
| Cliente | Main (StLoading, StOffline, StHomeReward, StBowls, StSandwiches), Cartao (StNoWallet), StampIn (StStampBowl, StStampSand, StReward), Premios, Atividade (StHistEmpty, StHistError), Cardapio, Produto, Avisos (StNotifEmpty), Perfil, EditDetails e YourData (StDelete) |
| Painel (owner e manager) | Aba Panel: PainelGeral, PainelClientes, PainelCliente (PtFix), PainelPromocoes, PainelProdutos, PainelEstoque, PainelEquipe e PainelAtividades em versão de celular. PainelFidelidade, PainelNotificacoes e PainelAjustes abrem a web (I13) |
| Equipe | StaffSignIn (BtWrong), BalcaoEscanear (BtDenied, BtNoScan, BtNotFound), BalcaoConfirmar (BtReward, BtRedeemed, BtFailed), BalcaoAjuste (BtNoAdj), BalcaoTarefas, BalcaoEstoque, BalcaoEntrega e BalcaoMais |

O NewPassword e o InviteAccept são páginas web, que já existem, para o link abrir em qualquer aparelho.

## Verificação

```bash
xcodebuild -project ios/RootsLoyalty/RootsLoyalty.xcodeproj -scheme RootsLoyalty \
  -destination 'platform=iOS Simulator,name=iPhone 17' CODE_SIGNING_ALLOWED=NO test
```

## Antes de publicar (depende do dono da conta Apple)

- Conta Apple Developer paga, com Push Notifications e um App ID com Wallet.
- Chave APNs `.p8` e as variáveis `APPLE_APNS_KEY_ID`, `APPLE_APNS_PRIVATE_KEY`, `APPLE_TEAM_ID`, `APNS_ENVIRONMENT` e `IOS_BUNDLE_ID` na Vercel.
- TestFlight, depois a ficha da App Store: privacidade, capturas e política publicada.
- As chaves do login com Apple e Google, se for para liberar os dois botões.
