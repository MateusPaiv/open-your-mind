import { cn } from '@/lib/utils'

/** Botão liga/desliga com rótulo e explicação opcional. */
export function Interruptor({ ligado, aoMudar, rotulo, descricao }: { ligado: boolean; aoMudar: (v: boolean) => void; rotulo: string; descricao?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <button
        type="button"
        role="switch"
        aria-checked={ligado}
        onClick={() => aoMudar(!ligado)}
        className={cn('relative mt-0.5 block h-5 w-9 shrink-0 rounded-full p-0 transition-colors', ligado ? 'bg-primary' : 'bg-muted-foreground/30')}
      >
        <span className={cn('absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow transition-transform', ligado ? 'translate-x-4' : 'translate-x-0')} />
      </button>
      <span className="text-sm">
        {rotulo}
        {descricao && <span className="block text-xs text-muted-foreground">{descricao}</span>}
      </span>
    </label>
  )
}
