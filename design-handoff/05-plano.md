# Plano de construção

Uma fase por branch e por pull request. Cada uma termina com `npm run lint`, `npm test` e `npm run build` passando e, se tocar no iOS, com o app compilando.

## O corte para o piloto

**Fases 1 a 5 bastam para abrir o piloto.** Elas entregam os três cartões, a animação, o balcão e contas seguras. Menu, campanhas, painel completo e estoque podem esperar o uso real mostrar o que falta. O painel atual continua no ar até a fase 7.

| Fase | Nome | Depende de |
|---|---|---|
| 1 | Base visual | Nenhuma |
| 2 | Três cartões no servidor | Fase 1 pode andar em paralelo |
| 3 | App do cliente | Fases 1 e 2 |
| 4 | Balcão | Fases 1 e 2 |
| 5 | Contas e papéis | Fase 2 |
| 6 | Menu, ofertas e avisos | Fases 3 e 5 |
| 7 | Painel | Fases 5 e 6 |
| 8 | Operação da loja | Fase 7 |
| 9 | Web do cliente e Wallet | Fases 2 e 5 |
| 10 | Antes de publicar | Todas as que forem ao ar |

## Fase 1: Base visual

**Construir:** Tokens, fontes, SVG e ícone no iOS e na web. Componentes: onda, cabeçalho, botões, chip, campo, selo, mascote e menu. Troque `RootsTheme` e as variáveis de `globals.css`.

**Pronto quando:** O app compila com o ícone novo. Uma tela de exemplo em cada lado mostra todos os componentes e bate com as imagens. Nenhuma regra mudou e os testes atuais passam.

## Fase 2: Três cartões no servidor

**Construir:** Migração `01_programs`, `loyalty.ts` por programa, rotas estendidas, papel ainda sem mudança.

**Pronto quando:** Os testes atuais passam sem edição. Testes novos: compra com três programas é atômica; repetir a chave não duplica nenhum; resgate de um cartão não toca nos outros; 12 cafés viram 1 prêmio e sobram 2; regra nova não muda cartão em andamento; selos antigos contam como café; o formato antigo da API responde igual.

## Fase 3: App do cliente

**Construir:** Home, Card, selo novo, Rewards, histórico e cartão pronto. O menu ganha os cinco itens finais; Menu mostra um estado simples até a fase 6. Textos em inglês.

**Pronto quando:** Um selo registrado no balcão abre a animação em até 5 segundos, com push ligado ou desligado, uma única vez. Funciona com Reduzir Movimento, VoiceOver, texto grande, iPhone SE e sem internet.

## Fase 4: Balcão

**Construir:** Escanear, confirmar com os três produtos, resgatar, corrigir e Mais.

**Pronto quando:** Registrar um café leva 2 toques depois da leitura. Perder a resposta e tentar de novo não conta duas vezes. A câmera negada tem saída.

## Fase 5: Contas e papéis

**Construir:** Migração `02_accounts`, papéis, convite, nova senha, Apple e Google, editar, baixar e apagar dados. Primeiro envio de e-mail.

**Pronto quando:** Barista recebe 403 ao corrigir saldo pela API. Link de senha usado ou vencido não funciona. Vincular Google a uma conta existente não duplica. Apagar a conta invalida o QR.

## Fase 6: Menu, ofertas e avisos

**Construir:** Produtos com alérgenos, ofertas com regra, campanhas com fila e central de avisos.

**Pronto quando:** Selo em dobro sai do servidor e respeita o limite por pessoa. Ninguém recebe fora do horário, sem aceite ou acima do limite. Produto sem alérgeno confirmado manda perguntar.

## Fase 7: Painel

**Construir:** As telas de gestão, menos estoque e tarefas.

**Pronto quando:** Cada rota confere o papel. Publicar regra cria versão. Funciona em 1440, 1024 e 768 px, com teclado.

## Fase 8: Operação da loja

**Construir:** Estoque, receitas, turnos e tarefas.

**Pronto quando:** Uma venda baixa os ingredientes da receita. A contagem cria movimento, não sobrescreve.

## Fase 9: Web do cliente e Wallet

**Construir:** Página inicial, cadastro, cartão no navegador e os três saldos no passe.

**Pronto quando:** Um Android sem o app cria conta, mostra o QR e vê o selo novo entrar.

## Fase 10: Antes de publicar

**Construir:** Teste em iPhone real, textos, privacidade, App Store e carga.

**Pronto quando:** A lista de publicação abaixo está completa.

## Lista de publicação

- [ ] Login da Apple funcionando ao lado do Google
- [ ] Exclusão de conta dentro do app
- [ ] Política de privacidade publicada e formulário de privacidade da App Store preenchido
- [ ] `API_BASE_URL` de Release com HTTPS
- [ ] APNs de produção, testado em aparelho real
- [ ] Provedor de e-mail com dados na UE e domínio verificado
- [ ] Banco na UE, com backup testado
- [ ] Fotos originais no lugar dos recortes do vídeo
- [ ] Alérgenos confirmados pela cozinha
- [ ] Horários, endereços e preços reais
- [ ] Nenhum dado de exemplo em produção
