import { Square } from 'lucide-react'
import { gravacao, tempo, useAgora, useGravacao } from '@/lib/gravacaoAtual'
import { useNavegacao } from '@/lib/navegacao'
import { cn } from '@/lib/utils'

/** Aparece na barra lateral, em qualquer tela, enquanto uma reunião é gravada. */
export function IndicadorGravacao({ recolhida }: { recolhida: boolean }) {
  const g = useGravacao()
  const { navegar } = useNavegacao()
  const ativo = g.fase === 'gravando'
  const agora = useAgora(1000, ativo)
  if (!ativo) return null
  const seg = (agora - g.inicio) / 1000
  return (
    <div className={cn('mx-3 mb-2 flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-1.5 text-sm', recolhida && 'mx-2 flex-col p-1')}>
      <button
        className="flex min-w-0 flex-1 items-center gap-2 px-1 text-left"
        onClick={() => navegar({ pagina: 'reunioes', reuniaoId: g.reuniaoId })}
        title="Ver a gravação"
      >
        <span className="size-2 shrink-0 animate-pulse rounded-full bg-destructive" />
        {!recolhida && <span className="truncate text-xs font-medium text-destructive">Gravando</span>}
        <span className={cn('font-mono text-xs tabular-nums text-destructive', !recolhida && 'ml-auto')}>{tempo(seg)}</span>
      </button>
      <button className="rounded-md p-1 text-destructive hover:bg-destructive/15" onClick={() => gravacao.parar()} title="Parar gravação">
        <Square className="size-3.5" />
      </button>
    </div>
  )
}
