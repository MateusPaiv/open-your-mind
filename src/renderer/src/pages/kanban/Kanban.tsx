import { useCallback, useEffect, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent
} from '@dnd-kit/core'
import { SortableContext, arrayMove, horizontalListSortingStrategy } from '@dnd-kit/sortable'
import { Archive, Ellipsis, Inbox, Pencil, Plus, RotateCcw, Search, Trash2, X } from 'lucide-react'
import type { Cartao, Coluna as TColuna, Etiqueta, Quadro, QuadroCompleto } from '@shared/tipos'
import { Button } from '@/components/ui/button'
import { Confirmar, Dialogo } from '@/components/ui/dialogo'
import { Input, Select } from '@/components/ui/input'
import { Menu } from '@/components/ui/menu'
import { SeletorCor } from '@/components/SeletorCor'
import { COR_PONTO } from '@/lib/cores'
import { diasAte } from '@/lib/datas'
import { mensagemErro } from '@/lib/erros'
import { useNavegacao } from '@/lib/navegacao'
import { entre } from '@/lib/posicao'
import { cn } from '@/lib/utils'
import { Coluna } from './Coluna'
import { ConteudoCartao } from './CartaoItem'
import { PainelCartao } from './PainelCartao'

type Ordem = Record<number, number[]> // colunaId -> ids dos cartões, em ordem

interface Filtros {
  texto: string
  etiqueta: number | null
  prioridade: string
  prazo: '' | 'vencidos' | 'hoje' | 'semana' | 'sem'
}
const SEM_FILTRO: Filtros = { texto: '', etiqueta: null, prioridade: '', prazo: '' }

const idNum = (id: string | number) => Number(String(id).slice(1))

function montarOrdem(colunas: TColuna[], cartoes: Cartao[]): Ordem {
  const o: Ordem = {}
  for (const k of colunas) o[k.id] = []
  for (const c of [...cartoes].sort((a, b) => a.posicao - b.posicao)) (o[c.colunaId] ??= []).push(c.id)
  return o
}

export function Kanban() {
  const { destino } = useNavegacao()
  const [quadros, setQuadros] = useState<Quadro[]>([])
  const [quadroId, setQuadroId] = useState<number | null>(() => Number(localStorage.getItem('quadro-atual')) || null)
  const [dados, setDados] = useState<QuadroCompleto | null>(null)
  const [cartoes, setCartoes] = useState<Map<number, Cartao>>(new Map())
  const [ordem, setOrdem] = useState<Ordem>({})
  const [etiquetas, setEtiquetas] = useState<Etiqueta[]>([])
  const [aberto, setAberto] = useState<number | null>(null)
  const [arrastando, setArrastando] = useState<{ tipo: 'cartao' | 'coluna'; id: number } | null>(null)
  const [colunaOrigem, setColunaOrigem] = useState<number | null>(null)
  const [filtros, setFiltros] = useState<Filtros>(SEM_FILTRO)
  const [erro, setErro] = useState<string | null>(null)
  const [dialogo, setDialogo] = useState<null | 'novo' | 'editar' | 'arquivados' | 'quadrosArquivados' | 'excluir'>(null)
  const [excluirColuna, setExcluirColuna] = useState<TColuna | null>(null)

  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  const avisarErro = (e: unknown) => {
    setErro(mensagemErro(e))
    setTimeout(() => setErro(null), 5000)
  }

  const carregarQuadros = useCallback(async () => {
    const qs = await window.api.kanban.listarQuadros()
    setQuadros(qs)
    return qs
  }, [])

  const carregarQuadro = useCallback(async (id: number) => {
    const d = await window.api.kanban.obterQuadro(id)
    setDados(d)
    setCartoes(new Map(d.cartoes.map((c) => [c.id, c])))
    setOrdem(montarOrdem(d.colunas, d.cartoes))
  }, [])

  // Primeiro carregamento
  useEffect(() => {
    ;(async () => {
      const qs = await carregarQuadros()
      window.api.kanban.listarEtiquetas().then(setEtiquetas)
      const valido = qs.find((q) => q.id === quadroId) ?? qs.find((q) => q.padrao) ?? qs[0]
      if (valido) setQuadroId(valido.id)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Navegação vinda de outra tela (Início, Minha semana)
  useEffect(() => {
    if (destino.pagina === 'kanban' && destino.quadroId) {
      setQuadroId(destino.quadroId)
      setAberto(destino.cartaoId ?? null)
    }
  }, [destino])

  useEffect(() => {
    if (!quadroId) return
    localStorage.setItem('quadro-atual', String(quadroId))
    carregarQuadro(quadroId).catch(avisarErro)
  }, [quadroId, carregarQuadro])

  // Ideia criada pela barra do sistema
  useEffect(
    () =>
      window.api.aoMudarDados((area) => {
        if (area === 'kanban' && quadroId) carregarQuadro(quadroId)
      }),
    [quadroId, carregarQuadro]
  )

  // ───── filtros ─────
  const filtrando = JSON.stringify(filtros) !== JSON.stringify(SEM_FILTRO)
  const passa = useCallback(
    (c: Cartao) => {
      if (filtros.texto) {
        const t = filtros.texto.toLowerCase()
        const nomesEt = c.etiquetas.map((id) => etiquetas.find((e) => e.id === id)?.nome ?? '').join(' ')
        if (!`${c.titulo} ${nomesEt}`.toLowerCase().includes(t)) return false
      }
      if (filtros.etiqueta && !c.etiquetas.includes(filtros.etiqueta)) return false
      if (filtros.prioridade && c.prioridade !== filtros.prioridade) return false
      if (filtros.prazo) {
        if (filtros.prazo === 'sem') return !c.prazo
        if (!c.prazo) return false
        const d = diasAte(c.prazo)
        if (filtros.prazo === 'vencidos' && d >= 0) return false
        if (filtros.prazo === 'hoje' && d !== 0) return false
        if (filtros.prazo === 'semana' && d > 7) return false
      }
      return true
    },
    [filtros, etiquetas]
  )

  const colunaDoCartao = (id: number) => Number(Object.keys(ordem).find((k) => ordem[Number(k)].includes(id)))

  // ───── arrastar e soltar ─────
  const aoComecar = (e: DragStartEvent) => {
    const d = e.active.data.current as { tipo: 'cartao' | 'coluna'; id: number }
    setArrastando(d)
    if (d.tipo === 'cartao') setColunaOrigem(colunaDoCartao(d.id))
  }

  const aoPassar = (e: DragOverEvent) => {
    const { active, over } = e
    if (!over || active.data.current?.tipo !== 'cartao') return
    const id = idNum(active.id)
    const de = colunaDoCartao(id)
    const overTipo = over.data.current?.tipo
    const para = overTipo === 'coluna' ? idNum(over.id) : colunaDoCartao(idNum(over.id))
    if (!para || de === para || Number.isNaN(para)) return
    setOrdem((o) => {
      const origem = o[de].filter((x) => x !== id)
      const destinoLista = [...o[para]]
      const idx = overTipo === 'cartao' ? destinoLista.indexOf(idNum(over.id)) : destinoLista.length
      destinoLista.splice(idx < 0 ? destinoLista.length : idx, 0, id)
      return { ...o, [de]: origem, [para]: destinoLista }
    })
  }

  const aoSoltar = async (e: DragEndEvent) => {
    const { active, over } = e
    const tipo = active.data.current?.tipo
    setArrastando(null)
    if (!over || !dados) return

    if (tipo === 'coluna') {
      if (active.id === over.id) return
      const ids = dados.colunas.map((k) => k.id)
      const de = ids.indexOf(idNum(active.id))
      const para = ids.indexOf(over.data.current?.tipo === 'coluna' ? idNum(over.id) : colunaDoCartao(idNum(over.id)))
      if (de < 0 || para < 0 || de === para) return
      const novas = arrayMove(dados.colunas, de, para)
      const pos = entre(novas[para - 1]?.posicao, novas[para + 1]?.posicao)
      novas[para] = { ...novas[para], posicao: pos }
      setDados({ ...dados, colunas: novas })
      window.api.kanban.atualizarColuna(novas[para].id, { posicao: pos }).catch(avisarErro)
      return
    }

    // cartão
    const id = idNum(active.id)
    const colunaId = colunaDoCartao(id)
    let lista = ordem[colunaId]
    if (over.data.current?.tipo === 'cartao') {
      const de = lista.indexOf(id)
      const para = lista.indexOf(idNum(over.id))
      if (de >= 0 && para >= 0 && de !== para) lista = arrayMove(lista, de, para)
    }
    const idx = lista.indexOf(id)
    const visiveis = lista.filter((x) => x === id || passa(cartoes.get(x)!))
    const vIdx = visiveis.indexOf(id)
    const antes = cartoes.get(visiveis[vIdx - 1])?.posicao
    const depois = cartoes.get(visiveis[vIdx + 1])?.posicao
    const atual = cartoes.get(id)!
    const mudouLugar = colunaId !== colunaOrigem || idx !== ordem[colunaId].indexOf(id) || lista !== ordem[colunaId]
    setOrdem((o) => ({ ...o, [colunaId]: lista }))
    if (!mudouLugar && colunaId === atual.colunaId) return
    const posicao = entre(antes, depois)
    try {
      const novo = await window.api.kanban.moverCartao(id, colunaId, posicao)
      setCartoes((m) => new Map(m).set(id, novo))
    } catch (err) {
      avisarErro(err)
      if (quadroId) carregarQuadro(quadroId)
    }
  }

  // ───── ações ─────
  const criarCartao = async (colunaId: number, titulo: string) => {
    try {
      const c = await window.api.kanban.criarCartao(colunaId, titulo)
      setCartoes((m) => new Map(m).set(c.id, c))
      setOrdem((o) => ({ ...o, [colunaId]: [...(o[colunaId] ?? []), c.id] }))
    } catch (e) {
      avisarErro(e)
    }
  }

  const moverParaColuna = async (cartaoId: number, colunaId: number) => {
    const ultimo = ordem[colunaId]?.at(-1)
    const posicao = entre(ultimo !== undefined ? cartoes.get(ultimo)?.posicao : undefined, undefined)
    const novo = await window.api.kanban.moverCartao(cartaoId, colunaId, posicao)
    setCartoes((m) => new Map(m).set(cartaoId, novo))
    setOrdem((o) => {
      const r: Ordem = {}
      for (const k of Object.keys(o)) r[Number(k)] = o[Number(k)].filter((x) => x !== cartaoId)
      r[colunaId] = [...(r[colunaId] ?? []), cartaoId]
      return r
    })
  }

  const removerDoQuadro = (cartaoId: number) => {
    setAberto(null)
    setOrdem((o) => {
      const r: Ordem = {}
      for (const k of Object.keys(o)) r[Number(k)] = o[Number(k)].filter((x) => x !== cartaoId)
      return r
    })
  }

  const novaColuna = async () => {
    if (!dados) return
    const k = await window.api.kanban.criarColuna(dados.quadro.id, 'Nova coluna')
    setDados({ ...dados, colunas: [...dados.colunas, k] })
    setOrdem((o) => ({ ...o, [k.id]: [] }))
  }

  const quadro = dados?.quadro
  const cartaoArrastado = arrastando?.tipo === 'cartao' ? cartoes.get(arrastando.id) : null
  const colunaArrastada = arrastando?.tipo === 'coluna' ? dados?.colunas.find((k) => k.id === arrastando.id) : null

  return (
    <div className="flex h-full flex-col">
      {/* Quadros */}
      <header className="arrastavel flex items-center gap-2 border-b border-border px-6 pb-3 pt-5">
        <h1 className="mr-2 text-2xl font-semibold tracking-tight">Kanban</h1>
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          {quadros.map((q) => (
            <button
              key={q.id}
              onClick={() => {
                setAberto(null)
                setQuadroId(q.id)
              }}
              className={cn(
                'flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-sm transition-colors',
                q.id === quadroId ? 'bg-accent font-medium text-accent-foreground' : 'text-muted-foreground hover:bg-muted'
              )}
            >
              {q.padrao ? <Inbox className="size-3.5" /> : <span className={cn('size-2.5 rounded-full', COR_PONTO[q.cor])} />}
              {q.nome}
            </button>
          ))}
          <Button variante="fantasma" tamanho="pequeno" onClick={() => setDialogo('novo')}>
            <Plus /> Novo quadro
          </Button>
        </div>
        {quadro && (
          <Menu
            gatilho={(abrir) => (
              <Button variante="fantasma" tamanho="icone" onClick={abrir} title="Opções do quadro">
                <Ellipsis />
              </Button>
            )}
            itens={[
              { rotulo: 'Renomear / mudar cor', icone: Pencil, aoClicar: () => setDialogo('editar') },
              { rotulo: 'Nova coluna', icone: Plus, aoClicar: novaColuna },
              { rotulo: 'Cartões arquivados', icone: Archive, aoClicar: () => setDialogo('arquivados') },
              'separador',
              { rotulo: 'Quadros arquivados', icone: Inbox, aoClicar: () => setDialogo('quadrosArquivados') },
              {
                rotulo: 'Arquivar quadro',
                icone: Archive,
                desativado: quadro.padrao,
                aoClicar: async () => {
                  await window.api.kanban.atualizarQuadro(quadro.id, { arquivado: true })
                  const qs = await carregarQuadros()
                  setQuadroId(qs.find((q) => q.padrao)?.id ?? qs[0]?.id ?? null)
                }
              },
              { rotulo: 'Excluir quadro', icone: Trash2, perigo: true, desativado: quadro.padrao, aoClicar: () => setDialogo('excluir') }
            ]}
          />
        )}
      </header>

      {/* Filtros */}
      <div className="flex items-center gap-2 px-6 py-3">
        <div className="relative w-64">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={filtros.texto}
            onChange={(e) => setFiltros({ ...filtros, texto: e.target.value })}
            placeholder="Buscar cartões…"
            className="h-8 pl-8"
          />
        </div>
        <Select
          value={filtros.etiqueta ?? ''}
          onChange={(e) => setFiltros({ ...filtros, etiqueta: e.target.value ? Number(e.target.value) : null })}
          className="h-8 w-44"
        >
          <option value="">Etiqueta: todas</option>
          {etiquetas.map((e) => (
            <option key={e.id} value={e.id}>
              {e.nome}
            </option>
          ))}
        </Select>
        <Select value={filtros.prioridade} onChange={(e) => setFiltros({ ...filtros, prioridade: e.target.value })} className="h-8 w-44">
          <option value="">Prioridade: todas</option>
          <option value="alta">Alta</option>
          <option value="media">Média</option>
          <option value="baixa">Baixa</option>
        </Select>
        <Select
          value={filtros.prazo}
          onChange={(e) => setFiltros({ ...filtros, prazo: e.target.value as Filtros['prazo'] })}
          className="h-8 w-44"
        >
          <option value="">Prazo: todos</option>
          <option value="vencidos">Vencidos</option>
          <option value="hoje">Vence hoje</option>
          <option value="semana">Próximos 7 dias</option>
          <option value="sem">Sem prazo</option>
        </Select>
        {filtrando && (
          <Button variante="fantasma" tamanho="pequeno" onClick={() => setFiltros(SEM_FILTRO)}>
            <X /> Limpar
          </Button>
        )}
        {erro && <span className="ml-auto text-sm text-destructive">{erro}</span>}
      </div>

      {/* Colunas */}
      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 overflow-x-auto">
          {dados && (
            <DndContext
              sensors={sensores}
              collisionDetection={closestCorners}
              onDragStart={aoComecar}
              onDragOver={aoPassar}
              onDragEnd={aoSoltar}
              onDragCancel={() => {
                setArrastando(null)
                if (quadroId) carregarQuadro(quadroId)
              }}
            >
              <div className="flex h-full items-start gap-3 px-6 pb-6">
                <SortableContext items={dados.colunas.map((k) => `k${k.id}`)} strategy={horizontalListSortingStrategy}>
                  {dados.colunas.map((k) => {
                    const todos = (ordem[k.id] ?? []).map((id) => cartoes.get(id)).filter(Boolean) as Cartao[]
                    return (
                      <Coluna
                        key={k.id}
                        coluna={k}
                        cartoes={todos.filter(passa)}
                        totalSemFiltro={todos.length}
                        etiquetas={etiquetas}
                        cartaoAberto={aberto}
                        aoAbrirCartao={setAberto}
                        aoCriarCartao={(t) => criarCartao(k.id, t)}
                        aoRenomear={async (nome) => {
                          const nova = await window.api.kanban.atualizarColuna(k.id, { nome })
                          setDados((d) => d && { ...d, colunas: d.colunas.map((x) => (x.id === k.id ? nova : x)) })
                        }}
                        aoAlternarFinaliza={async () => {
                          const nova = await window.api.kanban.atualizarColuna(k.id, { finaliza: !k.finaliza })
                          setDados((d) => d && { ...d, colunas: d.colunas.map((x) => (x.id === k.id ? nova : x)) })
                        }}
                        aoExcluir={() => setExcluirColuna(k)}
                        podeExcluir={dados.colunas.length > 1}
                      />
                    )
                  })}
                </SortableContext>
                <button
                  onClick={novaColuna}
                  className="flex h-10 w-60 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-dashed border-border text-sm text-muted-foreground hover:bg-muted"
                >
                  <Plus className="size-4" /> Nova coluna
                </button>
              </div>

              <DragOverlay>
                {cartaoArrastado && (
                  <div className="w-68 rotate-2 rounded-lg border border-primary/50 bg-card p-2.5 shadow-xl">
                    <ConteudoCartao cartao={cartaoArrastado} etiquetas={etiquetas} />
                  </div>
                )}
                {colunaArrastada && (
                  <div className="w-72 rounded-xl bg-muted p-3 text-sm font-semibold shadow-xl">{colunaArrastada.nome}</div>
                )}
              </DragOverlay>
            </DndContext>
          )}
        </div>

        {aberto && dados && (
          <PainelCartao
            cartaoId={aberto}
            colunas={dados.colunas}
            quadros={quadros}
            etiquetas={etiquetas}
            aoFechar={() => setAberto(null)}
            aoAtualizar={(c) => setCartoes((m) => new Map(m).set(c.id, { ...m.get(c.id)!, ...c }))}
            aoMoverColuna={moverParaColuna}
            aoRemover={removerDoQuadro}
            aoMudarEtiquetas={() => window.api.kanban.listarEtiquetas().then(setEtiquetas)}
          />
        )}
      </div>

      {/* Diálogos */}
      <DialogoQuadro
        aberto={dialogo === 'novo' || dialogo === 'editar'}
        quadro={dialogo === 'editar' ? quadro : undefined}
        aoFechar={() => setDialogo(null)}
        aoSalvar={async (nome, cor) => {
          try {
            if (dialogo === 'editar' && quadro) {
              await window.api.kanban.atualizarQuadro(quadro.id, { nome, cor })
              await carregarQuadros()
              carregarQuadro(quadro.id)
            } else {
              const q = await window.api.kanban.criarQuadro(nome, cor)
              await carregarQuadros()
              setQuadroId(q.id)
            }
            setDialogo(null)
          } catch (e) {
            avisarErro(e)
          }
        }}
      />

      {quadro && (
        <DialogoArquivados
          aberto={dialogo === 'arquivados'}
          quadroId={quadro.id}
          aoFechar={() => setDialogo(null)}
          aoMudar={() => carregarQuadro(quadro.id)}
        />
      )}

      <DialogoQuadrosArquivados
        aberto={dialogo === 'quadrosArquivados'}
        aoFechar={() => setDialogo(null)}
        aoMudar={carregarQuadros}
      />

      <Confirmar
        aberto={dialogo === 'excluir'}
        titulo="Excluir quadro?"
        texto={<>O quadro “{quadro?.nome}” e todos os seus cartões serão apagados de vez. Para só esconder, use Arquivar.</>}
        aoCancelar={() => setDialogo(null)}
        aoConfirmar={async () => {
          if (!quadro) return
          setDialogo(null)
          await window.api.kanban.excluirQuadro(quadro.id)
          const qs = await carregarQuadros()
          setQuadroId(qs.find((q) => q.padrao)?.id ?? qs[0]?.id ?? null)
        }}
      />

      <Confirmar
        aberto={!!excluirColuna}
        titulo="Excluir coluna?"
        texto={
          <>
            A coluna “{excluirColuna?.nome}” será removida. Os cartões dela ({ordem[excluirColuna?.id ?? -1]?.length ?? 0}) vão para a
            primeira coluna do quadro.
          </>
        }
        aoCancelar={() => setExcluirColuna(null)}
        aoConfirmar={async () => {
          if (!excluirColuna || !quadroId) return
          try {
            await window.api.kanban.excluirColuna(excluirColuna.id)
            carregarQuadro(quadroId)
          } catch (e) {
            avisarErro(e)
          }
          setExcluirColuna(null)
        }}
      />
    </div>
  )
}

function DialogoQuadro({
  aberto,
  quadro,
  aoFechar,
  aoSalvar
}: {
  aberto: boolean
  quadro?: Quadro
  aoFechar: () => void
  aoSalvar: (nome: string, cor: string) => void
}) {
  const [nome, setNome] = useState('')
  const [cor, setCor] = useState('violeta')
  useEffect(() => {
    if (aberto) {
      setNome(quadro?.nome ?? '')
      setCor(quadro?.cor ?? 'azul')
    }
  }, [aberto, quadro])
  const salvar = () => nome.trim() && aoSalvar(nome.trim(), cor)
  return (
    <Dialogo
      aberto={aberto}
      titulo={quadro ? 'Editar quadro' : 'Novo quadro'}
      aoFechar={aoFechar}
      rodape={
        <>
          <Button variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button onClick={salvar} disabled={!nome.trim()}>
            {quadro ? 'Salvar' : 'Criar quadro'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Input autoFocus value={nome} onChange={(e) => setNome(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && salvar()} placeholder="Nome do projeto" />
        <SeletorCor valor={cor} aoMudar={setCor} />
        {!quadro && <p className="text-xs text-muted-foreground">Já vem com as colunas Ideias, Backlog, A fazer, Fazendo e Feito.</p>}
      </div>
    </Dialogo>
  )
}

function DialogoArquivados({ aberto, quadroId, aoFechar, aoMudar }: { aberto: boolean; quadroId: number; aoFechar: () => void; aoMudar: () => void }) {
  const [lista, setLista] = useState<Cartao[]>([])
  const carregar = useCallback(() => window.api.kanban.listarArquivados(quadroId).then(setLista), [quadroId])
  useEffect(() => {
    if (aberto) carregar()
  }, [aberto, carregar])
  return (
    <Dialogo aberto={aberto} titulo="Cartões arquivados" aoFechar={aoFechar}>
      {lista.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum cartão arquivado neste quadro.</p>
      ) : (
        <div className="flex max-h-80 flex-col overflow-y-auto">
          {lista.map((c) => (
            <div key={c.id} className="flex items-center gap-2 border-b border-border py-2 last:border-0">
              <span className="flex-1 truncate text-sm">{c.titulo}</span>
              <Button
                variante="fantasma"
                tamanho="pequeno"
                onClick={async () => {
                  await window.api.kanban.arquivarCartao(c.id, false)
                  carregar()
                  aoMudar()
                }}
              >
                <RotateCcw /> Restaurar
              </Button>
              <Button
                variante="fantasma"
                tamanho="icone"
                title="Excluir de vez"
                onClick={async () => {
                  await window.api.kanban.excluirCartao(c.id)
                  carregar()
                }}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
        </div>
      )}
    </Dialogo>
  )
}

function DialogoQuadrosArquivados({ aberto, aoFechar, aoMudar }: { aberto: boolean; aoFechar: () => void; aoMudar: () => void }) {
  const [lista, setLista] = useState<Quadro[]>([])
  const carregar = useCallback(
    () => window.api.kanban.listarQuadros(true).then((qs) => setLista(qs.filter((q) => q.arquivado))),
    []
  )
  useEffect(() => {
    if (aberto) carregar()
  }, [aberto, carregar])
  return (
    <Dialogo aberto={aberto} titulo="Quadros arquivados" aoFechar={aoFechar}>
      {lista.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum quadro arquivado.</p>
      ) : (
        <div className="flex flex-col">
          {lista.map((q) => (
            <div key={q.id} className="flex items-center gap-2 border-b border-border py-2 last:border-0">
              <span className={cn('size-2.5 rounded-full', COR_PONTO[q.cor])} />
              <span className="flex-1 truncate text-sm">{q.nome}</span>
              <Button
                variante="fantasma"
                tamanho="pequeno"
                onClick={async () => {
                  await window.api.kanban.atualizarQuadro(q.id, { arquivado: false })
                  carregar()
                  aoMudar()
                }}
              >
                <RotateCcw /> Desarquivar
              </Button>
            </div>
          ))}
        </div>
      )}
    </Dialogo>
  )
}
