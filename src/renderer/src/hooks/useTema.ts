import { useEffect } from 'react'
import type { Tema } from '@shared/api'

/** Aplica a classe "dark" no documento conforme a preferência (ou o sistema). */
export function useTema(tema: Tema | undefined): void {
  useEffect(() => {
    if (!tema) return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const aplicar = () => {
      const escuro = tema === 'escuro' || (tema === 'sistema' && mq.matches)
      document.documentElement.classList.toggle('dark', escuro)
    }
    aplicar()
    mq.addEventListener('change', aplicar)
    return () => mq.removeEventListener('change', aplicar)
  }, [tema])
}
