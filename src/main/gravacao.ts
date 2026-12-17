// Teste de gravação (Fase 2, experimental): microfone + som do sistema em dois arquivos,
// gravados aos poucos no disco (nada se perde se o app fechar no meio).
import { app, BrowserWindow, desktopCapturer, session, shell, systemPreferences } from 'electron'
import { spawn } from 'node:child_process'
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, writeSync } from 'node:fs'
import { join } from 'node:path'
import type { GravacaoTeste, PermissoesGravacao, SegmentoTranscricao, StatusTranscritor, Transcricao } from '../shared/gravacao'
import type { Caminhos } from './caminhos'

const TAXA = 16000 // 16 kHz mono, 16 bits: o formato que o transcritor usa
const CANAIS = ['eu', 'chamada'] as const
type Canal = (typeof CANAIS)[number]

let caminhos: Caminhos
let raizApp: string
const abertos = new Map<string, Record<Canal, { fd: number; bytes: number }>>()

const pastaTestes = () => join(caminhos.audios, 'testes')
const idValido = (id: string) => /^[\d_-]+$/.test(id)

function cabecalhoWav(bytesDados: number): Buffer {
  const b = Buffer.alloc(44)
  b.write('RIFF', 0)
  b.writeUInt32LE(36 + bytesDados, 4)
  b.write('WAVE', 8)
  b.write('fmt ', 12)
  b.writeUInt32LE(16, 16) // tamanho do bloco fmt
  b.writeUInt16LE(1, 20) // PCM
  b.writeUInt16LE(1, 22) // mono
  b.writeUInt32LE(TAXA, 24)
  b.writeUInt32LE(TAXA * 2, 28)
  b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(bytesDados, 40)
  return b
}

// ───────── transcritor (whisper.cpp) ─────────

function acharTranscritor(): string | null {
  const candidatos = [
    process.env.OYM_WHISPER,
    '/opt/homebrew/bin/whisper-cli',
    '/usr/local/bin/whisper-cli',
    ...(process.env.PATH ?? '').split(process.platform === 'win32' ? ';' : ':').map((p) => join(p, process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli'))
  ]
  return candidatos.find((c) => c && existsSync(c)) ?? null
}

function acharModelo(): string | null {
  const pasta = join(raizApp, 'modelos')
  if (!existsSync(pasta)) return null
  const preferidos = ['ggml-large-v3-turbo-q5_0.bin', 'ggml-large-v3-turbo.bin']
  const arquivos = readdirSync(pasta).filter((f) => f.startsWith('ggml-') && f.endsWith('.bin'))
  const escolhido = preferidos.find((p) => arquivos.includes(p)) ?? arquivos[0]
  return escolhido ? join(pasta, escolhido) : null
}

function statusTranscritor(): StatusTranscritor {
  const programa = acharTranscritor()
  const modelo = acharModelo()
  return { programa, modelo, pronto: !!programa && !!modelo }
}

interface SaidaWhisper {
  result?: { language?: string }
  transcription?: { offsets: { from: number; to: number }; text: string }[]
}

function transcreverArquivo(wav: string, aoProgresso: (p: number) => void): Promise<{ idioma: string; segmentos: { de: number; ate: number; texto: string }[] }> {
  const { programa, modelo } = statusTranscritor()
  if (!programa || !modelo) return Promise.reject(new Error('Transcritor ou modelo não encontrado'))
  const saida = wav.replace(/\.wav$/, '')
  return new Promise((resolve, reject) => {
    const p = spawn(programa, ['-m', modelo, '-f', wav, '-l', 'auto', '-oj', '-of', saida, '-np', '-pp'], {
      stdio: ['ignore', 'pipe', 'pipe']
    })
    let erros = ''
    const lerProgresso = (d: Buffer) => {
      const t = d.toString()
      erros += t
      for (const m of t.matchAll(/progress\s*=\s*(\d+)%/g)) aoProgresso(Number(m[1]))
    }
    p.stdout.on('data', lerProgresso)
    p.stderr.on('data', lerProgresso)
    p.on('error', reject)
    p.on('close', (codigo) => {
      if (codigo !== 0) return reject(new Error(`O transcritor falhou (código ${codigo}): ${erros.slice(-400)}`))
      try {
        const json = JSON.parse(readFileSync(saida + '.json', 'utf8')) as SaidaWhisper
        resolve({
          idioma: json.result?.language ?? '?',
          segmentos: (json.transcription ?? [])
            .map((s) => ({ de: s.offsets.from, ate: s.offsets.to, texto: s.text.trim() }))
            // descarta trechos vazios e as "alucinações" típicas de silêncio
            .filter((s) => s.texto && !/^\[.*\]$|^\(.*\)$/.test(s.texto))
        })
      } catch (e) {
        reject(e)
      }
    })
  })
}

/**
 * O transcritor costuma "esticar" o começo de um trecho por cima do silêncio anterior.
 * Aqui medimos a energia do áudio (janelas de 20 ms) e puxamos o início/fim de cada
 * trecho para onde a voz realmente começa/termina, para a conversa ficar na ordem certa.
 */
function ajustarAoSom(wav: string, segmentos: { de: number; ate: number; texto: string }[]) {
  const dados = readFileSync(wav)
  const inicioDados = Math.max(44, dados.indexOf('data', 12) + 8) // cabeçalho pode ser maior que 44 bytes
  const amostras = new Int16Array(dados.buffer.slice(dados.byteOffset + inicioDados, dados.byteOffset + inicioDados + Math.floor((dados.length - inicioDados) / 2) * 2))
  const janela = TAXA / 50 // 20 ms
  const energia: number[] = []
  for (let i = 0; i + janela <= amostras.length; i += janela) {
    let soma = 0
    for (let j = i; j < i + janela; j++) soma += amostras[j] * amostras[j]
    energia.push(Math.sqrt(soma / janela))
  }
  const ordenada = [...energia].sort((a, b) => a - b)
  const fundo = ordenada[Math.floor(ordenada.length * 0.2)] ?? 0
  const limiar = Math.max(300, fundo * 3)
  // voz = pelo menos 3 janelas seguidas (60 ms) acima do limiar; ignora estalos
  const alto = (k: number) => (energia[k] ?? 0) > limiar
  const temVoz = (k: number) => alto(k) && ((alto(k + 1) && alto(k + 2)) || (alto(k - 1) && alto(k - 2)) || (alto(k - 1) && alto(k + 1)))
  return segmentos.map((s) => {
    const ini = Math.floor(s.de / 20)
    const fim = Math.min(energia.length - 1, Math.ceil(s.ate / 20))
    let a = ini
    while (a < fim && !temVoz(a)) a++
    let b = fim
    while (b > a && !temVoz(b)) b--
    if (a >= fim) return s // não achou voz: mantém como veio
    return { ...s, de: Math.max(s.de, a * 20 - 100), ate: Math.min(s.ate, (b + 1) * 20 + 100) }
  })
}

// ───────── API ─────────

export function prepararGravacao(c: Caminhos, raiz: string): void {
  caminhos = c
  raizApp = raiz
  mkdirSync(pastaTestes(), { recursive: true })

  // Quando a interface pede "captura de tela com áudio", entregamos a tela inteira
  // com o som do sistema (loopback). O vídeo é descartado; só o áudio interessa.
  session.defaultSession.setDisplayMediaRequestHandler(
    (_req, callback) => {
      desktopCapturer
        .getSources({ types: ['screen'] })
        .then((fontes) => callback({ video: fontes[0], audio: 'loopback' }))
        .catch(() => callback({}))
    },
    { useSystemPicker: false }
  )
}

export function fecharGravacoesAbertas(): void {
  for (const id of [...abertos.keys()]) gravacao.finalizar(id, 0)
}

export const gravacao = {
  permissoes(): PermissoesGravacao {
    if (process.platform !== 'darwin' && process.platform !== 'win32') return { microfone: 'granted', tela: 'granted' }
    return {
      microfone: systemPreferences.getMediaAccessStatus('microphone'),
      tela: process.platform === 'darwin' ? systemPreferences.getMediaAccessStatus('screen') : 'granted'
    }
  },

  async pedirMicrofone(): Promise<boolean> {
    if (process.platform !== 'darwin') return true
    return systemPreferences.askForMediaAccess('microphone')
  },

  /** Faz o macOS registrar o app na lista de "Gravação de Tela e Áudio do Sistema" e abre o Ajustes. */
  async pedirTela(): Promise<void> {
    if (process.platform !== 'darwin') return
    try {
      await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1, height: 1 } })
    } catch {
      /* sem permissão ainda: esperado */
    }
    if (systemPreferences.getMediaAccessStatus('screen') !== 'granted') gravacao.abrirAjustes('tela')
  },

  abrirAjustes(tipo: 'microfone' | 'tela'): void {
    if (process.platform === 'darwin') {
      const painel = tipo === 'microfone' ? 'Privacy_Microphone' : 'Privacy_ScreenCapture'
      shell.openExternal(`x-apple.systempreferences:com.apple.preference.security?${painel}`)
    } else if (process.platform === 'win32') {
      shell.openExternal('ms-settings:privacy-microphone')
    }
  },

  iniciar(): string {
    const d = new Date()
    const p = (n: number) => String(n).padStart(2, '0')
    const id = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`
    const pasta = join(pastaTestes(), id)
    mkdirSync(pasta, { recursive: true })
    const arquivos = {} as Record<Canal, { fd: number; bytes: number }>
    for (const canal of CANAIS) {
      const fd = openSync(join(pasta, `${canal}.wav`), 'w')
      writeSync(fd, cabecalhoWav(0))
      arquivos[canal] = { fd, bytes: 0 }
    }
    abertos.set(id, arquivos)
    writeFileSync(join(pasta, 'info.json'), JSON.stringify({ inicio: d.toISOString() }, null, 2))
    return id
  },

  /** Recebe um pedaço de áudio (PCM 16 bits) e grava no fim do arquivo. */
  bloco(id: string, canal: Canal, dados: ArrayBuffer): void {
    const a = abertos.get(id)?.[canal]
    if (!a) return
    const buf = Buffer.from(dados)
    writeSync(a.fd, buf, 0, buf.length, 44 + a.bytes)
    a.bytes += buf.length
  },

  /** Corrige o cabeçalho dos arquivos com o tamanho final. */
  finalizar(id: string, duracaoSeg: number): GravacaoTeste {
    const arquivos = abertos.get(id)
    if (arquivos) {
      for (const canal of CANAIS) {
        const a = arquivos[canal]
        writeSync(a.fd, cabecalhoWav(a.bytes), 0, 44, 0)
        closeSync(a.fd)
      }
      abertos.delete(id)
      const info = join(pastaTestes(), id, 'info.json')
      const atual = JSON.parse(readFileSync(info, 'utf8'))
      writeFileSync(info, JSON.stringify({ ...atual, duracaoSeg }, null, 2))
    }
    return gravacao.listar().find((g) => g.id === id)!
  },

  listar(): GravacaoTeste[] {
    if (!existsSync(pastaTestes())) return []
    return readdirSync(pastaTestes())
      .filter((id) => idValido(id) && existsSync(join(pastaTestes(), id, 'info.json')))
      .map((id) => {
        const pasta = join(pastaTestes(), id)
        const info = JSON.parse(readFileSync(join(pasta, 'info.json'), 'utf8'))
        const tamanho = (c: Canal) => (existsSync(join(pasta, `${c}.wav`)) ? statSync(join(pasta, `${c}.wav`)).size : 0)
        const transcricao = existsSync(join(pasta, 'transcricao.json'))
          ? (JSON.parse(readFileSync(join(pasta, 'transcricao.json'), 'utf8')) as Transcricao)
          : null
        return {
          id,
          inicio: info.inicio,
          duracaoSeg: info.duracaoSeg ?? Math.max(0, (tamanho('eu') - 44) / (TAXA * 2)),
          bytes: tamanho('eu') + tamanho('chamada'),
          gravando: abertos.has(id),
          transcricao
        }
      })
      .sort((a, b) => b.id.localeCompare(a.id))
  },

  excluir(id: string): void {
    if (!idValido(id) || abertos.has(id)) return
    rmSync(join(pastaTestes(), id), { recursive: true, force: true })
  },

  abrirPasta(id?: string): void {
    shell.openPath(id && idValido(id) ? join(pastaTestes(), id) : pastaTestes())
  },

  statusTranscritor,

  /** Transcreve os dois canais e junta numa conversa só, em ordem de tempo. */
  async transcrever(id: string, janela: BrowserWindow | null): Promise<Transcricao> {
    if (!idValido(id)) throw new Error('Gravação inválida')
    const pasta = join(pastaTestes(), id)
    const inicio = Date.now()
    const resultado: Partial<Record<Canal, { idioma: string; segmentos: { de: number; ate: number; texto: string }[] }>> = {}
    for (const [i, canal] of CANAIS.entries()) {
      const wav = join(pasta, `${canal}.wav`)
      // canal quase vazio (ex.: sem som do sistema): pula
      if (!existsSync(wav) || statSync(wav).size < 44 + TAXA * 2) continue
      const r = await transcreverArquivo(wav, (pct) =>
        janela?.webContents.send('gravacao:progresso', { id, pct: Math.round((i * 100 + pct) / CANAIS.length) })
      )
      resultado[canal] = { ...r, segmentos: ajustarAoSom(wav, r.segmentos) }
    }
    const segmentos: SegmentoTranscricao[] = []
    for (const canal of CANAIS)
      for (const s of resultado[canal]?.segmentos ?? []) segmentos.push({ ...s, quem: canal })
    segmentos.sort((a, b) => a.de - b.de)

    const t: Transcricao = {
      idiomas: { eu: resultado.eu?.idioma ?? null, chamada: resultado.chamada?.idioma ?? null },
      segmentos,
      segundosProcessando: Math.round((Date.now() - inicio) / 1000),
      modelo: statusTranscritor().modelo?.split(/[\\/]/).pop() ?? ''
    }
    writeFileSync(join(pasta, 'transcricao.json'), JSON.stringify(t, null, 2))
    return t
  }
}

export const raizDoApp = () => (app.isPackaged ? app.getPath('userData') : app.getAppPath())
