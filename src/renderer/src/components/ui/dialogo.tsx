import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from './button'

export function Dialogo({
  aberto,
  titulo,
  aoFechar,
  children,
  rodape,
  largo
}: {
  aberto: boolean
  titulo: string
  aoFechar: () => void
  children: ReactNode
  rodape?: ReactNode
  /** Para textos maiores */
  largo?: boolean
}) {
  useEffect(() => {
    if (!aberto) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar()
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [aberto, aoFechar])

  if (!aberto) return null
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 pt-[15vh]" onMouseDown={aoFechar}>
      <div
        className={cn('w-full max-w-md rounded-xl border border-border bg-card shadow-2xl', largo && 'max-w-2xl')}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 pt-4">
          <h2 className="font-semibold">{titulo}</h2>
          <button onClick={aoFechar} className="rounded-md p-1 text-muted-foreground hover:bg-muted">
            <X className="size-4" />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {rodape && <div className="flex justify-end gap-2 border-t border-border px-5 py-3">{rodape}</div>}
      </div>
    </div>
  )
}

export function Confirmar({
  aberto,
  titulo,
  texto,
  rotulo = 'Excluir',
  aoConfirmar,
  aoCancelar
}: {
  aberto: boolean
  titulo: string
  texto: ReactNode
  rotulo?: string
  aoConfirmar: () => void
  aoCancelar: () => void
}) {
  return (
    <Dialogo
      aberto={aberto}
      titulo={titulo}
      aoFechar={aoCancelar}
      rodape={
        <>
          <Button variante="fantasma" onClick={aoCancelar}>
            Cancelar
          </Button>
          <Button variante="perigo" onClick={aoConfirmar} autoFocus>
            {rotulo}
          </Button>
        </>
      }
    >
      <p className="text-sm text-muted-foreground">{texto}</p>
    </Dialogo>
  )
}
