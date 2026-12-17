import { forwardRef, useEffect, useImperativeHandle, useState } from 'react'
import { FileText, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ItemSugestao } from './extensoes'

export interface ListaSugestoesRef {
  onKeyDown: (e: KeyboardEvent) => boolean
}

interface Props {
  items: ItemSugestao[]
  command: (item: ItemSugestao) => void
}

export const ListaSugestoes = forwardRef<ListaSugestoesRef, Props>(({ items, command }, ref) => {
  const [sel, setSel] = useState(0)
  useEffect(() => setSel(0), [items])

  useImperativeHandle(ref, () => ({
    onKeyDown: (e) => {
      if (e.key === 'ArrowDown') {
        setSel((s) => (s + 1) % Math.max(items.length, 1))
        return true
      }
      if (e.key === 'ArrowUp') {
        setSel((s) => (s - 1 + items.length) % Math.max(items.length, 1))
        return true
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        if (items[sel]) command(items[sel])
        return true
      }
      return false
    }
  }))

  if (items.length === 0) return null
  return (
    <div className="w-72 overflow-hidden rounded-lg border border-border bg-card p-1 shadow-xl">
      <p className="px-2 py-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Link para nota</p>
      {items.map((it, i) => (
        <button
          key={(it.id ?? 'nova') + it.label}
          onMouseDown={(e) => {
            e.preventDefault()
            command(it)
          }}
          onMouseEnter={() => setSel(i)}
          className={cn(
            'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm',
            i === sel && 'bg-muted'
          )}
        >
          {it.criar ? <Plus className="size-4 text-primary" /> : <FileText className="size-4 text-muted-foreground" />}
          <span className="truncate">{it.criar ? `Criar nota “${it.label}”` : it.label || 'Sem título'}</span>
        </button>
      ))}
    </div>
  )
})
ListaSugestoes.displayName = 'ListaSugestoes'
