// Grava o microfone e o som do sistema (a chamada) em dois canais separados,
// em 16 kHz, mandando pedaços para o disco a cada ~1 s.

type Canal = 'eu' | 'chamada'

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
  private inicio = 0
  id: string | null = null
  semSomDoSistema = false

  async iniciar(): Promise<void> {
    const mic = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }
    })
    this.fluxos.push(mic)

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

    this.id = await window.api.gravacao.iniciar()
    this.inicio = Date.now()
    this.timer = setInterval(() => this.descarregar(), 1000)
  }

  /** Converte o que acumulou para PCM 16 bits e manda para o disco. */
  private async descarregar(): Promise<void> {
    if (!this.id) return
    const canais: Canal[] = ['eu', 'chamada']
    // mantém os dois arquivos com a mesma duração (silêncio onde não houver som)
    const tamanhos = canais.map((c) => this.pendentes[c].reduce((n, b) => n + b.length, 0))
    const alvo = Math.max(...tamanhos)
    for (const [i, canal] of canais.entries()) {
      const blocos = this.pendentes[canal]
      this.pendentes[canal] = []
      const pcm = new Int16Array(canal === 'chamada' && this.semSomDoSistema ? alvo : tamanhos[i])
      let pos = 0
      for (const b of blocos)
        for (let j = 0; j < b.length; j++) pcm[pos++] = Math.max(-32768, Math.min(32767, Math.round(b[j] * 32767)))
      if (pcm.length) await window.api.gravacao.bloco(this.id, canal, pcm.buffer)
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

  segundos(): number {
    return this.inicio ? (Date.now() - this.inicio) / 1000 : 0
  }

  async parar(): Promise<string | null> {
    if (this.timer) clearInterval(this.timer)
    await new Promise((r) => setTimeout(r, 300))
    await this.descarregar()
    const duracao = this.segundos()
    this.fluxos.forEach((f) => f.getTracks().forEach((t) => t.stop()))
    await this.ctx?.close()
    const id = this.id
    if (id) await window.api.gravacao.finalizar(id, Math.round(duracao))
    this.id = null
    return id
  }
}
