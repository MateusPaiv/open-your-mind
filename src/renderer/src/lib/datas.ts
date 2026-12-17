import { dataISO } from '@shared/doc'

const DIA = 24 * 60 * 60 * 1000

function paraData(iso: string): Date {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(a, m - 1, d)
}

/** Dias entre hoje e a data (negativo = passado). */
export function diasAte(iso: string): number {
  return Math.round((paraData(iso).getTime() - paraData(dataISO()).getTime()) / DIA)
}

export type EstadoPrazo = 'vencido' | 'hoje' | 'futuro'

export function estadoPrazo(iso: string): EstadoPrazo {
  const d = diasAte(iso)
  return d < 0 ? 'vencido' : d === 0 ? 'hoje' : 'futuro'
}

export function rotuloPrazo(iso: string): string {
  const d = diasAte(iso)
  if (d === 0) return 'Hoje'
  if (d === 1) return 'Amanhã'
  if (d === -1) return 'Ontem'
  if (d > 1 && d < 7) return paraData(iso).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')
  return paraData(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

export function rotuloDia(iso: string): string {
  const d = diasAte(iso)
  if (d === 0) return 'Hoje'
  if (d === 1) return 'Amanhã'
  const t = paraData(iso).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'short' })
  return t.charAt(0).toUpperCase() + t.slice(1)
}

/** "agora", "há 5 min", "há 2 h", "ontem", "12/12" */
export function tempoRelativo(isoCompleto: string): string {
  const ms = Date.now() - new Date(isoCompleto).getTime()
  const min = Math.round(ms / 60000)
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  const h = Math.round(min / 60)
  if (h < 24 && new Date(isoCompleto).getDate() === new Date().getDate()) return `há ${h} h`
  const d = diasAte(dataISO(new Date(isoCompleto)))
  if (d === -1) return 'ontem'
  return new Date(isoCompleto).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

export function dataHora(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}
