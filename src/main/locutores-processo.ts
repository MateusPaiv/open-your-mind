// Processo à parte que separa as pessoas da chamada (quem falou quando).
// Roda fora do processo principal para o app não travar em reuniões longas.
import { lerAmostras } from './audio'

interface Pedido {
  wav: string
  segmentacao: string
  voz: string
  limiar: number
}

interface Diarizador {
  process(amostras: Float32Array): { start: number; end: number; speaker: number }[]
}

process.parentPort.once('message', (e: { data: Pedido }) => {
  const { wav, segmentacao, voz, limiar } = e.data
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const sherpa = require('sherpa-onnx-node') as { OfflineSpeakerDiarization: new (c: object) => Diarizador }
    const sd = new sherpa.OfflineSpeakerDiarization({
      segmentation: { pyannote: { model: segmentacao }, numThreads: 4 },
      embedding: { model: voz, numThreads: 4 },
      clustering: { numClusters: -1, threshold: limiar },
      minDurationOn: 0.3,
      minDurationOff: 0.5
    })
    const int16 = lerAmostras(wav)
    const amostras = new Float32Array(int16.length)
    for (let i = 0; i < int16.length; i++) amostras[i] = int16[i] / 32768
    const r = sd.process(amostras)
    process.parentPort.postMessage({ ok: true, segmentos: r.map((s) => ({ de: s.start * 1000, ate: s.end * 1000, pessoa: s.speaker })) })
  } catch (err) {
    process.parentPort.postMessage({ ok: false, erro: String((err as Error)?.message ?? err) })
  }
})
