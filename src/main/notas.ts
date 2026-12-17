import { and, asc, desc, eq, inArray, isNotNull, isNull, like, lt, max, ne, sql } from 'drizzle-orm'
import type { NotasApi } from '../shared/api'
import type { Nota, NotaResumo, Pasta } from '../shared/tipos'
import {
  MODELO_DIARIO_PADRAO,
  dataISO,
  etiquetasDoTexto,
  lerDoc,
  linksDoDoc,
  modeloParaDoc,
  renomearLinks,
  textoDoDoc,
  tituloDiario
} from '../shared/doc'
import { banco, gravarConfig, lerConfig, sqliteAtual } from './db'
import { linksNotas, notas, notasEtiquetas, pastas } from './db/schema'

const agora = () => new Date().toISOString()
const DIAS_LIXEIRA = 30
const previa = (texto: string) => texto.replace(/\s+/g, ' ').slice(0, 160)

type LinhaNota = typeof notas.$inferSelect

const resumo = ({ conteudo: _c, texto, ...n }: LinhaNota): NotaResumo => ({ ...n, previa: previa(texto) })

function linhaNota(id: number): LinhaNota {
  const n = banco().select().from(notas).where(eq(notas.id, id)).get()
  if (!n) throw new Error('Nota não encontrada')
  return n
}

/** Atualiza índice de busca, etiquetas e links a partir do conteúdo. */
function indexar(id: number, titulo: string, texto: string, conteudo: string): void {
  const db = banco()
  const sqlite = sqliteAtual()
  sqlite.prepare('DELETE FROM notas_fts WHERE rowid = ?').run(id)
  sqlite.prepare('INSERT INTO notas_fts(rowid, titulo, texto) VALUES (?, ?, ?)').run(id, titulo, texto)

  db.delete(notasEtiquetas).where(eq(notasEtiquetas.notaId, id)).run()
  for (const etiqueta of etiquetasDoTexto(texto)) db.insert(notasEtiquetas).values({ notaId: id, etiqueta }).run()

  db.delete(linksNotas).where(eq(linksNotas.origemId, id)).run()
  const destinos = linksDoDoc(lerDoc(conteudo)).filter((d) => d !== id)
  if (destinos.length) {
    const existentes = db.select({ id: notas.id }).from(notas).where(inArray(notas.id, destinos)).all()
    for (const d of existentes) db.insert(linksNotas).values({ origemId: id, destinoId: d.id }).run()
  }
}

function desindexar(id: number): void {
  sqliteAtual().prepare('DELETE FROM notas_fts WHERE rowid = ?').run(id)
}

/** Pasta especial criada pelo app ("diario", "reunioes"): não pode ser excluída. */
export function pastaEspecial(especial: 'diario' | 'reunioes'): Pasta {
  const db = banco()
  const p = db.select().from(pastas).where(eq(pastas.especial, especial)).get()
  if (p) return p
  const nome = especial === 'diario' ? 'Diário' : 'Reuniões'
  return db.insert(pastas).values({ nome, especial, posicao: especial === 'diario' ? 0 : 0.5 }).returning().get()
}

function pastaDiario(): Pasta {
  const db = banco()
  const p = db.select().from(pastas).where(eq(pastas.especial, 'diario')).get()
  if (p) return p
  return db.insert(pastas).values({ nome: 'Diário', especial: 'diario', posicao: 0 }).returning().get()
}

/** Primeiro uso: cria a pasta Diário. Sempre: apaga da lixeira o que passou de 30 dias. */
export function prepararNotas(): void {
  pastaDiario()
  const limite = new Date(Date.now() - DIAS_LIXEIRA * 24 * 60 * 60 * 1000).toISOString()
  const vencidas = banco()
    .select({ id: notas.id })
    .from(notas)
    .where(and(isNotNull(notas.excluidaEm), lt(notas.excluidaEm, limite)))
    .all()
  for (const { id } of vencidas) {
    desindexar(id)
    banco().delete(notas).where(eq(notas.id, id)).run()
  }
}

function idsDescendentes(raiz: number): number[] {
  const todas = banco().select({ id: pastas.id, paiId: pastas.paiId }).from(pastas).all()
  const resultado = [raiz]
  for (let i = 0; i < resultado.length; i++)
    for (const p of todas) if (p.paiId === resultado[i]) resultado.push(p.id)
  return resultado
}

/** Transforma o texto digitado numa consulta de busca segura ("palavra"* para cada termo). */
export function consultaFts(textoBusca: string): string | null {
  const termos = textoBusca
    .normalize('NFC')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .slice(0, 10)
  return termos.length ? termos.map((t) => `"${t}"*`).join(' ') : null
}

export const escaparHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export const notasApi: NotasApi = {
  async listarPastas() {
    return banco().select().from(pastas).orderBy(asc(pastas.posicao), asc(pastas.nome)).all()
  },

  async criarPasta(nome, paiId) {
    const n = String(nome ?? '').trim().slice(0, 120) || 'Nova pasta'
    const db = banco()
    const posicao = (db.select({ m: max(pastas.posicao) }).from(pastas).get()?.m ?? 0) + 1
    return db.insert(pastas).values({ nome: n, paiId: paiId ?? null, posicao }).returning().get()
  },

  async renomearPasta(id, nome) {
    const n = String(nome ?? '').trim().slice(0, 120)
    if (n) banco().update(pastas).set({ nome: n }).where(eq(pastas.id, id)).run()
  },

  async moverPasta(id, paiId) {
    if (paiId !== null && idsDescendentes(id).includes(paiId))
      throw new Error('Não dá para mover uma pasta para dentro dela mesma')
    banco().update(pastas).set({ paiId }).where(eq(pastas.id, id)).run()
  },

  /** As notas da pasta (e subpastas) vão para a lixeira; as pastas são apagadas. */
  async excluirPasta(id) {
    const db = banco()
    const p = db.select().from(pastas).where(eq(pastas.id, id)).get()
    if (!p) return
    if (p.especial) throw new Error('Esta pasta é usada pelo app e não pode ser excluída')
    const ids = idsDescendentes(id)
    db.transaction((tx) => {
      tx.update(notas)
        .set({ excluidaEm: agora() })
        .where(and(inArray(notas.pastaId, ids), isNull(notas.excluidaEm)))
        .run()
      tx.delete(pastas).where(inArray(pastas.id, ids)).run()
    })
  },

  async listar(filtro) {
    const db = banco()
    const condicoes = [filtro?.lixeira ? isNotNull(notas.excluidaEm) : isNull(notas.excluidaEm)]
    if (filtro?.pastaId !== undefined)
      condicoes.push(filtro.pastaId === null ? isNull(notas.pastaId) : eq(notas.pastaId, filtro.pastaId))
    if (filtro?.fixadas) condicoes.push(eq(notas.fixada, true))
    if (filtro?.etiqueta) {
      const ids = db
        .select({ id: notasEtiquetas.notaId })
        .from(notasEtiquetas)
        .where(eq(notasEtiquetas.etiqueta, filtro.etiqueta.toLowerCase()))
        .all()
        .map((r) => r.id)
      condicoes.push(inArray(notas.id, ids.length ? ids : [-1]))
    }
    const ordem = filtro?.pastaId !== undefined && filtro.pastaId === pastaDiario().id
      ? [desc(notas.diaria), desc(notas.atualizadoEm)]
      : [desc(notas.fixada), desc(notas.atualizadoEm)]
    return db.select().from(notas).where(and(...condicoes)).orderBy(...ordem).all().map(resumo)
  },

  async recentes(limite) {
    return banco()
      .select()
      .from(notas)
      .where(isNull(notas.excluidaEm))
      .orderBy(desc(notas.atualizadoEm))
      .limit(Math.min(Math.max(1, limite), 50))
      .all()
      .map(resumo)
  },

  async obter(id) {
    const db = banco()
    const n = linhaNota(id)
    const etiquetas = db
      .select({ e: notasEtiquetas.etiqueta })
      .from(notasEtiquetas)
      .where(eq(notasEtiquetas.notaId, id))
      .all()
      .map((r) => r.e)
    const mencionadaEm = db
      .select({ id: notas.id, titulo: notas.titulo })
      .from(linksNotas)
      .innerJoin(notas, eq(notas.id, linksNotas.origemId))
      .where(and(eq(linksNotas.destinoId, id), isNull(notas.excluidaEm)))
      .orderBy(desc(notas.atualizadoEm))
      .all()
    return { ...resumo(n), conteudo: n.conteudo, etiquetas, mencionadaEm } satisfies Nota
  },

  async criar(pastaId, titulo) {
    const n = banco()
      .insert(notas)
      .values({ pastaId: pastaId ?? null, titulo: String(titulo ?? '').slice(0, 300) })
      .returning()
      .get()
    indexar(n.id, n.titulo, '', '')
    return notasApi.obter(n.id)
  },

  async salvar(id, dados) {
    const db = banco()
    const atual = linhaNota(id)
    const titulo = dados.titulo !== undefined ? String(dados.titulo).slice(0, 300) : atual.titulo
    const conteudo = dados.conteudo !== undefined ? String(dados.conteudo) : atual.conteudo
    const texto = dados.conteudo !== undefined ? textoDoDoc(lerDoc(conteudo)) : atual.texto

    db.transaction(() => {
      db.update(notas).set({ titulo, conteudo, texto, atualizadoEm: agora() }).where(eq(notas.id, id)).run()
      indexar(id, titulo, texto, conteudo)

      // Renomeou? Atualiza o nome exibido nos links das outras notas
      if (titulo !== atual.titulo) {
        const origens = db
          .select({ id: linksNotas.origemId })
          .from(linksNotas)
          .where(eq(linksNotas.destinoId, id))
          .all()
        for (const { id: origem } of origens) {
          const n = linhaNota(origem)
          const doc = lerDoc(n.conteudo)
          const novo = doc && renomearLinks(doc, id, titulo || 'Sem título')
          if (novo) {
            const c = JSON.stringify(novo)
            const t = textoDoDoc(novo)
            db.update(notas).set({ conteudo: c, texto: t }).where(eq(notas.id, origem)).run()
            indexar(origem, n.titulo, t, c)
          }
        }
      }
    })
    return resumo(linhaNota(id))
  },

  async mover(id, pastaId) {
    banco().update(notas).set({ pastaId, atualizadoEm: agora() }).where(eq(notas.id, id)).run()
  },

  async fixar(id, fixada) {
    banco().update(notas).set({ fixada: !!fixada }).where(eq(notas.id, id)).run()
  },

  async excluir(id) {
    banco().update(notas).set({ excluidaEm: agora() }).where(eq(notas.id, id)).run()
  },

  async restaurar(id) {
    const db = banco()
    const n = linhaNota(id)
    const pastaExiste = n.pastaId && db.select().from(pastas).where(eq(pastas.id, n.pastaId)).get()
    db.update(notas)
      .set({ excluidaEm: null, pastaId: pastaExiste ? n.pastaId : null })
      .where(eq(notas.id, id))
      .run()
  },

  async excluirDefinitivo(id) {
    desindexar(id)
    banco().delete(notas).where(eq(notas.id, id)).run()
  },

  async esvaziarLixeira() {
    const ids = banco().select({ id: notas.id }).from(notas).where(isNotNull(notas.excluidaEm)).all()
    for (const { id } of ids) await notasApi.excluirDefinitivo(id)
  },

  async notaDoDia() {
    const db = banco()
    const hoje = dataISO()
    const existente = db.select().from(notas).where(eq(notas.diaria, hoje)).get()
    if (existente) {
      if (existente.excluidaEm) await notasApi.restaurar(existente.id)
      return notasApi.obter(existente.id)
    }
    const titulo = tituloDiario(hoje)
    const doc = modeloParaDoc(await notasApi.obterModeloDiario(), titulo)
    const conteudo = JSON.stringify(doc)
    const texto = textoDoDoc(doc)
    const n = db
      .insert(notas)
      .values({ titulo, conteudo, texto, diaria: hoje, pastaId: pastaDiario().id })
      .returning()
      .get()
    indexar(n.id, titulo, texto, conteudo)
    return notasApi.obter(n.id)
  },

  async obterModeloDiario() {
    return lerConfig('notas.modeloDiario') ?? MODELO_DIARIO_PADRAO
  },

  async salvarModeloDiario(modelo) {
    gravarConfig('notas.modeloDiario', String(modelo ?? '').slice(0, 5000))
  },

  async buscar(textoBusca, filtro) {
    const consulta = consultaFts(String(textoBusca ?? ''))
    if (!consulta) return []
    const linhas = sqliteAtual()
      .prepare(
        `SELECT n.id, n.titulo, n.pasta_id AS pastaId,
                snippet(notas_fts, -1, char(1), char(2), '…', 14) AS trecho
           FROM notas_fts
           JOIN notas n ON n.id = notas_fts.rowid
          WHERE notas_fts MATCH ? AND n.excluida_em IS NULL
          ORDER BY bm25(notas_fts, 5.0, 1.0)
          LIMIT 100`
      )
      .all(consulta) as { id: number; titulo: string; pastaId: number | null; trecho: string }[]

    let resultado = linhas
    if (filtro?.pastaId !== undefined) resultado = resultado.filter((r) => r.pastaId === filtro.pastaId)
    if (filtro?.etiqueta) {
      const comEtiqueta = new Set(
        banco()
          .select({ id: notasEtiquetas.notaId })
          .from(notasEtiquetas)
          .where(eq(notasEtiquetas.etiqueta, filtro.etiqueta.toLowerCase()))
          .all()
          .map((r) => r.id)
      )
      resultado = resultado.filter((r) => comEtiqueta.has(r.id))
    }
    return resultado.map((r) => ({
      ...r,
      trecho: escaparHtml(r.trecho ?? '').replace(/\u0001/g, '<mark>').replace(/\u0002/g, '</mark>')
    }))
  },

  async sugerir(consulta, excetoId) {
    const termo = String(consulta ?? '').trim()
    const condicoes = [isNull(notas.excluidaEm)]
    if (excetoId) condicoes.push(ne(notas.id, excetoId))
    if (termo) condicoes.push(like(notas.titulo, `%${termo.replace(/[%_]/g, '')}%`))
    return banco()
      .select({ id: notas.id, titulo: notas.titulo })
      .from(notas)
      .where(and(...condicoes))
      .orderBy(desc(notas.atualizadoEm))
      .limit(8)
      .all()
  },

  async etiquetas() {
    return banco()
      .select({ etiqueta: notasEtiquetas.etiqueta, total: sql<number>`count(*)` })
      .from(notasEtiquetas)
      .innerJoin(notas, eq(notas.id, notasEtiquetas.notaId))
      .where(isNull(notas.excluidaEm))
      .groupBy(notasEtiquetas.etiqueta)
      .orderBy(asc(notasEtiquetas.etiqueta))
      .all()
  }
}
