import { useEffect, useRef, useState } from 'react'
import { ExternalLink, NotebookPen } from 'lucide-react'
import type { Nota } from '@shared/tipos'
import { Editor } from '@/components/editor/Editor'
import { Button } from '@/components/ui/button'
import { useNavegacao } from '@/lib/navegacao'

/** As anotações da reunião: uma nota de verdade (pasta "Reuniões"), editada aqui mesmo. */
export function NotaReuniao({ reuniaoId, notaId, gravando }: { reuniaoId: number; notaId: number | null; gravando: boolean }) {
  const { navegar } = useNavegacao()
  const [nota, setNota] = useState<Nota | null | 'sem'>(null)
  const pendente = useRef<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const salvarAgora = (id: number) => {
    clearTimeout(timer.current)
    if (pendente.current === null) return
    const conteudo = pendente.current
    pendente.current = null
    void window.api.notas.salvar(id, { conteudo })
  }

  useEffect(() => {
    if (!notaId) {
      setNota('sem')
      return
    }
    setNota(null)
    window.api.notas
      .obter(notaId)
      .then((n) => setNota(n.excluidaEm ? 'sem' : n))
      .catch(() => setNota('sem'))
    return () => salvarAgora(notaId)
  }, [notaId])

  if (nota === null) return null
  if (nota === 'sem')
    return (
      <div className="flex flex-col items-center gap-3 py-12 text-center">
        <NotebookPen className="size-8 text-muted-foreground/60" />
        <p className="text-sm text-muted-foreground">Esta reunião ainda não tem anotações.</p>
        <Button variante="contorno" onClick={async () => setNota(await window.api.notas.obter(await window.api.reunioes.criarNota(reuniaoId)))}>
          Criar anotações
        </Button>
      </div>
    )

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{gravando ? 'Anote o que quiser durante a reunião — salva sozinho.' : 'Também fica em Notas → Reuniões.'}</span>
        <button className="flex items-center gap-1 hover:text-foreground" onClick={() => navegar({ pagina: 'notas', notaId: nota.id })}>
          <ExternalLink className="size-3.5" /> Abrir em Notas
        </button>
      </div>
      <Editor
        key={nota.id}
        conteudo={nota.conteudo}
        notaId={nota.id}
        autoFoco={gravando}
        placeholder="Anotações da reunião… use [[ para ligar a outras notas"
        aoAbrirNota={(id) => navegar({ pagina: 'notas', notaId: id })}
        aoMudar={(json) => {
          pendente.current = json
          clearTimeout(timer.current)
          timer.current = setTimeout(() => salvarAgora(nota.id), 600)
        }}
        className="min-h-64"
      />
    </div>
  )
}
