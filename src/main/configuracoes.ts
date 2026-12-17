import type { Configuracoes, Tema } from '../shared/api'
import { gravarConfig, lerConfig } from './db'

const PADRAO: Configuracoes = { tema: 'sistema', backupDiarios: 7, backupSemanais: 4 }
const TEMAS: Tema[] = ['claro', 'escuro', 'sistema']

const inteiro = (v: string | undefined, padrao: number, min: number, max: number) => {
  const n = Number(v)
  return Number.isInteger(n) ? Math.min(max, Math.max(min, n)) : padrao
}

export function obterConfiguracoes(): Configuracoes {
  const tema = lerConfig('tema') as Tema | undefined
  return {
    tema: tema && TEMAS.includes(tema) ? tema : PADRAO.tema,
    backupDiarios: inteiro(lerConfig('backup.diarios'), PADRAO.backupDiarios, 1, 60),
    backupSemanais: inteiro(lerConfig('backup.semanais'), PADRAO.backupSemanais, 0, 52)
  }
}

export function salvarConfiguracoes(p: Partial<Configuracoes>): Configuracoes {
  if (p.tema && TEMAS.includes(p.tema)) gravarConfig('tema', p.tema)
  if (p.backupDiarios !== undefined)
    gravarConfig('backup.diarios', String(inteiro(String(p.backupDiarios), 7, 1, 60)))
  if (p.backupSemanais !== undefined)
    gravarConfig('backup.semanais', String(inteiro(String(p.backupSemanais), 4, 0, 52)))
  return obterConfiguracoes()
}
