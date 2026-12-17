import type { ReactNode } from 'react'

export function Cabecalho({ titulo, descricao, acoes }: { titulo: string; descricao?: string; acoes?: ReactNode }) {
  return (
    <header className="arrastavel flex min-h-14 items-end justify-between gap-4 px-8 pb-2 pt-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
        {descricao && <p className="mt-1 text-sm text-muted-foreground">{descricao}</p>}
      </div>
      {acoes}
    </header>
  )
}
