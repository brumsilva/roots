# Roots Café Club: pacote de handoff

Tudo que o Claude Code precisa para construir o design no repositório `brumsilva/roots-cafe-club`.

## Como usar

1. Abra o repositório atualizado e crie um branch: `git switch -c design/fase-1`.
2. Copie esta pasta inteira para a raiz, com o nome `design-handoff`.
3. Copie `design-handoff/CLAUDE.md` para a raiz do repositório. O repositório ainda não tem um `CLAUDE.md`.
4. Responda `06-decisoes-abertas.md`. As três primeiras bloqueiam fases.
5. Abra o Claude Code na raiz e cole o primeiro texto de `PROMPTS.md`.
6. Faça uma fase por branch e por pull request. Revise e teste antes de pedir a próxima.

As fases 3 a 5 mexem no app iOS e precisam de um Mac com Xcode para compilar e testar.

## O que tem aqui

| Arquivo | Para quê |
|---|---|
| `CLAUDE.md` | Regras que o Claude Code lê em toda sessão |
| `PROMPTS.md` | Textos prontos, um por fase |
| `01-design-system.md` | Cores, tipos, formas, componentes, texto e acessibilidade |
| `02-telas.md` | Cada tela, o arquivo que ela muda, os dados e os estados |
| `03-animacoes.md` | Tempos, curvas e o passo a passo do selo novo |
| `04-regras-e-api.md` | Regras de negócio, dados e contratos da API |
| `05-plano.md` | Fases, dependências e critérios de aceite |
| `06-decisoes-abertas.md` | O que só você pode decidir |
| `database/` | Rascunhos de migração, testados sobre o schema atual |
| `tokens/` | Cores e medidas em JSON, CSS e Swift |
| `assets/` | Mascote, ícone, selos, produtos e catálogo iOS |
| `fonts/` | As quatro fontes, com a licença OFL. Mantenha os arquivos `OFL-*.txt` junto delas. |
| `screens/` | Imagem de cada tela |
| `source/` | O design em HTML, para medidas e textos exatos. Não abre sozinho no navegador; para navegar, use o canvas. |

O canvas é a referência visual: https://claude.ai/artifact/AVBahBXmFLBuv8D8ZEePwc. Se ele mudar depois de hoje, este pacote fica para trás.

## O que foi conferido e o que não foi

- As duas migrações de `database/` rodaram em um PostgreSQL de teste, depois das migrações atuais e com dados de exemplo.
- As telas foram renderizadas com as fontes reais, e os principais cliques do protótipo foram testados.
- `RootsTokens.swift` não foi compilado. Nada foi testado em iPhone.
- O repositório foi lido no commit `4a178c9`. Em uma cópia dele, com este pacote dentro, `npm run lint` e a checagem de tipos passaram. Os testes com banco não foram rodados, porque pedem Docker.
