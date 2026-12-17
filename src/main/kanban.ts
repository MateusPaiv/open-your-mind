import { and, asc, eq, inArray, isNotNull, lte, max, sql } from 'drizzle-orm'
import type { KanbanApi } from '../shared/api'
import type { Cartao, CartaoSemana, Coluna, Quadro } from '../shared/tipos'
import { CORES } from '../shared/tipos'
import { dataISO } from '../shared/doc'
import { banco } from './db'
import { cartoes, cartoesEtiquetas, checklistItens, colunas, etiquetas, quadros } from './db/schema'

const agora = () => new Date().toISOString()
const COLUNAS_PADRAO = ['Ideias', 'Backlog', 'A fazer', 'Fazendo', 'Feito']

const texto = (v: unknown, campo: string): string => {
  const s = String(v ?? '').trim()
  if (!s) throw new Error(`${campo} não pode ficar vazio`)
  return s.slice(0, 500)
}
const cor = (c: unknown) => (CORES as readonly string[]).includes(String(c)) ? String(c) : 'violeta'

type LinhaCartao = typeof cartoes.$inferSelect

/** Junta etiquetas e progresso do checklist aos cartões. */
function completarCartoes(linhas: LinhaCartao[]): Cartao[] {
  if (linhas.length === 0) return []
  const ids = linhas.map((c) => c.id)
  const db = banco()
  const ets = db.select().from(cartoesEtiquetas).where(inArray(cartoesEtiquetas.cartaoId, ids)).all()
  const progresso = db
    .select({
      cartaoId: checklistItens.cartaoId,
      total: sql<number>`count(*)`,
      feitos: sql<number>`sum(${checklistItens.feito})`
    })
    .from(checklistItens)
    .where(inArray(checklistItens.cartaoId, ids))
    .groupBy(checklistItens.cartaoId)
    .all()
  return linhas.map((c) => {
    const p = progresso.find((x) => x.cartaoId === c.id)
    return {
      ...c,
      prioridade: c.prioridade ?? null,
      etiquetas: ets.filter((e) => e.cartaoId === c.id).map((e) => e.etiquetaId),
      checklist: { total: p?.total ?? 0, feitos: Number(p?.feitos ?? 0) }
    }
  })
}

function cartaoPorId(id: number): Cartao {
  const linha = banco().select().from(cartoes).where(eq(cartoes.id, id)).get()
  if (!linha) throw new Error('Cartão não encontrado')
  return completarCartoes([linha])[0]
}

function colunaPorId(id: number): Coluna {
  const c = banco().select().from(colunas).where(eq(colunas.id, id)).get()
  if (!c) throw new Error('Coluna não encontrada')
  return c
}

function proximaPosicaoCartao(colunaId: number): number {
  const r = banco()
    .select({ m: max(cartoes.posicao) })
    .from(cartoes)
    .where(eq(cartoes.colunaId, colunaId))
    .get()
  return (r?.m ?? 0) + 1
}

function quadroPadrao(): Quadro {
  const db = banco()
  const q =
    db.select().from(quadros).where(and(eq(quadros.padrao, true), eq(quadros.arquivado, false))).get() ??
    db.select().from(quadros).where(eq(quadros.arquivado, false)).orderBy(asc(quadros.posicao)).get()
  return q ?? criarQuadroInterno('Caixa de entrada', 'violeta', true)
}

function criarQuadroInterno(nome: string, corQuadro: string, padrao = false): Quadro {
  const db = banco()
  return db.transaction((tx) => {
    const posicao = (tx.select({ m: max(quadros.posicao) }).from(quadros).get()?.m ?? 0) + 1
    const q = tx.insert(quadros).values({ nome, cor: corQuadro, padrao, posicao }).returning().get()
    COLUNAS_PADRAO.forEach((n, i) =>
      tx.insert(colunas).values({ quadroId: q.id, nome: n, posicao: i + 1, finaliza: n === 'Feito' }).run()
    )
    return q
  })
}

/** Garante o quadro "Caixa de entrada" no primeiro uso. */
export function prepararKanban(): void {
  const existe = banco().select({ id: quadros.id }).from(quadros).limit(1).get()
  if (!existe) criarQuadroInterno('Caixa de entrada', 'violeta', true)
}

export const kanban: KanbanApi = {
  async listarQuadros(incluirArquivados = false) {
    const db = banco()
    const q = db.select().from(quadros)
    return (incluirArquivados ? q : q.where(eq(quadros.arquivado, false))).orderBy(asc(quadros.posicao)).all()
  },

  async criarQuadro(nome, corQuadro) {
    return criarQuadroInterno(texto(nome, 'Nome do quadro'), cor(corQuadro))
  },

  async atualizarQuadro(id, dados) {
    const set: Partial<typeof quadros.$inferInsert> = { atualizadoEm: agora() }
    if (dados.nome !== undefined) set.nome = texto(dados.nome, 'Nome do quadro')
    if (dados.cor !== undefined) set.cor = cor(dados.cor)
    if (dados.arquivado !== undefined) set.arquivado = !!dados.arquivado
    const q = banco().update(quadros).set(set).where(eq(quadros.id, id)).returning().get()
    if (!q) throw new Error('Quadro não encontrado')
    return q
  },

  async excluirQuadro(id) {
    banco().delete(quadros).where(eq(quadros.id, id)).run()
  },

  async obterQuadro(id) {
    const db = banco()
    const quadro = db.select().from(quadros).where(eq(quadros.id, id)).get()
    if (!quadro) throw new Error('Quadro não encontrado')
    return {
      quadro,
      colunas: db.select().from(colunas).where(eq(colunas.quadroId, id)).orderBy(asc(colunas.posicao)).all(),
      cartoes: completarCartoes(
        db
          .select()
          .from(cartoes)
          .where(and(eq(cartoes.quadroId, id), eq(cartoes.arquivado, false)))
          .orderBy(asc(cartoes.posicao))
          .all()
      )
    }
  },

  async criarColuna(quadroId, nome) {
    const db = banco()
    const posicao =
      (db.select({ m: max(colunas.posicao) }).from(colunas).where(eq(colunas.quadroId, quadroId)).get()?.m ?? 0) + 1
    return db.insert(colunas).values({ quadroId, nome: texto(nome, 'Nome da coluna'), posicao }).returning().get()
  },

  async atualizarColuna(id, dados) {
    const set: Partial<typeof colunas.$inferInsert> = {}
    if (dados.nome !== undefined) set.nome = texto(dados.nome, 'Nome da coluna')
    if (dados.finaliza !== undefined) set.finaliza = !!dados.finaliza
    if (dados.posicao !== undefined && Number.isFinite(dados.posicao)) set.posicao = dados.posicao
    if (Object.keys(set).length === 0) return colunaPorId(id)
    return banco().update(colunas).set(set).where(eq(colunas.id, id)).returning().get()
  },

  /** Os cartões da coluna excluída vão para a primeira coluna que sobrar. */
  async excluirColuna(id) {
    const db = banco()
    const col = colunaPorId(id)
    const outras = db
      .select()
      .from(colunas)
      .where(eq(colunas.quadroId, col.quadroId))
      .orderBy(asc(colunas.posicao))
      .all()
      .filter((c) => c.id !== id)
    if (outras.length === 0) throw new Error('O quadro precisa ter pelo menos uma coluna')
    db.transaction((tx) => {
      const destino = outras[0]
      let pos = (tx.select({ m: max(cartoes.posicao) }).from(cartoes).where(eq(cartoes.colunaId, destino.id)).get()?.m ?? 0) + 1
      for (const c of tx.select().from(cartoes).where(eq(cartoes.colunaId, id)).orderBy(asc(cartoes.posicao)).all()) {
        tx.update(cartoes).set({ colunaId: destino.id, posicao: pos++ }).where(eq(cartoes.id, c.id)).run()
      }
      tx.delete(colunas).where(eq(colunas.id, id)).run()
    })
  },

  async criarCartao(colunaId, titulo) {
    const col = colunaPorId(colunaId)
    const c = banco()
      .insert(cartoes)
      .values({
        quadroId: col.quadroId,
        colunaId,
        titulo: texto(titulo, 'Título'),
        posicao: proximaPosicaoCartao(colunaId),
        concluidoEm: col.finaliza ? agora() : null
      })
      .returning()
      .get()
    return completarCartoes([c])[0]
  },

  async obterCartao(id) {
    const c = cartaoPorId(id)
    const itens = banco()
      .select()
      .from(checklistItens)
      .where(eq(checklistItens.cartaoId, id))
      .orderBy(asc(checklistItens.posicao))
      .all()
    return { ...c, itens }
  },

  async atualizarCartao(id, dados) {
    const set: Partial<typeof cartoes.$inferInsert> = { atualizadoEm: agora() }
    if (dados.titulo !== undefined) set.titulo = texto(dados.titulo, 'Título')
    if (dados.descricao !== undefined) set.descricao = dados.descricao
    if (dados.prazo !== undefined)
      set.prazo = dados.prazo && /^\d{4}-\d{2}-\d{2}$/.test(dados.prazo) ? dados.prazo : null
    if (dados.prioridade !== undefined)
      set.prioridade = ['alta', 'media', 'baixa'].includes(String(dados.prioridade)) ? dados.prioridade : null
    banco().update(cartoes).set(set).where(eq(cartoes.id, id)).run()
    return cartaoPorId(id)
  },

  async moverCartao(id, colunaId, posicao) {
    const col = colunaPorId(colunaId)
    const atual = cartaoPorId(id)
    const concluidoEm = col.finaliza ? (atual.concluidoEm ?? agora()) : null
    banco()
      .update(cartoes)
      .set({ colunaId, quadroId: col.quadroId, posicao, concluidoEm, atualizadoEm: agora() })
      .where(eq(cartoes.id, id))
      .run()
    return cartaoPorId(id)
  },

  async moverCartaoParaQuadro(id, quadroId) {
    const primeira = banco()
      .select()
      .from(colunas)
      .where(eq(colunas.quadroId, quadroId))
      .orderBy(asc(colunas.posicao))
      .get()
    if (!primeira) throw new Error('O quadro de destino não tem colunas')
    return kanban.moverCartao(id, primeira.id, proximaPosicaoCartao(primeira.id))
  },

  async arquivarCartao(id, arquivado) {
    banco().update(cartoes).set({ arquivado: !!arquivado, atualizadoEm: agora() }).where(eq(cartoes.id, id)).run()
  },

  async listarArquivados(quadroId) {
    return completarCartoes(
      banco()
        .select()
        .from(cartoes)
        .where(and(eq(cartoes.quadroId, quadroId), eq(cartoes.arquivado, true)))
        .orderBy(sql`${cartoes.atualizadoEm} desc`)
        .all()
    )
  },

  async excluirCartao(id) {
    banco().delete(cartoes).where(eq(cartoes.id, id)).run()
  },

  async listarEtiquetas() {
    return banco().select().from(etiquetas).orderBy(asc(etiquetas.nome)).all()
  },

  async criarEtiqueta(nome, corEtiqueta) {
    const n = texto(nome, 'Nome da etiqueta').toLowerCase().slice(0, 40)
    const db = banco()
    const existente = db.select().from(etiquetas).where(eq(etiquetas.nome, n)).get()
    if (existente) return existente
    return db.insert(etiquetas).values({ nome: n, cor: cor(corEtiqueta) }).returning().get()
  },

  async excluirEtiqueta(id) {
    banco().delete(etiquetas).where(eq(etiquetas.id, id)).run()
  },

  async definirEtiquetas(cartaoId, etiquetaIds) {
    banco().transaction((tx) => {
      tx.delete(cartoesEtiquetas).where(eq(cartoesEtiquetas.cartaoId, cartaoId)).run()
      for (const etiquetaId of new Set(etiquetaIds)) tx.insert(cartoesEtiquetas).values({ cartaoId, etiquetaId }).run()
      tx.update(cartoes).set({ atualizadoEm: agora() }).where(eq(cartoes.id, cartaoId)).run()
    })
  },

  async adicionarItem(cartaoId, textoItem) {
    const db = banco()
    const posicao =
      (db.select({ m: max(checklistItens.posicao) }).from(checklistItens).where(eq(checklistItens.cartaoId, cartaoId)).get()?.m ?? 0) + 1
    return db.insert(checklistItens).values({ cartaoId, texto: texto(textoItem, 'Item'), posicao }).returning().get()
  },

  async atualizarItem(id, dados) {
    const set: Partial<typeof checklistItens.$inferInsert> = {}
    if (dados.texto !== undefined) set.texto = texto(dados.texto, 'Item')
    if (dados.feito !== undefined) set.feito = !!dados.feito
    if (Object.keys(set).length) banco().update(checklistItens).set(set).where(eq(checklistItens.id, id)).run()
  },

  async excluirItem(id) {
    banco().delete(checklistItens).where(eq(checklistItens.id, id)).run()
  },

  /** Cartões não concluídos com prazo até 7 dias à frente (inclui os vencidos). */
  async minhaSemana() {
    const limite = new Date()
    limite.setDate(limite.getDate() + 7)
    const linhas = banco()
      .select({ c: cartoes, quadroNome: quadros.nome, quadroCor: quadros.cor, colunaNome: colunas.nome })
      .from(cartoes)
      .innerJoin(quadros, eq(quadros.id, cartoes.quadroId))
      .innerJoin(colunas, eq(colunas.id, cartoes.colunaId))
      .where(
        and(
          isNotNull(cartoes.prazo),
          lte(cartoes.prazo, dataISO(limite)),
          eq(cartoes.arquivado, false),
          eq(quadros.arquivado, false),
          eq(colunas.finaliza, false)
        )
      )
      .orderBy(asc(cartoes.prazo), asc(cartoes.posicao))
      .all()
    const completos = completarCartoes(linhas.map((l) => l.c))
    return completos.map(
      (c, i): CartaoSemana => ({
        ...c,
        quadroNome: linhas[i].quadroNome,
        quadroCor: linhas[i].quadroCor,
        colunaNome: linhas[i].colunaNome
      })
    )
  },

  /** Entrada rápida: vai para a primeira coluna (Ideias) do quadro escolhido. */
  async criarIdeia(titulo, quadroId) {
    const db = banco()
    const quadro =
      (quadroId && db.select().from(quadros).where(eq(quadros.id, quadroId)).get()) || quadroPadrao()
    const primeira = db
      .select()
      .from(colunas)
      .where(eq(colunas.quadroId, quadro.id))
      .orderBy(asc(colunas.posicao))
      .get()
    const coluna = primeira ?? (await kanban.criarColuna(quadro.id, 'Ideias'))
    return kanban.criarCartao(coluna.id, titulo)
  }
}
