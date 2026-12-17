import { useState } from 'react'
import { useSortable, SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { CircleCheck, Ellipsis, Pencil, Plus, Trash2 } from 'lucide-react'
import type { Cartao, Coluna as TColuna, Etiqueta } from '@shared/tipos'
import { Menu } from '@/components/ui/menu'
import { cn } from '@/lib/utils'
import { CartaoItem } from './CartaoItem'

interface Props {
  coluna: TColuna
  cartoes: Cartao[]
  totalSemFiltro: number
  etiquetas: Etiqueta[]
  cartaoAberto: number | null
  aoAbrirCartao: (id: number) => void
  aoCriarCartao: (titulo: string) => Promise<void>
  aoRenomear: (nome: string) => void
  aoAlternarFinaliza: () => void
  aoExcluir: () => void
  podeExcluir: boolean
}

export function Coluna(p: Props) {
  const { coluna } = p
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `k${coluna.id}`,
    data: { tipo: 'coluna', id: coluna.id }
  })
  const [adicionando, setAdicionando] = useState(false)
  const [novo, setNovo] = useState('')
  const [editandoNome, setEditandoNome] = useState(false)
  const [nome, setNome] = useState(coluna.nome)

  const criar = async () => {
    const t = novo.trim()
    if (!t) return setAdicionando(false)
    setNovo('')
    await p.aoCriarCartao(t)
  }

  const salvarNome = () => {
    setEditandoNome(false)
    if (nome.trim() && nome.trim() !== coluna.nome) p.aoRenomear(nome.trim())
    else setNome(coluna.nome)
  }

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn('flex max-h-full w-72 shrink-0 flex-col rounded-xl bg-muted/60', isDragging && 'opacity-50')}
    >
      <div className="flex items-center gap-2 px-3 pb-2 pt-3" {...attributes} {...listeners}>
        {editandoNome ? (
          <input
            autoFocus
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            onBlur={salvarNome}
            onKeyDown={(e) => {
              if (e.key === 'Enter') salvarNome()
              if (e.key === 'Escape') {
                setNome(coluna.nome)
                setEditandoNome(false)
              }
            }}
            onPointerDown={(e) => e.stopPropagation()}
            className="h-7 flex-1 rounded-md border border-primary/50 bg-background px-2 text-sm font-semibold outline-none"
          />
        ) : (
          <h3
            className="flex flex-1 cursor-grab items-center gap-1.5 truncate text-sm font-semibold"
            onDoubleClick={() => setEditandoNome(true)}
          >
            {coluna.finaliza && <CircleCheck className="size-3.5 text-emerald-500" />}
            {coluna.nome}
          </h3>
        )}
        <span className="rounded-full bg-background px-2 py-0.5 text-xs tabular-nums text-muted-foreground">
          {p.cartoes.length !== p.totalSemFiltro ? `${p.cartoes.length}/${p.totalSemFiltro}` : p.totalSemFiltro}
        </span>
        <div onPointerDown={(e) => e.stopPropagation()}>
          <Menu
            gatilho={(abrir) => (
              <button onClick={abrir} className="rounded-md p-1 text-muted-foreground hover:bg-background">
                <Ellipsis className="size-4" />
              </button>
            )}
            itens={[
              { rotulo: 'Renomear', icone: Pencil, aoClicar: () => setEditandoNome(true) },
              {
                rotulo: coluna.finaliza ? 'Não marcar como concluída' : 'Cartões aqui contam como concluídos',
                icone: CircleCheck,
                aoClicar: p.aoAlternarFinaliza
              },
              'separador',
              { rotulo: 'Excluir coluna', icone: Trash2, perigo: true, aoClicar: p.aoExcluir, desativado: !p.podeExcluir }
            ]}
          />
        </div>
      </div>

      <div className="flex min-h-8 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
        <SortableContext items={p.cartoes.map((c) => `c${c.id}`)} strategy={verticalListSortingStrategy}>
          {p.cartoes.map((c) => (
            <CartaoItem
              key={c.id}
              cartao={c}
              etiquetas={p.etiquetas}
              concluido={coluna.finaliza}
              selecionado={p.cartaoAberto === c.id}
              aoAbrir={() => p.aoAbrirCartao(c.id)}
            />
          ))}
        </SortableContext>

        {adicionando ? (
          <textarea
            autoFocus
            rows={2}
            value={novo}
            placeholder="Título do cartão… (Enter para salvar)"
            onChange={(e) => setNovo(e.target.value)}
            onBlur={() => {
              if (novo.trim()) criar()
              setAdicionando(false)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                criar()
              }
              if (e.key === 'Escape') {
                setNovo('')
                setAdicionando(false)
              }
            }}
            className="w-full resize-none rounded-lg border border-primary/50 bg-card p-2.5 text-sm outline-none"
          />
        ) : (
          <button
            onClick={() => setAdicionando(true)}
            className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-muted-foreground hover:bg-background hover:text-foreground"
          >
            <Plus className="size-4" /> Adicionar cartão
          </button>
        )}
      </div>
    </div>
  )
}
