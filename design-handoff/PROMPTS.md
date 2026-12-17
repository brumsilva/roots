# Textos para o Claude Code

Cole um por vez. Para as fases maiores, comece no modo de planejamento e aprove o plano antes do código.

## Antes de tudo

```text
Leia CLAUDE.md e a pasta design-handoff: README, 01 a 06 e as imagens Main, StampIn, BalcaoConfirmar e PainelGeral em screens.
Depois compare 04-regras-e-api.md com o código atual e me diga, sem mudar nada:
1. o que no plano não bate com o código;
2. quais decisões de 06-decisoes-abertas.md ainda bloqueiam a fase 1 ou a 2;
3. os riscos de quebrar o app que já existe.
Rode npm run lint, npm run db:start, npm test e npm run build e mostre o resultado de partida.
```

## Fase 1

```text
Faça só a fase 1 de design-handoff/05-plano.md.
Traga tokens, fontes, SVG e ícone para o iOS e a web, e crie os componentes de 01-design-system.md.
Junte design-handoff/assets/ios/Assets.xcassets ao catálogo existente sem apagar nada.
Não mude regras, rotas nem banco. Monte uma tela de exemplo dos componentes e compare com as imagens de screens.
No fim, liste o que você não conseguiu verificar.
```

## Fase 2

```text
Faça só a fase 2. Comece pelos testes novos listados no plano e mostre que eles falham.
Use design-handoff/database/01_programs.sql como rascunho de uma migração nova; revise antes de adotar.
As respostas atuais da API precisam continuar iguais para o app antigo, e os testes existentes não podem ser editados.
```

## Fase 3

```text
Faça só a fase 3, uma tela por commit, nesta ordem: Main, Cartao, StampIn, Premios, Atividade, CardReady, PushAsk.
Para cada uma, leia a imagem e o arquivo em source, implemente todos os estados da tabela e compare com a imagem.
Em StampIn, siga os tempos de 03-animacoes.md e cubra os dois gatilhos: push e consulta com o QR aberto.
```

## Fase 4

```text
Faça só a fase 4. Priorize velocidade de uso no balcão.
Mantenha PendingOperation e a chave de idempotência em compra, resgate e correção, agora com vários programas.
```

## Fase 5

```text
Faça só a fase 5, em dois pull requests: primeiro papéis, convite e nova senha; depois Apple, Google e dados da conta.
Use design-handoff/database/02_accounts.sql como rascunho. O provedor de e-mail está em 06-decisoes-abertas.md; se não estiver respondido, pergunte.
No fim, faça uma revisão de segurança das rotas novas: token, limite de tentativas, vazamento de existência de conta e papel.
```

## Fase 6 a 9

```text
Faça só a fase <número> de design-handoff/05-plano.md.
Leia as telas dessa fase em 02-telas.md, proponha a migração e as rotas, e espere minha aprovação antes do código.
```

## Para revisar qualquer fase

```text
Revise este branch contra design-handoff como se outra pessoa tivesse escrito.
Compare cada tela alterada com a imagem em screens e aponte diferenças de espaço, cor, texto e estado que falte.
Confira as "Regras que não mudam" do CLAUDE.md e os critérios de "Pronto quando". Não corrija ainda: liste por gravidade.
```
