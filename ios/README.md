# Roots Café: app iOS

App nativo do Roots Café Club: cartão de fidelidade do cliente e balcão da equipe. SwiftUI, iPhone, iOS 17+, Swift 6 e nenhuma dependência de terceiros. As decisões estão em `docs/ios-plan.md` e os desvios da spec em `docs/implementation-plan.md` (I1 a I12).

## Requisitos

- Xcode 26 ou mais novo (pastas sincronizadas, `SWIFT_DEFAULT_ACTOR_ISOLATION`).
- O servidor Next deste repositório rodando localmente (`npm run db:start && npm run dev`).

## Compilar e testar

```bash
cd ios/RootsLoyalty
# compila para o simulador, sem assinatura
xcodebuild -project RootsLoyalty.xcodeproj -scheme RootsLoyalty \
  -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
# testes (Swift Testing)
xcodebuild -project RootsLoyalty.xcodeproj -scheme RootsLoyalty \
  -destination 'platform=iOS Simulator,name=iPhone 17' CODE_SIGNING_ALLOWED=NO test
```

Arquivo `.swift` novo dentro de `RootsLoyalty/` ou `RootsLoyaltyTests/` entra no target sozinho: o projeto usa pastas sincronizadas e não precisa editar o `project.pbxproj`.

O CI (`.github/workflows/ios.yml`) roda os testes e uma build Release sempre que algo em `ios/` muda.

## URL da API

| Configuração | `API_BASE_URL` |
|---|---|
| Debug | `http://localhost:3000` |
| Release | `https://roots-phi-eight.vercel.app` |

A build phase "Check API_BASE_URL" falha numa build Release que não use `https://`. Para apontar para outra porta ou máquina, passe a variável no `xcodebuild`:

```bash
xcodebuild … API_BASE_URL=http://localhost:3123 build
```

## Rodar no simulador

```bash
xcodebuild -project RootsLoyalty.xcodeproj -scheme RootsLoyalty \
  -destination 'platform=iOS Simulator,name=iPhone 17' -derivedDataPath /tmp/roots-dd \
  CODE_SIGNING_ALLOWED=NO API_BASE_URL=http://localhost:3000 build
xcrun simctl install "iPhone 17" /tmp/roots-dd/Build/Products/Debug-iphonesimulator/RootsLoyalty.app
xcrun simctl launch "iPhone 17" ie.roots.loyalty
```

Para capturas de tela, uma build Debug entra sozinha com as variáveis `SIMCTL_CHILD_ROOTS_DEBUG_EMAIL` e `SIMCTL_CHILD_ROOTS_DEBUG_PASSWORD`. Acrescente `SIMCTL_CHILD_ROOTS_DEBUG_STAFF=1` para entrar como equipe, ou `SIMCTL_CHILD_ROOTS_DEBUG_TAB=card` (`home`, `menu`, `card`, `rewards`, `you`; na equipe, `scan`, `tasks`, `stock`, `panel`, `shift`) para abrir uma aba. Na equipe, `SIMCTL_CHILD_ROOTS_DEBUG_CODE=<código>` abre um cartão no balcão e `SIMCTL_CHILD_ROOTS_DEBUG_PANEL=customers` (ou `customer:<id>`, `offers`, `products`, `stock`, `team`, `activity`) abre uma seção do painel. Esse código não existe na build Release.

O simulador não tem câmera: o balcão mostra o estado "can't scan" e aceita o código digitado.

## Instalar num iPhone

O aparelho e o Mac precisam estar na mesma rede. Rode o Next em `0.0.0.0` e libere o IP do Mac em `ALLOWED_DEV_ORIGINS`.

```bash
xcodebuild -project RootsLoyalty.xcodeproj -scheme RootsLoyalty \
  -destination "platform=iOS,id=<UDID>" -allowProvisioningUpdates \
  API_BASE_URL=http://<ip do Mac>:3000 build
xcrun devicectl device install app --device <UDID> <DerivedData>/Build/Products/Debug-iphoneos/RootsLoyalty.app
xcrun devicectl device process launch --device <UDID> ie.roots.loyalty
```

Um time pessoal (sem Push Notifications) não assina o entitlement `aps-environment`. Nesse caso, acrescente `CODE_SIGN_ENTITLEMENTS=NoPush.entitlements`. O app funciona igual: o selo novo chega pela consulta a cada 3 s com o QR aberto e a cada 15 s fora dele.

## Ponto e timer da pausa

A aba **Shift** marca entrada, pausa e saída. Cada toque lê o local uma vez (When In Use) e funciona sem local nem rede; sem rede, o toque espera no aparelho e vai com a hora em que foi feito. "Start break" inicia o timer sozinho, de 15 ou 30 min, que aparece:
- na tela;
- como Live Activity, na tela bloqueada e na Dynamic Island, pelo target `RootsBreakTimer` (WidgetKit), que é embutido no app;
- como notificação local 2 min antes e no fim (time-sensitive).

No simulador:
- `xcrun simctl privacy "iPhone 17" grant location ie.roots.loyalty`
- `xcrun simctl location "iPhone 17" set 53.3413,-6.2631`

Para assinar num aparelho, o time precisa do App ID do widget (`ie.roots.loyalty.break-timer`), que o Xcode cria com `-allowProvisioningUpdates`. O entitlement de notificação time-sensitive está em `RootsLoyalty.entitlements`.

## Push e Wallet

O app já registra o token APNs (`POST /api/customer/push-token`) e trata o push de selo (`celebrate`). Para o servidor enviar pushes, a Vercel precisa de `APPLE_APNS_KEY_ID`, `APPLE_APNS_PRIVATE_KEY` (o conteúdo da chave `.p8`), `APPLE_TEAM_ID`, `APNS_ENVIRONMENT` (`sandbox` em builds de desenvolvimento, `production` no TestFlight e na App Store) e `IOS_BUNDLE_ID=ie.roots.loyalty`. Sem elas, nada é enviado e o resto funciona.

Os botões de Wallet aparecem conforme `GET /api/wallet/status`. Sem certificados, o cartão mostra "Wallet isn’t set up for this shop yet".

## Estrutura

```
RootsLoyalty/
  App/            entrada, AppDelegate (APNs), AppModel e roteamento
  Core/           APIClient, endpoints, modelos, PendingOperation, Keychain e formatação
  DesignSystem/   tokens Bramble, fontes, botões, chips, campos, selos, mascote e onda
  Features/       Onboarding, Customer (Home, Card, StampIn, Rewards, Menu, Avisos, You), Staff (balcão, tarefas, estoque), Shift (ponto e escala) e Panel (gestão)
Shared/           tipos usados pelo app e pelo widget (BreakActivityAttributes)
RootsBreakTimer/  a Live Activity do timer da pausa
  Resources/      Assets.xcassets (do design-handoff) e Fonts (OFL)
RootsLoyaltyTests/
  Fixtures/       respostas reais da API local, usadas nos testes de contrato
```

Quando a API ganhar um campo, atualize o fixture correspondente e mantenha o campo opcional no modelo (`decodeIfPresent`, AG-06).
