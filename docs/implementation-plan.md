# Plano: Roots Café Club (backend + web) a partir do scaffold Next.js

## Contexto

O repositório `brumsilva/roots` só tem o scaffold criado nesta sessão: Next 16.5.2, React 19.3, TS, Tailwind v4, ESLint 10, `src/`, alias `@/*`, `cacheComponents: true` e `partialPrefetching: true`. O branch de referência da spec (`claude/design-bramble`) não existe no remoto, então o sistema será construído do zero seguindo a especificação anexada (`.context/attachments/.../pasted_text_2026-12-16_20-29-32.txt`).

**Escopo decidido com o usuário:**
- Backend e web: fases 1–7 e 9 da spec. O iOS fica para um plano separado, mas a API mantém a compatibilidade (AG-06).
- O contrato externo segue a spec à risca: schema, rotas, payloads, mensagens de erro, cookies e invariantes. As partes internas usam as práticas atuais do Next 16.5.
- Wallet e push são implementados por completo, mas ficam inertes sem variáveis de ambiente.
- O estilo usa Tailwind v4 com os tokens Bramble no `@theme`, mais uma camada `.brm-*`.

Este arquivo de plano vai para `docs/spec.md` (cópia da spec) e para `docs/implementation-plan.md` no primeiro commit, para que outros agentes possam citar os IDs `INV-`, `API-`, `SEC-` e `UI-`.

---

## Desvios intencionais da spec (todos nas partes internas, nenhum no contrato)

| # | Spec | Plano | Motivo |
|---|---|---|---|
| D1 | `export const runtime = "nodejs"` em todo handler | Sem a exportação. Node já é o runtime padrão. | Com Cache Components, `runtime` não é suportado (`docs/.../route-segment-config/runtime.md`). |
| D2 | Não usa `server-only` | `import "server-only"` em todo `src/server/*`. Os testes rodam com `tsx --conditions=react-server`. | Garante o WEB-02 em tempo de build, não só por convenção. |
| D3 | `globals.css` com `:root` e `.brm-*` | Tokens no `@theme` do Tailwind com `--color-*: initial`, de modo que só as cores Bramble existam (garante o AG-07), mais `@layer components` com `.brm-*`. | Escolha do usuário. |
| D4 | — | Leituras de sessão em páginas ficam dentro de `<Suspense>`. Os `GET` dinâmicos chamam `await connection()` antes do `try`. | Regras do Cache Components. Um `try/catch` engoliria o bail-out de prerender. |
| D5 | CI em push para `master` | CI em push para `main` | O branch padrão do repositório é `main`. |
| D6 | `googleapis` | `jose` (JWT RS256 de save-to-wallet) mais `google-auth-library` e `fetch` REST | Evita uma dependência de dezenas de MB. O comportamento é o mesmo. |
| D7 | Rate limit sem detalhe de implementação | Um único `INSERT … ON CONFLICT DO UPDATE … RETURNING` atômico | Não tem condição de corrida e faz uma ida ao banco. |
| D8 | `src/server/loyalty.ts` monolítico | `loyalty.ts` vira uma fachada que reexporta módulos em `src/server/loyalty/*` | Coesão e arquivos menores. O caminho citado na spec continua válido. |
| D9 | Nomes das duas primeiras migrações não informados | `20261201000000_initial_schema.sql`, `20261208000000_accounts_and_wallet.sql` e `20261216000000_programs_roles_and_choices.sql` (este com o nome da spec) | **Se já existir um banco na nuvem criado pelo repositório antigo, copiar as migrações originais literalmente.** |

---

## Desvios do design handoff e da execução (fases 6 a 9)

O handoff vence em visual e texto; a spec vence em contrato de API, dados e regras. Onde os dois não cabiam juntos, ou onde construir tudo dependeria de terceiros, o desvio fica registrado aqui.

| # | Handoff ou plano | Como ficou | Motivo |
|---|---|---|---|
| H1 | Rotas sugeridas em `02-telas.md` (`/staff/messages`, `/staff/team`…) | Grupos `(counter)` e `(panel)` em `src/app/staff`, com os mesmos caminhos públicos | Layouts diferentes para balcão e painel sem mudar URLs. |
| H2 | Porta 55322 do Postgres local | 55422 | A 55322 já é usada por outro projeto nesta máquina. |
| H3 | Textos da spec §6.4 | Textos do handoff, em en-IE | Decisão do usuário: o handoff vence em copy. |
| H4 | `PushAsk` no web | Não existe no web | Só o app iOS recebe push; no web não há o que pedir. |
| H5 | E-mail editável em "Your details" | Só leitura | Trocar e-mail exige confirmação por link e o provedor de e-mail ainda não foi escolhido. |
| H6 | Exportar dados por e-mail | "Download a copy" baixa o JSON na hora (INV-12) | Sem provedor de e-mail; o arquivo é o mesmo. |
| H7 | Entrar com Apple e Google | Código pronto e escondido | Precisa das chaves das contas de desenvolvedor. |
| H8 | "Forgot password" para a equipe | "Ask a manager" | Equipe não tem reset por e-mail; o manager reenvia o convite. |
| H9 | Receitas descontam estoque a cada venda | Receitas só marcam o produto como esgotado quando um item contado chega a 0 | Descontar por venda exigiria registrar o produto em cada compra, e a API de compra só tem programas (AG-06). |
| H10 | Fotos enviadas pelo painel | Seletor das fotos em `public/photos` | Sem storage de arquivos; nada de upload. |
| H11 | Ofertas com datas de início e fim e públicos | Dias da semana, horário e limite diário; público "Everyone" | O handoff só desenha o formulário semanal. |
| H12 | Coluna "Doing" em Activity | Só "To do" e "Done today" | Tarefas não têm estado intermediário no modelo. |
| H13 | Cor do cartão fixa por programa | `loyalty_programs.color` escolhe a paleta do cartão do cliente | O dono muda a cor no painel Loyalty. |
| H14 | "Add a location" em Settings | Uma loja só; a lista aparece sem o botão | Multi-loja está na §12 da spec, fora do escopo. |
| H15 | Mensagens de "One stamp to go" e "Reward ready" separadas | Os interruptores ligam e desligam o push de selo que já leva essa notícia | Evita dois pushes para a mesma compra. |
| H16 | "Happy birthday" | Interruptor desligado e bloqueado | O cadastro não pede data de nascimento. |
| H17 | "He’s signed out…" em PtOff | "They’re signed out…" | Não se presume o gênero de ninguém. |
| H18 | Envio agendado na hora exata | `POST /api/jobs/run` (Bearer `JOBS_SECRET`) para um cron, e o painel roda o que estiver vencido ao abrir | Sem cron no plano grátis do Render. |
| H19 | Escala sem forma de criar turnos | "Add a shift" em Team (`POST /api/staff/shifts`, managers); editar ou apagar um turno ainda não existe | O handoff só desenha a leitura da escala. |

## Desvios do app iOS (spec §7)

As decisões completas estão em `docs/ios-plan.md`. O contrato da API não mudou: o app lê os campos novos com `decodeIfPresent` e funciona com a API antiga (AG-06).

| # | Spec §7 ou handoff | Como ficou | Motivo |
|---|---|---|---|
| I1 | Repositório separado (`brumsilva/roots-cafe-club`) | `ios/RootsLoyalty` neste repositório | API e app mudam no mesmo PR; assets e textos num lugar só. |
| I2 | Evoluir o app existente (portal em português, só café, `quantity`) | Reescrito do zero com a mesma identidade (bundle `ie.roots.loyalty`, Keychain `ie.roots.cafe-loyalty`/`member-code`) | O app antigo seguia o visual anterior; quase nada se aproveitava. Quem tinha o app recebe a atualização e o cartão anônimo é reivindicado. |
| I3 | `objectVersion 56` e uma entrada no pbxproj por arquivo (AG-08) | Pastas sincronizadas (`objectVersion 77`) | Arquivo novo entra no target sem editar o pbxproj e sem conflito de merge. AG-08 fica obsoleta. |
| I4 | Swift 5 | Swift 6, concorrência estrita, isolamento padrão `MainActor` | Erros de concorrência viram erros de compilação. Os tipos de `Core/` são `nonisolated`. |
| I5 | Fontes como `NSDataAsset` registradas em tempo de execução, sem `UIAppFonts` | `UIAppFonts` com os `.ttf` (Titan One, DM Sans, DM Serif Display, Patrick Hand) | O handoff (`01-design-system.md`) pede `UIAppFonts`; o handoff vence em visual. |
| I6 | `GlassTabBar` | Barra plana: pílula ink com a aba ativa em peach | Regra do handoff: sem glass, brilho ou gradiente. |
| I7 | Ícones desenhados | SF Symbols nas abas e nos botões redondos | O handoff não entrega ícones em SVG para o app; os símbolos seguem Dynamic Type e VoiceOver. |
| I8 | "What did she get?" no balcão | "What did they get?" | Não se presume o gênero de ninguém (como H17). |
| I9 | Nome de quem está no turno em "More" | Só o papel | O login da equipe devolve só o papel; não há rota para o nome (AG-06: nada foi renomeado). |
| I10 | Entrar com Apple e Google | Escondido, como no web (H7) | Precisa das chaves das contas de desenvolvedor. |
| I11 | Release com `API_BASE_URL` vazio | Release aponta para `https://roots-phi-eight.vercel.app`; a build phase continua falhando se não for `https://` | Um archive sai pronto para o TestFlight. Trocar o domínio é uma linha no projeto. |
| I12 | StampIn só pelo polling de 15 s | Push com `celebrate`, mais polling de 3 s por até 3 min enquanto o QR está aberto, além dos 15 s | O cliente está olhando o QR no balcão: a festa precisa chegar em segundos mesmo sem push. |
| I13 | Painel só na web (`/staff`, telas de 1440 px) | Aba **Panel** no app para owner e manager: Overview, Customers (com detalhe e "Fix a balance"), Offers e Products (interruptores), Stock, Team e Activity. Loyalty, Notifications e Settings abrem o painel web no Safari | No celular cabem a consulta e os interruptores; regras, campanhas e ajustes são formulários longos. Rota nova só de leitura `GET /api/staff/overview` (MANAGERS), com os números do PainelGeral. |
| I14 | `/staff/login` sempre com a tela de celular | Em telas de 900 px ou mais, o layout do `PainelEntrar` (duas colunas); abaixo disso, o `StaffSignIn`. Um formulário só, o CSS troca o layout | No navegador de um computador, o login é do painel, não do balcão. "Forgot password?" mostra "Ask a manager…" (H8). |
| I15 | `POST /api/auth/login` devolve `{ok}` | Devolve também `role` e `name` | Campos opcionais (AG-06); o app mostra o nome no painel. |
| I16 | Aba "More" no balcão | Aba **Shift**: o ponto em cima e o conteúdo de More embaixo | O ponto é o que a equipe abre todo dia; More cabia junto. |
| I17 | Sem extensões no app | Target `RootsBreakTimer` (WidgetKit) só para a Live Activity do timer da pausa | O timer precisa aparecer com o celular bloqueado; uma notificação sozinha não mostra a contagem. |
| I18 | Integração com o Toast | Só leitura (Standard API Access): vínculo de pessoas e horas do POS para comparar | A Labor API do Toast não aceita marcações de fora (docs/clock-in-requirements.md §7). |
| I19 | `Permissions-Policy: geolocation=()` | `geolocation=(self)` | O owner usa "Use where I am now" para marcar a loja em Settings. |
| I20 | SignIn, StaffSignIn e BoasVindas sem botão de voltar | Um botão redondo de voltar no canto do pôster | No app essas telas são empurradas a partir da Abertura; sem ele, só o gesto de borda voltaria. |
| I21 | Campos de senha sem ação | Botão de olho para mostrar e ocultar a senha, no app e no web | Pedido do dono: conferir o que foi digitado antes de enviar. |

---

## Arquitetura e estrutura

```
supabase/config.jsonc            # só o db, Postgres 17, porta 55322
supabase/migrations/*.sql        # DB-01..04
src/server/                      # tudo com "server-only"; acesso a dados só aqui (WEB-02)
  env.ts                         # schema Zod das variáveis (§8), leitura preguiçosa; SESSION_SECRET ≥32 em produção
  db.ts                          # Pool singleton em globalThis, max=min(10,PG_POOL_MAX), SSL+CA, pool.on('error') (WEB-04)
                                 # query<T>(), withTransaction(fn) com BEGIN/COMMIT/ROLLBACK
  db-types.ts                    # tipos das linhas
  passwords.ts                   # scrypt + timingSafeEqual (SEC-01)
  session-token.ts               # sign/verify com jose, funções puras (SEC-02)
  session.ts                     # cookies(), startSession, requireStaff/Customer, requireStaffPage/ManagerPage/CustomerPage
  rate-limit.ts                  # SEC-03
  http.ts                        # handle(), parseBody(), idempotencyKey(), json(); mapeia erros (SEC-07, SEC-10)
  api-errors.ts                  # DomainError + tabela 4.3
  loyalty.ts → loyalty/{programs,card-math,balances,record-events,purchase,redeem,adjust,
                        accounts,history,promotions,dashboard,customers,export,staff}.ts
  stamp-effects.ts               # fila da Wallet + agendamento com after() (INV-09)
  wallet/{index,apple-pass,apple-web-service,google,passentry}.ts
  apns.ts, push-notifications.ts
src/lib/                         # isomórfico, sem "server-only"
  schemas.ts                     # schemas Zod compartilhados pela API e pelos formulários
  phone.ts                       # phoneSchema E.164 (§4.1)
  types.ts                       # ProgramBalance, ProgramChange, Member, CustomerProfile (§4.5)
  format.ts                      # Intl en-IE, EUR, Europe/Dublin
src/components/                  # brand/, ui/, customer/, staff/, pending-operation.ts
src/content/{menu,copy}.ts       # UI-03, textos fixos da §6.4
src/app/                         # rotas (§5.2) e src/app/api/**/route.ts (§4)
tests/                           # node:test via tsx
e2e/                             # Playwright
scripts/                         # generate-app-icons.ts, generate-pass-assets.ts, smoke.sh
```

**Padrões transversais:**
- Todo route handler é `export const POST = handle(async (req, ctx) => …)`.
  - `handle` converte `DomainError` para o status e a mensagem da tabela 4.3, `HttpError` para 401/403/429 e qualquer outro erro para log mais 500 genérico.
  - `parseBody` usa `safeParse` e devolve 400 `{error, field}`.
  - `params` é sempre lido com `await`.
- As rotas de staff chamam `requireStaff(roles)` com os papéis explícitos (AG-03). As de cliente conferem a titularidade (SEC-05).
- Componentes cliente usam `fetch(..., {cache: "no-store"})` através de `src/components/api-client.ts`, que é tipado e traduz falhas de rede para "No answer from the server. Check your connection and try again."
- Server Components podem chamar `src/server/*` direto na renderização inicial, sempre dentro de `<Suspense>` quando leem cookies.
- `typedRoutes: true`. O tsconfig ganha `noUncheckedIndexedAccess`, `noImplicitOverride` e target `ES2022`.

---

## Fase 0: preparar a base

- `package.json`: `engines.node >=20.9`, `.nvmrc` (24) e os scripts `dev`, `build`, `start`, `lint`, `typecheck` (`tsc --noEmit`), `format`, `test` (`tsx --conditions=react-server --test tests/*.test.ts`), `test:e2e`, `db:start`/`db:stop`/`db:reset`/`db:push` (`npx supabase@3 …`), `assets:icons` e `assets:passes`.
- Dependências:
  - Produção: `pg`, `zod@4`, `jose`, `server-only`, `qrcode`, `passkit-generator`, `google-auth-library` e `barcode-detector` (polyfill de leitura de QR no balcão).
  - Desenvolvimento: `tsx`, `@types/pg`, `@types/qrcode`, `prettier`, `prettier-plugin-tailwindcss`, `@playwright/test`, `@axe-core/playwright` e `sharp`.
- `next.config.ts`:
  - mantém `cacheComponents` e `partialPrefetching`;
  - `typedRoutes`, `poweredByHeader: false`;
  - `experimental: { useOffline: true, agentUpgrade: "security" }`;
  - `allowedDevOrigins` vindo de `ALLOWED_DEV_ORIGINS` e `serverExternalPackages: ["passkit-generator"]` (WEB-03);
  - `headers()` com cabeçalhos de segurança: HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` com `camera=(self)` e uma CSP básica.
- `.env.example` com todas as variáveis da §8, sem valores. `.gitignore` já ignora `.env*`; garantir que `!.env.example` esteja liberado.
- `AGENTS.md`: acrescentar as regras AG-01 a AG-09 fora dos blocos gerenciados pelo Next. `docs/spec.md` recebe a spec.

## Fase 1: fundação (spec §10.1)

- `supabase/config.jsonc` só com o banco: `major_version 17`, porta 55322.
- Três migrações que, juntas, produzem exatamente o schema da §2.2:
  - CHECKs, índices e o `UNIQUE` parcial `members_account_id_unique`;
  - trigger de `updated_at` em `members`;
  - em **toda tabela**, `ENABLE ROW LEVEL SECURITY` e `REVOKE ALL … FROM anon, authenticated`, sem policies (DB-02);
  - seed dos três programas (§1.2) na migração `20261216000000`.
- `src/server/env.ts`, `src/server/db.ts` e `src/app/api/health/route.ts` (API-H1): `await connection()`, depois `SELECT 1 FROM members LIMIT 1`, devolvendo `{status:"ok"}` ou 503.
- **Pronto quando** `npm run db:start` aplicar as migrações e `curl localhost:3000/api/health` devolver `ok`.

## Fase 2: domínio (spec §10.2, INV-01 a INV-12)

- `card-math.ts` é uma função pura: `cardState(balance, stampsRequired) → {ready, progress}` com `safe = max(0, balance)` (INV-03).
- `balances.ts` implementa a consulta canônica da §2.3, faz o join com os programas ativos ordenados por `position, id`, preenche zeros e filtra `closed_at IS NULL`.
- `record-events.ts` é o núcleo transacional:
  1. `SELECT … FROM members WHERE member_code=$1 AND closed_at IS NULL FOR UPDATE` (INV-08); `MEMBER_NOT_FOUND` se não houver linha.
  2. Gera a chave `{key}:{program_id}`, ou `randomUUID()` sem chave (INV-07).
  3. Faz `INSERT … ON CONFLICT (idempotency_key) DO NOTHING RETURNING`. Num conflito, lê a linha existente: se membro, tipo, delta e programa forem iguais, é um replay e devolve o saldo atual; senão, `IDEMPOTENCY_CONFLICT`.
  4. Enfileira a Wallet na mesma transação (INV-09).
- `purchase.ts`:
  - aceita `items` ou o legado `quantity → {coffee}`;
  - total de 1 a 20, senão `NOTHING_TO_ADD`; programa inexistente dá `UNKNOWN_PROGRAM`;
  - um evento por programa com a nota `{q} × {program} from the counter`;
  - devolve `ProgramChange[]`, `filled` e os campos legados do café (`balance`, `rewardStamps`, `awarded`, `rewardReady`, `rewardUnlocked`).
- `redeem.ts` (INV-04 e INV-05) e `adjust.ts` (delta de -20 a 20 e ≠0, nota de 3 a 200, `NEGATIVE_BALANCE`).
- `accounts.ts`:
  - cadastro com `member_code = randomBytes(24).toString("base64url")` (SEC-06) e `claimMemberCode`, que só reivindica um cartão sem conta e não fechado, senão `CARD_CLAIM_FAILED`;
  - perfil, troca de senha e exclusão (INV-11, numa transação);
  - `PATCH` do perfil enfileira a Wallet se `location_opt_in` mudar.
- `history.ts`: atividade do cliente (50 eventos, com só o primeiro nome de quem atendeu, INV-13) e visão do staff (`last_initial`, sem e-mail).
- `export.ts` (INV-12), `promotions.ts`, `dashboard.ts` e `customers.ts`:
  - o dashboard traz o resumo, o recente, `stampsPerDay` com `generate_series` no fuso `CAFE_TIME_ZONE` e a estimativa de `REWARD_UNIT_COST_EUR`;
  - `customers.ts` implementa os filtros `all`, `regulars`, `new`, `close` e `away` num CTE, mais `q`, com limite de 200.
- `staff.ts`: `getActiveStaff(id)` (INV-14) e `ensureFirstOwner()` (SEC-09).
- Testes:
  - `tests/support.ts` cria `roots_test_<hex>` via `TEST_DATABASE_URL`, aplica as migrações em ordem, apaga o banco no `after()` e remove as variáveis `APPLE_*`, `GOOGLE_*` e `PASSENTRY_*`.
  - `tests/server.test.ts` tem um bloco `describe` por invariante, incluindo concorrência real: 10 compras em `Promise.all` resultam em saldo 10, e 2 resgates simultâneos resultam em 1 sucesso e 1 `REWARD_NOT_AVAILABLE`.
  - `tests/card-math.test.ts` cobre a função pura.
- **Pronto quando** `npm test` passar com as INV-01 a INV-12.

## Fase 3: sessão e segurança (spec §10.3)

- `session-token.ts`: HS256 com `sub`, `email`, `role ∈ {staff, customer}` e `exp`. A verificação rejeita token sem papel ou com papel errado.
- `session.ts`:
  - cookies `reading-room-staff` (12 h) e `roots-customer` (30 dias), `httpOnly`, `sameSite=strict`, `path=/` e `secure` em produção;
  - iniciar uma sessão apaga o cookie do outro papel;
  - `requireStaff(roles?)` lê o staff no banco a cada chamada e responde 401 "Signed out. Sign in again." ou 403 "Only a manager can do this.";
  - `requireStaffPage`, `requireManagerPage` (barista vai para `/staff/counter`) e `requireCustomerPage(returnTo)`.
- `rate-limit.ts`:
  - `consume(key, max, windowMs)` faz um upsert atômico com a chave em sha256, contando **antes** de verificar a senha;
  - `reset(keys)` no sucesso; `clientIp()` pega o primeiro valor de `x-forwarded-for`;
  - 429 com `Retry-After` e "Too many tries. Wait N minutes and try again.";
  - helpers `loginLimits(role, email, ip)` e `registerLimit(ip)` com a tabela da SEC-03.
- `src/lib/phone.ts` faz a normalização E.164 da §4.1.
- Testes: `session-token.test.ts` (papéis separados, expirado, forjado, sem papel), `phone.test.ts` e o rate limit em `server.test.ts` (limites, janela e reset).

## Fase 4: API HTTP (spec §4 e §10.4)

Implementar as rotas exatamente como nas tabelas 4.1, 4.2 e 4.4, usando os schemas de `src/lib/schemas.ts`:

- **Cliente:** `api/customer/auth/{register,login,logout}`, `api/customer/{me,password,data,activity,promotions,push-token}`, `api/members/[code]` e `api/members/[code]/qr` (PNG de 460 px, `#282627` sobre branco, ECC M, via `qrcode.toBuffer`).
- **Staff:** `api/auth/{login,logout}` (o login chama `ensureFirstOwner`), `api/staff/{member,purchase,redeem,adjust,dashboard,customers,customers/[id],promotions,promotions/[id]}`.
- O header `Idempotency-Key` é validado com `^[\w.:-]+$` e até 100 caracteres, senão 400 "Invalid operation key."
- `purchase`, `redeem` e `adjust` chamam `scheduleStampEffects()` com `after()`. O `dashboard` também chama `after(processWalletQueue)`.
- `GET /api/customer/data` responde com `Content-Disposition: attachment; filename="roots-my-data-YYYY-MM-DD.json"` e `Cache-Control: no-store`.
- `scripts/smoke.sh` (curl): cadastrar; entrar como staff; comprar `{items:{coffee:6,bowl:3}}` duas vezes com a mesma chave e conferir que o saldo conta uma vez; `GET /api/customer/me` com 3 programas.
- **Pronto quando** o smoke script passar e `npm test` continuar verde.

## Fase 5: efeitos externos (spec §4.4 e §10.5)

- `stamp-effects.ts`:
  - `enqueueWalletSync(client, memberId)` faz o upsert que soma 1 em `version`;
  - `processWalletQueue()` pega até 5 jobs com `SKIP LOCKED`, aplica `locked_until` de 2 min e faz `attempts++`;
  - só apaga o job se a `version` não mudou; senão, repete com o saldo novo;
  - backoff de `min(3600, 30·2^(n-1))` segundos e descarte depois de 10 tentativas.
- `wallet/index.ts`: `walletAvailability()` devolve `{apple, appleHosted, google}` conforme as variáveis, e `syncWalletPasses(member)` delega para provedores que implementam uma interface `WalletProvider`. Sem variáveis, nada é chamado.
- `wallet/apple-pass.ts` (passkit-generator):
  - modelo em `src/wallet/apple-pass/` com `pass.json` já em inglês, o que resolve a pendência da §12;
  - cores, campos e QR conforme a spec; localizações só com `location_opt_in` e as coordenadas da loja.
- `wallet/apple-web-service.ts` (API-W4 a W7): `Authorization: ApplePass {member_code}` comparado com `timingSafeEqual`.
- `wallet/google.ts`: classe `{issuer}.reading_room_loyalty`, objeto e save URL com JWT RS256 de 1 h.
- `wallet/passentry.ts`: só o campo de selos de café.
- `apns.ts` usa `node:http2` e um token ES256 do `jose`, guardado em cache por cerca de 50 min. Atende o push de passe (`background`) e o push do app.
- `push-notifications.ts`: textos da §4.4, `category: ROOTS_STAMP_ADDED` e remoção dos tokens que voltam com 410.
- Rotas API-W1 a W3 e `api/apple/v1/**`.
- Testes: a fila com um provedor falso cobre backoff, a corrida de `version`, o descarte depois de 10 tentativas e o fato de não chamar nada sem variáveis. Também os textos do push e o `pass.json` gerado com valores "{ready} ready" ou "{progress} of {goal}".

## Fase 6: design system Bramble (spec §6 e §10.6)

- `src/app/globals.css`:
  - `@import "tailwindcss"`;
  - `@theme` com `--color-*: initial` e depois os tokens da §6.1 (`surface`, `surface-raised`, `ink`, `ink-muted`, `line`, `berry`, `on-berry`, `berry-soft`, `peach`, `terracotta`, `blush`, `mauve`, `error`, `field-border`, `stamp-empty`), a escala de espaçamento 4 a 64, os raios 8, 16, 28 e pílula, e as fontes;
  - `@layer components` com tipografia (`.dl .dm .tt .st .sm .lb`), `.brm-btn` (primário, secundário, ghost, com sombra dura `0 4px 0 ink` e o efeito de afundar), `.brm-chip`, `.brm-card`, `.brm-field`, `.brm-stamp`, `.brm-tabbar` (glass) e o foco com anel berry de 3 px e folga de 2 px;
  - um bloco `prefers-reduced-motion` que desliga todas as animações.
- Fontes em `layout.tsx` via `next/font/google`: `Titan_One → --font-titan`, `DM_Sans 400/700 → --font-dm` e `Patrick_Hand → --font-patrick`. `lang="en-IE"`.
- `src/components/brand/`: `Wordmark`, `Mascot` (SVG das poses run, strut e zen em `mascot-art.ts`; **a arte final precisa ser fornecida**, e até lá entra um placeholder), `Stamp` (tons peach e berry, vazio tracejado), `StampGrid` (5 colunas, "pop") e `Meter`.
- `src/components/ui/`: `Button`, `Field` (label, erro com `aria-describedby`), `Chip`, `Card`, `Dialog` (`<dialog>` nativo) e `Toast` (`aria-live`).
- `docs/design-system.md` com os tokens e as regras: um momento berry por tela, terracotta nunca para erro e superfície nunca branca.

## Fase 7: telas (spec §5.2–5.4 e §10.7)

- Grupos de rotas:
  - `(public)`: `/`, `/join` (abas `mode=signin`/`next`) e `/card/[code]`;
  - `(customer)`: `/account` e `/app/*`, com um layout que monta `GlassTabBar` (pílula peach deslizante), `StampWatch`, `OfflineBanner` (`useOffline` de `next/offline`) e `InstallHint` (Safari);
  - `/staff/login` (fundo terracotta) e `/staff/(portal)/*`.
- Padrão Cache Components: a casca da página é estática. O guard (`requireCustomerPage`/`requireStaffPage`) e os dados iniciais ficam num componente assíncrono dentro de `<Suspense>`, com fallback que só aparece depois de cerca de 180 ms (§6.3).
- Cliente:
  - `usePolling` (15 s, pausa com `visibilitychange`, UI-01);
  - `StampIn` compara com `localStorage["roots:balances"]`, não comemora na primeira visita e apaga a chave no logout (UI-02);
  - `/app/menu` usa `src/content/menu.ts` e os filtros (UI-03);
  - Card mostra QR, chips por programa, grade, botões de Wallet conforme `/api/wallet/status` e o link para History;
  - Rewards e You têm toggles que voltam ao estado anterior se o PATCH falhar, exportação e exclusão com senha.
- Staff:
  - `/staff/counter` passa por Escanear (`BarcodeDetector` com polyfill `barcode-detector` e entrada manual), Confirmar (itens por programa, total de 1 a 20), Feito (`aria-live`) e Corrigir (só para MANAGERS);
  - toda escrita usa `PendingOperation` (WEB-05);
  - `/staff` mostra métricas e o gráfico de 14 dias em SVG próprio com `tabular-nums`;
  - `/staff/customers` (filtros e busca), `/staff/customers/[id]` e `/staff/offers(/new)`.
- `src/components/pending-operation.ts`: a mesma assinatura (endpoint + body canônico) reaproveita a chave até haver uma resposta definitiva (2xx ou 4xx); falha de rede e 5xx mantêm a chave. Testado em `tests/pending-operation.test.ts`.
- `src/app/manifest.ts` (§5.3), viewport com `viewportFit: "cover"` e `safe-area-inset-bottom`. `scripts/generate-app-icons.ts` (sharp) gera 192, 512, maskable e as telas de abertura.
- `src/content/copy.ts` concentra os textos fixos da §6.4, e um teste garante que eles existem.
- **Pronto quando** o barista for redirecionado de `/staff` para `/staff/counter`, o adjust devolver 403 ao barista e o StampIn aparecer até 15 s depois de uma compra.

## Fase 8: qualidade de ponta a ponta

- Playwright (`e2e/`), com o servidor em `next build && next start` e o banco de teste:
  - os três critérios da fase 7;
  - cadastro, cartão e exportação;
  - balcão com toque repetido depois de simular falha de rede (o saldo conta uma vez);
  - `@axe-core/playwright` sem violações sérias em `/join`, `/app`, `/app/card` e `/staff/counter`;
  - um teste com `reducedMotion: "reduce"`.

## Fase 9: CI e deploy (spec §9 e §10.9)

- `.github/workflows/ci.yml` (PR e push para `main`):
  - `actions/setup-node` com Node 24 e cache de npm, depois `npm ci`, lint, typecheck e `supabase/setup-cli` com `db:start`;
  - `npm test`, `npm run build` e, num job separado, Playwright;
  - `concurrency` cancela execuções antigas.
- `.github/dependabot.yml` (npm e actions).
- `render.yaml`: web free em Frankfurt, health em `/api/health`, `SESSION_SECRET` gerado e `PG_POOL_MAX=3`.
- `docs/deploy-free-preview.md` (Supabase na UE, `link` e `db:push`). **Nada é aplicado em produção, enviado com push ou mesclado sem confirmação explícita (AG-05).**

---

## Arquivos críticos

- `next.config.ts`, `package.json`, `tsconfig.json`, `eslint.config.mjs` e `.env.example` (scaffold, a ajustar).
- `supabase/migrations/*.sql`.
- `src/server/{db,env,session,session-token,rate-limit,http,api-errors}.ts`, `src/server/loyalty/record-events.ts` (núcleo das invariantes) e `src/server/stamp-effects.ts`.
- `src/lib/{schemas,phone,types}.ts`.
- `src/app/globals.css`, `src/app/layout.tsx` e `src/components/pending-operation.ts`.
- `tests/support.ts` e `tests/server.test.ts`.

Commits pequenos, um ou mais por fase, citando os IDs da spec (por exemplo `feat(loyalty): idempotent recordEvents (INV-07, INV-08)`). O PR só é aberto quando o usuário pedir.

## Verificação

1. `npm run lint && npm run typecheck`, sem erros.
2. `npm run db:start && npm test`: INV-01 a INV-14, rate limit, sessão, fila da Wallet, PendingOperation e telefone, todos verdes.
3. `npm run build` sem erros de Cache Components (sem `blocking-prerender-runtime`).
4. `npm run dev` e `scripts/smoke.sh`: idempotência e os três programas em `/api/customer/me`.
5. `npm run test:e2e`: redirecionamento do barista, 403 no adjust, StampIn em até 15 s, axe e reduced motion.
6. Manual no navegador (celular via `ALLOWED_DEV_ORIGINS`): cadastro, depois QR no `/app/card`, depois compra no `/staff/counter` com leitura pela câmera e StampIn no celular; banner offline com o Wi-Fi desligado.
7. `GET /api/wallet/status` devolve tudo `false` sem as variáveis, e as compras funcionam normalmente.

## Pendências e riscos (fora do escopo ou dependentes do usuário)

- Arte do mascote (SVG) e fotos do cardápio. Preços a confirmar com a loja (UI-03).
- Certificados Apple, Google e PassEntry e a chave APNs: o código fica pronto, mas inerte.
- App iOS: plano separado, e a API já é compatível.
- Itens da §12: redefinir a senha por e-mail, campanhas de push, promoções com regra, multi-loja e tema escuro.
