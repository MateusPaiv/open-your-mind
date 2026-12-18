# Open your mind

**Grave e transcreva suas reuniões, organize tarefas num Kanban e escreva notas, com tudo guardado no seu computador.**

Um app de mesa (Mac e Windows) gratuito e de código aberto. Pense num Granola + Notion juntos, mas **sem nuvem**: nada do que você grava ou escreve sai da sua máquina.

[![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-7c3aed)](LICENSE)
![Mac](https://img.shields.io/badge/Mac-funciona-16a34a)
![Windows](https://img.shields.io/badge/Windows-em%20teste-f59e0b)

> 🇺🇸 **In English:** Open your mind is a free, open-source desktop app (Electron) that records your meetings, transcribes them **locally** with whisper.cpp (Portuguese, Spanish and English), tells speakers apart, pulls titles and attendees from your Google Calendar, and includes a Kanban board and a notes editor. All data stays in a local SQLite file. The UI is in Brazilian Portuguese. Setup steps are below; they're the same commands in any language.

![Tela de uma reunião transcrita](docs/imagens/reuniao.png)

---

## O que ele faz

🎙️ **Reuniões**
- Grava **você** (microfone) e **a chamada** (som do computador) em separado. Funciona com Google Meet, Zoom, Teams…
- Ao parar, **transcreve sozinho no seu computador**: português, espanhol e inglês, sem internet.
- Separa quem falou (**Pessoa 1, Pessoa 2…**). Na aba **Quem é quem** você ouve um trecho de cada voz e escolhe o nome, com sugestões do convite da agenda e de outras reuniões.
- Duas vozes que são a mesma pessoa? **Junte as duas**. Uma fala com a pessoa errada? **Troque quem disse**.
- Clique numa fala para ouvir daquele ponto. Busque em tudo o que já foi dito.
- Cada reunião tem uma página de anotações.
- **Resumo do seu jeito**, com um prompt que você edita: feito **no seu computador**, sem internet, ou com o botão **Copiar prompt + transcrição** para colar em outra ferramenta.

📅 **Agenda do Google** (só leitura)
- Mostra as próximas reuniões com o botão **Entrar e gravar**.
- A gravação já ganha o **título e os participantes** do convite.
- Avisa um pouco antes da reunião começar.

🗂️ **Kanban**
- Quadros por projeto, com as colunas Ideias → Backlog → A fazer → Fazendo → Feito.
- Cartões com prazo, prioridade, etiquetas e checklist. Arraste para mudar de coluna.

📝 **Notas**
- Pastas, **nota do dia**, `#etiquetas` e links entre notas digitando `[[`.
- Salva sozinho. A busca ignora acentos.

🔒 **Seus dados são seus**
- Tudo fica numa pasta do seu computador (`dados/`), com **backup automático** todo dia.
- Sem conta, sem servidor, sem anúncios, sem telemetria.

| Início | Kanban | Notas |
|---|---|---|
| ![Início](docs/imagens/inicio.png) | ![Kanban](docs/imagens/kanban.png) | ![Notas](docs/imagens/notas.png) |

---

## Como baixar e instalar

> Ainda não há instalador pronto para baixar: você gera o app no seu computador. São alguns comandos, um de cada vez, e você só precisa fazer isso **uma vez**.

### No Mac

**1. Instale as ferramentas** (se ainda não tiver):
- [Node.js](https://nodejs.org): baixe a versão **LTS** e instale como qualquer programa.
- [Homebrew](https://brew.sh): copie o comando do site e cole no **Terminal**.

**2. Baixe o app.** Escolha uma das opções:
- **Sem Git:** clique no botão verde **Code → Download ZIP** aqui no GitHub e descompacte.
- **Com Git:**
  ```bash
  git clone https://github.com/MateusPaiv/open-your-mind.git
  ```

**3. Abra o Terminal na pasta do app** e rode, um de cada vez:

```bash
cd open-your-mind
```

```bash
npm install
```

```bash
brew install whisper-cpp
```

```bash
npm run modelos
```

O `npm run modelos` baixa os modelos de transcrição (**~620 MB**, uma vez só).

**Opcional: resumo feito no seu computador.** Baixa um modelo de linguagem (**5,7 GB**, uma vez só). Testado num Mac com 16 GB de memória. Sem isso, o botão **Copiar prompt + transcrição** funciona do mesmo jeito.

```bash
brew install llama.cpp
```

```bash
npm run modelos:resumo
```

**4. Gere o app e coloque em Aplicativos:**

```bash
npm run app:mac
```

```bash
ditto "dist/mac-arm64/Open your mind.app" "/Applications/Open your mind.app"
```

Pronto: a partir de agora, abra o **Open your mind** pelo Launchpad, pelo Spotlight ou pelo Dock, como qualquer app. Não precisa mais do Terminal. (Num Mac com chip Intel, a pasta é `dist/mac` em vez de `dist/mac-arm64`.)

- Na primeira vez, o app pergunta **onde guardar seus dados**. Escolha a pasta do app (`open-your-mind`), assim ele usa os modelos que você já baixou.
- Em **Configurações → Ao ligar o computador**, dá para ele abrir sozinho, só no ícone da barra.

**5. Na primeira gravação**, o Mac pede duas permissões: **Microfone** e **Gravação de Tela e Áudio do Sistema** (para ouvir a chamada). Permita as duas, feche e abra o app de novo.

> **Atualizar:** quando baixar uma versão nova do código, repita o passo 4 e substitua o app antigo. O Mac pode pedir as permissões de novo.
>
> **Sem gerar o app:** `npm run abrir:mac` abre direto da pasta (as permissões aparecem com o nome *Electron*).

### No Windows

O app foi feito para rodar no Windows também, mas **ainda está em teste lá**, principalmente a gravação e a transcrição. Se algo não funcionar, abra uma [issue](https://github.com/MateusPaiv/open-your-mind/issues).

1. Instale o [Node.js](https://nodejs.org) (versão **LTS**).
2. Baixe o app (**Code → Download ZIP**) e descompacte.
3. Abra o **PowerShell** na pasta do app e rode:

```bash
npm install
```

```bash
npm run dev
```

---

## Primeiros passos

1. **Conecte sua agenda** em **Configurações → Agenda**. O app mostra o passo a passo para copiar o *Endereço secreto no formato iCal* do Google Agenda.
2. **Grave uma reunião.** Entre na chamada e clique em **Gravar reunião**, ou em **Entrar e gravar** na lista de próximas reuniões. Também dá para gravar pelo ícone na barra do sistema.
3. **Use fones de ouvido**, para a sua voz não se misturar com a dos outros.
4. Ao parar, a transcrição aparece em alguns minutos. Abra a aba **Quem é quem**, ouça cada voz e escolha o nome.
5. Na aba **Resumo**, clique em **Resumir aqui** ou em **Copiar prompt + transcrição**. O prompt pode ser mudado ali mesmo ou em **Configurações → Prompt do resumo**.

> ⚖️ **Avise as pessoas antes de gravar.** Em muitos lugares (e em muitas empresas) gravar sem consentimento não é permitido.

---

## Onde ficam os seus dados

```
open-your-mind/
├── dados/      ← tudo seu: banco de dados (banco.db) e áudios das reuniões
└── backups/    ← backups automáticos
```

- **Nunca vão para o GitHub:** essas pastas estão no `.gitignore`, e uma trava bloqueia o commit se alguém tentar adicioná-las à força.
- **Backups:** um por dia (guarda 7), um por semana (guarda 4), ao fechar o app, e quando você clicar em **Fazer backup agora**. Para restaurar, use **Configurações → Backups**.
- **Levar para outro computador:** feche o app (barra do sistema → **Sair**), copie a pasta `dados/` e abra o app no outro computador.
- **Espaço:** cada hora de reunião ocupa ~115 MB de áudio. Se quiser liberar espaço, dá para apagar só o áudio e manter a transcrição.

---

## Perguntas frequentes

**Precisa de internet?**
Só para baixar os modelos (uma vez) e para ler a agenda do Google. A transcrição e o resumo feito no app são 100% locais. Se você copiar a transcrição e colar num site, aí sim ela sai do seu computador.

**Funciona com Zoom / Teams?**
Sim: o app grava o som do computador, seja qual for o programa da chamada. A ligação com a agenda é testada com o Google Agenda.

**Quanto tempo demora a transcrição?**
Depende do computador. Num Mac com chip M, costuma levar alguns minutos para cada hora de reunião. A transcrição roda em segundo plano e você pode continuar usando o app.

**O "Endereço secreto" da agenda é seguro?**
Ele funciona como uma senha de leitura. Fica guardado só no seu `banco.db`. Se vazar, use **Redefinir** no Google Agenda e cole o novo no app.

**Deu erro no `npm install` falando de scripts bloqueados.**
Rode o comando abaixo e depois `npm install` de novo:

```bash
npm install-scripts approve esbuild better-sqlite3 electron-winstaller
```

---

## O que vem por aí

- [x] Kanban e Notas
- [x] Gravação, transcrição local e separação de pessoas
- [x] Agenda do Google
- [x] **Quem é quem**: dar nome às vozes de uma vez
- [x] **Resumo** da reunião com um prompt que você edita
- [ ] Exportar e importar
- [ ] Windows completo e instaladores prontos
- [ ] Ata da reunião e lembrar das vozes de quem já apareceu

---

## Quer ajudar?

Ideias, bugs e pull requests são bem-vindos. Abra uma [issue](https://github.com/MateusPaiv/open-your-mind/issues).

- **[CLAUDE.md](CLAUDE.md)** explica, em linguagem simples, como o código está organizado e as regras do projeto. Serve para pessoas e para o Claude Code.
- Comandos do dia a dia:

| Comando | O que faz |
|---|---|
| `npm run dev` | Abre o app em modo desenvolvimento (recarrega sozinho) |
| `npm run abrir:mac` | Compila e abre o app no Mac mantendo as permissões de áudio |
| `npm run app:mac` | Gera o **Open your mind.app** em `dist/` (para pôr em Aplicativos) |
| `npm run typecheck` | Confere os tipos do código |
| `npm run build` | Compila o app |
| `npm run db:gerar` | Cria a migração depois de mudar `src/main/db/schema.ts` |
| `npm run modelos` | Baixa os modelos de transcrição para `modelos/` |
| `npm run modelos:resumo` | Baixa também o modelo de resumo (5,7 GB, opcional) |
| `npm run dist:mac` / `dist:win` | Gera o instalador em `dist/` |

**Feito com:** Electron · React · TypeScript · Tailwind CSS · SQLite (better-sqlite3) · Drizzle ORM · Tiptap · dnd-kit · electron-vite.

## Créditos

A transcrição, a separação de vozes e o resumo usam projetos abertos incríveis:
[whisper.cpp](https://github.com/ggml-org/whisper.cpp) (MIT) com os modelos Whisper da OpenAI (MIT) ·
[Silero VAD](https://github.com/snakers4/silero-vad) (MIT) ·
[sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) (Apache-2.0) ·
[pyannote segmentation 3.0](https://huggingface.co/pyannote/segmentation-3.0) (MIT) ·
[TitaNet](https://catalog.ngc.nvidia.com/orgs/nvidia/teams/nemo/models/titanet_small) da NVIDIA NeMo (CC-BY-4.0) ·
[llama.cpp](https://github.com/ggml-org/llama.cpp) (MIT) com o modelo [Qwen3.5-9B](https://huggingface.co/unsloth/Qwen3.5-9B-GGUF) (Apache-2.0) ·
[ical.js](https://github.com/kewisch/ical.js) (MPL-2.0).

## Licença

[MIT](LICENSE): pode usar, copiar, mudar e distribuir, inclusive para uso comercial, mantendo o aviso de licença.
