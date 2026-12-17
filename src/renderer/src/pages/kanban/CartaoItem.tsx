import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Calendar, ListChecks, TextAlignStart } from 'lucide-react'
import type { Cartao, Etiqueta } from '@shared/tipos'
import { COR_SUAVE } from '@/lib/cores'
import { estadoPrazo, rotuloPrazo } from '@/lib/datas'
import { cn } from '@/lib/utils'

export const PRIORIDADE: Record<string, { rotulo: string; classe: string }> = {
  alta: { rotulo: 'Alta', classe: 'bg-red-500/15 text-red-700 dark:text-red-300' },
  media: { rotulo: 'Média', classe: 'bg-amber-400/20 text-amber-800 dark:text-amber-300' },
  baixa: { rotulo: 'Baixa', classe: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' }
}

const COR_PRAZO = {
  vencido: 'bg-red-500/15 text-red-700 dark:text-red-300',
  hoje: 'bg-amber-400/20 text-amber-800 dark:text-amber-300',
  futuro: 'text-muted-foreground'
}

export function ConteudoCartao({
  cartao,
  etiquetas,
  concluido
}: {
  cartao: Cartao
  etiquetas: Etiqueta[]
  concluido?: boolean
}) {
  const ets = cartao.etiquetas.map((id) => etiquetas.find((e) => e.id === id)).filter(Boolean) as Etiqueta[]
  const temDescricao = !!cartao.descricao && cartao.descricao.includes('"text"')
  const estado = cartao.prazo ? (concluido ? 'futuro' : estadoPrazo(cartao.prazo)) : null
  return (
    <>
      {ets.length > 0 && (
        <div className="mb-1.5 flex flex-wrap gap-1">
          {ets.map((e) => (
            <span key={e.id} className={cn('rounded px-1.5 py-0.5 text-[10px] font-medium', COR_SUAVE[e.cor])}>
              {e.nome}
            </span>
          ))}
        </div>
      )}
      <p className={cn('text-sm leading-snug break-words', concluido && 'text-muted-foreground line-through')}>
        {cartao.titulo}
      </p>
      {(cartao.prioridade || cartao.prazo || cartao.checklist.total > 0 || temDescricao) && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
          {cartao.prioridade && (
            <span className={cn('rounded px-1.5 py-0.5 font-medium', PRIORIDADE[cartao.prioridade].classe)}>
              {PRIORIDADE[cartao.prioridade].rotulo}
            </span>
          )}
          {cartao.prazo && estado && (
            <span className={cn('flex items-center gap-1 rounded px-1.5 py-0.5 font-medium', COR_PRAZO[estado])}>
              <Calendar className="size-3" /> {rotuloPrazo(cartao.prazo)}
            </span>
          )}
          {cartao.checklist.total > 0 && (
            <span
              className={cn(
                'flex items-center gap-1 px-1 text-muted-foreground',
                cartao.checklist.feitos === cartao.checklist.total && 'text-emerald-600 dark:text-emerald-400'
              )}
            >
              <ListChecks className="size-3" /> {cartao.checklist.feitos}/{cartao.checklist.total}
            </span>
          )}
          {temDescricao && <TextAlignStart className="size-3 text-muted-foreground" />}
        </div>
      )}
    </>
  )
}

export function CartaoItem({
  cartao,
  etiquetas,
  concluido,
  selecionado,
  aoAbrir
}: {
  cartao: Cartao
  etiquetas: Etiqueta[]
  concluido: boolean
  selecionado: boolean
  aoAbrir: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `c${cartao.id}`,
    data: { tipo: 'cartao', id: cartao.id }
  })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...attributes}
      {...listeners}
      onClick={aoAbrir}
      className={cn(
        'cursor-pointer rounded-lg border border-border bg-card p-2.5 shadow-xs transition-colors hover:border-primary/40',
        selecionado && 'border-primary ring-1 ring-primary/40',
        isDragging && 'opacity-40'
      )}
    >
      <ConteudoCartao cartao={cartao} etiquetas={etiquetas} concluido={concluido} />
    </div>
  )
}
