# CLAUDE.md: guia do projeto

Este arquivo explica o projeto em poucas linhas, para pessoas e para o Claude Code. Leia antes de mudar o código.

## O que é

**Open your mind** é um app de mesa (Electron) que junta **Reuniões** (gravar, transcrever, separar quem falou), **Agenda do Google**, **Kanban** e **Notas**. É **100% local**: os dados ficam num SQLite na pasta `dados/`, sem servidor e sem nuvem.

## As 5 regras de ouro

1. **Nada do usuário vai para o Git.** `dados/`, `backups/`, `modelos/`, `*.db` e áudios nunca entram em commit. Existe uma trava em `.githooks/pre-commit`: não a desligue.
2. **Nada sai do computador.** Não adicione telemetria, analytics, login nem chamadas a APIs na nuvem. As únicas conexões de rede são para baixar os modelos (`npm run modelos`) e para ler a agenda que o usuário colou.
3. **Tudo em português do Brasil:** nomes no código (`criarCartao`, `reunioes`, `agenda`), comentários e textos da tela. Linguagem simples, sem jargão.
4. **Kanban é manual.** O app nunca cria cartões sozinho, nem a partir de reuniões.
5. **O "endereço secreto" da agenda é uma senha.** Ele fica só no banco local. Na tela, mostre a versão mascarada; nunca o escreva em logs.

## Como o código está organizado

```
src/
├── main/       "motor" do app (Node): janela, banco, gravação, transcrição, agenda   → veja src/main/CLAUDE.md
├── preload/    ponte segura entre a tela e o motor (window.api)
├── renderer/   a tela (React + Tailwind)                                             → veja src/renderer/CLAUDE.md
└── shared/     tipos e listas de métodos usados pelos dois lados
drizzle/        migrações do banco (geradas, vão junto com o app)
scripts/        baixar modelos, gerar ícones
resources/      ícones do app e da barra do sistema
```

## Como uma função nova chega na tela (o caminho de sempre)

1. **Tipo e lista de métodos** em `src/shared/` (ex.: `AgendaApi` + `METODOS_AGENDA` em `shared/agenda.ts`).
2. **Implementação** em `src/main/` (ex.: `agendaApi` em `main/agenda.ts`).
3. **Registro no motor** em `src/main/index.ts`: um laço cria `ipcMain.handle('area:metodo', …)` para cada método.
4. **Ponte** em `src/preload/index.ts`: `ponte('area', METODOS_…)`.
5. **Tipo do `window.api`** em `src/shared/api.ts`.
6. **Na tela:** `await window.api.area.metodo(...)`.

Para avisar a tela que algo mudou, o motor manda `webContents.send('area:mudou')` e a tela escuta com `window.api.area.aoMudar(cb)`.

## Banco de dados

- SQLite (better-sqlite3) + Drizzle ORM. As tabelas ficam em `src/main/db/schema.ts`.
- Mudou o schema? Rode `npm run db:gerar` e confira o `.sql` novo em `drizzle/`. As migrações rodam sozinhas quando o app abre.
- **Nunca edite uma migração que já foi commitada.** Crie outra.
- A busca usa tabelas FTS5 (`notas_fts`, `reunioes_fts`), criadas à mão nas migrações.

## Comandos

| Comando | Para quê |
|---|---|
| `npm install` | Instala tudo (e ativa a trava do Git) |
| `npm run dev` | App em modo desenvolvimento |
| `npm run abrir:mac` | Compila e abre no Mac **mantendo as permissões de áudio** (use este para testar gravação) |
| `npm run app:mac` | Gera o `Open your mind.app` em `dist/` (assinatura local, sem certificado da Apple) |
| `npm run typecheck` | Confere os tipos: **rode sempre antes de terminar** |
| `npm run build` | Compila: **rode sempre antes de terminar** |
| `npm run db:gerar` | Gera migração após mudar o schema |
| `npm run modelos` | Baixa os modelos de transcrição (~620 MB) para `modelos/` |
| `npm run modelos:resumo` | Baixa também o modelo de resumo (5,7 GB, opcional) |

## Testando sem bagunçar os dados reais

Variáveis de ambiente para testes (`OYM_CAPTURA` e `OYM_JS` só funcionam em desenvolvimento):

- `OYM_PASTA_BASE=/uma/pasta/de/teste`: usa outra pasta de dados (não mexe em `dados/`).
- `OYM_PAGINA=reunioes`: abre direto numa tela (`inicio`, `kanban`, `notas`, `reunioes`, `configuracoes`).
- `OYM_CAPTURA=/tmp/tela.png`: abre, tira uma foto da janela e fecha.
- `OYM_JS="..."`: roda um código na tela antes da foto. O resultado aparece no terminal.

O app só abre **uma cópia por vez**. Com `OYM_PASTA_BASE`, a cópia de teste usa outra pasta interna (`.app-interno` dentro da pasta de teste), então dá para testar **sem fechar** o app que a pessoa está usando. Sem `OYM_PASTA_BASE`, feche o app antes.

**App instalado:** ele lembra onde ficam os dados em `~/Library/Application Support/Open your mind/onde-estao-os-dados.json` e procura os modelos em `modelos/` ao lado de `dados/`.

## Antes de terminar uma mudança

- [ ] `npm run typecheck` e `npm run build` passam.
- [ ] Testou com uma pasta de teste (`OYM_PASTA_BASE`), não com os dados reais.
- [ ] Textos novos em português simples.
- [ ] Nenhum arquivo de `dados/`, `backups/` ou `modelos/` no commit.
- [ ] Se mudou algo que o usuário vê, atualize o `README.md`.
