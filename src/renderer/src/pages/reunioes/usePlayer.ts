// Toca os dois canais (você + chamada) juntos, como se fossem um áudio só.
import { useCallback, useEffect, useRef, useState } from 'react'
import { urlAudio } from '@shared/reunioes'

export interface Player {
  tocando: boolean
  /** segundos */
  tempo: number
  duracao: number
  velocidade: number
  alternar: () => void
  ir: (seg: number, tocar?: boolean) => void
  setVelocidade: (v: number) => void
}

export function usePlayer(reuniaoId: number, ativo: boolean, duracaoConhecida: number): Player {
  const audios = useRef<HTMLAudioElement[]>([])
  const [tocando, setTocando] = useState(false)
  const [tempo, setTempo] = useState(0)
  const [duracao, setDuracao] = useState(duracaoConhecida)
  const [velocidade, setVel] = useState(1)

  useEffect(() => {
    setTocando(false)
    setTempo(0)
    setDuracao(duracaoConhecida)
    if (!ativo) return
    const v = Date.now() // evita cache ao transcrever de novo / trocar arquivo
    const lista = (['eu', 'chamada'] as const).map((c) => {
      const a = new Audio(`${urlAudio(reuniaoId, c)}?v=${v}`)
      a.preload = 'metadata'
      return a
    })
    const [principal] = lista
    const aoTempo = () => setTempo(principal.currentTime)
    const aoFim = () => setTocando(false)
    const aoMeta = () => Number.isFinite(principal.duration) && setDuracao(principal.duration)
    principal.addEventListener('timeupdate', aoTempo)
    principal.addEventListener('ended', aoFim)
    principal.addEventListener('loadedmetadata', aoMeta)
    audios.current = lista
    return () => {
      lista.forEach((a) => {
        a.pause()
        a.src = ''
      })
      principal.removeEventListener('timeupdate', aoTempo)
      principal.removeEventListener('ended', aoFim)
      principal.removeEventListener('loadedmetadata', aoMeta)
      audios.current = []
    }
  }, [reuniaoId, ativo, duracaoConhecida])

  const ir = useCallback((seg: number, tocar = false) => {
    const t = Math.max(0, seg)
    audios.current.forEach((a) => (a.currentTime = t))
    setTempo(t)
    if (tocar) {
      audios.current.forEach((a) => void a.play())
      setTocando(true)
    }
  }, [])

  const alternar = useCallback(() => {
    const [principal] = audios.current
    if (!principal) return
    if (principal.paused) {
      const t = principal.currentTime
      audios.current.forEach((a) => {
        a.currentTime = t // mantém os dois canais sincronizados
        void a.play()
      })
      setTocando(true)
    } else {
      audios.current.forEach((a) => a.pause())
      setTocando(false)
    }
  }, [])

  const setVelocidade = useCallback((v: number) => {
    audios.current.forEach((a) => (a.playbackRate = v))
    setVel(v)
  }, [])

  return { tocando, tempo, duracao, velocidade, alternar, ir, setVelocidade }
}
