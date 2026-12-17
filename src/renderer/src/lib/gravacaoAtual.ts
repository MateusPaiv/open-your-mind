// Estado da gravação, compartilhado pelo app todo (continua gravando ao trocar de tela
// ou com a janela escondida na barra do sistema).
import { useEffect, useState, useSyncExternalStore } from 'react'
import { mensagemErro } from './erros'
import { Gravador, type Niveis } from './gravador'

export type EstadoGravacao =
  | { fase: 'parado'; erro: string | null }
  | { fase: 'iniciando' }
  | { fase: 'gravando'; reuniaoId: number; inicio: number; semSomDoSistema: boolean }
  | { fase: 'parando'; reuniaoId: number }

let estado: EstadoGravacao = { fase: 'parado', erro: null }
let gravador: Gravador | null = null
const ouvintes = new Set<() => void>()

function mudar(novo: EstadoGravacao): void {
  estado = novo
  ouvintes.forEach((o) => o())
  void window.api.reunioes.avisarEstado(novo.fase === 'gravando' ? { id: novo.reuniaoId, inicio: novo.inicio } : null)
}

export const gravacao = {
  obter: () => estado,
  assinar(o: () => void) {
    ouvintes.add(o)
    return () => ouvintes.delete(o)
  },

  /** Começa a gravar (ligada a um evento da agenda, se informado). Devolve o id da reunião, ou null se não conseguiu. */
  async iniciar(eventoId?: number | null): Promise<number | null> {
    if (estado.fase !== 'parado') return estado.fase === 'gravando' ? estado.reuniaoId : null
    mudar({ fase: 'iniciando' })
    try {
      const perm = await window.api.reunioes.permissoes()
      if (perm.microfone !== 'granted' && !(await window.api.reunioes.pedirMicrofone()))
        throw new Error('O app não tem permissão para usar o microfone.')
      const g = new Gravador()
      g.aoPerderMicrofone = () => void gravacao.parar()
      const id = await g.iniciar(eventoId)
      gravador = g
      mudar({ fase: 'gravando', reuniaoId: id, inicio: g.inicio, semSomDoSistema: g.semSomDoSistema })
      return id
    } catch (e) {
      gravador = null
      mudar({ fase: 'parado', erro: 'Não consegui começar a gravar: ' + mensagemErro(e) })
      return null
    }
  },

  async parar(): Promise<number | null> {
    if (estado.fase !== 'gravando' || !gravador) return null
    const id = estado.reuniaoId
    mudar({ fase: 'parando', reuniaoId: id })
    try {
      await gravador.parar()
    } finally {
      gravador = null
      mudar({ fase: 'parado', erro: null })
    }
    return id
  },

  /** Usado pela barra do sistema. Devolve um texto se algo deu errado (o app então se abre em Reuniões). */
  async alternar(): Promise<string | null> {
    if (estado.fase === 'gravando') {
      await gravacao.parar()
      return null
    }
    const id = await gravacao.iniciar()
    return id === null && estado.fase === 'parado' ? estado.erro : null
  },

  niveis: (): Niveis => gravador?.niveis() ?? { eu: 0, chamada: 0 },
  limparErro: () => estado.fase === 'parado' && estado.erro && mudar({ fase: 'parado', erro: null })
}

declare global {
  interface Window {
    __oymAlternarGravacao?: () => Promise<string | null>
    __oymGravarEvento?: (eventoId: number) => Promise<string | null>
  }
}
window.__oymAlternarGravacao = gravacao.alternar
// clique no aviso "sua reunião vai começar"
window.__oymGravarEvento = async (eventoId: number) => {
  if (estado.fase !== 'parado') return null
  const id = await gravacao.iniciar(eventoId)
  return id === null && estado.fase === 'parado' ? estado.erro : null
}

export function useGravacao(): EstadoGravacao {
  return useSyncExternalStore(gravacao.assinar, gravacao.obter)
}

/** Re-renderiza a cada intervalo (cronômetros). */
export function useAgora(ms = 1000, ativo = true): number {
  const [agora, setAgora] = useState(Date.now())
  useEffect(() => {
    if (!ativo) return
    const t = setInterval(() => setAgora(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms, ativo])
  return agora
}

export function tempo(seg: number): string {
  const s = Math.max(0, Math.floor(seg))
  const h = Math.floor(s / 3600)
  const p = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}` : `${p(Math.floor(s / 60))}:${p(s % 60)}`
}
