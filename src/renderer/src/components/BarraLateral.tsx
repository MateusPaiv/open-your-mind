import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { cn } from '@/lib/utils'
import { IndicadorGravacao } from './IndicadorGravacao'
import { PAGINAS, PAGINA_CONFIG, type IdPagina, type Pagina } from '@/paginas'

interface Props {
  atual: IdPagina
  aoNavegar: (id: IdPagina) => void
  recolhida: boolean
  aoRecolher: () => void
  mac: boolean
}

export function BarraLateral({ atual, aoNavegar, recolhida, aoRecolher, mac }: Props) {
  const item = (p: Pagina) => {
    const ativo = atual === p.id
    const Icone = p.icone
    return (
      <button
        key={p.id}
        onClick={() => !p.emBreve && aoNavegar(p.id)}
        disabled={!!p.emBreve}
        title={recolhida ? p.nome + (p.emBreve ? ` (${p.emBreve})` : '') : undefined}
        className={cn(
          'flex h-9 w-full items-center gap-3 rounded-lg px-2.5 text-sm transition-colors',
          ativo
            ? 'bg-accent font-medium text-accent-foreground'
            : 'text-muted-foreground hover:bg-muted hover:text-foreground',
          p.emBreve && 'cursor-not-allowed opacity-60 hover:bg-transparent hover:text-muted-foreground',
          recolhida && 'justify-center px-0'
        )}
      >
        <Icone className="size-4 shrink-0" />
        {!recolhida && <span className="flex-1 text-left">{p.nome}</span>}
        {!recolhida && p.emBreve && (
          <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide">
            {p.emBreve}
          </span>
        )}
      </button>
    )
  }

  return (
    <aside
      className={cn(
        'flex h-full shrink-0 flex-col border-r border-border bg-sidebar transition-[width] duration-200',
        recolhida ? 'w-16' : 'w-60'
      )}
    >
      {/* Faixa superior: arrastar a janela (e espaço para os botões do Mac) */}
      <div
        className={cn(
          'arrastavel flex items-center gap-2 px-3',
          mac ? 'h-14 pt-1' : 'h-12',
          mac && !recolhida && 'pl-20',
          recolhida && 'justify-center px-0',
          mac && recolhida && 'items-end pb-1'
        )}
      >
        {!recolhida && (
          <span className="flex-1 truncate text-sm font-semibold tracking-tight">Open your mind</span>
        )}
        <button
          onClick={aoRecolher}
          title={recolhida ? 'Expandir menu' : 'Recolher menu'}
          className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          {recolhida ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
        </button>
      </div>

      <nav className={cn('flex flex-1 flex-col gap-1 p-3', mac && recolhida && 'pt-4')}>
        {PAGINAS.map(item)}
      </nav>

      <IndicadorGravacao recolhida={recolhida} />
      <div className="border-t border-border p-3">{item(PAGINA_CONFIG)}</div>
    </aside>
  )
}
