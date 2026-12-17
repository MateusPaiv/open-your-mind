// Grava o microfone ("Você") e o som do sistema ("Chamada") em dois canais separados,
// em 16 kHz, mandando pedaços para o disco a cada ~1 s.
import type { Canal } from '@shared/reunioes'

export interface Niveis {
  eu: number
  chamada: number
}

export class Gravador {
  private ctx: AudioContext | null = null
  private fluxos: MediaStream[] = []
  private analisadores: Partial<Record<Canal, AnalyserNode>> = {}
  private pendentes: Record<Canal, Float32Array[]> = { eu: [], chamada: [] }
  private timer: ReturnType<typeof setInterval> | null = null
  private enviando = false
  inicio = 0
  id: number | null = null
  semSomDoSistema = false
  /** Chamado se o microfone for desconectado/bloqueado no meio */
  aoPerderMicrofone: (() => void) | null = null

  async iniciar(eventoId?: number | null): Promise<number> {
    const mic = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }
    })
    this.fluxos.push(mic)
    mic.getAudioTracks()[0]?.addEventListener('ended', () => this.aoPerderMicrofone?.())

    let sistema: MediaStream | null = null
    try {
      sistema = await navigator.mediaDevices.getDisplayMedia({ audio: true, video: true })
      // só o áudio interessa: desliga o vídeo sem encerrar a captura
      sistema.getVideoTracks().forEach((t) => (t.enabled = false))
      if (sistema.getAudioTracks().length === 0) this.semSomDoSistema = true
      this.fluxos.push(sistema)
    } catch {
      this.semSomDoSistema = true
    }

    this.ctx = new AudioContext({ sampleRate: 16000 })
    const mudo = this.ctx.createGain()
    mudo.gain.value = 0 // nunca toca o áudio de volta (evita eco)
    mudo.connect(this.ctx.destination)

    const ligar = (canal: Canal, fluxo: MediaStream) => {
      const ctx = this.ctx!
      const fonte = ctx.createMediaStreamSource(new MediaStream(fluxo.getAudioTracks()))
      const analisador = ctx.createAnalyser()
      analisador.fftSize = 512
      fonte.connect(analisador)
      this.analisadores[canal] = analisador
      const proc = ctx.createScriptProcessor(4096, 1, 1)
      proc.onaudioprocess = (e) => this.pendentes[canal].push(new Float32Array(e.inputBuffer.getChannelData(0)))
      fonte.connect(proc)
      proc.connect(mudo)
    }
    ligar('eu', mic)
    if (sistema && !this.semSomDoSistema) ligar('chamada', sistema)

    try {
      const r = await window.api.reunioes.iniciarGravacao(this.semSomDoSistema, eventoId ?? null)
      this.id = r.id
    } catch (e) {
      this.liberar()
      throw e
    }
    this.inicio = Date.now()
    this.timer = setInterval(() => void this.descarregar(), 1000)
    return this.id
  }

  /** Converte o que acumulou para PCM 16 bits e manda para o disco. */
  private async descarregar(): Promise<void> {
    if (this.id === null || this.enviando) return
    this.enviando = true
    try {
      const canais: Canal[] = ['eu', 'chamada']
      const tamanhos = canais.map((c) => this.pendentes[c].reduce((n, b) => n + b.length, 0))
      const alvo = Math.max(...tamanhos)
      for (const [i, canal] of canais.entries()) {
        const blocos = this.pendentes[canal]
        this.pendentes[canal] = []
        // sem som do sistema: grava silêncio para os dois arquivos terem a mesma duração
        const pcm = new Int16Array(canal === 'chamada' && this.semSomDoSistema ? alvo : tamanhos[i])
        let pos = 0
        for (const b of blocos)
          for (let j = 0; j < b.length; j++) pcm[pos++] = Math.max(-32768, Math.min(32767, Math.round(b[j] * 32767)))
        if (pcm.length) await window.api.reunioes.bloco(this.id, canal, pcm.buffer)
      }
    } finally {
      this.enviando = false
    }
  }

  niveis(): Niveis {
    const medir = (a?: AnalyserNode) => {
      if (!a) return 0
      const d = new Float32Array(a.fftSize)
      a.getFloatTimeDomainData(d)
      let soma = 0
      for (const v of d) soma += v * v
      return Math.min(1, Math.sqrt(soma / d.length) * 4)
    }
    return { eu: medir(this.analisadores.eu), chamada: medir(this.analisadores.chamada) }
  }

  private liberar(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.fluxos.forEach((f) => f.getTracks().forEach((t) => t.stop()))
    this.fluxos = []
    void this.ctx?.close()
    this.ctx = null
  }

  async parar(): Promise<number | null> {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    await new Promise((r) => setTimeout(r, 300))
    while (this.enviando) await new Promise((r) => setTimeout(r, 50))
    await this.descarregar()
    const duracao = (Date.now() - this.inicio) / 1000
    this.liberar()
    const id = this.id
    if (id !== null) await window.api.reunioes.finalizarGravacao(id, Math.round(duracao))
    this.id = null
    return id
  }
}
