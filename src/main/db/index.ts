import Database from 'better-sqlite3'
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { eq } from 'drizzle-orm'
import * as schema from './schema'

let sqlite: Database.Database | null = null
let db: BetterSQLite3Database<typeof schema> | null = null

/**
 * Abre o banco e aplica as migrações pendentes.
 * Assim, dados criados por uma versão antiga do app são atualizados sozinhos.
 */
export function abrirBanco(arquivo: string, pastaMigracoes: string): void {
  sqlite = new Database(arquivo)
  sqlite.pragma('journal_mode = WAL')
  sqlite.pragma('foreign_keys = ON')
  db = drizzle(sqlite, { schema })
  migrate(db, { migrationsFolder: pastaMigracoes })
}

export function fecharBanco(): void {
  sqlite?.close()
  sqlite = null
  db = null
}

export function sqliteAtual(): Database.Database {
  if (!sqlite) throw new Error('Banco de dados não está aberto')
  return sqlite
}

export function banco(): BetterSQLite3Database<typeof schema> {
  if (!db) throw new Error('Banco de dados não está aberto')
  return db
}

export function lerConfig(chave: string): string | undefined {
  return banco()
    .select()
    .from(schema.configuracoes)
    .where(eq(schema.configuracoes.chave, chave))
    .get()?.valor
}

export function gravarConfig(chave: string, valor: string): void {
  banco()
    .insert(schema.configuracoes)
    .values({ chave, valor })
    .onConflictDoUpdate({ target: schema.configuracoes.chave, set: { valor } })
    .run()
}
