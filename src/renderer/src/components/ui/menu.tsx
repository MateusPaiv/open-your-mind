import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export type ItemMenu =
  | { rotulo: string; icone?: LucideIcon; aoClicar: () => void; perigo?: boolean; desativado?: boolean }
  | 'separador'

/** Menu suspenso simples: abre ao clicar no gatilho, fecha ao clicar fora ou com Esc. */
export function Menu({
  gatilho,
  itens,
  alinhar = 'direita',
  className
}: {
  gatilho: (abrir: () => void, aberto: boolean) => ReactNode
  itens: ItemMenu[]
  alinhar?: 'direita' | 'esquerda'
  className?: string
}) {
  const [aberto, setAberto] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!aberto) return
    const fora = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setAberto(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false)
    document.addEventListener('mousedown', fora)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', fora)
      document.removeEventListener('keydown', esc)
    }
  }, [aberto])

  return (
    <div ref={ref} className={cn('relative', className)}>
      {gatilho(() => setAberto((a) => !a), aberto)}
      {aberto && (
        <div
          className={cn(
            'absolute top-full z-50 mt-1 min-w-48 rounded-lg border border-border bg-card p-1 shadow-lg',
            alinhar === 'direita' ? 'right-0' : 'left-0'
          )}
        >
          {itens.map((it, i) =>
            it === 'separador' ? (
              <div key={i} className="my-1 h-px bg-border" />
            ) : (
              <button
                key={i}
                disabled={it.desativado}
                onClick={(e) => {
                  e.stopPropagation()
                  setAberto(false)
                  it.aoClicar()
                }}
                className={cn(
                  'flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-muted disabled:opacity-40 disabled:hover:bg-transparent',
                  it.perigo && 'text-destructive'
                )}
              >
                {it.icone && <it.icone className="size-4 shrink-0" />}
                {it.rotulo}
              </button>
            )
          )}
        </div>
      )}
    </div>
  )
}
