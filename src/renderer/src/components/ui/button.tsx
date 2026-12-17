import { cva, type VariantProps } from 'class-variance-authority'
import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

const variantes = cva(
  'inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors ' +
    'disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 [&_svg]:size-4',
  {
    variants: {
      variante: {
        primario: 'bg-primary text-primary-foreground hover:bg-primary/90',
        contorno: 'border border-border bg-card hover:bg-muted',
        fantasma: 'hover:bg-muted',
        perigo: 'bg-destructive text-white hover:bg-destructive/90'
      },
      tamanho: {
        normal: 'h-9 px-4',
        pequeno: 'h-8 px-3 text-xs',
        icone: 'size-8'
      }
    },
    defaultVariants: { variante: 'primario', tamanho: 'normal' }
  }
)

type Props = ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof variantes>

export function Button({ className, variante, tamanho, ...props }: Props) {
  return <button className={cn(variantes({ variante, tamanho }), className)} {...props} />
}
