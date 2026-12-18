import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** **negrito** dentro de uma linha */
function comNegrito(t: string): ReactNode[] {
  return t.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (/^\*\*[^*]+\*\*$/.test(p) ? <strong key={i}>{p.slice(2, -2)}</strong> : p))
}

/** Mostra texto simples com ## títulos, - listas, 1. listas e **negrito** (o formato dos resumos). */
export function TextoFormatado({ texto, className }: { texto: string; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-1.5 text-sm leading-relaxed select-text', className)}>
      {texto.split('\n').map((linha, i) => {
        if (!linha.trim()) return null
        if (/^\s*([-*_]\s*){3,}$/.test(linha)) return <hr key={i} className="my-2 border-border" />
        const titulo = /^\s*(#{1,6})\s+(.*)$/.exec(linha)
        if (titulo)
          return (
            <h3 key={i} className={cn('mt-4 font-semibold first:mt-0', titulo[1].length <= 2 ? 'text-base' : 'text-sm')}>
              {comNegrito(titulo[2])}
            </h3>
          )
        const item = /^(\s*)([-*•]|\d+[.)])\s+(?:\[([ xX])\]\s+)?(.*)$/.exec(linha)
        if (item) {
          const nivel = Math.min(3, Math.floor(item[1].replace(/\t/g, '  ').length / 2))
          const marca = item[3] !== undefined ? (item[3] === ' ' ? '☐' : '☑') : /\d/.test(item[2]) ? item[2] : '•'
          return (
            <div key={i} className="flex gap-2" style={{ paddingLeft: 4 + nivel * 18 }}>
              <span className="shrink-0 text-muted-foreground">{marca}</span>
              <span className="min-w-0 break-words">{comNegrito(item[4])}</span>
            </div>
          )
        }
        return (
          <p key={i} className="break-words">
            {comNegrito(linha)}
          </p>
        )
      })}
    </div>
  )
}
