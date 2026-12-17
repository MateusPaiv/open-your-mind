# Open your mind

App pessoal para **Reuniões, Kanban e Notas**, com tudo salvo no seu próprio computador.

> Status: **Fase 3 concluída** — Agenda do Google, Reuniões (gravação, transcrição e separação de pessoas), Kanban e Notas. Próxima: "Quem é quem" (Fase 4).

## O que já faz

**Kanban**
- Quadros por projeto (o "Caixa de entrada" já vem pronto), com cor, arquivar e excluir
- Colunas Ideias → Backlog → A fazer → Fazendo → Feito: renomear (duplo clique), reordenar arrastando, criar e excluir
- Cartões com prazo, prioridade, etiquetas, checklist e descrição; arraste entre colunas
- Filtros por texto, etiqueta, prioridade e prazo; cartões arquivados
- Coluna "Feito" marca o cartão como concluído (configurável em qualquer coluna)

**Notas**
- Pastas e subpastas, notas fixadas, lixeira (30 dias)
- Editor com títulos, listas, checklist, citação e links; salva sozinho
- **Nota do dia** com modelo editável (Configurações)
- Links entre notas digitando `[[` + "Mencionada em" no rodapé; renomear atualiza os links
- `#etiquetas` no texto, busca que ignora acentos

**Início e barra do sistema**
- Nota do dia, ideia rápida, **Minha semana** (prazos dos próximos 7 dias) e notas recentes
- Ícone na barra do sistema: **Nova ideia…**, **Nota do dia**, **Minha semana**

**Reuniões**
- **Gravar reunião** pela tela Reuniões ou pelo ícone na barra do sistema; o tempo aparece ao lado do ícone
- Grava **você** (microfone) e **a chamada** (som do computador) separados — use fones
- Continua gravando com a janela fechada; se o app fechar no meio, nada se perde
- Ao parar, transcreve sozinho no seu computador (português, espanhol e inglês) e separa **Pessoa 1, Pessoa 2…** — dá para renomear
- Player: clique no horário de uma fala para ouvir dali; velocidade até 2×
- **Anotações** da reunião (viram uma nota em Notas → Reuniões, com `[[links]]`)
- Busca em tudo o que foi dito; copiar transcrição; excluir só o áudio para liberar espaço

**Agenda (Google, só leitura)**
- Conecta pelo **Endereço secreto no formato iCal** (Configurações → Agenda); atualiza a cada 5 min
- **Próximas reuniões** no Início e na tela Reuniões, com **Entrar** (abre o Meet) e **Entrar e gravar**
- A gravação pega sozinha o **título e os participantes** do evento do horário; dá para trocar ou desligar depois
- Participantes viram sugestões ao renomear "Pessoa 1" e entram na busca ("reuniões com a Ana")
- Aviso antes da reunião (clique = entrar e gravar) e aviso para parar a gravação quando a reunião passou do fim

## Transcrição: o que cada máquina precisa

Tudo roda no próprio computador, sem internet. No Mac:

```bash
brew install whisper-cpp
npm run modelos
```

`npm run modelos` baixa para a pasta `modelos/` (~620 MB, fora do Git): o modelo de transcrição, o detector de fala e os dois modelos de separação de pessoas. No Windows isso vem na Fase 7.

Áudio ocupa ~115 MB por hora de reunião (dois canais). As gravações ficam em `dados/audios/`.

**Permissões no Mac:** abra o app com `npm run abrir:mac` (não com `npm run dev`) para as permissões de microfone e de áudio do sistema ficarem no nome do app (*Electron*).

## Como rodar

Precisa do [Node.js](https://nodejs.org) 22 ou mais novo.

```bash
npm install
npm run dev
```

Na primeira vez, o Electron baixa o próprio executável. Se o `npm` avisar sobre scripts de instalação bloqueados, rode:

```bash
npm install-scripts approve esbuild better-sqlite3 electron-winstaller
```

## Onde ficam os seus dados

```
open-your-mind/
├── dados/        ← seus dados (banco.db + áudios). NUNCA vai para o GitHub
└── backups/      ← backups automáticos. NUNCA vai para o GitHub
```

- Rodando da pasta do projeto (`npm run dev`), os dados ficam **dentro dela**.
- Com o app instalado (`.dmg` / `.exe`), ele pergunta no primeiro uso onde criar essas pastas.

### Levar para outro computador
1. Feche o app (inclusive pelo ícone na barra do sistema → **Sair**).
2. Copie a pasta `dados/` (e, se quiser, `backups/`) para o outro computador.
3. Abra o app lá. Se a versão for mais nova, o formato dos dados é atualizado sozinho.

### Proteção contra envio ao GitHub
- `dados/`, `backups/` e arquivos `.db` estão no `.gitignore`.
- Uma trava (`.githooks/pre-commit`) **bloqueia o commit** se algum desses arquivos for adicionado à força. Ela é ativada sozinha no `npm install`.
- O app mostra um aviso no topo se encontrar dados rastreados pelo Git.

## Backups
- **Diário** (guarda 7) e **semanal** (guarda 4), quantidades ajustáveis em Configurações.
- **Ao fechar** o app (guarda 3).
- **Manual**, pelo botão "Fazer backup agora" (nunca é apagado).
- **Restaurar**: Configurações → Backups → "Restaurar este". Antes, o estado atual é guardado como "Antes de restaurar".

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Abre o app em modo desenvolvimento |
| `npm run typecheck` | Confere os tipos do código |
| `npm run build` | Compila o app |
| `npm run dist:mac` / `npm run dist:win` | Gera o instalador (`dist/`) |
| `npm run db:gerar` | Gera migração depois de mudar `src/main/db/schema.ts` |
| `npm run icones` | Regera os ícones em `resources/` |

## Estrutura do código

```
src/
├── main/        processo principal: janela, barra do sistema, banco, backups
│   ├── db/      tabelas (schema.ts) e acesso ao SQLite
│   ├── caminhos.ts      onde ficam dados/ e backups/
│   ├── backup.ts        backup automático e restauração
│   └── protecao-git.ts  aviso se dados estiverem no Git
├── preload/     ponte segura entre a janela e o processo principal
├── renderer/    interface (React + Tailwind)
└── shared/      tipos usados pelos dois lados
drizzle/         migrações do banco (vão junto com o app)
```

## Tecnologias
Electron · TypeScript · React · Tailwind CSS · SQLite (better-sqlite3) · Drizzle ORM · electron-vite · electron-builder
