import { app } from 'electron'
import type { Configuracoes, Tema } from '../shared/api'
import { gravarConfig, lerConfig } from './db'

const PADRAO: Configuracoes = {
  tema: 'sistema',
  backupDiarios: 7,
  backupSemanais: 4,
  avisarReunioes: true,
  minutosAviso: 1,
  perguntarAoTerminar: true,
  abrirAoLigar: false
}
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
    backupSemanais: inteiro(lerConfig('backup.semanais'), PADRAO.backupSemanais, 0, 52),
    avisarReunioes: (lerConfig('agenda.avisar') ?? '1') === '1',
    minutosAviso: inteiro(lerConfig('agenda.minutosAviso'), PADRAO.minutosAviso, 0, 30),
    perguntarAoTerminar: (lerConfig('agenda.perguntarAoTerminar') ?? '1') === '1',
    // fica guardado no próprio sistema (itens de início), não no banco
    abrirAoLigar: app.isPackaged && app.getLoginItemSettings().openAtLogin
  }
}

export function salvarConfiguracoes(p: Partial<Configuracoes>): Configuracoes {
  if (p.tema && TEMAS.includes(p.tema)) gravarConfig('tema', p.tema)
  if (p.backupDiarios !== undefined)
    gravarConfig('backup.diarios', String(inteiro(String(p.backupDiarios), 7, 1, 60)))
  if (p.backupSemanais !== undefined)
    gravarConfig('backup.semanais', String(inteiro(String(p.backupSemanais), 4, 0, 52)))
  if (p.avisarReunioes !== undefined) gravarConfig('agenda.avisar', p.avisarReunioes ? '1' : '0')
  if (p.minutosAviso !== undefined) gravarConfig('agenda.minutosAviso', String(inteiro(String(p.minutosAviso), 1, 0, 30)))
  if (p.perguntarAoTerminar !== undefined) gravarConfig('agenda.perguntarAoTerminar', p.perguntarAoTerminar ? '1' : '0')
  if (p.abrirAoLigar !== undefined && app.isPackaged)
    app.setLoginItemSettings({ openAtLogin: !!p.abrirAoLigar, args: process.platform === 'win32' ? ['--ao-ligar'] : undefined })
  return obterConfiguracoes()
}

/** O app foi aberto sozinho quando o computador ligou? (então fica só na barra do sistema) */
export function abertoAoLigar(): boolean {
  if (!app.isPackaged) return false
  if (process.platform === 'win32') return process.argv.includes('--ao-ligar')
  return !!app.getLoginItemSettings().wasOpenedAtLogin
}
