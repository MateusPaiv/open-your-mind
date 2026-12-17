import { copyFileSync, existsSync, readdirSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { InfoBackup, TipoBackup } from '../shared/api'
import type { Caminhos } from './caminhos'
import { abrirBanco, fecharBanco, sqliteAtual } from './db'
import { obterConfiguracoes } from './configuracoes'

// Nome dos arquivos: banco_2026-12-16_09-30-00_diario.db
const PADRAO_NOME = /^banco_(\d{4}-\d{2}-\d{2})_(\d{2})-(\d{2})-(\d{2})_([a-z-]+)\.db$/
const TIPOS: TipoBackup[] = ['diario', 'semanal', 'fechamento', 'manual', 'pre-restauracao']
const DIA_MS = 24 * 60 * 60 * 1000

const doisDig = (n: number) => String(n).padStart(2, '0')
const dataLocal = (d: Date) =>
  `${d.getFullYear()}-${doisDig(d.getMonth() + 1)}-${doisDig(d.getDate())}`
const horaLocal = (d: Date) =>
  `${doisDig(d.getHours())}-${doisDig(d.getMinutes())}-${doisDig(d.getSeconds())}`

export class Backups {
  constructor(
    private caminhos: Caminhos,
    private migracoes: string
  ) {}

  listar(): InfoBackup[] {
    if (!existsSync(this.caminhos.backups)) return []
    const lista: InfoBackup[] = []
    for (const arquivo of readdirSync(this.caminhos.backups)) {
      const m = PADRAO_NOME.exec(arquivo)
      if (!m || !TIPOS.includes(m[5] as TipoBackup)) continue
      const [ano, mes, dia] = m[1].split('-').map(Number)
      const data = new Date(ano, mes - 1, dia, Number(m[2]), Number(m[3]), Number(m[4]))
      lista.push({
        arquivo,
        tipo: m[5] as TipoBackup,
        data: data.toISOString(),
        tamanhoBytes: statSync(join(this.caminhos.backups, arquivo)).size
      })
    }
    return lista.sort((a, b) => b.data.localeCompare(a.data))
  }

  /** Cópia consistente do banco, mesmo com o app em uso. */
  fazer(tipo: TipoBackup): InfoBackup {
    const agora = new Date()
    let arquivo = `banco_${dataLocal(agora)}_${horaLocal(agora)}_${tipo}.db`
    // evita colisão se dois backups caírem no mesmo segundo
    for (let i = 1; existsSync(join(this.caminhos.backups, arquivo)); i++) {
      const s = new Date(agora.getTime() + i * 1000)
      arquivo = `banco_${dataLocal(s)}_${horaLocal(s)}_${tipo}.db`
    }
    const destino = join(this.caminhos.backups, arquivo)
    sqliteAtual().prepare('VACUUM INTO ?').run(destino)
    return {
      arquivo,
      tipo,
      data: agora.toISOString(),
      tamanhoBytes: statSync(destino).size
    }
  }

  /** Roda ao abrir o app e de hora em hora: faz o diário/semanal se ainda não houver. */
  rotina(): void {
    const lista = this.listar()
    const hoje = dataLocal(new Date())
    const temDiarioHoje = lista.some(
      (b) => b.tipo === 'diario' && dataLocal(new Date(b.data)) === hoje
    )
    if (!temDiarioHoje) this.fazer('diario')

    const { backupSemanais } = obterConfiguracoes()
    if (backupSemanais > 0) {
      const ultimoSemanal = lista.find((b) => b.tipo === 'semanal')
      if (!ultimoSemanal || Date.now() - new Date(ultimoSemanal.data).getTime() >= 7 * DIA_MS)
        this.fazer('semanal')
    }
    this.limpar()
  }

  /** Apaga os backups automáticos mais antigos. Os manuais nunca são apagados. */
  limpar(): void {
    const { backupDiarios, backupSemanais } = obterConfiguracoes()
    const manter: Record<TipoBackup, number> = {
      diario: backupDiarios,
      semanal: backupSemanais,
      fechamento: 3,
      'pre-restauracao': 3,
      manual: Infinity
    }
    const contagem: Partial<Record<TipoBackup, number>> = {}
    for (const b of this.listar()) {
      contagem[b.tipo] = (contagem[b.tipo] ?? 0) + 1
      if (contagem[b.tipo]! > manter[b.tipo]) rmSync(join(this.caminhos.backups, b.arquivo))
    }
  }

  /** Troca o banco atual por um backup. Antes, guarda uma cópia do estado atual. */
  restaurar(arquivo: string): void {
    const alvo = this.listar().find((b) => b.arquivo === arquivo)
    if (!alvo) throw new Error('Backup não encontrado')
    this.fazer('pre-restauracao')
    fecharBanco()
    const banco = this.caminhos.banco
    try {
      for (const extra of ['-wal', '-shm']) rmSync(banco + extra, { force: true })
      copyFileSync(join(this.caminhos.backups, alvo.arquivo), banco)
    } finally {
      abrirBanco(banco, this.migracoes)
    }
    this.limpar()
  }
}
