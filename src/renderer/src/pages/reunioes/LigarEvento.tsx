import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import type { Evento } from '@shared/agenda'
import { Button } from '@/components/ui/button'
import { Dialogo } from '@/components/ui/dialogo'
import { COR_PONTO } from '@/lib/cores'
import { cn } from '@/lib/utils'

const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

/** Escolher o evento da agenda desta reunião (eventos do mesmo dia). */
export function LigarEvento({
  aberto,
  reuniaoId,
  inicio,
  chaveAtual,
  aoFechar
}: {
  aberto: boolean
  reuniaoId: number
  inicio: string
  chaveAtual: string | null
  aoFechar: () => void
}) {
  const [eventos, setEventos] = useState<Evento[] | null>(null)
  useEffect(() => {
    if (!aberto) return
    const d = new Date(inicio)
    const de = new Date(d.getFullYear(), d.getMonth(), d.getDate()).toISOString()
    const ate = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59).toISOString()
    window.api.agenda.eventos(de, ate).then(setEventos)
  }, [aberto, inicio])

  const escolher = async (id: number | null) => {
    await window.api.reunioes.vincularEvento(reuniaoId, id)
    aoFechar()
  }

  return (
    <Dialogo
      aberto={aberto}
      titulo="Evento da agenda"
      aoFechar={aoFechar}
      rodape={
        chaveAtual ? (
          <Button variante="fantasma" onClick={() => escolher(null)}>
            Desligar da agenda
          </Button>
        ) : undefined
      }
    >
      <p className="mb-3 text-sm text-muted-foreground">
        Reuniões de {new Date(inicio).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}. O título e os participantes vêm do evento.
      </p>
      {eventos === null ? null : eventos.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Nenhum evento na agenda neste dia.</p>
      ) : (
        <div className="flex max-h-80 flex-col gap-1 overflow-y-auto">
          {eventos.map((e) => {
            const atual = e.chave === chaveAtual
            return (
              <button
                key={e.id}
                onClick={() => escolher(e.id)}
                className={cn('flex items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-muted', atual && 'bg-accent')}
              >
                <span className={cn('size-2 shrink-0 rounded-full', COR_PONTO[e.corAgenda] ?? 'bg-blue-500')} />
                <span className="w-24 shrink-0 text-xs tabular-nums text-muted-foreground">
                  {hora(e.inicio)}–{hora(e.fim)}
                </span>
                <span className="flex-1 truncate text-sm">{e.titulo}</span>
                {atual && <Check className="size-4 text-primary" />}
              </button>
            )
          })}
        </div>
      )}
    </Dialogo>
  )
}
