import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Ellipsis,
  FileText,
  Folder,
  FolderPlus,
  Hash,
  Notebook,
  Pencil,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Sun,
  Trash2,
  X
} from 'lucide-react'
import type { FiltroNotas, NotaResumo, Pasta, ResultadoBusca } from '@shared/tipos'
import { Button } from '@/components/ui/button'
import { Confirmar } from '@/components/ui/dialogo'
import { Input } from '@/components/ui/input'
import { Menu } from '@/components/ui/menu'
import { tempoRelativo } from '@/lib/datas'
import { mensagemErro } from '@/lib/erros'
import { useNavegacao } from '@/lib/navegacao'
import { cn } from '@/lib/utils'
import { EditorNota } from './EditorNota'

type Secao =
  | { tipo: 'todas' }
  | { tipo: 'fixadas' }
  | { tipo: 'pasta'; id: number }
  | { tipo: 'etiqueta'; etiqueta: string }
  | { tipo: 'lixeira' }

function filtroDa(s: Secao): FiltroNotas {
  switch (s.tipo) {
    case 'fixadas':
      return { fixadas: true }
    case 'pasta':
      return { pastaId: s.id }
    case 'etiqueta':
      return { etiqueta: s.etiqueta }
    case 'lixeira':
      return { lixeira: true }
    default:
      return {}
  }
}

const mesmaSecao = (a: Secao, b: Secao) => JSON.stringify(a) === JSON.stringify(b)

export function Notas() {
  const { destino } = useNavegacao()
  const [secao, setSecao] = useState<Secao>({ tipo: 'todas' })
  const [pastas, setPastas] = useState<Pasta[]>([])
  const [etiquetas, setEtiquetas] = useState<{ etiqueta: string; total: number }[]>([])
  const [lista, setLista] = useState<NotaResumo[]>([])
  const [busca, setBusca] = useState('')
  const [resultados, setResultados] = useState<ResultadoBusca[] | null>(null)
  const [atual, setAtual] = useState<number | null>(null)
  const [fechadas, setFechadas] = useState<Set<number>>(new Set())
  const [renomeando, setRenomeando] = useState<number | null>(null)
  const [nomePasta, setNomePasta] = useState('')
  const [excluirPasta, setExcluirPasta] = useState<Pasta | null>(null)
  const [confirmarLixeira, setConfirmarLixeira] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const avisarErro = (e: unknown) => {
    setErro(mensagemErro(e))
    setTimeout(() => setErro(null), 5000)
  }

  const carregarPastas = useCallback(() => window.api.notas.listarPastas().then(setPastas), [])
  const carregarEtiquetas = useCallback(() => window.api.notas.etiquetas().then(setEtiquetas), [])
  const carregarLista = useCallback(() => window.api.notas.listar(filtroDa(secao)).then(setLista), [secao])

  useEffect(() => {
    carregarPastas()
    carregarEtiquetas()
  }, [carregarPastas, carregarEtiquetas])

  useEffect(() => {
    carregarLista()
  }, [carregarLista])

  // Abrir uma nota vinda de outra tela (Início, barra do sistema)
  useEffect(() => {
    if (destino.pagina === 'notas' && destino.notaId) {
      setAtual(destino.notaId)
      setBusca('')
      carregarLista()
      carregarPastas()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destino])

  // Busca com pequena espera enquanto digita
  useEffect(() => {
    const t = busca.trim()
    if (!t) return setResultados(null)
    const id = setTimeout(() => window.api.notas.buscar(t).then(setResultados), 180)
    return () => clearTimeout(id)
  }, [busca])

  const pastaDiario = pastas.find((p) => p.especial === 'diario')

  const abrirHoje = async () => {
    const n = await window.api.notas.notaDoDia()
    setBusca('')
    if (pastaDiario) setSecao({ tipo: 'pasta', id: pastaDiario.id })
    setAtual(n.id)
    carregarLista()
  }

  const novaNota = async () => {
    const pastaId = secao.tipo === 'pasta' ? secao.id : null
    const n = await window.api.notas.criar(pastaId)
    setBusca('')
    if (secao.tipo === 'lixeira' || secao.tipo === 'etiqueta' || secao.tipo === 'fixadas') setSecao({ tipo: 'todas' })
    setAtual(n.id)
    carregarLista()
  }

  const novaPasta = async (paiId: number | null) => {
    const p = await window.api.notas.criarPasta('Nova pasta', paiId)
    await carregarPastas()
    if (paiId) setFechadas((f) => new Set([...f].filter((x) => x !== paiId)))
    setNomePasta(p.nome)
    setRenomeando(p.id)
  }

  const salvarNomePasta = async () => {
    if (renomeando && nomePasta.trim()) await window.api.notas.renomearPasta(renomeando, nomePasta.trim())
    setRenomeando(null)
    carregarPastas()
  }

  const moverParaLixeira = async (id: number) => {
    await window.api.notas.excluir(id)
    if (atual === id) setAtual(null)
    carregarLista()
    carregarEtiquetas()
  }

  // ───── árvore de pastas ─────
  const filhas = useMemo(() => {
    const m = new Map<number | null, Pasta[]>()
    for (const p of pastas) {
      const pai = p.paiId && pastas.some((x) => x.id === p.paiId) ? p.paiId : null
      m.set(pai, [...(m.get(pai) ?? []), p])
    }
    for (const [k, v] of m)
      m.set(
        k,
        v.sort((a, b) => (a.especial ? -1 : b.especial ? 1 : a.nome.localeCompare(b.nome, 'pt-BR')))
      )
    return m
  }, [pastas])

  const ItemNav = ({
    s,
    icone: Icone,
    rotulo,
    nivel = 0,
    extra
  }: {
    s: Secao
    icone: typeof Folder
    rotulo: string
    nivel?: number
    extra?: ReactNode
  }) => (
    <div
      className={cn(
        'group flex h-8 items-center gap-1.5 rounded-md pr-1 text-sm',
        mesmaSecao(secao, s) && !resultados ? 'bg-accent font-medium text-accent-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
      )}
      style={{ paddingLeft: 8 + nivel * 14 }}
    >
      <button
        className="flex min-w-0 flex-1 items-center gap-2 text-left"
        onClick={() => {
          setBusca('')
          setSecao(s)
        }}
      >
        <Icone className="size-4 shrink-0" />
        <span className="truncate">{rotulo}</span>
      </button>
      {extra}
    </div>
  )

  const renderPasta = (p: Pasta, nivel: number): ReactNode => {
    const subs = filhas.get(p.id) ?? []
    const aberta = !fechadas.has(p.id)
    if (renomeando === p.id) {
      return (
        <div key={p.id} style={{ paddingLeft: 8 + nivel * 14 }} className="py-0.5 pr-1">
          <input
            autoFocus
            value={nomePasta}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setNomePasta(e.target.value)}
            onBlur={salvarNomePasta}
            onKeyDown={(e) => {
              if (e.key === 'Enter') salvarNomePasta()
              if (e.key === 'Escape') setRenomeando(null)
            }}
            className="h-7 w-full rounded-md border border-primary/50 bg-background px-2 text-sm outline-none"
          />
        </div>
      )
    }
    return (
      <div key={p.id}>
        <ItemNav
          s={{ tipo: 'pasta', id: p.id }}
          icone={p.especial === 'diario' ? CalendarDays : Folder}
          rotulo={p.nome}
          nivel={nivel}
          extra={
            <>
              {subs.length > 0 && (
                <button
                  onClick={() =>
                    setFechadas((f) => {
                      const n = new Set(f)
                      if (n.has(p.id)) n.delete(p.id)
                      else n.add(p.id)
                      return n
                    })
                  }
                  className="rounded p-0.5 hover:bg-background"
                >
                  {aberta ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
                </button>
              )}
              <Menu
                gatilho={(abrir) => (
                  <button onClick={abrir} className="invisible rounded p-0.5 hover:bg-background group-hover:visible">
                    <Ellipsis className="size-3.5" />
                  </button>
                )}
                itens={[
                  { rotulo: 'Nova subpasta', icone: FolderPlus, aoClicar: () => novaPasta(p.id) },
                  {
                    rotulo: 'Renomear',
                    icone: Pencil,
                    aoClicar: () => {
                      setNomePasta(p.nome)
                      setRenomeando(p.id)
                    }
                  },
                  'separador',
                  { rotulo: 'Excluir pasta', icone: Trash2, perigo: true, desativado: !!p.especial, aoClicar: () => setExcluirPasta(p) }
                ]}
              />
            </>
          }
        />
        {aberta && subs.map((s) => renderPasta(s, nivel + 1))}
      </div>
    )
  }

  const tituloSecao = (() => {
    if (resultados) return `Busca: “${busca.trim()}”`
    switch (secao.tipo) {
      case 'todas':
        return 'Todas as notas'
      case 'fixadas':
        return 'Fixadas'
      case 'lixeira':
        return 'Lixeira'
      case 'etiqueta':
        return `#${secao.etiqueta}`
      case 'pasta':
        return pastas.find((p) => p.id === secao.id)?.nome ?? 'Pasta'
    }
  })()

  const naLixeira = secao.tipo === 'lixeira' && !resultados

  return (
    <div className="flex h-full">
      {/* Navegação das notas */}
      <aside className="flex w-56 shrink-0 flex-col border-r border-border">
        <div className="arrastavel px-3 pb-2 pt-5">
          <h1 className="mb-3 px-1 text-2xl font-semibold tracking-tight">Notas</h1>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar…" className="h-8 pl-8 pr-7" />
            {busca && (
              <button onClick={() => setBusca('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground">
                <X className="size-3.5" />
              </button>
            )}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <Button tamanho="pequeno" onClick={abrirHoje}>
              <Sun /> Hoje
            </Button>
            <Button tamanho="pequeno" variante="contorno" onClick={novaNota}>
              <Plus /> Nova
            </Button>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 pb-3">
          <ItemNav s={{ tipo: 'todas' }} icone={Notebook} rotulo="Todas as notas" />
          <ItemNav s={{ tipo: 'fixadas' }} icone={Pin} rotulo="Fixadas" />

          <div className="mt-4 flex items-center justify-between px-2 pb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Pastas</span>
            <button onClick={() => novaPasta(null)} title="Nova pasta" className="rounded p-0.5 text-muted-foreground hover:bg-muted">
              <FolderPlus className="size-3.5" />
            </button>
          </div>
          {(filhas.get(null) ?? []).map((p) => renderPasta(p, 0))}

          {etiquetas.length > 0 && (
            <>
              <div className="mt-4 px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Etiquetas</div>
              {etiquetas.map((e) => (
                <ItemNav
                  key={e.etiqueta}
                  s={{ tipo: 'etiqueta', etiqueta: e.etiqueta }}
                  icone={Hash}
                  rotulo={e.etiqueta}
                  extra={<span className="text-xs tabular-nums opacity-60">{e.total}</span>}
                />
              ))}
            </>
          )}

          <div className="mt-4">
            <ItemNav s={{ tipo: 'lixeira' }} icone={Trash2} rotulo="Lixeira" />
          </div>
        </nav>
      </aside>

      {/* Lista */}
      <section className="flex w-72 shrink-0 flex-col border-r border-border">
        <div className="arrastavel flex h-[88px] items-end justify-between gap-2 px-4 pb-3">
          <div className="min-w-0">
            <h2 className="truncate font-semibold">{tituloSecao}</h2>
            <p className="text-xs text-muted-foreground">
              {resultados ? resultados.length : lista.length} {(resultados ? resultados.length : lista.length) === 1 ? 'nota' : 'notas'}
              {naLixeira && ' · apagadas após 30 dias'}
            </p>
          </div>
          {naLixeira && lista.length > 0 && (
            <Button variante="fantasma" tamanho="pequeno" onClick={() => setConfirmarLixeira(true)}>
              Esvaziar
            </Button>
          )}
        </div>
        {erro && <p className="px-4 pb-2 text-xs text-destructive">{erro}</p>}

        <div className="flex-1 overflow-y-auto px-2 pb-3">
          {resultados
            ? resultados.map((r) => (
                <button
                  key={r.id}
                  onClick={() => setAtual(r.id)}
                  className={cn('mb-0.5 flex w-full flex-col gap-1 rounded-lg px-3 py-2.5 text-left', atual === r.id ? 'bg-accent' : 'hover:bg-muted')}
                >
                  <span className="truncate text-sm font-medium">{r.titulo || 'Sem título'}</span>
                  <span className="line-clamp-2 text-xs text-muted-foreground" dangerouslySetInnerHTML={{ __html: r.trecho }} />
                </button>
              ))
            : lista.map((n) => (
                <div
                  key={n.id}
                  onClick={() => !naLixeira && setAtual(n.id)}
                  className={cn(
                    'group mb-0.5 flex w-full cursor-pointer flex-col gap-1 rounded-lg px-3 py-2.5 text-left',
                    atual === n.id && !naLixeira ? 'bg-accent' : 'hover:bg-muted',
                    naLixeira && 'cursor-default'
                  )}
                >
                  <div className="flex items-center gap-1.5">
                    {n.fixada && <Pin className="size-3 shrink-0 text-primary" />}
                    <span className="flex-1 truncate text-sm font-medium">{n.titulo || 'Sem título'}</span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">{tempoRelativo(n.atualizadoEm)}</span>
                  </div>
                  <span className="line-clamp-2 text-xs text-muted-foreground">{n.previa || 'Nota vazia'}</span>
                  {naLixeira && (
                    <div className="mt-1 flex gap-1">
                      <Button
                        tamanho="pequeno"
                        variante="contorno"
                        onClick={async () => {
                          await window.api.notas.restaurar(n.id)
                          carregarLista()
                          carregarEtiquetas()
                        }}
                      >
                        <RotateCcw /> Restaurar
                      </Button>
                      <Button
                        tamanho="pequeno"
                        variante="fantasma"
                        onClick={async () => {
                          await window.api.notas.excluirDefinitivo(n.id)
                          carregarLista()
                        }}
                      >
                        Apagar de vez
                      </Button>
                    </div>
                  )}
                </div>
              ))}
          {!resultados && lista.length === 0 && (
            <div className="flex flex-col items-center gap-2 px-4 py-12 text-center text-sm text-muted-foreground">
              <FileText className="size-6 opacity-50" />
              {naLixeira ? 'A lixeira está vazia.' : 'Nenhuma nota aqui ainda.'}
            </div>
          )}
          {resultados && resultados.length === 0 && (
            <p className="px-4 py-12 text-center text-sm text-muted-foreground">Nada encontrado.</p>
          )}
        </div>
      </section>

      {/* Editor */}
      {atual ? (
        <EditorNota
          key={atual}
          notaId={atual}
          pastas={pastas}
          aoSalvar={(r) => {
            setLista((l) => l.map((n) => (n.id === r.id ? r : n)))
            carregarEtiquetas()
          }}
          aoAbrirNota={(id) => setAtual(id)}
          aoFiltrarEtiqueta={(e) => {
            setBusca('')
            setSecao({ tipo: 'etiqueta', etiqueta: e })
          }}
          aoExcluir={moverParaLixeira}
          aoMudarLista={carregarLista}
        />
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center text-muted-foreground">
          <Notebook className="size-8 opacity-40" />
          <p className="text-sm">Escolha uma nota ou crie uma nova.</p>
          <div className="flex gap-2">
            <Button tamanho="pequeno" onClick={abrirHoje}>
              <Sun /> Nota do dia
            </Button>
            <Button tamanho="pequeno" variante="contorno" onClick={novaNota}>
              <Plus /> Nova nota
            </Button>
          </div>
        </div>
      )}

      <Confirmar
        aberto={!!excluirPasta}
        titulo="Excluir pasta?"
        texto={<>A pasta “{excluirPasta?.nome}” e as subpastas serão removidas. As notas dentro delas vão para a lixeira (dá para restaurar por 30 dias).</>}
        aoCancelar={() => setExcluirPasta(null)}
        aoConfirmar={async () => {
          if (!excluirPasta) return
          try {
            await window.api.notas.excluirPasta(excluirPasta.id)
            if (secao.tipo === 'pasta') setSecao({ tipo: 'todas' })
            carregarPastas()
            carregarLista()
          } catch (e) {
            avisarErro(e)
          }
          setExcluirPasta(null)
        }}
      />
      <Confirmar
        aberto={confirmarLixeira}
        titulo="Esvaziar a lixeira?"
        texto="Todas as notas da lixeira serão apagadas de vez. Isso não pode ser desfeito (a não ser restaurando um backup)."
        rotulo="Esvaziar"
        aoCancelar={() => setConfirmarLixeira(false)}
        aoConfirmar={async () => {
          setConfirmarLixeira(false)
          await window.api.notas.esvaziarLixeira()
          carregarLista()
        }}
      />
    </div>
  )
}
