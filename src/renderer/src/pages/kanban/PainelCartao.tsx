import { useEffect, useRef, useState } from 'react'
import { Archive, ArrowRightLeft, Calendar, Flag, ListChecks, Tag, Trash2, X } from 'lucide-react'
import type { Cartao, CartaoDetalhe, Coluna, Etiqueta, Prioridade, Quadro } from '@shared/tipos'
import { CORES } from '@shared/tipos'
import { Editor } from '@/components/editor/Editor'
import { Button } from '@/components/ui/button'
import { Confirmar } from '@/components/ui/dialogo'
import { Input, Select } from '@/components/ui/input'
import { Menu } from '@/components/ui/menu'
import { COR_PONTO, COR_SUAVE } from '@/lib/cores'
import { dataHora } from '@/lib/datas'
import { cn } from '@/lib/utils'
import { PRIORIDADE } from './CartaoItem'

interface Props {
  cartaoId: number
  colunas: Coluna[]
  quadros: Quadro[]
  etiquetas: Etiqueta[]
  aoFechar: () => void
  /** O cartão mudou (título, prazo, etiquetas...) */
  aoAtualizar: (c: Cartao) => void
  aoMoverColuna: (cartaoId: number, colunaId: number) => void
  /** O cartão saiu do quadro (arquivado, excluído ou movido) */
  aoRemover: (cartaoId: number) => void
  aoMudarEtiquetas: () => void
}

function Rotulo({ icone: Icone, children }: { icone: typeof Tag; children: string }) {
  return (
    <span className="flex w-24 shrink-0 items-center gap-2 text-sm text-muted-foreground">
      <Icone className="size-4" /> {children}
    </span>
  )
}

export function PainelCartao(p: Props) {
  const [c, setC] = useState<CartaoDetalhe | null>(null)
  const [titulo, setTitulo] = useState('')
  const [novoItem, setNovoItem] = useState('')
  const [novaEtiqueta, setNovaEtiqueta] = useState('')
  const [corEtiqueta, setCorEtiqueta] = useState<string>('azul')
  const [confirmarExclusao, setConfirmarExclusao] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const descricaoPendente = useRef<string | null>(null)

  const carregar = () =>
    window.api.kanban.obterCartao(p.cartaoId).then((d) => {
      setC(d)
      setTitulo(d.titulo)
    })

  useEffect(() => {
    setC(null)
    carregar()
    // ao trocar de cartão, salva a descrição pendente do anterior
    const id = p.cartaoId
    return () => {
      clearTimeout(timer.current)
      if (descricaoPendente.current !== null) {
        window.api.kanban.atualizarCartao(id, { descricao: descricaoPendente.current }).then(p.aoAtualizar)
        descricaoPendente.current = null
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.cartaoId])

  if (!c) return <aside className="w-[440px] shrink-0 border-l border-border bg-card" />

  const atualizar = async (dados: Parameters<typeof window.api.kanban.atualizarCartao>[1]) => {
    const novo = await window.api.kanban.atualizarCartao(c.id, dados)
    setC((atual) => (atual ? { ...atual, ...novo } : atual))
    p.aoAtualizar(novo)
  }

  const salvarTitulo = () => {
    const t = titulo.trim()
    if (t && t !== c.titulo) atualizar({ titulo: t })
    else setTitulo(c.titulo)
  }

  const aoMudarDescricao = (json: string) => {
    descricaoPendente.current = json
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      descricaoPendente.current = null
      atualizar({ descricao: json })
    }, 700)
  }

  const alternarEtiqueta = async (id: number) => {
    const ids = c.etiquetas.includes(id) ? c.etiquetas.filter((e) => e !== id) : [...c.etiquetas, id]
    await window.api.kanban.definirEtiquetas(c.id, ids)
    const novo = { ...c, etiquetas: ids }
    setC(novo)
    p.aoAtualizar(novo)
  }

  const criarEtiqueta = async () => {
    const nome = novaEtiqueta.trim()
    if (!nome) return
    const e = await window.api.kanban.criarEtiqueta(nome, corEtiqueta)
    setNovaEtiqueta('')
    p.aoMudarEtiquetas()
    if (!c.etiquetas.includes(e.id)) await alternarEtiqueta(e.id)
  }

  const recarregarChecklist = async () => {
    const d = await window.api.kanban.obterCartao(c.id)
    setC(d)
    p.aoAtualizar(d)
  }

  const adicionarItem = async () => {
    const t = novoItem.trim()
    if (!t) return
    setNovoItem('')
    await window.api.kanban.adicionarItem(c.id, t)
    recarregarChecklist()
  }

  const coluna = p.colunas.find((k) => k.id === c.colunaId)
  const feitos = c.itens.filter((i) => i.feito).length

  return (
    <aside className="flex w-[440px] shrink-0 flex-col border-l border-border bg-card">
      <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-3">
        <span className="text-xs text-muted-foreground">
          em <strong className="font-medium text-foreground">{coluna?.nome}</strong>
        </span>
        <div className="flex items-center gap-1">
          <Menu
            gatilho={(abrir) => (
              <Button variante="fantasma" tamanho="icone" title="Mover para outro quadro" onClick={abrir}>
                <ArrowRightLeft />
              </Button>
            )}
            itens={p.quadros
              .filter((q) => q.id !== c.quadroId)
              .map((q) => ({
                rotulo: q.nome,
                aoClicar: async () => {
                  await window.api.kanban.moverCartaoParaQuadro(c.id, q.id)
                  p.aoRemover(c.id)
                }
              }))
              .concat(p.quadros.length < 2 ? [{ rotulo: 'Nenhum outro quadro', aoClicar: async () => {} }] : [])}
          />
          <Button
            variante="fantasma"
            tamanho="icone"
            title="Arquivar"
            onClick={async () => {
              await window.api.kanban.arquivarCartao(c.id, true)
              p.aoRemover(c.id)
            }}
          >
            <Archive />
          </Button>
          <Button variante="fantasma" tamanho="icone" title="Excluir" onClick={() => setConfirmarExclusao(true)}>
            <Trash2 />
          </Button>
          <Button variante="fantasma" tamanho="icone" title="Fechar" onClick={p.aoFechar}>
            <X />
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        <textarea
          value={titulo}
          rows={1}
          onChange={(e) => setTitulo(e.target.value)}
          onBlur={salvarTitulo}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              ;(e.target as HTMLTextAreaElement).blur()
            }
          }}
          className="field-sizing-content w-full resize-none bg-transparent text-xl font-semibold outline-none"
        />

        <div className="mt-4 flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <Rotulo icone={ListChecks}>Coluna</Rotulo>
            <Select
              value={c.colunaId}
              onChange={(e) => {
                const colunaId = Number(e.target.value)
                p.aoMoverColuna(c.id, colunaId)
                setC({ ...c, colunaId })
              }}
              className="h-8 flex-1"
            >
              {p.colunas.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.nome}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex items-center gap-3">
            <Rotulo icone={Calendar}>Prazo</Rotulo>
            <Input
              type="date"
              value={c.prazo ?? ''}
              onChange={(e) => atualizar({ prazo: e.target.value || null })}
              className="h-8 flex-1"
            />
            {c.prazo && (
              <Button variante="fantasma" tamanho="icone" title="Tirar prazo" onClick={() => atualizar({ prazo: null })}>
                <X />
              </Button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <Rotulo icone={Flag}>Prioridade</Rotulo>
            <div className="flex flex-1 gap-1">
              {(['alta', 'media', 'baixa'] as Prioridade[]).map((pr) => (
                <button
                  key={pr}
                  onClick={() => atualizar({ prioridade: c.prioridade === pr ? null : pr })}
                  className={cn(
                    'h-8 flex-1 rounded-lg border text-xs font-medium transition-colors',
                    c.prioridade === pr ? cn('border-transparent', PRIORIDADE[pr].classe) : 'border-border text-muted-foreground hover:bg-muted'
                  )}
                >
                  {PRIORIDADE[pr].rotulo}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Rotulo icone={Tag}>Etiquetas</Rotulo>
            <div className="flex flex-1 flex-wrap items-center gap-1.5">
              {p.etiquetas.map((e) => {
                const ativa = c.etiquetas.includes(e.id)
                return (
                  <button
                    key={e.id}
                    onClick={() => alternarEtiqueta(e.id)}
                    className={cn(
                      'rounded-md px-2 py-1 text-xs font-medium transition',
                      ativa ? COR_SUAVE[e.cor] : 'border border-dashed border-border text-muted-foreground hover:bg-muted'
                    )}
                  >
                    {e.nome}
                  </button>
                )
              })}
              {p.etiquetas.length === 0 && <span className="text-xs text-muted-foreground">Nenhuma ainda — crie abaixo</span>}
            </div>
          </div>
          <div className="ml-[108px] flex items-center gap-2">
            <Input
              value={novaEtiqueta}
              onChange={(e) => setNovaEtiqueta(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && criarEtiqueta()}
              placeholder="Nova etiqueta…"
              className="h-8 flex-1"
            />
            <div className="flex gap-1">
              {CORES.slice(0, 6).map((cor) => (
                <button
                  key={cor}
                  onClick={() => setCorEtiqueta(cor)}
                  className={cn('size-4 rounded-full', COR_PONTO[cor], corEtiqueta === cor && 'ring-2 ring-foreground/50 ring-offset-1 ring-offset-card')}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Checklist */}
        <div className="mt-6">
          <div className="mb-2 flex items-center justify-between">
            <h4 className="flex items-center gap-2 text-sm font-semibold">
              <ListChecks className="size-4" /> Checklist
            </h4>
            {c.itens.length > 0 && (
              <span className="text-xs text-muted-foreground">
                {feitos}/{c.itens.length}
              </span>
            )}
          </div>
          {c.itens.length > 0 && (
            <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-primary transition-all" style={{ width: `${(feitos / c.itens.length) * 100}%` }} />
            </div>
          )}
          <div className="flex flex-col">
            {c.itens.map((i) => (
              <div key={i.id} className="group flex items-center gap-2 rounded-md px-1 py-1 hover:bg-muted">
                <input
                  type="checkbox"
                  checked={i.feito}
                  onChange={async () => {
                    await window.api.kanban.atualizarItem(i.id, { feito: !i.feito })
                    recarregarChecklist()
                  }}
                  className="size-4 accent-[var(--primary)]"
                />
                <span className={cn('flex-1 text-sm', i.feito && 'text-muted-foreground line-through')}>{i.texto}</span>
                <button
                  onClick={async () => {
                    await window.api.kanban.excluirItem(i.id)
                    recarregarChecklist()
                  }}
                  className="invisible rounded p-0.5 text-muted-foreground hover:text-destructive group-hover:visible"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
          <Input
            value={novoItem}
            onChange={(e) => setNovoItem(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && adicionarItem()}
            placeholder="Adicionar item… (Enter)"
            className="mt-1 h-8"
          />
        </div>

        {/* Descrição */}
        <div className="mt-6">
          <h4 className="mb-2 text-sm font-semibold">Descrição</h4>
          <div className="rounded-lg border border-border px-3 py-2">
            <Editor key={c.id} compacto conteudo={c.descricao} aoMudar={aoMudarDescricao} placeholder="Detalhes, links, anotações…" />
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-0.5 text-xs text-muted-foreground">
          <span>Criado em {dataHora(c.criadoEm)}</span>
          <span>Atualizado em {dataHora(c.atualizadoEm)}</span>
          {c.concluidoEm && <span>Concluído em {dataHora(c.concluidoEm)}</span>}
        </div>
      </div>

      <Confirmar
        aberto={confirmarExclusao}
        titulo="Excluir cartão?"
        texto={<>“{c.titulo}” será apagado de vez. Se quiser só tirar do quadro, use Arquivar.</>}
        aoCancelar={() => setConfirmarExclusao(false)}
        aoConfirmar={async () => {
          setConfirmarExclusao(false)
          await window.api.kanban.excluirCartao(c.id)
          p.aoRemover(c.id)
        }}
      />
    </aside>
  )
}
