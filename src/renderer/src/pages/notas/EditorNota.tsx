import { useEffect, useRef, useState } from 'react'
import { Check, Ellipsis, FolderOpen, Hash, Link2, Pin, PinOff, Trash2 } from 'lucide-react'
import type { Nota, NotaResumo, Pasta } from '@shared/tipos'
import { Editor } from '@/components/editor/Editor'
import { Button } from '@/components/ui/button'
import { Menu } from '@/components/ui/menu'
import { dataHora } from '@/lib/datas'

interface Props {
  notaId: number
  pastas: Pasta[]
  aoSalvar: (r: NotaResumo) => void
  aoAbrirNota: (id: number) => void
  aoFiltrarEtiqueta: (e: string) => void
  aoExcluir: (id: number) => void
  aoMudarLista: () => void
}

type Estado = 'salvo' | 'salvando' | 'pendente'

export function EditorNota(p: Props) {
  const [nota, setNota] = useState<Nota | null>(null)
  const [titulo, setTitulo] = useState('')
  const [estado, setEstado] = useState<Estado>('salvo')
  const pendente = useRef<{ titulo?: string; conteudo?: string }>({})
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const aoSalvarRef = useRef(p.aoSalvar)
  aoSalvarRef.current = p.aoSalvar

  const salvarAgora = async (id: number) => {
    clearTimeout(timer.current)
    const dados = pendente.current
    if (dados.titulo === undefined && dados.conteudo === undefined) return
    pendente.current = {}
    setEstado('salvando')
    const r = await window.api.notas.salvar(id, dados)
    aoSalvarRef.current(r)
    setEstado((e) => (e === 'salvando' ? 'salvo' : e))
    // etiquetas e links podem ter mudado
    if (dados.conteudo !== undefined) window.api.notas.obter(id).then((n) => setNota((a) => (a && a.id === id ? { ...a, etiquetas: n.etiquetas } : a)))
  }

  const agendar = (dados: { titulo?: string; conteudo?: string }) => {
    pendente.current = { ...pendente.current, ...dados }
    setEstado('pendente')
    clearTimeout(timer.current)
    const id = p.notaId
    timer.current = setTimeout(() => salvarAgora(id), 600)
  }

  useEffect(() => {
    const id = p.notaId
    setNota(null)
    window.api.notas.obter(id).then((n) => {
      setNota(n)
      setTitulo(n.titulo)
      setEstado('salvo')
    })
    // salva o que faltou ao trocar de nota ou sair da tela
    return () => {
      salvarAgora(id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.notaId])

  if (!nota) return <div className="flex-1" />

  const pasta = p.pastas.find((x) => x.id === nota.pastaId)

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="arrastavel flex items-center gap-2 whitespace-nowrap border-b border-border px-8 py-2.5 text-xs text-muted-foreground">
        <FolderOpen className="size-3.5 shrink-0" />
        <span className="truncate">{pasta?.nome ?? 'Sem pasta'}</span>
        <span className="mx-1">·</span>
        <span className="truncate">Editada {dataHora(nota.atualizadoEm)}</span>
        <span className="ml-auto flex items-center gap-1">
          {estado === 'salvo' ? (
            <>
              <Check className="size-3.5" /> Salvo
            </>
          ) : (
            'Salvando…'
          )}
        </span>
        <Button
          variante="fantasma"
          tamanho="icone"
          title={nota.fixada ? 'Desafixar' : 'Fixar no topo'}
          onClick={async () => {
            await window.api.notas.fixar(nota.id, !nota.fixada)
            setNota({ ...nota, fixada: !nota.fixada })
            p.aoMudarLista()
          }}
        >
          {nota.fixada ? <PinOff /> : <Pin />}
        </Button>
        <Menu
          gatilho={(abrir) => (
            <Button variante="fantasma" tamanho="icone" onClick={abrir} title="Mais opções">
              <Ellipsis />
            </Button>
          )}
          itens={[
            ...[{ id: null as number | null, nome: 'Sem pasta' }, ...p.pastas]
              .filter((x) => x.id !== nota.pastaId)
              .map((x) => ({
                rotulo: `Mover para: ${x.nome}`,
                icone: FolderOpen,
                aoClicar: async () => {
                  await window.api.notas.mover(nota.id, x.id)
                  setNota({ ...nota, pastaId: x.id })
                  p.aoMudarLista()
                }
              })),
            'separador' as const,
            { rotulo: 'Mover para a lixeira', icone: Trash2, perigo: true, aoClicar: () => p.aoExcluir(nota.id) }
          ]}
        />
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl px-8 pb-16 pt-8">
          <textarea
            value={titulo}
            rows={1}
            onChange={(e) => {
              const t = e.target.value.replace(/\n/g, ' ')
              setTitulo(t)
              agendar({ titulo: t })
            }}
            onKeyDown={(e) => {
              // Enter no título pula para o texto
              if (e.key === 'Enter') {
                e.preventDefault()
                ;(document.querySelector('.conteudo-editor') as HTMLElement | null)?.focus()
              }
            }}
            placeholder="Sem título"
            className="field-sizing-content mb-4 w-full resize-none bg-transparent text-3xl font-bold leading-tight tracking-tight outline-none placeholder:text-muted-foreground/50"
          />
          <Editor
            key={nota.id}
            notaId={nota.id}
            conteudo={nota.conteudo}
            aoMudar={(json) => agendar({ conteudo: json })}
            aoAbrirNota={p.aoAbrirNota}
            aoClicarEtiqueta={p.aoFiltrarEtiqueta}
            autoFoco={!nota.titulo}
            placeholder="Escreva aqui… Use [[ para linkar outra nota e #etiqueta para marcar."
          />

          {(nota.etiquetas.length > 0 || nota.mencionadaEm.length > 0) && (
            <div className="mt-10 flex flex-col gap-4 border-t border-border pt-4">
              {nota.etiquetas.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Hash className="size-4 text-muted-foreground" />
                  {nota.etiquetas.map((e) => (
                    <button
                      key={e}
                      onClick={() => p.aoFiltrarEtiqueta(e)}
                      className="rounded-md bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground hover:opacity-80"
                    >
                      #{e}
                    </button>
                  ))}
                </div>
              )}
              {nota.mencionadaEm.length > 0 && (
                <div>
                  <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <Link2 className="size-3.5" /> Mencionada em
                  </h4>
                  <div className="flex flex-col">
                    {nota.mencionadaEm.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => p.aoAbrirNota(m.id)}
                        className="rounded-md px-2 py-1 text-left text-sm text-accent-foreground hover:bg-muted"
                      >
                        ↗ {m.titulo || 'Sem título'}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
