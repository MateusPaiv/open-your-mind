import { Check } from 'lucide-react'
import { CORES } from '@shared/tipos'
import { COR_PONTO, NOME_COR } from '@/lib/cores'
import { cn } from '@/lib/utils'

export function SeletorCor({ valor, aoMudar }: { valor: string; aoMudar: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {CORES.map((c) => (
        <button
          key={c}
          type="button"
          title={NOME_COR[c]}
          onClick={() => aoMudar(c)}
          className={cn(
            'flex size-7 items-center justify-center rounded-full ring-offset-2 ring-offset-card transition',
            COR_PONTO[c],
            valor === c && 'ring-2 ring-foreground/60'
          )}
        >
          {valor === c && <Check className="size-3.5 text-white" />}
        </button>
      ))}
    </div>
  )
}
