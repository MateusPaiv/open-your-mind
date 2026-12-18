import { useEffect, useRef, useState } from 'react'
import { Check, RotateCcw } from 'lucide-react'
import { PROMPT_RESUMO_PADRAO } from '@shared/resumo'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/input'

/** Edita o prompt do resumo. Salva sozinho, também ao fechar a tela no meio. */
export function EditorPrompt({ linhas = 14 }: { linhas?: number }) {
  const [prompt, setPrompt] = useState<string | null>(null)
  const [salvo, setSalvo] = useState(false)
  const pendente = useRef<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const salvarAgora = async () => {
    clearTimeout(timer.current)
    if (pendente.current === null) return
    const p = pendente.current
    pendente.current = null
    await window.api.resumo.salvarPrompt(p)
    setSalvo(true)
  }

  useEffect(() => {
    window.api.resumo.obterPrompt().then(setPrompt)
    return () => void salvarAgora()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (prompt === null) return null
  const mudar = (p: string) => {
    setPrompt(p)
    setSalvo(false)
    pendente.current = p
    clearTimeout(timer.current)
    timer.current = setTimeout(salvarAgora, 600)
  }
  return (
    <div>
      <Textarea value={prompt} rows={linhas} onChange={(e) => mudar(e.target.value)} onBlur={salvarAgora} className="text-xs leading-relaxed" />
      <div className="mt-2 flex items-center gap-3">
        <Button variante="fantasma" tamanho="pequeno" disabled={prompt === PROMPT_RESUMO_PADRAO} onClick={() => mudar(PROMPT_RESUMO_PADRAO)}>
          <RotateCcw /> Voltar ao padrão
        </Button>
        {salvo && (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <Check className="size-3.5 text-primary" /> Salvo. Vale para os próximos resumos
          </span>
        )}
      </div>
    </div>
  )
}
