import { sqliteTable, text, integer, real, primaryKey, index } from 'drizzle-orm/sqlite-core'

const agora = () => new Date().toISOString()

/** Preferências que viajam junto com os dados (tema, regras de backup...). */
export const configuracoes = sqliteTable('configuracoes', {
  chave: text('chave').primaryKey(),
  valor: text('valor').notNull()
})

// ───────────────────────── Kanban ─────────────────────────

export const quadros = sqliteTable('quadros', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nome: text('nome').notNull(),
  cor: text('cor').notNull().default('violeta'),
  posicao: real('posicao').notNull().default(0),
  /** O quadro "Caixa de entrada", que recebe as ideias rápidas */
  padrao: integer('padrao', { mode: 'boolean' }).notNull().default(false),
  arquivado: integer('arquivado', { mode: 'boolean' }).notNull().default(false),
  criadoEm: text('criado_em').notNull().$defaultFn(agora),
  atualizadoEm: text('atualizado_em').notNull().$defaultFn(agora)
})

export const colunas = sqliteTable(
  'colunas',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    quadroId: integer('quadro_id')
      .notNull()
      .references(() => quadros.id, { onDelete: 'cascade' }),
    nome: text('nome').notNull(),
    posicao: real('posicao').notNull().default(0),
    /** Cartões nesta coluna contam como concluídos (ex.: "Feito") */
    finaliza: integer('finaliza', { mode: 'boolean' }).notNull().default(false)
  },
  (t) => [index('colunas_quadro_idx').on(t.quadroId)]
)

export const cartoes = sqliteTable(
  'cartoes',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    quadroId: integer('quadro_id')
      .notNull()
      .references(() => quadros.id, { onDelete: 'cascade' }),
    colunaId: integer('coluna_id')
      .notNull()
      .references(() => colunas.id, { onDelete: 'cascade' }),
    titulo: text('titulo').notNull(),
    /** Descrição no formato do editor (JSON) */
    descricao: text('descricao'),
    /** AAAA-MM-DD */
    prazo: text('prazo'),
    prioridade: text('prioridade', { enum: ['alta', 'media', 'baixa'] }),
    posicao: real('posicao').notNull().default(0),
    arquivado: integer('arquivado', { mode: 'boolean' }).notNull().default(false),
    criadoEm: text('criado_em').notNull().$defaultFn(agora),
    atualizadoEm: text('atualizado_em').notNull().$defaultFn(agora),
    concluidoEm: text('concluido_em')
  },
  (t) => [index('cartoes_coluna_idx').on(t.colunaId), index('cartoes_prazo_idx').on(t.prazo)]
)

export const etiquetas = sqliteTable('etiquetas', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nome: text('nome').notNull().unique(),
  cor: text('cor').notNull().default('cinza')
})

export const cartoesEtiquetas = sqliteTable(
  'cartoes_etiquetas',
  {
    cartaoId: integer('cartao_id')
      .notNull()
      .references(() => cartoes.id, { onDelete: 'cascade' }),
    etiquetaId: integer('etiqueta_id')
      .notNull()
      .references(() => etiquetas.id, { onDelete: 'cascade' })
  },
  (t) => [primaryKey({ columns: [t.cartaoId, t.etiquetaId] })]
)

export const checklistItens = sqliteTable(
  'checklist_itens',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    cartaoId: integer('cartao_id')
      .notNull()
      .references(() => cartoes.id, { onDelete: 'cascade' }),
    texto: text('texto').notNull(),
    feito: integer('feito', { mode: 'boolean' }).notNull().default(false),
    posicao: real('posicao').notNull().default(0)
  },
  (t) => [index('checklist_cartao_idx').on(t.cartaoId)]
)

// ───────────────────────── Notas ─────────────────────────

export const pastas = sqliteTable('pastas', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nome: text('nome').notNull(),
  paiId: integer('pai_id'),
  posicao: real('posicao').notNull().default(0),
  /** 'diario' para a pasta das notas do dia */
  especial: text('especial')
})

export const notas = sqliteTable(
  'notas',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    titulo: text('titulo').notNull().default(''),
    pastaId: integer('pasta_id').references(() => pastas.id, { onDelete: 'set null' }),
    /** Conteúdo no formato do editor (JSON) */
    conteudo: text('conteudo').notNull().default(''),
    /** Texto puro, para busca e prévia */
    texto: text('texto').notNull().default(''),
    fixada: integer('fixada', { mode: 'boolean' }).notNull().default(false),
    /** AAAA-MM-DD quando é uma nota do dia */
    diaria: text('diaria').unique(),
    criadoEm: text('criado_em').notNull().$defaultFn(agora),
    atualizadoEm: text('atualizado_em').notNull().$defaultFn(agora),
    /** Preenchido quando vai para a lixeira */
    excluidaEm: text('excluida_em')
  },
  (t) => [index('notas_pasta_idx').on(t.pastaId), index('notas_atualizado_idx').on(t.atualizadoEm)]
)

export const linksNotas = sqliteTable(
  'links_notas',
  {
    origemId: integer('origem_id')
      .notNull()
      .references(() => notas.id, { onDelete: 'cascade' }),
    destinoId: integer('destino_id')
      .notNull()
      .references(() => notas.id, { onDelete: 'cascade' })
  },
  (t) => [primaryKey({ columns: [t.origemId, t.destinoId] }), index('links_destino_idx').on(t.destinoId)]
)

export const notasEtiquetas = sqliteTable(
  'notas_etiquetas',
  {
    notaId: integer('nota_id')
      .notNull()
      .references(() => notas.id, { onDelete: 'cascade' }),
    etiqueta: text('etiqueta').notNull()
  },
  (t) => [primaryKey({ columns: [t.notaId, t.etiqueta] }), index('notas_etiquetas_idx').on(t.etiqueta)]
)
