// Processo à parte que separa as pessoas da chamada (quem falou quando).
// Roda fora do processo principal para o app não travar em reuniões longas.
import { lerAmostras } from './audio'

interface Pedido {
  wav: string
  segmentacao: string
  voz: string
  limiar: number
  /** Quantas pessoas no máximo (convidados da agenda, sem você). 0 = não sabe. */
  maxPessoas: number
}

interface Segmento {
  start: number
  end: number
  speaker: number
}

interface Fluxo {
  acceptWaveform(o: { sampleRate: number; samples: Float32Array }): void
  inputFinished(): void
}

interface Sherpa {
  OfflineSpeakerDiarization: new (c: object) => { process(amostras: Float32Array): Segmento[] }
  SpeakerEmbeddingExtractor: new (c: object) => {
    createStream(): Fluxo
    isReady(f: Fluxo): boolean
    compute(f: Fluxo, externo?: boolean): Float32Array
  }
}

const TAXA = 16000
/** Uma voz com menos que isso de fala no total é tratada como "pedacinho" de outra pessoa. */
const MINIMO_PESSOA_SEG = 20

function normalizar(v: Float32Array): Float32Array {
  let n = 0
  for (const x of v) n += x * x
  n = Math.sqrt(n) || 1
  return v.map((x) => x / n)
}

const semelhanca = (a: Float32Array, b: Float32Array) => {
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i] * b[i]
  return s
}

/**
 * A separação costuma achar as pessoas principais + vários "pedacinhos" de poucos segundos
 * (a mesma pessoa tossindo, rindo, falando baixo…). Cada pedacinho volta para a pessoa principal
 * de voz mais parecida.
 */
function reencaixar(segmentos: Segmento[], amostras: Float32Array, sherpa: Sherpa, modeloVoz: string, maxPessoas: number): Segmento[] {
  const tempo = new Map<number, number>()
  for (const s of segmentos) tempo.set(s.speaker, (tempo.get(s.speaker) ?? 0) + s.end - s.start)
  const ordem = [...tempo.entries()].sort((a, b) => b[1] - a[1]).map(([p]) => p)
  let principais = ordem.filter((p) => tempo.get(p)! >= MINIMO_PESSOA_SEG)
  if (maxPessoas > 0) principais = principais.slice(0, maxPessoas)
  if (principais.length === 0) principais = ordem.slice(0, 1)
  if (principais.length === ordem.length) return segmentos

  const extrator = new sherpa.SpeakerEmbeddingExtractor({ model: modeloVoz, numThreads: 4 })
  const impressao = (de: number, ate: number): Float32Array | null => {
    const trecho = amostras.subarray(Math.floor(de * TAXA), Math.floor(Math.min(ate, de + 10) * TAXA))
    if (trecho.length < TAXA * 0.5) return null
    const f = extrator.createStream()
    f.acceptWaveform({ sampleRate: TAXA, samples: new Float32Array(trecho) })
    f.inputFinished()
    if (!extrator.isReady(f)) return null
    return normalizar(extrator.compute(f, false)) // false: o Electron não aceita memória externa
  }

  // "média" da voz de cada pessoa principal (até 15 trechos mais longos dela)
  const centros = new Map<number, Float32Array>()
  for (const p of principais) {
    const longos = segmentos
      .filter((s) => s.speaker === p && s.end - s.start >= 1)
      .sort((a, b) => b.end - b.start - (a.end - a.start))
      .slice(0, 15)
    let soma: Float32Array | null = null
    for (const s of longos) {
      const e = impressao(s.start, s.end)
      if (!e) continue
      if (!soma) soma = new Float32Array(e.length)
      for (let i = 0; i < e.length; i++) soma[i] += e[i]
    }
    if (soma) centros.set(p, normalizar(soma))
  }
  const ehPrincipal = new Set(principais)
  const dosPrincipais = segmentos.filter((s) => ehPrincipal.has(s.speaker))

  return segmentos.map((s) => {
    if (ehPrincipal.has(s.speaker)) return s
    // trecho com voz suficiente: a pessoa de voz mais parecida
    const e = s.end - s.start >= 0.8 ? impressao(s.start, s.end) : null
    if (e && centros.size) {
      let melhor = principais[0]
      let maior = -2
      for (const [p, c] of centros) {
        const v = semelhanca(e, c)
        if (v > maior) [maior, melhor] = [v, p]
      }
      return { ...s, speaker: melhor }
    }
    // trecho curtinho: quem estava falando mais perto no tempo
    let perto = dosPrincipais[0]
    let distancia = Infinity
    for (const o of dosPrincipais) {
      const d = o.end < s.start ? s.start - o.end : o.start > s.end ? o.start - s.end : 0
      if (d < distancia) [distancia, perto] = [d, o]
    }
    return { ...s, speaker: perto?.speaker ?? principais[0] }
  })
}

process.parentPort.once('message', (e: { data: Pedido }) => {
  const { wav, segmentacao, voz, limiar, maxPessoas } = e.data
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const sherpa = require('sherpa-onnx-node') as Sherpa
    const int16 = lerAmostras(wav)
    const amostras = new Float32Array(int16.length)
    for (let i = 0; i < int16.length; i++) amostras[i] = int16[i] / 32768
    const brutos = new sherpa.OfflineSpeakerDiarization({
      segmentation: { pyannote: { model: segmentacao }, numThreads: 4 },
      embedding: { model: voz, numThreads: 4 },
      clustering: { numClusters: -1, threshold: limiar },
      minDurationOn: 0.3,
      minDurationOff: 0.5
    }).process(amostras)
    const r = reencaixar(brutos, amostras, sherpa, voz, maxPessoas)
    process.parentPort.postMessage({ ok: true, segmentos: r.map((s) => ({ de: s.start * 1000, ate: s.end * 1000, pessoa: s.speaker })) })
  } catch (err) {
    process.parentPort.postMessage({ ok: false, erro: String((err as Error)?.message ?? err) })
  }
})
