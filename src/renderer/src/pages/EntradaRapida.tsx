import { useEffect, useRef, useState } from 'react'
import { Check, Lightbulb } from 'lucide-react'
import type { Quadro } from '@shared/tipos'
import { mensagemErro } from '@/lib/erros'

/** Janelinha aberta pela barra do sistema: anota uma ideia e fecha. */
export function EntradaRapida() {
  const [texto, setTexto] = useState('')
  const [quadros, setQuadros] = useState<Quadro[]>([])
  const [quadroId, setQuadroId] = useState<number | null>(null)
  const [estado, setEstado] = useState<'digitando' | 'salvo' | string>('digitando')
  const ref = useRef<HTMLInputElement>(null)

  useEffect(() => {
    document.documentElement.classList.add('janela-transparente')
    window.api.kanban.listarQuadros().then((qs) => {
      setQuadros(qs)
      setQuadroId(qs.find((q) => q.padrao)?.id ?? qs[0]?.id ?? null)
    })
    ref.current?.focus()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && window.api.entradaRapida.fechar()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [])

  const salvar = async () => {
    if (!texto.trim()) return
    try {
      await window.api.kanban.criarIdeia(texto.trim(), quadroId ?? undefined)
      setEstado('salvo')
      setTimeout(() => window.api.entradaRapida.fechar(), 550)
    } catch (e) {
      setEstado(mensagemErro(e))
    }
  }

  return (
    <div className="flex h-full flex-col justify-center gap-3 rounded-2xl border border-border bg-card/95 p-4 shadow-2xl">
      <div className="flex items-center gap-3">
        {estado === 'salvo' ? (
          <Check className="size-5 shrink-0 text-emerald-500" />
        ) : (
          <Lightbulb className="size-5 shrink-0 text-primary" />
        )}
        <input
          ref={ref}
          autoFocus
          value={texto}
          disabled={estado === 'salvo'}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && salvar()}
          placeholder={estado === 'salvo' ? 'Ideia salva!' : 'Qual é a ideia?'}
          className="h-10 flex-1 bg-transparent text-lg outline-none placeholder:text-muted-foreground/70"
        />
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-border pt-3 text-xs text-muted-foreground">
        <label className="flex items-center gap-2">
          Salvar em
          <select
            value={quadroId ?? ''}
            onChange={(e) => setQuadroId(Number(e.target.value))}
            className="rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground outline-none"
          >
            {quadros.map((q) => (
              <option key={q.id} value={q.id}>
                {q.nome}
              </option>
            ))}
          </select>
          → Ideias
        </label>
        <span>{estado !== 'digitando' && estado !== 'salvo' ? <span className="text-destructive">{estado}</span> : 'Enter salva · Esc fecha'}</span>
      </div>
    </div>
  )
}
