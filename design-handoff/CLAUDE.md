# Roots Café Club

@AGENTS.md

O design aprovado está em `design-handoff/`. Antes de mudar qualquer tela, leia `design-handoff/01-design-system.md`, a linha da tela em `02-telas.md`, a imagem em `screens/` e o arquivo em `source/`.

## O projeto

- Servidor: Next.js 16, React 19, TypeScript, `pg` e zod. O Supabase é só o PostgreSQL; nenhum app fala direto com ele.
- App iOS: SwiftUI, iOS 17 ou mais novo, em `ios/RootsLoyalty`. O cliente e a equipe usam o mesmo app.
- Verificar: `npm run lint`, `npm run db:start`, `npm test` e `npm run build`. O CI roda os quatro.

## Regras que não mudam

- O saldo é a soma de `loyalty_events`. Nunca grave saldo em coluna, nunca edite nem apague um evento.
- Toda escrita de selo recebe chave de idempotência. Repetir a mesma chave não conta duas vezes.
- Só a sessão da equipe dá ou tira selos. Mostrar o QR não concede nada.
- Corrigir saldo é de gerente ou dono, com motivo. Confira o papel na rota, não só na tela.
- Cada mudança de banco é um arquivo novo em `supabase/migrations`, com RLS ligado e `REVOKE` para `anon` e `authenticated`. Não edite migração aplicada.
- Push, Wallet e e-mail saem depois da resposta, por fila. Uma falha neles nunca desfaz o selo.
- Versões antigas do app continuam funcionando: acrescente campos às respostas, não renomeie nem remova.

## Design

- Todo texto que o cliente ou a equipe lê é em inglês da Irlanda, inclusive erros da API e push. Hoje há textos em português; troque ao tocar em cada arquivo. Os documentos seguem em português.
- Use os tokens. Nada de cor solta, gradiente, brilho ou vidro. A marca é chapada, como adesivo impresso.
- Uma cor por cartão: café é blush, bowls é berry, sanduíches é peach. Prêmio pronto é terracotta.
- Use os SVG do mascote. Não redesenhe, não ponha rosto e não gere variações.
- Alvo de toque de 44 pt ou mais, contraste de 4,5:1 e suporte a Dynamic Type, VoiceOver e Reduzir Movimento.
- Nome, saldo e preço vêm da API. "Marina", "Ana" e os números das imagens são exemplos.

## Trabalho

- Uma fase de `05-plano.md` por vez. Não adiante a próxima.
- Se algo depende de `06-decisoes-abertas.md`, pergunte em vez de supor.
- Escreva o teste junto com a regra de negócio. Não altere um teste existente só para ele passar.
- `docs/roots-cafe-club-visual-identity.md` descreve a identidade antiga, do livro e da xícara. Vale `design-handoff/`.
