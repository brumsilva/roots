# Estudo de requisitos: ponto da equipe, escala e integrações

Status: **implementado** (fase 1 e leitura do Toast) em 23 de dezembro de 2026. Decisões do dono:
- fora da loja **só avisa** o manager;
- a pausa **não é paga**;
- a loja usa o **Toast POS**, com a folha de pagamento num sistema próprio.

O que ficou de fora está na seção 14.

Revisão de 27 de dezembro de 2026 (pedido do dono), que substitui o que vem abaixo onde houver conflito:
- **Só com turno:** só dá para marcar entrada num dia em que a pessoa tem turno na escala (um turno em andamento ou que começa naquele dia em Dublin). Sem turno, a API responde `NO_SHIFT_TODAY` e o app nem mostra o botão. Isso substitui o CLK-RF-05, que permitia marcação "Unscheduled".
- **Sempre com local:** toda marcação (entrada, pausa e saída) leva a leitura do local, e a pausa também guarda as coordenadas. Sem local, a API responde `LOCATION_REQUIRED` e o app pede para ligar a Localização. Isso substitui o CLK-RF-06 e o ponto da seção 6.2 sobre não guardar coordenadas na pausa. As coordenadas continuam sendo apagadas depois de 90 dias.
- **Owner fora do ponto:** owners não marcam ponto (a API responde 403). No app, o owner tem a aba More no lugar de Shift.
- **Log no app:** a aba Shift mostra "My clock log" com as duas últimas semanas: cada marcação com hora e onde foi feita. "Download my log (PDF)" gera no aparelho um PDF A4 no design Roots com todo o histórico (`GET /api/staff/my-punches` sem datas).

Escopo pedido:
- **Ponto pelo app:** a equipe marca entrada, pausa e saída pelo app (clock in, break, clock out).
- **Local:** cada marcação registra onde foi feita.
- **Toast:** dá para compartilhar essas informações com o Toast.
- **Escala:** a pessoa vê o turno atual, os próximos turnos por semana e por mês, e quem está no mesmo turno.
- **Calendário:** a pessoa pode adicionar os turnos ao Google Agenda.

Os IDs deste documento (`CLK-`) seguem o padrão da spec, para que o plano de implementação cite cada requisito.

---

## 1. Resumo e recomendação

1. **O Roots Café Club passa a ser o relógio de ponto.** A API do Toast **não aceita** marcações vindas de fora: o recurso `timeEntries` da Labor API só tem leitura, e uma marcação nasce quando a pessoa bate o ponto num aparelho Toast. A API grava funcionários e turnos agendados, e essa gravação é só para parceiros aprovados. Ver a seção 7.
2. **"Compartilhar com o Toast" vira três coisas possíveis,** em ordem de esforço:
   - **(a) Exportação:** as horas trabalhadas saem num relatório e num CSV para a folha de pagamento. Funciona já, sem o Toast.
   - **(b) Leitura:** com o Standard API Access, que é só leitura e o próprio dono ativa no Toast Web, o app lê do Toast os funcionários, os cargos e as marcações feitas no POS, e mostra tudo junto.
   - **(c) Gravação:** os turnos da escala vão para o Toast (`POST /labor/v1/shifts`), o que exige acesso de parceiro ou uma integração personalizada combinada com o representante do Toast.

   Gravar as marcações no Toast **não é possível pela API pública**. Isso precisa ser confirmado com o representante do Toast antes de prometer ao dono. As perguntas estão na seção 7.5.
3. **O local é registrado só no momento da marcação,** com `When In Use` e sem rastreamento em segundo plano. O que se guarda é a distância até a loja e o resultado ("dentro", "fora" ou "sem sinal"). As coordenadas exatas são apagadas depois de 90 dias. Essa é a leitura de proporcionalidade da DPC irlandesa (seção 6).
4. **Calendário em duas camadas, nenhuma com OAuth:**
   - um botão "Add to calendar" por turno: no iPhone, via EventKit; na web, um link do Google Agenda;
   - uma **assinatura de calendário** (feed ICS com token secreto), que mantém a escala inteira atualizada no Google, no Apple e no Outlook.

   A Google Calendar API com OAuth fica para depois, se o dono quiser sincronização imediata nos dois sentidos.
5. **Lei irlandesa:**
   - pausa de 15 min a cada 4h30 trabalhadas, e de 30 min a partir de 6h;
   - registros de entrada, saída e pausas guardados por **3 anos** (Organisation of Working Time Act 1997, seções 12 e 25).

   O app avisa, e o painel aponta quem ficou sem a pausa.
6. **Estimativa:** cerca de 3 a 4 semanas para a fase 1 (ponto, escala, calendário e relatório), mais 1 a 2 semanas para a leitura do Toast. A gravação de turnos no Toast depende da aprovação do Toast, que não tem prazo publicado.

---

## 2. O que já existe no projeto

| Peça | Onde | O que faz hoje |
|---|---|---|
| Turnos | tabela `shifts` (migração `20261217300000_operations.sql`) | `staff_id`, `location_id`, `starts_at`, `ends_at`, `created_by`. Só existe a escala; não há marcação de ponto. |
| Criar turno | `POST /api/staff/shifts` (MANAGERS), "Add a shift" no painel Team (H19) | O manager cria; ainda não dá para editar nem apagar (H19). |
| Quem está hoje | `onShiftToday()` → `/api/staff/today`, `/api/staff/team` | Aparece em "More" no balcão e em Team no painel. |
| Lojas | tabela `locations` | Nome, endereço e horário. **Sem coordenadas**; hoje há só `CAFE_LATITUDE` e `CAFE_LONGITUDE` no ambiente, usadas no passe da Wallet. |
| Log da equipe | `staff_audit` e `activityLog()` | Registro do que a equipe fez, com nome e hora. |
| App iOS | `ios/RootsLoyalty`, aba More e aba Panel | A sessão da equipe é por cookie; o padrão `PendingOperation` (WEB-05) evita gravar duas vezes. |

O que falta: registro de marcações, coordenadas por loja, vínculo com o Toast, a escala da própria pessoa por semana e por mês, feed de calendário e relatório de horas.

---

## 3. Pessoas e casos de uso

| Pessoa | Precisa de |
|---|---|
| **Barista** | Marcar entrada, pausa e saída em 2 toques; saber o próximo turno; ver com quem trabalha; pôr a escala na agenda. |
| **Manager** | Ver quem já chegou; corrigir uma marcação esquecida, com motivo; ver quem ficou sem pausa; fechar as horas da semana para a folha. |
| **Owner** | Tudo do manager, mais configurar o raio da loja, a integração com o Toast e a retenção dos dados. |

Casos principais:
- **UC1. Chegar e marcar entrada.** A pessoa abre o app, toca em "Clock in", o app pega o local e o servidor grava. A tela mostra "In since 7:28am".
- **UC2. Pausa.** "Start break" e depois "End break". O app lembra da pausa às 4h15 de trabalho.
- **UC3. Saída.** "Clock out" mostra o resumo do dia: horas, pausas e se faltou pausa.
- **UC4. Esqueceu de marcar.** O manager adiciona a marcação com motivo. A original nunca é apagada.
- **UC5. Ver a escala.** Abas "Week" e "Month"; tocar num turno mostra quem está junto e o botão "Add to calendar".
- **UC6. Assinar a escala.** "Add all my shifts to Google Calendar" abre a assinatura; turnos novos aparecem sozinhos.
- **UC7. Fechar a semana.** O manager vê as horas por pessoa, exporta o CSV e, se houver integração, compara com o Toast.

---

## 4. Requisitos funcionais

### 4.1 Ponto

| ID | Requisito |
|---|---|
| CLK-RF-01 | Quatro ações: `clock_in`, `break_start`, `break_end` e `clock_out`. A tela mostra só a próxima ação válida, seguindo esta máquina de estados: **fora** → `clock_in` → **trabalhando**; trabalhando → `break_start` → **em pausa** → `break_end` → **trabalhando**; trabalhando → `clock_out` → **fora**. Em pausa, `clock_out` fecha a pausa e a jornada juntos. |
| CLK-RF-02 | O servidor valida a transição. Uma ação fora de ordem volta 409 com o texto em en-IE ("You’re already clocked in.") e nada é gravado. |
| CLK-RF-03 | **A hora oficial é a do servidor.** A hora do aparelho também é guardada (`device_at`) e só vale para marcações feitas offline (CLK-RF-08). |
| CLK-RF-04 | Toda marcação leva `Idempotency-Key`, como no balcão: tocar de novo após uma queda de rede não duplica (WEB-05 e INV-07). |
| CLK-RF-05 | A marcação se liga ao turno da escala quando começa até 2 h antes ou durante o turno (`shift_id`). Uma marcação sem turno é permitida e marcada como "Unscheduled". |
| CLK-RF-06 | Toda marcação guarda o local (seção 6). **Sem permissão de local, a marcação ainda é gravada**, com resultado `unknown` e um aviso para o manager. Bloquear deixaria a pessoa sem registrar horas trabalhadas, e o registro é obrigação legal. |
| CLK-RF-07 | Uma marcação fora do raio é gravada como `outside`, com a distância. O dono escolhe nos ajustes entre **avisar** (padrão) e **exigir aprovação do manager**. |
| CLK-RF-08 | **Offline:** a marcação entra numa fila no aparelho e vai quando a rede volta, com `device_at`. O servidor aceita o `device_at` se a diferença para a hora do envio for de até 12 h, e a marca como `offline`. |
| CLK-RF-09 | **Saída automática:** uma jornada aberta 4 h depois do fim do turno, ou 16 h depois da entrada sem turno, é fechada com `auto_closed`, e o manager é avisado. O Toast faz o mesmo às 4 h da manhã. |
| CLK-RF-10 | **Correção:** o manager adiciona, ajusta ou anula marcações com motivo de 3 a 200 caracteres. A tabela só cresce: uma correção é uma linha nova que aponta para a anterior, como o INV-01 dos selos. |
| CLK-RF-11 | A pessoa vê as próprias marcações dos últimos 31 dias e pode pedir correção ("Ask for a fix"), o que gera uma tarefa para o manager. |
| CLK-RF-12 | Quem tem o acesso desativado (`staff.active = false`) não marca. Uma sessão aberta recebe 401 na próxima ação (INV-14). |
| CLK-RF-13 | O balcão compartilhado também pode bater ponto. Fica como opção, fora da fase 1; ver a seção 12. |

### 4.2 Pausas e regras legais (Irlanda)

| ID | Requisito |
|---|---|
| CLK-RF-20 | Lembrete local às 4h15 de trabalho sem pausa: "You’re due a break." Às 5h45: "Your 30 minutes are due." |
| CLK-RF-21 | Ao marcar a saída, o resumo mostra as horas trabalhadas, as pausas e, se for o caso, "No break recorded after 4½ hours". |
| CLK-RF-22 | O painel marca as jornadas sem a pausa mínima (15 min depois de 4h30; 30 min a partir de 6h) e as mostra em "Needs you". |
| CLK-RF-23 | Pausa paga ou não paga é ajuste da loja; o padrão é não paga. Vai para o relatório e para o Toast (`TimeEntryBreak.paid`). |
| CLK-RF-24 | **Retenção:** as marcações, sem as coordenadas, ficam guardadas por pelo menos 3 anos (seção 25 da lei de 1997). A exclusão de uma pessoa da equipe não apaga o histórico de horas. |

### 4.3 Escala da pessoa

| ID | Requisito |
|---|---|
| CLK-RF-30 | **Hoje:** o turno de hoje (hora, loja e cargo), o estado do ponto e o tempo trabalhado. |
| CLK-RF-31 | **Próximos:** a lista dos próximos 14 dias, agrupada por dia ("Tomorrow", "Fri 26 Dec"). |
| CLK-RF-32 | **Semana:** de segunda a domingo, com navegação para a semana anterior e a seguinte, e o total de horas previstas e trabalhadas. |
| CLK-RF-33 | **Mês:** uma grade do mês com um ponto em cada dia com turno; tocar no dia mostra os turnos. |
| CLK-RF-34 | **Quem está no meu turno:** quem tem turno que se sobrepõe ao da pessoa. Mostra primeiro nome e inicial, cargo e horário (como o INV-13), sem e-mail nem telefone. |
| CLK-RF-35 | Turnos passados mostram as horas previstas e as marcadas. |
| CLK-RF-36 | Push quando um turno da pessoa é criado, mudado ou cancelado: "New shift: Fri 26 Dec, 7am to 3pm." Pode ser desligado. |
| CLK-RF-37 | Lembrete opcional 1 h antes do turno. |

### 4.4 Calendário

| ID | Requisito |
|---|---|
| CLK-RF-40 | **Um turno:** "Add to calendar". No iPhone, abre o `EKEventEditViewController` (EventKit), que no iOS 17 grava sem pedir acesso à agenda inteira e grava na conta que a pessoa escolher, inclusive uma conta Google. Na web, abre o link do Google Agenda (`calendar.google.com/calendar/render?action=TEMPLATE&text=…&dates=…&ctz=Europe/Dublin&location=…`). |
| CLK-RF-41 | **Escala inteira:** "Subscribe to my shifts". O servidor gera um feed ICS por pessoa, `GET /api/calendar/{token}.ics`, com um token aleatório de 32 bytes guardado só como hash. A web oferece o link de assinatura do Google (`calendar.google.com/calendar/render?cid=…`), e o iPhone abre `webcal://`. |
| CLK-RF-42 | O feed tem só os turnos da pessoa, dos últimos 30 dias aos próximos 90: título "Roots: barista", horário, endereço da loja e `UID` estável (`shift-{id}@roots`). Não traz nomes de colegas, porque um feed vazado não deve expor ninguém. |
| CLK-RF-43 | A pessoa pode **trocar o link** ("Reset calendar link"), o que invalida o anterior. Desativar o acesso de alguém derruba o feed dessa pessoa. |
| CLK-RF-44 | O Google lê feeds assinados em intervalos que ele mesmo controla (costuma levar horas). O texto da tela avisa: "Changes can take a few hours to show in Google Calendar." Uma mudança urgente vai também por push (CLK-RF-36). |

### 4.5 Painel (manager e owner)

| ID | Requisito |
|---|---|
| CLK-RF-50 | **Agora:** quem está trabalhando, em pausa ou atrasado (turno começou há mais de 10 min sem entrada). Na web e na aba Panel do app. |
| CLK-RF-51 | **Horas da semana:** por pessoa e por dia, previstas e marcadas, pausas e alertas (fora do raio, offline, saída automática, sem pausa, corrigida). |
| CLK-RF-52 | **Correção** (CLK-RF-10), com o histórico da marcação visível. |
| CLK-RF-53 | **Exportar CSV** de um período, uma linha por jornada: pessoa, data, entrada, saída, pausas pagas e não pagas, horas, turno e alertas. É o caminho para a folha (Toast Payroll não existe na Irlanda). |
| CLK-RF-54 | **Escala:** criar, mudar e apagar turnos, o que fecha a pendência H19. Toda mudança dispara o push e atualiza o feed. |
| CLK-RF-55 | **Ajustes** (só o owner): coordenadas e raio de cada loja, a política fora do raio (CLK-RF-07), pausa paga ou não, a retenção das coordenadas e a integração com o Toast. |

---

## 5. Modelo de dados proposto

Uma migração nova chamando `public.roots_lock_down()` em cada tabela (AG-02). Nada de editar migrações aplicadas.

```sql
-- Coordenadas por loja (hoje só há CAFE_LATITUDE/LONGITUDE no ambiente).
ALTER TABLE locations ADD COLUMN latitude double precision NULL,
                      ADD COLUMN longitude double precision NULL,
                      ADD COLUMN geofence_m integer NOT NULL DEFAULT 150 CHECK (geofence_m BETWEEN 50 AND 1000),
                      ADD COLUMN toast_restaurant_guid text NULL;

ALTER TABLE staff ADD COLUMN toast_employee_guid text NULL UNIQUE;

-- Marcações: só crescem (roots_append_only, como stock_movements).
CREATE TABLE time_punches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES staff (id),
  location_id uuid NOT NULL REFERENCES locations (id),
  shift_id uuid NULL REFERENCES shifts (id),
  kind text NOT NULL CHECK (kind IN ('clock_in','break_start','break_end','clock_out')),
  at timestamptz NOT NULL,                 -- hora oficial (servidor, ou device_at aceito)
  device_at timestamptz NULL,
  source text NOT NULL CHECK (source IN ('app','offline','manager','auto','counter')),
  -- Local (seção 6). Lat/long são apagadas pela rotina de retenção; o resto fica.
  latitude double precision NULL, longitude double precision NULL, accuracy_m real NULL,
  distance_m integer NULL,
  geofence text NOT NULL CHECK (geofence IN ('inside','outside','unknown')),
  -- Correção: aponta para a marcação que substitui ou anula.
  replaces_id uuid NULL REFERENCES time_punches (id),
  voids boolean NOT NULL DEFAULT false,
  reason text NULL CHECK (reason IS NULL OR length(btrim(reason)) BETWEEN 3 AND 200),
  created_by uuid NOT NULL REFERENCES staff (id),
  idempotency_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX time_punches_staff_at_idx ON time_punches (staff_id, at DESC);

-- Feed de calendário: o token só existe em hash (como staff_invites).
CREATE TABLE calendar_feeds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES staff (id),
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz NULL
);

-- Fila de envio ao Toast, no mesmo molde de wallet_sync_queue (INV-09).
CREATE TABLE toast_sync_queue ( … entity text, entity_id uuid, version int, attempts int, locked_until … );
```

- **As jornadas são derivadas, não gravadas.** Uma view, ou função em `src/server/operations/timesheets.ts`, junta as marcações válidas (sem as anuladas, com as correções aplicadas) em jornadas: entrada, saída, pausas, horas e alertas. É o mesmo princípio de saldo = soma do livro-razão.
- **Regras no banco:** uma jornada aberta por pessoa. A transição é validada numa transação com `SELECT … FOR UPDATE` na última marcação da pessoa (o INV-08 dos selos).
- **Testes em `tests/server.test.ts`:** máquina de estados, idempotência, concorrência (dois toques simultâneos geram uma marcação), correção, saída automática, regra de pausa, offline aceito e recusado, e o feed revogado responde 404.

---

## 6. Local: como registrar sem vigiar

### 6.1 Requisitos

| ID | Requisito |
|---|---|
| CLK-LOC-01 | `CLLocationManager.requestWhenInUseAuthorization()` com o texto en-IE no `Info.plist` (`NSLocationWhenInUseUsageDescription`): "Roots checks you’re at the shop when you clock in, out or take a break. We never track you between taps." |
| CLK-LOC-02 | Uma leitura **por marcação** (`requestLocation()`, precisão `kCLLocationAccuracyNearestTenMeters`, tempo máximo de 8 s). Sem `Always`, sem atualização em segundo plano e sem geofence monitorada pelo sistema. |
| CLK-LOC-03 | Se a pessoa negou a precisão exata (`reducedAccuracy`), grava a precisão reduzida e marca `unknown` quando a margem de erro for maior que o raio. |
| CLK-LOC-04 | O servidor calcula `distance_m` (fórmula de haversine até a loja) e o resultado `geofence`. O app nunca decide sozinho "dentro" ou "fora". |
| CLK-LOC-05 | **Retenção:** latitude e longitude são apagadas depois de 90 dias (o owner pode configurar de 30 a 365). Distância, precisão e resultado ficam junto com a marcação pelos 3 anos. |
| CLK-LOC-06 | A pessoa vê as próprias marcações com o resultado ("At the shop", "120 m away", "No location"), nunca um mapa de onde esteve. |
| CLK-LOC-07 | O manager vê o resultado e a distância. As coordenadas só aparecem para o owner, num registro de auditoria. |
| CLK-LOC-08 | Na App Store, o rótulo de privacidade passa a declarar "Precise Location: App Functionality, linked to the user". |

### 6.2 Base legal e obrigações (GDPR e DPC Irlanda)

- **Base legal:** interesse legítimo (registrar a jornada no lugar de trabalho), com teste de equilíbrio documentado. Consentimento não serve como base numa relação de emprego.
- **DPIA** (avaliação de impacto) antes de ligar a funcionalidade. A DPC trata o rastreamento de funcionários como de alto risco. Proporcionalidade: um registro no momento da marcação, e não um acompanhamento contínuo. O guia da DPC sobre rastreamento de veículos e os resumos de 2026 dizem que acompanhar a pessoa o dia todo quando bastaria um registro de presença dificilmente é necessário, e que monitorar pausas e trajetos tende a ser ilegal.
- **Aviso de privacidade à equipe:** o que se registra, por quê, quem vê, por quanto tempo e como pedir acesso. Mostrado na primeira marcação, e disponível em "More".
- **Nada de local durante a pausa:** a marcação de `break_start` e `break_end` registra só o resultado da geofence, e não as coordenadas. Isso fica como opção do owner, com padrão desligado. Recomendo assim porque é o ponto mais sensível segundo a DPC.

### 6.3 Limites honestos

- Um iPhone com local falsificado (por exemplo, por ferramenta de desenvolvedor) engana o GPS. O app não promete prova antifraude. Prevenções que ajudam e que podem entrar depois:
  - aviso de `CLLocation.sourceInformation.isSimulatedBySoftware`, no iOS 15 ou mais;
  - comparar com o IP da rede da loja;
  - um QR dinâmico no balcão.
- Dentro de uma loja pequena o GPS erra 20 a 60 m. Por isso o raio padrão é de 150 m, e não de 30.

---

## 7. Toast

### 7.1 O que a documentação do Toast confirma

| Recurso | Ler | Gravar | Quem pode |
|---|---|---|---|
| Funcionários (`/labor/v1/employees`) | sim (`labor.employees:read`) | sim (`labor.employees:write`) | Ler: Standard API Access, integração personalizada ou parceiro. Gravar: só parceiro. |
| Cargos (`/labor/v1/jobs`) | sim (`labor:read`) | não documentado | Idem. |
| Turnos agendados (`/labor/v1/shifts`) | sim | sim (`labor.shifts:write`, "Create a shift") | Gravar: parceiro, ou integração personalizada combinada com o Toast. |
| Marcações (`/labor/v1/timeEntries`) | sim, até 30 dias por consulta, com pausas (`breaks`, `paid`) e `shiftReference` | **não** | As marcações nascem no POS do Toast (ou pelo Sling by Toast). |

Mais três fatos que pesam:
- **Standard API Access é só leitura.** O dono ativa no Toast Web (Manage credentials). Precisa ter a permissão Manage Integrations e, fora dos EUA, uma assinatura avulsa.
- **Toast Payroll não existe na Irlanda.** A folha é feita fora do Toast (BrightPay, Thesaurus, CollSoft ou outro), então o que importa para pagar é o CSV (CLK-RF-53).
- **Virar parceiro** passa por candidatura, aprovação de compliance, privacidade, segurança e jurídico, contrato e certificação. O Toast diz que não aceita todos. Para um restaurante só, o caminho é uma integração personalizada pelo representante do Toast.

### 7.2 Opções

| Opção | Como funciona | Prós | Contras |
|---|---|---|---|
| **A. Exportar** | CSV de horas, mais o relatório no painel | Sem dependência; resolve a folha. | Não aparece dentro do Toast. |
| **B. Ler do Toast** (Standard API Access) | Liga cada pessoa ao `employeeGuid` do Toast, lê cargos, e lê as marcações do POS para comparar ou juntar no relatório | O dono ativa sozinho; sem aprovação; útil se parte da equipe ainda bate ponto no POS. | Não leva nada do app para o Toast. |
| **C. Enviar a escala ao Toast** | `POST`/`PUT /labor/v1/shifts` a cada turno criado ou mudado no Roots, com `externalId` `ROOTS:{shift_id}` | A escala aparece nos relatórios de mão de obra do Toast e permite o *clock-in enforcement* no POS. | Precisa de acesso de gravação (parceiro ou integração personalizada); prazo incerto. |
| **D. Enviar marcações ao Toast** | Não há endpoint público | — | **Inviável hoje.** Só com um endpoint não público que o Toast libere, ou via Sling by Toast, cujo caminho Sling → Toast é bidirecional mas sem API de gravação documentada. |

### 7.3 Recomendação

- **Fase 1:** A. A integração com o Toast fica desenhada (campos `toast_*`, fila) mas desligada.
- **Fase 2:** B, assim que o dono criar as credenciais no Toast Web.
- **Fase 3:** C, se o representante do Toast liberar a gravação de turnos.
- **D** só com resposta formal do Toast de que existe um caminho suportado.

### 7.4 Desenho técnico da integração

- **Credenciais:** `TOAST_CLIENT_ID`, `TOAST_CLIENT_SECRET` e `TOAST_API_HOSTNAME`, como sensitive na Vercel (AG-04). O token vem de `POST /authentication/v1/authentication/login` (client credentials) e fica em cache até perto de expirar, como o token do APNs.
- **Vínculo:**
  - `locations.toast_restaurant_guid`, enviado no cabeçalho `Toast-Restaurant-External-ID`;
  - `staff.toast_employee_guid`, escolhido pelo owner numa lista lida do Toast, com sugestão por e-mail.
- **Leitura diária** (Fase 2): funcionários e cargos uma vez por dia, como o Toast recomenda. Marcações por `modifiedStartDate`/`modifiedEndDate` a cada 15 min no horário de funcionamento, numa janela de 2 dias. As jornadas do Toast entram no relatório com a origem "Toast POS".
- **Envio** (Fase 3): fila `toast_sync_queue` no padrão da fila da Wallet, com `version`, backoff de `min(3600, 30·2^(n-1))` s e descarte depois de 10 tentativas. Um turno apagado no Roots é removido no Toast. Erros vão para "Needs you".
- **Fuso:** o Toast trabalha em UTC e tem "business date" com hora de virada. As jornadas do Roots são calculadas em `Europe/Dublin`.
- **Sem variáveis de ambiente, nada é chamado** (o mesmo princípio de Wallet e push).

### 7.5 Perguntas para o representante do Toast

1. Existe um caminho suportado para criar ou ajustar time entries vindas de outro sistema (endpoint privado, Sling by Toast ou importação)?
2. Para um restaurante só na Irlanda, a integração personalizada libera `labor.shifts:write`? Qual o custo e o prazo?
3. O Standard API Access na Irlanda inclui `labor:read` e `labor.employees:read`? Qual o valor da assinatura avulsa?
4. O *clock-in enforcement* do POS funciona com turnos criados pela API?
5. Qual o limite de requisições da Labor API para esse tipo de acesso?

---

## 8. Telas

O handoff atual **não desenha** o ponto nem a escala pessoal. Antes de construir, o design precisa de telas novas no padrão Bramble, uma linha por tela em `02-telas.md`. Proposta:

| Tela (app) | Conteúdo | Observação |
|---|---|---|
| **Shift** (aba nova, no lugar de "More") | Pôster com o estado ("You’re in", "On a break", "Off today"), o botão grande da próxima ação, o tempo trabalhado, "At the shop" ou "120 m away", o turno de hoje e quem está junto. Embaixo, o que hoje está em More: o que eu registrei e as ofertas do dia. | O barista continua com 4 abas, e o manager com 5. |
| **My shifts** | Segmentos "Upcoming", "Week" e "Month"; tocar abre o turno. | Semana de segunda a domingo; fuso de Dublin. |
| **Shift detail** | Data, hora, loja, cargo, quem está junto, "Add to calendar" e as marcações desse turno. | — |
| **Clock summary** | Depois do clock out: horas, pausas e o alerta de pausa. | Animação curta do mascote, com Reduce Motion respeitado. |
| **Calendar subscription** | "Subscribe in Google Calendar", "Subscribe on this iPhone" e "Reset link". | — |
| Painel **Who’s in** e **Timesheets** | Web e aba Panel. | Na web, Timesheets entra em Team. |

Copy en-IE no tom do design system. Exemplos: "Clock in", "Start break", "Back from break", "Clock out", "You’re in since 7:28am", "You’re 120 m from the shop. We’ll tell the manager."

---

## 9. API proposta

| ID | Rota | Quem | Corpo e resposta |
|---|---|---|---|
| CLK-API-01 | `GET /api/staff/clock` | qualquer staff | Estado atual, jornada aberta, turno de hoje e quem está junto. |
| CLK-API-02 | `POST /api/staff/clock` | qualquer staff | `{kind, latitude?, longitude?, accuracy?, deviceAt?}` com `Idempotency-Key`. Devolve o novo estado, `geofence` e `distance`. 409 na transição inválida. |
| CLK-API-03 | `GET /api/staff/my-shifts?from&to` | qualquer staff | Turnos da pessoa, até 62 dias por consulta, com colegas sobrepostos (primeiro nome e inicial). |
| CLK-API-04 | `GET /api/staff/my-punches?from&to` | qualquer staff | As marcações da pessoa, com o resultado do local e sem coordenadas. |
| CLK-API-05 | `POST /api/staff/calendar-feed` | qualquer staff | Cria ou troca o link; devolve a URL uma única vez. |
| CLK-API-06 | `GET /api/calendar/[token]` | público, com token | `text/calendar`, `Cache-Control: private, max-age=900`; 404 se revogado. Rate limit por token. |
| CLK-API-07 | `GET /api/staff/timesheets?from&to&staffId?` | MANAGERS | Jornadas com alertas. |
| CLK-API-08 | `POST /api/staff/punches` | MANAGERS | Adicionar, corrigir ou anular, com `reason`. |
| CLK-API-09 | `GET /api/staff/timesheets.csv?from&to` | MANAGERS | `Content-Disposition: attachment`. |
| CLK-API-10 | `PATCH` e `DELETE /api/staff/shifts/[id]` | MANAGERS | Fecha a pendência H19. |
| CLK-API-11 | `GET` e `PATCH /api/staff/settings/clock` | owner | Raio, política, pausa paga, retenção e Toast. |

Regras transversais:
- As rotas de staff chamam `requireStaff([...roles])` explícito (AG-03).
- Uma pessoa só lê as próprias marcações e turnos; o manager lê todos.
- Nenhum dado pessoal vai em URL (AG-04). O token do feed é aleatório e não identifica ninguém sem o banco.
- Os campos novos são opcionais, e os antigos ficam (AG-06).

---

## 10. Requisitos não funcionais

| ID | Requisito |
|---|---|
| CLK-NF-01 | Marcar ponto em até 2 toques e 3 s com rede boa; o local tem no máximo 8 s, e depois disso a marcação vai como `unknown`. |
| CLK-NF-02 | Offline: a fila sobrevive ao fechamento do app (UserDefaults ou arquivo), com a mesma chave de idempotência. |
| CLK-NF-03 | Acessibilidade: botões de 44 pt ou mais, VoiceOver ("Clock in. You’re at the shop."), Dynamic Type e Reduce Motion. |
| CLK-NF-04 | Hora sempre no fuso `Europe/Dublin`, inclusive na troca de horário de verão. Uma jornada que atravessa a meia-noite pertence ao dia da entrada. |
| CLK-NF-05 | Auditoria: toda correção fica no log da equipe (`staff_audit`), com quem e por quê. |
| CLK-NF-06 | Sem dependência nova no app (EventKit e CoreLocation são da Apple) e nenhuma pesada no servidor. O ICS é gerado à mão, com cerca de 60 linhas e testes. |
| CLK-NF-07 | Bateria: nenhuma atualização de local fora do momento da marcação. |

---

## 11. Casos de borda

- **Esquecer a saída:** CLK-RF-09 fecha a jornada, e o manager corrige com motivo.
- **Dois aparelhos:** a mesma pessoa no iPhone e na web; a regra de uma jornada aberta e o `FOR UPDATE` resolvem.
- **Turno trocado no meio do dia:** a marcação continua ligada ao turno original. O relatório mostra a diferença.
- **Turno que cruza a meia-noite**, e a troca de horário de verão no último domingo de março e de outubro: os testes cobrem as duas.
- **Pessoa desativada no meio da jornada:** a jornada é fechada automaticamente às 23:59, com alerta.
- **Loja sem coordenadas:** todas as marcações ficam `unknown`, e o painel pede para configurar.
- **Sem permissão de local, ou precisão reduzida:** CLK-RF-06 e CLK-LOC-03.
- **Relógio do aparelho errado:** vale a hora do servidor, e o `device_at` só é aceito offline dentro de 12 h.
- **Feed de calendário vazado:** "Reset link"; o feed não tem colegas nem dados pessoais além do horário.

---

## 12. Decisões que dependem do dono

1. **Fora do raio:** só avisar (recomendado) ou exigir aprovação?
2. **Pausa:** paga ou não paga? Registrar local na pausa? (Recomendado: não.)
3. **Retenção das coordenadas:** 90 dias está bom?
4. **Toast:** você usa ou vai usar o Toast POS na loja? A equipe bate ponto hoje no POS? Topa abrir o pedido ao representante (seção 7.5)?
5. **Folha de pagamento:** qual sistema (BrightPay, Thesaurus…)? O CSV pode seguir o formato dele.
6. **Ponto no balcão compartilhado** (CLK-RF-13): quer um modo "bater ponto com PIN" no aparelho da loja?
7. **Lembretes por push** antes do turno e na pausa: ligados por padrão?

---

## 13. Fases e estimativa

| Fase | Entrega | Estimativa |
|---|---|---|
| 0 | Design das telas da seção 8 no handoff; DPIA e aviso de privacidade | 1 semana (design e dono) |
| 1 | Migração, `time_punches` e jornadas, API CLK-API-01 a 10, aba Shift no app, My shifts (semana e mês), quem está junto, "Add to calendar", feed ICS, Timesheets e CSV no painel, testes | 3 a 4 semanas |
| 2 | Toast leitura (Standard API Access): vínculo de pessoas, cargos e marcações do POS no relatório | 1 a 2 semanas, depois das credenciais |
| 3 | Toast gravação de turnos (opção C) | 1 semana de código, mais o prazo do Toast |
| Depois | Google Calendar API com OAuth (dois sentidos), ponto com PIN no balcão, QR dinâmico antifraude | sob demanda |

---

## Fontes

Toast:
- [Labor API (OpenAPI)](https://doc.toasttab.com/openapi/labor/overview/)
- [Getting time entries for employees](https://doc.toasttab.com/doc/devguide/apiGettingTimeEntriesForEmployees.html)
- [Time entries and breaks](https://doc.toasttab.com/doc/platformguide/platformShiftsTimeEntriesAndBreaks.html)
- [Create a shift](https://doc.toasttab.com/openapi/labor/operation/shiftsPost/)
- [Adding a shift and assigning it](https://doc.toasttab.com/doc/devguide/apiAddingAShiftAndAssigningIt.html)
- [Building a shift scheduling integration](https://doc.toasttab.com/doc/cookbook/apiIntegrationChecklistShift.html)
- [API overview: writes are for partner integrations](https://doc.toasttab.com/doc/devguide/apiOverview.html)
- [API scopes](https://doc.toasttab.com/doc/devguide/apiScopes.html)
- [Standard API Access (read-only)](https://support.toasttab.com/en/article/Standard-API-Access)
- [Standard API access requirements](https://doc.toasttab.com/doc/devguide/devApiAccessRequirements.html)
- [Integration partnership process](https://doc.toasttab.com/doc/devguide/integrationDevProcess.html)
- [Time Entry Management Overview](https://support.toasttab.com/en/article/Time-Entry-Management-Overview)
- [Sling by Toast: time clock](https://support.toasttab.com/en/article/Sling-by-Toast-Configure-Time-Clock-and-Time-Entries)
- [Product availability in Ireland](https://support.toasttab.com/en/article/Toast-Product-Availability-in-Australia-Canada-Ireland-and-the-United-Kingdom)

Lei e privacidade:
- [Organisation of Working Time Act 1997, s. 12 (breaks)](https://www.irishstatutebook.ie/eli/1997/act/20/section/12/enacted/en/index.html)
- [Revised Act](https://revisedacts.lawreform.ie/eli/1997/act/20/revised/en/html)
- [WRC Code of Practice on records](https://workplacerelations.ie/en/what_you_should_know/codes_practice/cop8)
- [DPC: Employer Vehicle Tracking](https://www.dataprotection.ie/sites/default/files/uploads/2020-09/Employer%20Vehicle%20Tracking_May2020.pdf)
- [DPC guidance](https://dataprotection.ie/en/dpc-guidance)
- [Law Society Gazette, 2026: limits on tracking workers](https://lawsociety.ie/gazette/top-stories/2026/march/hard-limits-on-a-bosss-right-to-track-workers)

Calendário:
- [Google Calendar: links "add event" (unofficial reference)](https://github.com/InteractionDesignFoundation/add-event-to-calendar-docs/blob/master/services/google.md)
- [Subscribe link for an ICS feed in Google Calendar](https://til.simonwillison.net/ics/google-calendar-ics-subscribe-link)

---

## 14. O que foi implementado

| Parte | Onde |
|---|---|
| Migração (marcações só crescem, coordenadas e raio da loja, feed de calendário, vínculo com o Toast) | `supabase/migrations/20261223000000_time_clock.sql` |
| Regras puras (sessões, pausa da lei de 1997, timer de 15 ou 30 min, geofence, ICS, CSV) | `src/lib/clock.ts`, testes em `tests/clock.test.ts` |
| Dados e regras no servidor (transição validada com lock, idempotência, offline, saída automática, correções, quem está dentro, escala com colegas, feed) | `src/server/operations/clock.ts`, testes em `tests/server.test.ts` |
| Rotas | `/api/staff/clock`, `/api/staff/my-shifts`, `/api/staff/my-punches`, `/api/staff/calendar-feed`, `/api/calendar/[token]`, `/api/staff/whos-in`, `/api/staff/timesheets` (+ `/csv`), `/api/staff/punches`, `/api/staff/settings/clock`, `/api/staff/toast` (+ `/link`) |
| Toast POS, só leitura e inerte sem variáveis | `src/server/toast.ts`; o vínculo das pessoas fica em Settings, e as horas do POS aparecem ao lado das do app em Team e no CSV |
| App: aba **Shift** (no lugar de More) | `ios/RootsLoyalty/RootsLoyalty/Features/Shift/` |
| Timer da pausa | Começa sozinho em "Start break": 30 min num dia de mais de 6 h, senão 15, com troca manual. Aparece como contagem regressiva na tela, como Live Activity na tela bloqueada e na Dynamic Island (target `RootsBreakTimer`) e como notificação 2 min antes e no fim. |
| Painel | Team (web) mostra quem está dentro, as horas da semana, os alertas, o CSV e as correções. Settings (web) tem o local da loja e o vínculo com o Toast. Team no app mostra quem está dentro agora. Overview, no web e no app, tem os alertas de ponto em "Needs you". |

Ficaram para depois:
- o ponto no navegador do balcão (`/staff/counter`);
- o modo PIN no aparelho da loja (CLK-RF-13);
- os lembretes antes do turno e o push de turno novo (CLK-RF-36 e 37), que dependem do push para a equipe;
- a edição e exclusão de turnos (CLK-API-10);
- um papel "chef": hoje existem owner, manager e barista. O app novo já decodifica um papel desconhecido sem quebrar, mas o app antigo instalado não.

