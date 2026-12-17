import { useCallback, useEffect, useState } from 'react'
import { CalendarPlus, Mic, Video } from 'lucide-react'
import type { Evento } from '@shared/agenda'
import { Button } from '@/components/ui/button'
import { gravacao, useAgora, useGravacao } from '@/lib/gravacaoAtual'
import { useNavegacao } from '@/lib/navegacao'
import { COR_PONTO } from '@/lib/cores'
import { cn } from '@/lib/utils'

const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

function quando(e: Evento, agora: number): { texto: string; agora: boolean } {
  const ini = new Date(e.inicio).getTime()
  const fim = new Date(e.fim).getTime()
  if (agora >= ini && agora < fim) return { texto: 'agora', agora: true }
  const min = Math.round((ini - agora) / 60000)
  if (min <= 0) return { texto: 'agora', agora: true }
  if (min < 60) return { texto: `em ${min} min`, agora: false }
  const hoje = new Date().toDateString() === new Date(ini).toDateString()
  return { texto: hoje ? hora(e.inicio) : `amanhã ${hora(e.inicio)}`, agora: false }
}

/** Próximas reuniões da agenda (hoje e amanhã), com Entrar e Gravar. */
export function ProximasReunioes({ compacto = false, limite = 6 }: { compacto?: boolean; limite?: number }) {
  const { navegar } = useNavegacao()
  const g = useGravacao()
  const agora = useAgora(30000)
  const [eventos, setEventos] = useState<Evento[] | null>(null)
  const [temAgenda, setTemAgenda] = useState(true)

  const carregar = useCallback(async () => {
    const amanha = new Date()
    amanha.setDate(amanha.getDate() + 1)
    amanha.setHours(23, 59, 59, 999)
    const [lista, agendas] = await Promise.all([
      window.api.agenda.eventos(new Date().toISOString(), amanha.toISOString()),
      window.api.agenda.listarAgendas()
    ])
    setTemAgenda(agendas.some((a) => a.ativa))
    setEventos(lista)
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])
  useEffect(() => window.api.agenda.aoMudar(() => void carregar()), [carregar])
  useEffect(() => window.api.reunioes.aoMudar(() => void carregar()), [carregar])

  if (eventos === null) return null

  if (!temAgenda)
    return (
      <button
        onClick={() => navegar({ pagina: 'configuracoes' })}
        className={cn('flex w-full items-center gap-2 rounded-lg border border-dashed border-border text-left text-muted-foreground hover:bg-muted', compacto ? 'px-3 py-2 text-xs' : 'px-4 py-3 text-sm')}
      >
        <CalendarPlus className="size-4 shrink-0" /> Conectar a agenda do Google para ver as próximas reuniões
      </button>
    )

  const proximos = eventos.filter((e) => new Date(e.fim).getTime() > agora).slice(0, limite)
  if (proximos.length === 0)
    return <p className={cn('text-muted-foreground', compacto ? 'px-3 text-xs' : 'text-sm')}>Nenhuma reunião na agenda até amanhã.</p>

  const gravando = g.fase !== 'parado'

  return (
    <div className="flex flex-col gap-1">
      {proximos.map((e) => {
        const q = quando(e, agora)
        const outros = e.participantes.filter((p) => !p.eu)
        return (
          <div key={e.id} className={cn('group flex items-center gap-2 rounded-lg', compacto ? 'px-2 py-1.5' : 'px-3 py-2 hover:bg-muted/60', q.agora && 'bg-accent/60')}>
            <span className={cn('size-2 shrink-0 rounded-full', COR_PONTO[e.corAgenda] ?? 'bg-sky-500')} />
            <div className="min-w-0 flex-1">
              <div className={cn('truncate font-medium', compacto ? 'text-xs' : 'text-sm')}>{e.titulo}</div>
              <div className="truncate text-[11px] text-muted-foreground">
                <span className={cn(q.agora && 'font-medium text-primary')}>{q.texto}</span>
                {!compacto && ` · ${hora(e.inicio)}–${hora(e.fim)}`}
                {outros.length > 0 && ` · ${outros.length === 1 ? outros[0].nome : `${outros.length} pessoas`}`}
              </div>
            </div>
            {e.reuniaoId && !q.agora ? (
              <Button variante="fantasma" tamanho="pequeno" onClick={() => navegar({ pagina: 'reunioes', reuniaoId: e.reuniaoId! })}>
                Ver
              </Button>
            ) : (
              <div className={cn('flex shrink-0 gap-1', compacto && !q.agora && 'opacity-0 transition-opacity group-hover:opacity-100')}>
                {e.linkReuniao && (
                  <Button variante="fantasma" tamanho={compacto ? 'icone' : 'pequeno'} title="Entrar na chamada" onClick={() => window.api.agenda.entrar(e.id)}>
                    <Video /> {!compacto && 'Entrar'}
                  </Button>
                )}
                {!gravando && (
                  <Button
                    variante={q.agora ? 'primario' : 'contorno'}
                    tamanho={compacto ? 'icone' : 'pequeno'}
                    title={e.linkReuniao ? 'Entrar e gravar' : 'Gravar'}
                    onClick={async () => {
                      if (e.linkReuniao) await window.api.agenda.entrar(e.id)
                      const id = await gravacao.iniciar(e.id)
                      if (id) navegar({ pagina: 'reunioes', reuniaoId: id })
                    }}
                  >
                    <Mic /> {!compacto && (e.linkReuniao ? 'Entrar e gravar' : 'Gravar')}
                  </Button>
                )}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
