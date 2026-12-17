// Transcrição local com whisper.cpp.
// 1) acha os trechos com voz (detector de fala), 2) junta só esses trechos num áudio curto,
// 3) transcreve palavra por palavra, 4) devolve cada palavra ao tempo original da gravação.
import { spawn } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { StatusTranscricao } from '../shared/reunioes'
import { TAXA, escreverWav, lerAmostras } from './audio'

let pastaModelos = ''

export function definirPastaModelos(p: string): void {
  pastaModelos = p
}

const win = process.platform === 'win32'

function acharPrograma(nome: string): string | null {
  const exe = win ? `${nome}.exe` : nome
  const candidatos = [
    process.env.OYM_WHISPER ? join(process.env.OYM_WHISPER, exe) : '',
    join(pastaModelos, 'whisper', exe),
    `/opt/homebrew/bin/${exe}`,
    `/usr/local/bin/${exe}`,
    ...(process.env.PATH ?? '').split(win ? ';' : ':').map((p) => join(p, exe))
  ]
  return candidatos.find((c) => c && existsSync(c)) ?? null
}

function arquivoModelo(...nomes: string[]): string | null {
  for (const n of nomes) if (existsSync(join(pastaModelos, n))) return join(pastaModelos, n)
  return null
}

export function ferramentas() {
  let modelo = arquivoModelo('ggml-large-v3-turbo-q5_0.bin', 'ggml-large-v3-turbo.bin')
  if (!modelo && existsSync(pastaModelos)) {
    const outro = readdirSync(pastaModelos).find((f) => /^ggml-(?!silero).*\.bin$/.test(f))
    if (outro) modelo = join(pastaModelos, outro)
  }
  return {
    cli: acharPrograma('whisper-cli'),
    detector: acharPrograma('whisper-vad-speech-segments'),
    modelo,
    modeloDetector: arquivoModelo('ggml-silero-v5.1.2.bin'),
    segmentacao: arquivoModelo('segmentacao-pyannote-3.onnx'),
    voz: arquivoModelo('voz-3dspeaker-eres2net.onnx')
  }
}

export function statusTranscricao(): StatusTranscricao {
  const f = ferramentas()
  return {
    transcritor: !!f.cli,
    modelo: f.modelo?.split(/[\\/]/).pop() ?? null,
    detectorFala: !!f.detector && !!f.modeloDetector,
    separador: !!f.segmentacao && !!f.voz,
    pronto: !!f.cli && !!f.modelo
  }
}

function rodar(programa: string, args: string[], aoLer?: (t: string) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn(programa, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
    let saida = ''
    let erros = ''
    p.stdout.on('data', (d: Buffer) => {
      saida += d.toString()
      aoLer?.(d.toString())
    })
    p.stderr.on('data', (d: Buffer) => {
      erros = (erros + d.toString()).slice(-4000)
      aoLer?.(d.toString())
    })
    p.on('error', reject)
    p.on('close', (codigo) =>
      codigo === 0 ? resolve(saida) : reject(new Error(`${programa.split(/[\\/]/).pop()} falhou (código ${codigo}): ${erros.slice(-300)}`))
    )
  })
}

// ───────── 1) onde há voz ─────────

interface Intervalo {
  de: number // ms
  ate: number
}

async function trechosComVoz(wav: string, duracaoMs: number): Promise<Intervalo[]> {
  const f = ferramentas()
  if (!f.detector || !f.modeloDetector) return [{ de: 0, ate: duracaoMs }]
  const saida = await rodar(f.detector, ['-vm', f.modeloDetector, '-f', wav, '-np', '-vp', '200', '-vspd', '200'])
  const brutos: Intervalo[] = []
  // "Speech segment 0: start = 499.00, end = 573.00" (centésimos de segundo)
  for (const m of saida.matchAll(/start\s*=\s*([\d.]+),\s*end\s*=\s*([\d.]+)/g))
    brutos.push({ de: Number(m[1]) * 10, ate: Number(m[2]) * 10 })
  // junta trechos próximos (pausas curtas fazem parte da fala)
  const juntos: Intervalo[] = []
  for (const t of brutos) {
    const ultimo = juntos[juntos.length - 1]
    if (ultimo && t.de - ultimo.ate < 1000) ultimo.ate = Math.max(ultimo.ate, t.ate)
    else juntos.push({ ...t })
  }
  return juntos.map((t) => ({ de: Math.max(0, t.de - 150), ate: Math.min(duracaoMs, t.ate + 150) }))
}

// ───────── 2) áudio só com a fala + tabela para voltar ao tempo original ─────────

const PAUSA_MS = 400

interface Pedaco {
  original: number
  comprimido: number
  dur: number
}

function comprimir(amostras: Int16Array, trechos: Intervalo[], destino: string): Pedaco[] {
  const porMs = TAXA / 1000
  const pausa = PAUSA_MS * porMs
  const total = trechos.reduce((n, t) => n + Math.round((t.ate - t.de) * porMs) + pausa, 0)
  const saida = new Int16Array(total)
  const mapa: Pedaco[] = []
  let pos = 0
  for (const t of trechos) {
    const ini = Math.round(t.de * porMs)
    const fim = Math.min(amostras.length, Math.round(t.ate * porMs))
    saida.set(amostras.subarray(ini, fim), pos)
    mapa.push({ original: t.de, comprimido: pos / porMs, dur: (fim - ini) / porMs })
    pos += fim - ini + pausa
  }
  escreverWav(destino, saida.subarray(0, pos))
  return mapa
}

function paraOriginal(mapa: Pedaco[], ms: number): number {
  let p = mapa[0]
  for (const m of mapa) {
    if (m.comprimido <= ms) p = m
    else break
  }
  if (!p) return ms
  return p.original + Math.min(Math.max(0, ms - p.comprimido), p.dur)
}

// ───────── 3) transcrição palavra por palavra ─────────

export interface Palavra {
  de: number
  ate: number
  texto: string
  /** Última palavra de um trecho do transcritor (bom lugar para quebrar a fala) */
  fimDeTrecho: boolean
}

export interface ResultadoCanal {
  idioma: string | null
  palavras: Palavra[]
}

interface SaidaJson {
  result?: { language?: string }
  transcription?: {
    text: string
    offsets: { from: number; to: number }
    tokens?: { text: string; offsets: { from: number; to: number } }[]
  }[]
}

/** Frases que o transcritor costuma "inventar" em silêncio ou ruído */
const INVENTADAS = /amara\.org|legendas? (pela|por)|subtitles? by|subtítulos (realizados )?por|obrigad[oa] por assistir|thanks for watching|inscreva-se/i

export async function transcreverCanal(
  wav: string,
  pastaTrabalho: string,
  aoProgresso: (pct: number) => void
): Promise<ResultadoCanal> {
  const f = ferramentas()
  if (!f.cli || !f.modelo) throw new Error('Transcritor não encontrado. Veja Configurações → Reuniões.')

  const amostras = lerAmostras(wav)
  const duracaoMs = (amostras.length / TAXA) * 1000
  const trechos = await trechosComVoz(wav, duracaoMs)
  if (trechos.length === 0) return { idioma: null, palavras: [] }

  const curto = join(pastaTrabalho, `${wav.split(/[\\/]/).pop()!.replace('.wav', '')}-fala.wav`)
  const mapa = comprimir(amostras, trechos, curto)
  const saida = curto.replace(/\.wav$/, '')

  await rodar(f.cli, ['-m', f.modelo, '-f', curto, '-l', 'auto', '-ojf', '-of', saida, '-np', '-pp'], (t) => {
    for (const m of t.matchAll(/progress\s*=\s*(\d+)%/g)) aoProgresso(Number(m[1]))
  })

  const json = JSON.parse(readFileSync(saida + '.json').toString('utf8')) as SaidaJson
  const palavras: Palavra[] = []
  for (const seg of json.transcription ?? []) {
    const textoSeg = seg.text.trim()
    if (!textoSeg || /^[[(].*[\])]$/.test(textoSeg) || INVENTADAS.test(textoSeg)) continue
    const tokens = (seg.tokens ?? []).filter((t) => !t.text.startsWith('[_') && t.text.trim() !== '')
    const confiavel = tokens.length > 0 && !tokens.some((t) => t.text.includes('�'))
    if (!confiavel) {
      // sem tempos por palavra: o trecho inteiro vira uma "palavra"
      palavras.push({ de: paraOriginal(mapa, seg.offsets.from), ate: paraOriginal(mapa, seg.offsets.to), texto: textoSeg, fimDeTrecho: true })
      continue
    }
    const doSeg: Palavra[] = []
    for (const t of tokens) {
      const de = paraOriginal(mapa, t.offsets.from)
      const ate = Math.max(de, paraOriginal(mapa, t.offsets.to))
      const ultima = doSeg[doSeg.length - 1]
      // token sem espaço na frente continua a palavra anterior ("relat" + "ório", "dia" + ",")
      if (ultima && !t.text.startsWith(' ')) {
        ultima.texto += t.text
        ultima.ate = ate
      } else doSeg.push({ de, ate, texto: t.text.trim(), fimDeTrecho: false })
    }
    if (doSeg.length) doSeg[doSeg.length - 1].fimDeTrecho = true
    palavras.push(...doSeg)
  }
  return { idioma: json.result?.language ?? null, palavras }
}
