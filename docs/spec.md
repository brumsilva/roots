# Roots Café Club: especificação técnica

> **Para quem é este documento.** Um agente de IA (ou engenheiro) que vai construir o sistema do zero, ou alterar o que existe, sem acesso à conversa que o produziu. Cada regra tem um identificador (`INV-`, `API-`, `SEC-`, `UI-`) para ser citada em commits, testes e revisões.
>
> **Como ler.** `DEVE` e `NUNCA` são obrigatórios. `PODE` é opcional. Os nomes de código, rotas, colunas e textos de interface ficam em inglês, como no código. O resto está em português.
>
> **Fonte da verdade.** Este documento descreve o estado do branch `claude/design-bramble` em 16/12/2026 (commit `b97aa18`). Se ele divergir do código, o código vale, e o documento deve ser corrigido.

---

## 0. Resumo em uma tela

| Item | Valor |
|---|---|
| Produto | Cartão fidelidade digital da Roots Café (Dublin). Um QR por cliente alimenta **três cartões de selos**: café, açaí bowl e sanduíche. |
| Clientes | PWA `/app` (web) e app nativo iOS (SwiftUI). Os dois usam a mesma API. |
| Equipe | Balcão (`/staff/counter`) para escanear o QR e dar selos, e painel de gestão (`/staff/*`). No iOS, o portal da equipe é um modo do mesmo app. |
| Backend | Next.js 16.5.1 (App Router, route handlers, runtime `nodejs`), TypeScript, React 19, Zod 4. |
| Banco | PostgreSQL 17 no Supabase, usado **só como Postgres**: Auth, Data API, Storage e Realtime ficam desligados. A conexão é feita por `pg` com `DATABASE_URL`. |
| Autenticação | Própria. Senhas com scrypt, sessão em JWT HS256 (`jose`) num cookie httpOnly. Os cookies de cliente e de equipe são separados. |
| Integrações opcionais | Apple Wallet (passkit-generator, web service PassKit e APNs), Google Wallet (googleapis), PassEntry (passes hospedados) e push no app iOS (APNs). |
| Idioma da interface | Inglês da Irlanda (`en-IE`, moeda EUR, fuso `Europe/Dublin`). |
| Design system | **Bramble**: creme, berry, peach, as fontes Titan One e DM Sans e o mascote açaí. |
| Hospedagem | Render (web, região Frankfurt) e Supabase (UE). CI no GitHub Actions. |

---

## 1. Domínio e regras de negócio

### 1.1 Entidades

- **Customer account** (`customer_accounts`): pessoa com login. Tem nome, sobrenome, e-mail único, celular único em E.164, gênero opcional e hash da senha.
- **Member / card** (`members`): o cartão. Tem um `member_code` aleatório, que é o conteúdo do QR. A relação conta ↔ cartão é 1:1, mas um cartão pode existir sem conta (cartão anônimo legado).
- **Program** (`loyalty_programs`): um tipo de cartão de selos, com meta e recompensa próprias.
- **Loyalty event** (`loyalty_events`): uma linha do livro-razão, que é imutável. O saldo **sempre** é calculado a partir dele.
- **Staff** (`staff`): funcionário, com papel `owner`, `manager` ou `barista`.
- **Promotion** (`promotions`): uma mensagem de oferta com janela de datas, exibida em "On now".

### 1.2 Programas (seed da migração `20261216000000`)

| id | name | item_name | stamps_required | reward | position |
|---|---|---|---|---|---|
| `coffee` | Coffee | coffee | 10 | 1 regular coffee, free | 1 |
| `bowl` | Bowls | açaí bowl | 7 | 1 small açaí, free | 2 |
| `sandwich` | Sandwiches | sandwich | 6 | 1 small açaí, free | 3 |

O programa padrão é `DEFAULT_PROGRAM = "coffee"`. Os clientes antigos (o app iOS de equipe e o passe PassEntry) só conhecem café.

### 1.3 Invariantes (cobertas por testes em `tests/server.test.ts`)

- **INV-01 Livro-razão só cresce.** Nenhum evento é atualizado nem apagado, exceto quando o cartão é anonimizado (INV-11). Uma correção é sempre um evento `adjustment` novo, com motivo.
- **INV-02 Saldo derivado.** `balance(member, program) = SUM(stamps_delta)` dos eventos daquele par. Não existe coluna de saldo.
- **INV-03 Cálculo do cartão.** Com `safe = max(0, balance)`:
  - `ready = floor(safe / stampsRequired)`, as recompensas disponíveis;
  - `progress = safe % stampsRequired`, os selos do cartão que está sendo preenchido;
  - `redeemed = COUNT(eventos redemption)`.

  Os selos excedentes passam para o próximo cartão.
- **INV-04 Saldo nunca negativo.** Um resgate exige `balance >= stampsRequired` (senão `REWARD_NOT_AVAILABLE`). Um ajuste exige `balance + delta >= 0` (senão `NEGATIVE_BALANCE`).
- **INV-05 Resgate.** É um evento `redemption` com `stamps_delta = -stampsRequired` e a nota `Redeemed: {reward}`.
- **INV-06 Compra.** É um evento `purchase` por programa vendido, com `stamps_delta = quantidade` e a nota `{q} × {program} from the counter`. Uma venda tem de 1 a 20 itens no total e pode carimbar vários cartões.
- **INV-07 Idempotência.** O cliente envia o header `Idempotency-Key`. Cada linha recebe a chave `{key}:{program_id}` (a coluna `idempotency_key` é UNIQUE).
  - Uma chave repetida com o mesmo membro, tipo, delta e programa não grava nada e responde o saldo atual.
  - Uma chave repetida com dados diferentes dá `IDEMPOTENCY_CONFLICT` (409).
  - Sem chave, cada linha recebe um `randomUUID()`.
- **INV-08 Concorrência.** Toda escrita de selos roda numa transação com `SELECT … FROM members WHERE member_code = $1 AND closed_at IS NULL FOR UPDATE`. Assim, compras simultâneas contam todas e um resgate concorrente acontece uma vez só.
- **INV-09 Efeitos depois da resposta.** A atualização da Wallet e o push rodam em `after()` (Next) depois da resposta HTTP. A Wallet entra numa fila persistente gravada **na mesma transação** dos selos (seção 4.4).
- **INV-10 Opt-ins separados e desligados por padrão.** `marketing_opt_in` (novidades e ofertas) e `location_opt_in` (lembrete perto da loja via Wallet) começam em `FALSE`, e o cartão funciona igual sem eles.
- **INV-11 Exclusão de conta.** Exige a senha. Numa transação:
  - apaga `customer_push_devices`, `apple_wallet_devices` e `wallet_sync_queue` do cartão;
  - no membro, troca `member_code` por `closed-{random}`, zera `account_id`, `wallet_apple_serial` e os opt-ins, e preenche `closed_at`;
  - apaga a conta.

  Os eventos ficam, sem dados pessoais. O QR antigo e o passe da Wallet param de funcionar.
- **INV-12 Exportação.** `GET /api/customer/data` devolve um JSON com `exportedAt`, `account`, `choices`, `cards[]` e `history[]`.
- **INV-13 Privacidade no balcão.** O balcão vê só o primeiro nome e a inicial do sobrenome, nunca o e-mail. O e-mail e o telefone aparecem só no painel de gestão (owner/manager). O histórico do cliente mostra só o primeiro nome de quem atendeu.
- **INV-14 Papéis lidos do banco a cada requisição.** Desativar um funcionário ou mudar seu papel vale na próxima requisição, mesmo com o JWT ainda válido.
- **INV-15 O QR não concede selos.** Ele só identifica o cartão. Toda escrita exige uma sessão de equipe.
- **INV-16 Selos não expiram** no piloto.

---

## 2. Banco de dados

### 2.1 Regras

- **DB-01** O schema vem **só** de `supabase/migrations/*.sql`, aplicadas em ordem lexicográfica. Nunca edite uma migração já aplicada: crie uma nova com `npx supabase@3 migration new <nome>`.
- **DB-02** Toda tabela tem RLS ligado e **sem policies**, com `REVOKE ALL … FROM anon, authenticated`. Só o servidor Next.js (usuário dono `postgres`) lê e escreve. Toda tabela nova DEVE repetir esse padrão.
- **DB-03** Os apps (web e iOS) **nunca** falam direto com o Supabase. As chaves `anon` e `service_role` não são usadas.
- **DB-04** IDs em UUID (`gen_random_uuid()`), exceto `loyalty_programs.id`, que é texto (`^[a-z][a-z0-9_]{1,30}$`).

### 2.2 Schema final (resultado das três migrações)

```sql
staff(
  id uuid PK, email text UNIQUE NOT NULL, password_hash text NOT NULL,
  active bool NOT NULL DEFAULT true,
  role text NOT NULL DEFAULT 'barista' CHECK (role IN ('owner','manager','barista')),
  name text NULL, created_at timestamptz)

customer_accounts(
  id uuid PK, first_name text NOT NULL, last_name text NOT NULL,
  gender text NULL CHECK (gender IN ('female','male','non_binary','prefer_not_to_say','self_described')),
  email text UNIQUE NOT NULL, phone text UNIQUE NOT NULL, password_hash text NOT NULL, created_at timestamptz)

members(
  id uuid PK, account_id uuid NULL → customer_accounts(id) ON DELETE SET NULL,
  member_code text UNIQUE NOT NULL, wallet_apple_serial text UNIQUE NULL,
  location_opt_in bool NOT NULL DEFAULT false, marketing_opt_in bool NOT NULL DEFAULT false,
  closed_at timestamptz NULL, created_at, updated_at)
  UNIQUE INDEX members_account_id_unique ON (account_id) WHERE account_id IS NOT NULL

loyalty_programs(
  id text PK CHECK (id ~ '^[a-z][a-z0-9_]{1,30}$'), name text, item_name text,
  stamps_required int CHECK (1..50), reward text, position int DEFAULT 0, active bool DEFAULT true, created_at)

loyalty_events(
  id uuid PK, member_id uuid NOT NULL → members(id), staff_id uuid NULL → staff(id),
  program_id text NOT NULL → loyalty_programs(id),
  event_type text CHECK (IN ('purchase','redemption','adjustment')),
  stamps_delta int NOT NULL CHECK (<> 0), note text, idempotency_key text UNIQUE, created_at)
  INDEX (member_id, created_at DESC), INDEX (member_id, program_id), INDEX (created_at DESC)

promotions(id uuid PK, title, message, starts_at NULL, ends_at NULL, active bool DEFAULT true,
           created_by uuid NULL → staff(id), created_at)

apple_wallet_devices(device_library_identifier text, push_token text,
  pass_serial uuid → members(id) ON DELETE CASCADE, pass_type_identifier text, created_at,
  PK (device_library_identifier, pass_serial))

customer_push_devices(member_id uuid → members(id) ON DELETE CASCADE, device_token text, created_at,
  PK (member_id, device_token))

login_attempts(key text PK /* sha256 da chave lógica */, attempts int, window_started_at timestamptz)

wallet_sync_queue(member_id uuid PK → members(id) ON DELETE CASCADE, version int DEFAULT 1,
  attempts int DEFAULT 0, next_attempt_at timestamptz DEFAULT now(), locked_until timestamptz NULL)
```

### 2.3 Consultas canônicas

- Saldos por membro e programa:

  ```sql
  SELECT member_id, program_id, COALESCE(SUM(stamps_delta), 0)::int AS balance,
         COUNT(*) FILTER (WHERE event_type = 'redemption')::int AS redeemed
  FROM loyalty_events WHERE member_id = ANY($1) GROUP BY member_id, program_id
  ```

  Junte com `loyalty_programs WHERE active ORDER BY position, id` e preencha com 0 os programas sem eventos.
- Toda leitura de cartão filtra `closed_at IS NULL`.
- Gráfico de 14 dias: `generate_series(current_date - 13, current_date, '1 day')` com LEFT JOIN nas compras.

---

## 3. Segurança

- **SEC-01 Senhas.** `scrypt` (Node `crypto`), salt aleatório de 16 bytes, chave de 64 bytes, armazenada como `"{saltHex}:{hashHex}"`. A comparação usa `timingSafeEqual`.
  - Cliente: senha de 8 a 128 caracteres.
  - Staff: o login aceita qualquer senha não vazia.
- **SEC-02 Sessões.** Um JWT HS256 com `sub = id`, `email` e `role ∈ {staff, customer}`, assinado com `SESSION_SECRET` (em produção, falha se tiver menos de 32 caracteres).

  | Papel | Cookie | Validade |
  |---|---|---|
  | Staff | `reading-room-staff` | 12 h |
  | Cliente | `roots-customer` | 30 dias |

  Os cookies são `httpOnly`, `sameSite=strict`, `path=/` e `secure` em produção. **O claim `role` é o que separa os papéis**, não o nome do cookie. Iniciar uma sessão apaga o cookie do outro papel.
- **SEC-03 Rate limit** na tabela `login_attempts`, com a chave em sha256. A tentativa é contada **antes** de verificar a senha.

  | Contexto | Chave | Máximo | Janela |
  |---|---|---|---|
  | Login, por conta e IP | `login:{role}:{email}:{ip}` | 10 | 15 min |
  | Login, por conta | `login:{role}:{email}` | 50 | 15 min |
  | Login, por IP | `login:address:{ip}` | 100 | 15 min |
  | Cadastro, por IP | `register:address:{ip}` | 30 | 1 h |

  - Se passar do limite, a resposta é 429 com `Retry-After` e "Too many tries. Wait N minutes and try again."
  - Um sucesso limpa as chaves da conta.
  - A troca de senha e a exclusão de conta usam o limite de login do cliente.
  - O IP vem do primeiro valor de `x-forwarded-for`. Como esse header pode ser forjado, o limite por conta não depende só dele.
- **SEC-04 Autorização da equipe.** `requireStaff(roles?)` lê o staff ativo no banco (INV-14) e responde 401 "Signed out. Sign in again." ou 403 "Only a manager can do this." `MANAGERS = ['owner','manager']`. Nas páginas, `requireStaffPage()` manda quem não está logado para `/staff/login`, e `requireManagerPage()` manda o barista para `/staff/counter`.
- **SEC-05 Titularidade.** O cliente só lê o próprio cartão: `GET /api/members/[code]` com sessão de cliente compara `member.id` com o perfil, senão 403. As rotas de Wallet conferem `member.id === :id` da sessão.
- **SEC-06 `member_code`.** São 24 bytes aleatórios em base64url, imprevisíveis. Ele também é o `authenticationToken` do passe Apple, comparado com `timingSafeEqual`.
- **SEC-07 Validação.** Todo body é validado com Zod (`safeParse`). Um JSON inválido vira 400 com uma mensagem acionável e `field` quando se aplica.
- **SEC-08 Segredos.** Ficam só em variáveis de ambiente. Nunca use o prefixo `NEXT_PUBLIC_` para chaves. Nunca faça commit de `.env`.
- **SEC-09 Primeiro owner.** Ele é criado a partir de `STAFF_EMAIL` e `STAFF_PASSWORD` no primeiro login de staff, se o e-mail não existir. As outras contas de staff são criadas por SQL por enquanto.
- **SEC-10 Erros.** Os erros de domínio têm mensagem fixa (tabela 4.3). Um erro inesperado é logado e responde 500 com um texto genérico. Stack traces nunca vão para o cliente.

---

## 4. API HTTP

Todos os handlers ficam em `src/app/api/**/route.ts` e exportam `runtime = "nodejs"`. As respostas são JSON, exceto onde a tabela indica outro formato.

### 4.1 Cliente

| ID | Método e rota | Auth | Entrada | Saída e erros |
|---|---|---|---|---|
| API-C1 | `POST /api/customer/auth/register` | — (rate limit de cadastro) | `{firstName 1-80, lastName 1-80, gender?, email ≤254, phone, password 8-128, locationOptIn=false, marketingOptIn=false, claimMemberCode? 20-100}` | 201 `{ok, code}` e cria a sessão. 400 `{error, field}`. 409 para e-mail ou celular duplicado (`23505`) ou `CARD_CLAIM_FAILED`. |
| API-C2 | `POST /api/customer/auth/login` | rate limit | `{email, password}` | 200 `{ok}` e a sessão. 401 "That email and password don’t match." 429. |
| API-C3 | `POST /api/customer/auth/logout` | cliente | — | Apaga os `customer_push_devices` do cartão e limpa o cookie. |
| API-C4 | `GET /api/customer/me` | cliente | — | `CustomerProfile` (4.5). 404 se não houver cartão. |
| API-C5 | `PATCH /api/customer/me` | cliente | `{firstName, lastName, gender: enum∣null, phone, marketingOptIn, locationOptIn}` | Devolve o `CustomerProfile`. 409 se o celular já existir. Se `location_opt_in` mudar, a Wallet entra na fila. **O e-mail não muda aqui** (precisaria de confirmação por e-mail). |
| API-C6 | `DELETE /api/customer/me` | cliente e rate limit | `{password, confirm: true}` | INV-11. 403 com senha errada. |
| API-C7 | `POST /api/customer/password` | cliente e rate limit | `{current, next 8-128}` | 200. 403 `field: current` com a senha atual errada. |
| API-C8 | `GET /api/customer/data` | cliente | — | Download JSON (`Content-Disposition: attachment; filename="roots-my-data-YYYY-MM-DD.json"`, `no-store`). |
| API-C9 | `GET /api/customer/activity` | cliente | — | `{events: [{id, event_type, stamps_delta, note, created_at, program_id}]}`, os 50 mais recentes. |
| API-C10 | `GET /api/customer/promotions` | cliente | — | `{promotions}`: só as ativas e dentro da janela, no máximo 10. |
| API-C11 | `POST /api/customer/push-token` | cliente | `{token: hex de 64 caracteres}` | Faz upsert em `customer_push_devices` (token em minúsculas). |
| API-C12 | `GET /api/members/[code]` | cliente dono **ou** staff | — | Membro sem e-mail. 403 se for de outro cliente. |
| API-C13 | `GET /api/members/[code]/qr` | — | — | PNG 460px, cor `#282627` sobre branco, ECC M. 404 se o código não existir. |

**Celular (`phoneSchema`).** Normaliza para E.164: `+…` fica como está; `00…` vira `+…`; `353…` vira `+353…`; `0…` vira `+353…`; o resultado precisa casar com `^\+[1-9]\d{7,14}$`. Exemplo: `0871234567` vira `+353871234567`.

### 4.2 Equipe

| ID | Método e rota | Papel | Entrada | Saída |
|---|---|---|---|---|
| API-S1 | `POST /api/auth/login` | — (rate limit) | `{email, password}` | `{ok}` e o cookie de staff. |
| API-S2 | `POST /api/auth/logout` | — | — | Limpa o cookie. |
| API-S3 | `GET /api/staff/member?code=` | qualquer staff | código de até 100 caracteres | Membro sem `email` e `last_name`, com `last_initial: "T."`. |
| API-S4 | `POST /api/staff/purchase` | qualquer staff | `{code, items?: Record<programId, 0..20>, quantity?: 0..20}` e o header `Idempotency-Key`. Total de 1 a 20. Sem `items`, vale `{coffee: quantity}` (forma legada). | `{programs: ProgramChange[], filled: programId[], balance, rewardStamps, awarded, rewardReady, rewardUnlocked}`. Os campos depois de `filled` descrevem o café, por compatibilidade. |
| API-S5 | `POST /api/staff/redeem` | qualquer staff | `{code, program='coffee'}` e a chave | `{programs, program, balance, rewardStamps, message}` |
| API-S6 | `POST /api/staff/adjust` | **MANAGERS** | `{code, program='coffee', delta: inteiro de -20 a 20 e ≠0, note 3-200}` e a chave | `{programs, balance, rewardStamps}` |
| API-S7 | `GET /api/staff/dashboard` | qualquer staff | — | `{summary, recent, stampsPerDay[14], programs}`. Também reprocessa a fila da Wallet em `after()`. |
| API-S8 | `GET /api/staff/customers?filter=&q=` | MANAGERS | filtro `all`, `regulars` (4 ou mais visitas), `new` (menos de 14 dias), `close` (falta 1 selo em algum cartão) ou `away` (última visita há mais de 30 dias). `q` tem até 100 caracteres e busca no nome e no e-mail. | `{customers}`, no máximo 200. |
| API-S9 | `GET /api/staff/customers/[id]` | MANAGERS | uuid | `{member, account{first_name,last_name,email,phone}, history[100], wallet: "Apple"∣null}` |
| API-S10 | `GET /api/staff/promotions` | qualquer staff | — | `{promotions}`, até 100. |
| API-S11 | `POST /api/staff/promotions` | MANAGERS | `{title 2-80, message 2-240, startsAt? ISO, endsAt? ISO, active=true}`, com `endsAt > startsAt` | 201 com a promoção. |
| API-S12 | `PATCH /api/staff/promotions/[id]` | MANAGERS | `{active}` | A promoção. |

**Header `Idempotency-Key`.** Opcional, até 100 caracteres, casando com `^[\w.:-]+$`; senão 400 "Invalid operation key."

### 4.3 Erros de domínio (`src/server/api-errors.ts`)

| Código interno | HTTP | Mensagem |
|---|---|---|
| `IDEMPOTENCY_CONFLICT` | 409 | This operation was already used for something else. Find the card again. |
| `MEMBER_NOT_FOUND` | 404 | No card with that code. Check it and scan again. |
| `NEGATIVE_BALANCE` | 409 | A balance can’t go below zero. |
| `REWARD_NOT_AVAILABLE` | 409 | This card has no reward ready yet. |
| `UNKNOWN_PROGRAM` | 400 | That card type doesn’t exist. |
| `NOTHING_TO_ADD` | 400 | Pick at least one item. |

### 4.4 Wallet, efeitos e infraestrutura

| ID | Rota | Função |
|---|---|---|
| API-W1 | `GET /api/wallet/status` | `{apple, appleHosted, google}`, conforme as variáveis de ambiente configuradas. |
| API-W2 | `GET /api/wallet/apple/[memberId]` | Exige cliente dono. Com PassEntry: devolve `{url}` (se `Accept: application/json`) ou um redirect 303. Sem PassEntry: o `.pkpass` assinado. 503 se a Wallet não estiver configurada. |
| API-W3 | `POST /api/wallet/google` `{id}` | Exige cliente dono. Devolve `{url}` de save-to-wallet (JWT RS256, 1 h). |
| API-W4 | `/api/apple/v1/devices/{deviceId}/registrations/{passType}/{serial}` POST e DELETE | Web service PassKit. Autenticação `Authorization: ApplePass {member_code}`. |
| API-W5 | `GET /api/apple/v1/devices/{deviceId}/registrations/{passType}?passesUpdatedSince=` | `{serialNumbers, lastUpdated}` |
| API-W6 | `GET /api/apple/v1/passes/{passType}/{serial}` | O `.pkpass` atual. |
| API-W7 | `POST /api/apple/v1/log` | Loga até 20 entradas. |
| API-H1 | `GET /api/health` | `SELECT 1 FROM members`. Devolve `{status:"ok"}` ou 503. Usado como health check no Render. |

**Fila da Wallet (`processWalletQueue`).**

1. **Enfileirar.** Na transação dos selos, faz `INSERT … ON CONFLICT DO UPDATE SET version = version + 1, attempts = 0, next_attempt_at = now()`. Assim várias compras viram uma única atualização.
2. **Processar.** Pega até 5 jobs com `FOR UPDATE SKIP LOCKED`, aplica o lock `locked_until = now() + 2 min` e faz `attempts++`.
3. **Sincronizar.** Lê o saldo atual, chama `syncWalletPasses` e apaga o job **somente se a `version` não mudou**. Se mudou, repete com o saldo novo antes de liberar.
4. **Falha.** Faz backoff de `min(3600, 30 × 2^(attempts-1))` segundos. Depois de 10 tentativas, descarta o job.
5. **Gatilhos.** Roda depois de cada compra, resgate ou ajuste, e a cada `GET /api/staff/dashboard`.

**Push de selo (iOS).** Só é enviado se o APNs estiver configurado e o cartão tiver tokens.
- Título: "New stamp!" ou "{n} new stamps!".
- Corpo: se um cartão encheu, "Your {item} card is full: {reward}. Show your code at the counter."; senão, "{Name} {progress} of {goal}, …. Tap to see your card."
- Payload: `category: ROOTS_STAMP_ADDED`, `screen: "loyalty"`, `celebrate: true`.
- Os tokens que o APNs devolve como 410 são apagados.

**Passe Apple.**
- `storeCard`, `serialNumber = member.id`, `authenticationToken = member_code`.
- Cores: fundo `rgb(101,56,112)`, texto `rgb(252,244,226)`, rótulo `rgb(244,193,157)`.
- O primeiro programa vai em `primaryFields` e os outros em `secondaryFields`. O valor é "{ready} ready" ou "{progress} of {goal}".
- O QR carrega o `member_code`.
- As localizações são incluídas só se `location_opt_in` for verdadeiro e `CAFE_LATITUDE` e `CAFE_LONGITUDE` estiverem definidas.
- A atualização é um APNs `background` para o host de produção, com o tópico igual ao Pass Type ID.

**Passe Google.** Classe `{issuer}.reading_room_loyalty` (criada com `UNDER_REVIEW` se não existir), objeto `{issuer}.{memberId com _}`, `loyaltyPoints` e `secondaryLoyaltyPoints` para os dois primeiros programas e `textModulesData` para os outros.

**PassEntry.** Funciona como alternativa quando os certificados Apple não estão configurados. Ele só conhece o campo de selos de café (`PASSENTRY_FIELD_STAMPS`).

### 4.5 Tipos de resposta

```ts
type ProgramBalance = {
  id: string; name: string; itemName: string; reward: string; stampsRequired: number;
  balance: number; ready: number; progress: number; redeemed: number;
};
type ProgramChange = ProgramBalance & { previousBalance: number; added: number };
type Member = {
  id: string; member_code: string; created_at: string;
  location_opt_in: boolean; marketing_opt_in: boolean;
  balance: number; rewardStamps: number;      // coffee, para clientes legados
  programs: ProgramBalance[];
};
type CustomerProfile = {
  id: string; first_name: string; last_name: string; gender: string | null;
  email: string; phone: string; created_at: string; member: Member;
};
```

---

## 5. Aplicação web (Next.js)

### 5.1 Regras de implementação

- **WEB-01** Next.js 16.5.1, com convenções diferentes das versões anteriores. **Antes de escrever código, leia `node_modules/next/dist/docs/`** (veja o `AGENTS.md`).
  - `params` é uma `Promise`.
  - Use `after()` de `next/server` para efeitos pós-resposta.
  - `experimental.useOffline: true` liga o banner offline.
  - `experimental.agentUpgrade: "security"`.
- **WEB-02** O acesso a dados fica só em `src/server/*`, importado apenas por route handlers e server components. Componentes cliente chamam a API com `fetch`, usando `cache: "no-store"`. O projeto não usa o pacote `server-only`; nunca importe `src/server/*` num arquivo `"use client"`.
- **WEB-03** `next.config.ts`:
  - `allowedDevOrigins` vem de `ALLOWED_DEV_ORIGINS` (lista separada por vírgula), para testar no celular pela rede local;
  - `serverExternalPackages: ["passkit-generator"]`.
- **WEB-04** O pool `pg` é um singleton global, com `max = min(10, PG_POOL_MAX)`, SSL com a CA do Supabase quando `DATABASE_SSL=true` e um listener `error` no pool (senão o processo cai quando o Supabase fecha uma conexão ociosa).
- **WEB-05** Ações no balcão usam `PendingOperation` (`src/components/pending-operation.ts`). A mesma assinatura (endpoint + body) reaproveita a chave de idempotência até haver uma resposta definitiva. Assim, tocar de novo depois de uma falha de rede não conta duas vezes.

### 5.2 Rotas de página

| Rota | Quem | Conteúdo |
|---|---|---|
| `/` | público | Landing. |
| `/join`, `/join?mode=signin&next=` | público | Criar conta ou entrar (abas). |
| `/card/[code]` | público (a página); os dados vêm de API-C12, que exige o dono ou staff | Cartão web com QR. |
| `/account` | cliente | Dados, troca de senha, exportação e exclusão de conta. |
| `/app` | cliente | PWA, aba **Home**. |
| `/app/menu`, `/app/card`, `/app/history`, `/app/rewards`, `/app/you` | cliente | Abas Menu, Card, History (a partir do Card), Rewards e You. |
| `/staff/login` | público | Login da equipe (fundo terracotta). |
| `/staff` | MANAGERS | Visão geral: métricas, gráfico de 14 dias e atividade recente. |
| `/staff/counter` | qualquer staff | Balcão: Escanear, Confirmar, Feito e Corrigir (este último só para MANAGERS). |
| `/staff/customers`, `/staff/customers/[id]` | MANAGERS | Lista com filtros e ficha do cliente. |
| `/staff/offers`, `/staff/offers/new` | MANAGERS | Promoções: listar, criar e pausar. |

As páginas do cliente usam `requireCustomerPage(returnTo)`, que redireciona para `/join?mode=signin&next=…`.

### 5.3 PWA

- `src/app/manifest.ts`: `start_url: /app`, `display: standalone`, `background_color #f4c6ce`, `theme_color #fcf4e2`, ícones 192, 512 e maskable 512.
- Viewport com `viewportFit: "cover"`, e a barra de abas respeita `safe-area-inset-bottom`.
- Os ícones e as telas de abertura são gerados por `npx tsx scripts/generate-app-icons.ts`, que também gera o `AppIcon` e a launch screen do iOS.

### 5.4 Comportamentos do app do cliente

- **UI-01 Atualização.** Com o app aberto, recarrega os dados a cada 15 s.
- **UI-02 StampIn.** Guarda os saldos em `localStorage["roots:balances"]` (web) ou `UserDefaults["roots:balances"]` (iOS). Quando algum saldo sobe, abre a tela terracota "+N stamp(s)" com a grade de selos e o mascote dançando. Na primeira visita não há saldo anterior, então não comemora. Ao sair da conta, a chave é apagada.
- **UI-03 Menu.** Conteúdo estático em `src/content/menu.ts`: 5 itens, preços em EUR (`Intl en-IE`) e o programa que cada item carimba. Os filtros são All, Bowls, Coffee e Sandwiches. **Os preços precisam ser confirmados com a loja.**
- **UI-04 Dica de instalação** no Safari para quem ainda não instalou o PWA.

---

## 6. Design system Bramble

Os tokens web ficam em `src/app/globals.css` (`:root`) e os do iOS em `RootsTheme.swift`. A referência completa está em `docs/design-system.md`.

### 6.1 Tokens

| Token | Hex | Regra |
|---|---|---|
| surface | `#fcf4e2` | Fundo de página. **Nunca branco puro.** |
| surface-raised | `#fffaf0` | Cartões, campos e folhas. |
| ink | `#282627` | Texto e títulos. |
| ink-muted | `#5e5459` | Texto secundário, só sobre surface. |
| line | `#e6d9c3` | Divisórias. Nunca é o único limite de um controle. |
| berry | `#653870` | Cor da marca, primário. **Um momento berry por tela.** |
| on-berry | `#fcf4e2` | Texto sobre berry. |
| berry-soft | `#e5c6cd` | Fundo tingido e hover. |
| peach | `#f4c19d` | Destaque (aba ativa, recompensa). Só texto ink. |
| terracotta | `#e79473` | Pôster, login da equipe e StampIn. Só texto ink. **Nunca para erro.** |
| blush | `#f4c6ce` | Hero e avisos. Só texto ink. |
| mauve | `#b47c98` | Decorativo. |
| error | `#b42318` | Só erros. |
| field-border | `#8a7d80` | Borda de campo. |
| empty stamp | `#b99bc0` | Borda tracejada do selo vazio. |

**Tipografia.**

| Uso | Fonte e medida |
|---|---|
| Wordmark e exibição | Titan One, peso único. `.dl` 44–64 px (64 no celular), `.dm` 40 px. |
| Linha manuscrita do lockup de boas-vindas ("A break that grows on you") | Patrick Hand (`--font-patrick`). Só na web. |
| `.tt` | DM Sans 22/28 bold. |
| `.st` | DM Sans 16/24 bold. |
| Corpo | DM Sans 16/24. |
| `.sm` | DM Sans 14/20. |
| `.lb` | DM Sans 12/16 bold, caixa alta. |

Números em contadores e tabelas usam `tabular-nums`.

**Forma.**
- Espaçamentos: 4, 8, 12, 16, 24, 32, 48 e 64.
- Raios: 8 (campo), 16 (cartão), 28 (painel, hero e diálogo) e pílula (botões e chips).
- Botão primário: pílula berry com borda ink e sombra dura `0 4px 0 #282627`; ao apertar, desce.
- Botão secundário: contorno ink sobre surface-raised.
- Botão ghost: texto berry, ou outra cor via `tint` no iOS.
- Foco: anel berry de 3 px com folga de 2 px.
- Chip selecionado: berry, ou peach quando está sobre berry.

### 6.2 Componentes de marca

- **Wordmark** "ROOTS": cada letra levemente inclinada.
- **Mascote** açaí em três poses, `run`, `strut` e `zen` (SVG em `src/components/mascot-art.ts`; PNG template no iOS).
- **Selo**: o açaí em peach sobre berry (tom `.peach`), ou em berry sobre terracotta (tom `.berry`, no StampIn). O selo vazio é um círculo tracejado `#b99bc0` com o número. A grade tem 5 colunas e o selo novo entra com um "pop".
- **QR**: sempre ink sobre branco, com margem.
- **Barra de abas glass**: cápsula flutuante com `backdrop-filter: blur(22px) saturate(180%)` e borda branca translúcida. A pílula peach desliza até a aba ativa. No iOS 26 usa `glassEffect`; antes disso, material com borda e sombra.

### 6.3 Movimento e acessibilidade

- Abas trocam com crossfade. Ir mais fundo desliza para a esquerda; voltar, para a direita.
- As telas entram em cascata (40 ms por bloco) e as barras de progresso enchem.
- **`prefers-reduced-motion` desliga todas as animações**, inclusive o confete. No iOS, use `accessibilityReduceMotion`.
- O splash só aparece se a espera passar de cerca de 180 ms.

### 6.4 Voz (copy)

Inglês da Irlanda, curto e sem jargão ("stamp", nunca "loyalty point"). Os erros dizem o que fazer ("No answer from the server. Check your connection and try again."). Use pronome neutro.

Textos fixos que DEVEM existir:
- "Pay first, then show this code."
- "Your stamps show up here the moment the team adds them."
- "Stamps don’t expire. Any coffee earns one. Extras on a free coffee are paid separately."
- "Forgot your password? Resetting it by email isn’t available yet."

---

## 7. App iOS nativo

### 7.1 Projeto

| Item | Valor |
|---|---|
| Caminho | `ios/RootsLoyalty/RootsLoyalty.xcodeproj`, scheme `RootsLoyalty` |
| Stack | SwiftUI, `@Observable` (`AppModel`), `async/await` e `URLSession` |
| Alvo | iOS 17.0+, Swift 5, bundle `ie.roots.loyalty`, display name "Roots Café" |
| URL da API | Build setting `API_BASE_URL`, injetado no `Info.plist`. Debug usa `http://localhost:3000`. Release é vazio e uma build phase **falha** se não for `https://…`. |
| Rede | `NSAllowsLocalNetworking = true`, só para desenvolvimento. |
| Entitlements | `aps-environment = development`. Um time pessoal (sem Push) precisa compilar com `CODE_SIGN_ENTITLEMENTS` apontando para um plist vazio. |
| Projeto | `objectVersion 56`, com referências explícitas no `project.pbxproj`. **Todo arquivo `.swift` novo precisa de entrada no pbxproj**, ou o código tem de ir para um arquivo existente. |
| Fontes | Titan One, DM Sans Regular e DM Sans Bold, como `NSDataAsset` no `Assets.xcassets`, registradas em tempo de execução com `CTFontManagerRegisterGraphicsFont` (`BrambleFont.register()` no `init` do App). Não use `UIAppFonts`. |
| Imagens | `MascotRun`, `MascotStrut` e `MascotZen` (PNG @3x, template), `Menu*` (JPG das fotos do cardápio), `AppIcon`, `LaunchLogo` e a cor `LaunchBackground` (blush). |

### 7.2 Arquivos e responsabilidades

| Arquivo | Conteúdo |
|---|---|
| `RootsLoyaltyApp.swift` | `@main`. O `AppDelegate` cuida do APNs (registra o token, e o toque na notificação faz `refreshMember`). Tela de carregamento: blush, mascote zen e wordmark. Mostra o aviso de push "Know when a stamp lands". Roteia entre `OnboardingView`, `CustomerTabsView` e `StaffPortalView`. |
| `AppModel.swift` | Estado global: `customer`, `member`, `programs`, `celebration`, `isStaffMode` e `errorMessage`. Funções `restoreMember`, `signInCustomer`, `registerCustomer(…, marketingOptIn:)`, `refreshMember(quiet:)` (sai da conta em caso de 401), `savePreferences`, `saveDetails`, `watchStamps` (UI-02) e `signOutCustomer`. |
| `APIClient.swift` | Cliente HTTP. Os cookies vêm de `HTTPCookieStorage`. Usa `send(method, path, body, idempotencyKey)`. Define `APIError` e `APIError.message(for:)`, que traduz `URLError` para "No answer from the server…". Também tem `PendingOperation` (igual ao WEB-05) e `CustomerUpdate`. |
| `Models.swift` | `Member`, `ProgramBalance` (`stampsToGo`, `itemWord(n)`, que pluraliza com "es" depois de h, e `sentence`), `CustomerProfile`, `CustomerEvent(programId)`, `Promotion` e os tipos da equipe. Campos novos são decodificados com `decodeIfPresent` e um valor padrão. |
| `RootsTheme.swift` | Tokens Bramble e os componentes `BrambleFont`, `Wordmark`, `Mascot`, `Stamp`, `StampGrid`, `Meter`, `BrambleButtonStyle(kind, small, fullWidth, tint)`, `Chip`, `BrambleField`, `BrambleCard`, `BrambleRow`, `IconBadge` e `AppScreen`. Mantém aliases legados (`plum`, `cream`, `BrandButtonStyle`, …) usados pelo portal da equipe. |
| `CustomerTabsView.swift` | Abas Home, Menu, Card, Rewards e You, cada uma com seu `NavigationStack`, crossfade e `GlassTabBar`. Atualiza a cada 15 s com `.task(id: scenePhase)`. Mostra o `StampInView` por cima, com o som 1025. |
| `HomeView.swift` | `HomeView`: "Hi, {first}", o cartão berry principal, mini cartões dos outros programas, "On now" e "At the counter". `MenuView`: filtros e linhas com foto, preço e selo. |
| `MemberCardView.swift` | `MemberCardView` (Card, fundo berry): QR em 208 pt via CoreImage, chips por programa, grade de selos e "Add to Apple Wallet" (`PKAddPassesViewController`, ou URL PassEntry). `HistoryView`. `EventDate`, que formata no fuso `Europe/Dublin` e locale `en_IE`. |
| `RewardsView.swift` | Hero peach com "N {items} to go" ou "Reward ready" (no máximo 2 linhas, com `minimumScaleFactor`) e o mascote run. Seções "Your cards", "How it works" e "Already enjoyed". |
| `ProfileView.swift` | `ProfileView` (You): toggles de notificação que **voltam ao estado anterior se o PATCH falhar**, "Your data" (compartilha o JSON) e Sign out. `AccountView`: dados e troca de senha. `GenderPicker`. |
| `OnboardingView.swift` | Criar conta ou entrar (chips) e o botão "Team", que abre o modo equipe. |
| `StaffPortalView.swift`, `QRScannerView.swift` | Portal da equipe com `DataScannerViewController`. **Ainda está em português, no visual antigo e só com café** (usa a forma legada `quantity`). |
| `MemberKeychain.swift` | Código de um cartão anônimo legado no Keychain (`kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`). É enviado como `claimMemberCode` no primeiro cadastro. |

### 7.3 Build e instalação por linha de comando

```bash
# simulador
xcodebuild -project ios/RootsLoyalty/RootsLoyalty.xcodeproj -scheme RootsLoyalty \
  -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
# aparelho na mesma rede que o Mac (Next em 0.0.0.0:3000, ALLOWED_DEV_ORIGINS=<ip do Mac>)
xcodebuild … -destination "platform=iOS,id=<UDID>" -allowProvisioningUpdates \
  API_BASE_URL=http://<ip do Mac>:3000 CODE_SIGN_ENTITLEMENTS=<plist vazio, se o time não tiver Push> build
xcrun devicectl device install app --device <UDID> <…>/Debug-iphoneos/RootsLoyalty.app
xcrun devicectl device process launch --device <UDID> ie.roots.loyalty
```

---

## 8. Configuração (variáveis de ambiente)

| Variável | Obrigatória | Uso |
|---|---|---|
| `DATABASE_URL` | sim | Postgres. Local: `postgresql://postgres:postgres@127.0.0.1:55322/postgres`. Nuvem: o Session pooler do Supabase (porta 5432; o host direto é só IPv6). |
| `DATABASE_SSL`, `DATABASE_CA_CERT` | nuvem | `true` e a CA do Supabase, com as quebras de linha escritas como `\n`. |
| `PG_POOL_MAX` | não | 1 a 10, padrão 10 (Render: 3). |
| `SESSION_SECRET` | sim | 32 ou mais caracteres em produção. |
| `STAFF_EMAIL`, `STAFF_PASSWORD` | sim | Primeiro owner (SEC-09). |
| `CAFE_NAME`, `CAFE_LOCATION_NAME`, `CAFE_TIME_ZONE` | não | Nome nos passes e na interface, a loja no menu da equipe e o fuso de "hoje". |
| `REWARD_UNIT_COST_EUR` | não | Estimativa do custo dos cafés grátis no painel. Sem ela, o painel não estima. |
| `APPLE_PASS_TYPE_ID`, `APPLE_TEAM_ID`, `APPLE_ORGANIZATION_NAME`, `APPLE_SIGNER_CERT_PATH`, `APPLE_SIGNER_KEY_PATH`, `APPLE_SIGNER_KEY_PASSPHRASE`, `APPLE_WWDR_CERT_PATH`, `APPLE_WEB_SERVICE_URL` | Wallet Apple | `APPLE_WEB_SERVICE_URL` é uma URL HTTPS terminando em `/api/apple`. |
| `APPLE_APNS_KEY_PATH` ou `APPLE_APNS_PRIVATE_KEY`, `APPLE_APNS_KEY_ID`, `APNS_ENVIRONMENT`, `IOS_BUNDLE_ID` | Push e Wallet | Chave `.p8` (ES256). `APNS_ENVIRONMENT` é `sandbox` ou `production`. |
| `PASSENTRY_API_KEY`, `PASSENTRY_TEMPLATE_ID`, `PASSENTRY_FIELD_STAMPS` | não | Passes hospedados. |
| `GOOGLE_WALLET_ISSUER_ID`, `GOOGLE_WALLET_CLIENT_EMAIL`, `GOOGLE_WALLET_PRIVATE_KEY`, `GOOGLE_WALLET_ORIGIN`, `GOOGLE_WALLET_LOGO_URL` | Wallet Google | |
| `CAFE_LATITUDE`, `CAFE_LONGITUDE` | não | Localização no passe, só para quem tem `location_opt_in`. |
| `ALLOWED_DEV_ORIGINS` | não | Só em dev: IPs ou hosts que podem abrir o `next dev`. |
| `TEST_DATABASE_URL` | não | URL de admin para os testes (padrão: o Supabase local). |

---

## 9. Ferramentas, testes e CI

- **Requisitos:** Node 20.9 ou mais recente (CI em 24) e Docker (para o Supabase local).
- **Scripts:**
  - `npm run dev`; `npm run dev -- -H 0.0.0.0 -p 3000` para acessar pela rede;
  - `npm run build`, `npm start` e `npm run lint` (ESLint 9 com `eslint-config-next`);
  - `npm test` (`tsx --test`, `node:test`);
  - `npm run db:start` e `npm run db:stop` (`supabase@3`, Postgres 17 na porta 55322, só o banco ligado);
  - `npm run db:push`;
  - `npm run assets:passes`.
- **Testes** (`tests/`):
  - `support.ts` cria um banco descartável `roots_test_<hex>` no Postgres local, aplica todas as migrações e o apaga no fim. **Nunca use o banco de desenvolvimento.**
  - `server.test.ts` cobre as INV-01 a INV-14, rate limit, fila da Wallet, papéis, opt-ins, exportação, exclusão, filtros de clientes, gráfico, histórico, troca de senha e promoções.
  - `session-token.test.ts` cobre a separação de papéis e tokens expirados, forjados ou sem papel.
  - `pending-operation.test.ts` cobre a reutilização da chave.
  - Os testes apagam as variáveis `APPLE_*`, `GOOGLE_*` e `PASSENTRY_*` para não chamar serviços externos.
- **CI** (`.github/workflows/ci.yml`, em PR e em push para `master`): `npm ci`, lint, `db:start`, testes e `build` (o build também verifica os tipos). O iOS não é compilado no CI.
- **Deploy:**
  - `render.yaml`: serviço web free em Frankfurt, health check em `/api/health`, `SESSION_SECRET` gerado e `PG_POOL_MAX=3`.
  - Supabase: criar o projeto na UE, `npx supabase@3 login`, `npx supabase@3 link --project-ref <ref>` e `npm run db:push`, **só com confirmação humana**.
  - Detalhes em `docs/deploy-free-preview.md`.

---

## 10. Ordem de construção do zero

Cada fase termina com critérios verificáveis. Não avance com testes falhando.

1. **Fundação.** Crie o projeto Next 16 com TypeScript, ESLint e o alias `@/` para `src/`. Configure o Supabase local (`supabase/config.jsonc` só com o banco ligado) e as três migrações. Crie `src/server/db.ts`.
   - Pronto quando `npm run db:start` aplicar as migrações e `GET /api/health` responder `ok`.
2. **Domínio.** Escreva `src/server/loyalty.ts` com senhas, programas, saldos, `recordEvents` transacional e idempotente, compra, resgate, ajuste, histórico, promoções, dashboard, clientes, exportação e exclusão. Escreva `tests/support.ts` e os testes das invariantes.
   - Pronto quando `npm test` passar com as INV-01 a INV-12.
3. **Sessão e segurança.** Escreva `session-token.ts`, `session.ts`, `rate-limit.ts`, `api-errors.ts` e `phone.ts`.
   - Pronto quando os testes de token e de rate limit passarem.
4. **API.** Implemente as rotas da seção 4 com Zod, erros padronizados e `after()` para os efeitos.
   - Pronto quando estes testes manuais com curl passarem: cadastrar; entrar como staff; comprar `{items:{coffee:6,bowl:3}}` duas vezes com a mesma chave (o saldo conta uma vez); `GET /api/customer/me` com 3 programas.
5. **Efeitos externos.** Escreva `stamp-effects.ts` (fila), `wallet.ts`, `apple-web-service.ts`, `apns.ts` e `push-notifications.ts`. Todos ficam inertes sem as variáveis de ambiente (`walletAvailability()` devolve tudo `false`).
6. **Web: design system.** Escreva `globals.css` com os tokens e as classes `.brm-*`, as fontes via `next/font/google` (`Titan_One` → `--font-titan`, `DM_Sans` 400/700 → `--font-dm`, `Patrick_Hand` → `--font-patrick`) e `brand.tsx` (Wordmark, Mascot, Stamp).
7. **Web: telas.** Faça `/join`, `/app/*` (com a barra glass, StampWatch, banner offline e dica de instalação), `/account`, `/card/[code]`, `/staff/login`, `/staff/counter` (com `PendingOperation`), `/staff`, `/staff/customers*` e `/staff/offers*`. Depois o manifest e os ícones.
   - Pronto quando: o barista é redirecionado do painel para o balcão; o adjust devolve 403 para o barista; e o StampIn aparece até 15 s depois de uma compra.
8. **iOS.** Faça o tema, as fontes e os assets, depois os modelos e a API, o `AppModel`, as abas e as telas da seção 7.2, e então push e Wallet.
   - Pronto quando a build do simulador passar sem erros, o login funcionar e as cinco abas e o History mostrarem os três cartões; e quando o StampIn aparecer depois de uma compra feita pela API de staff.
9. **CI e deploy.** Configure o workflow, o `render.yaml` e o projeto Supabase na UE.

---

## 11. Regras para agentes que alteram este projeto

- **AG-01** Leia os guias em `node_modules/next/dist/docs/` antes de mexer em código Next. Siga os avisos de depreciação.
- **AG-02** Toda mudança de schema é uma migração nova. Mudança de regra de selos tem teste em `tests/server.test.ts`.
- **AG-03** Uma rota nova de equipe chama `requireStaff(...)` e define os papéis explicitamente. Uma rota nova de cliente confere a titularidade.
- **AG-04** Nunca grave segredos em arquivos versionados (`.env`, senhas, chaves Supabase ou certificados). Nunca coloque dados pessoais em URLs.
- **AG-05** Nunca altere o banco de produção, faça push nem dê merge sem confirmação humana explícita.
- **AG-06** Mantenha a compatibilidade da API com o app iOS já instalado: campos novos são opcionais, e os campos legados (`balance`, `rewardStamps`, `quantity`) continuam.
- **AG-07** Interface em inglês en-IE, na voz da seção 6.4. Use os tokens Bramble, não cores avulsas.
- **AG-08** No iOS, um arquivo `.swift` novo exige uma entrada no `project.pbxproj`. Compile no simulador antes de declarar pronto.
- **AG-09** Nunca use `git stash` sem mensagem (o repositório usa worktrees).

---

## 12. Pendências conhecidas (fora do escopo atual)

- Redefinir a senha e confirmar a troca de e-mail: precisa de um provedor de e-mail.
- Central de avisos e campanhas de push segmentadas (só para `marketing_opt_in`).
- Promoções com regra no balcão (selo em dobro, preço fixo): hoje são só mensagens.
- Convite de equipe pelo painel (hoje via `.env` e SQL), produtos e estoque ("Sold out"), várias lojas (`locations`) e o tema escuro "Berry night".
- **iOS:** portal da equipe em português e só com café. O passe PassEntry só mostra café.
- Arte da Wallet (`public/brand/*`) na paleta antiga, e `src/wallet/apple-pass/pass.json` com placeholders em português.
- Cardápio e preços a confirmar com a loja.
- O banco na nuvem precisa receber a migração `20261216000000_programs_roles_and_choices.sql` antes de usar os três cartões em produção.
