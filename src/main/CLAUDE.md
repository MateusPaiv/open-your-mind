# src/main: o "motor" do app

Roda em Node, dentro do Electron. Aqui fica tudo o que mexe com disco, banco, áudio e rede.

## Quem faz o quê

| Arquivo | O que faz |
|---|---|
| `index.ts` | Começo de tudo: abre a janela, registra os `ipcMain.handle`, liga a barra do sistema, a agenda e as reuniões |
| `caminhos.ts` | Decide onde ficam `dados/` e `backups/` |
| `db/schema.ts` | As tabelas do banco (Drizzle) |
| `db/index.ts` | Abre o SQLite e roda as migrações |
| `kanban.ts`, `notas.ts` | Regras do Kanban e das Notas |
| `reunioes.ts` | Gravação (recebe pedaços de áudio da tela), fila de transcrição, falas, busca, "Quem é quem" (dar nome, juntar pessoas, trocar quem disse) |
| `transcritor.ts` | Chama o whisper.cpp: detecta onde há fala, transcreve e devolve palavras com horário |
| `locutores-processo.ts` | Separa quem falou (sherpa-onnx). Roda **num processo à parte** para não travar o app |
| `resumo.ts` | Resume a reunião com um modelo local (`llama-server`, aberto só durante o resumo e só para este computador). O prompt padrão e a montagem do texto ficam em `shared/resumo.ts` |
| `audio.ts` | Ler e escrever arquivos WAV (16 kHz, mono) |
| `agenda.ts` | Baixa o `.ics` do Google, expande repetições (ical.js), avisos antes da reunião |
| `bandeja.ts` | Ícone e menu na barra do sistema |
| `backup.ts` | Backups automáticos e restauração |
| `configuracoes.ts` | Preferências do usuário (tabela chave/valor) |
| `protecao-git.ts` | Avisa se os dados estiverem sendo rastreados pelo Git |
| `captura.ts` | Só para testes: tira foto da janela (`OYM_CAPTURA`) |

## Como uma reunião vira texto

1. A tela grava e manda um pedaço de áudio por segundo → `reunioes.bloco()` grava em `eu.wav` e `chamada.wav`.
2. Ao parar, a reunião entra na **fila** (status `na_fila`).
3. `transcritor.ts` transcreve cada canal: primeiro corta o silêncio, depois roda o whisper e devolve as palavras ao horário original.
4. `locutores-processo.ts` descobre quem falou no canal da chamada.
5. `montarFalas()` junta tudo em falas ("Você", "Pessoa 1"…) e salva no banco.

Se o app fechar no meio, `recuperar()` conserta os arquivos e retoma a fila quando o app abre de novo.

## Cuidados

- **Não bloqueie o processo principal.** Trabalho pesado vai para um processo filho (`execFile`, `utilityProcess`).
- Erros que o usuário vê devem ser **frases simples em português** (ex.: "Endereço não encontrado…").
- Rede só com `net.fetch` do Electron (respeita o proxy da empresa). Não adicione outros destinos.
- Programas externos (`whisper-cli`, `llama-server`) são procurados em `OYM_WHISPER`, `modelos/whisper`, `modelos/llama`, `/opt/homebrew/bin` e no PATH.
