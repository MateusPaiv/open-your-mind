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

// ───────────────────────── Reuniões ─────────────────────────

export const reunioes = sqliteTable(
  'reunioes',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    titulo: text('titulo').notNull(),
    /** Início da gravação (ISO) */
    inicio: text('inicio').notNull(),
    duracaoSeg: integer('duracao_seg').notNull().default(0),
    /** Pasta dos áudios, relativa a dados/audios */
    pasta: text('pasta').notNull(),
    status: text('status', { enum: ['gravando', 'na_fila', 'transcrevendo', 'transcrita', 'erro'] })
      .notNull()
      .default('gravando'),
    progresso: integer('progresso').notNull().default(0),
    etapa: text('etapa'),
    erro: text('erro'),
    /** Nota com as anotações da reunião (pasta "Reuniões") */
    notaId: integer('nota_id').references(() => notas.id, { onDelete: 'set null' }),
    /** Idiomas detectados, separados por vírgula */
    idiomas: text('idiomas'),
    semSomDoSistema: integer('sem_som_do_sistema', { mode: 'boolean' }).notNull().default(false),
    audioExcluido: integer('audio_excluido', { mode: 'boolean' }).notNull().default(false),
    /** Evento da agenda ligado a esta reunião (chave do evento) */
    eventoChave: text('evento_chave'),
    /** Participantes copiados do evento (JSON), para não depender da agenda depois */
    participantes: text('participantes').notNull().default('[]'),
    linkReuniao: text('link_reuniao'),
    /** Resumo (texto com ## títulos e listas), feito aqui, colado ou editado */
    resumo: text('resumo'),
    resumoEm: text('resumo_em'),
    criadoEm: text('criado_em').notNull().$defaultFn(agora),
    atualizadoEm: text('atualizado_em').notNull().$defaultFn(agora)
  },
  (t) => [index('reunioes_inicio_idx').on(t.inicio)]
)

/** Cada trecho falado. locutor 0 = você (microfone); 1, 2, 3... = pessoas da chamada */
export const falas = sqliteTable(
  'falas',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    reuniaoId: integer('reuniao_id')
      .notNull()
      .references(() => reunioes.id, { onDelete: 'cascade' }),
    de: integer('de').notNull(),
    ate: integer('ate').notNull(),
    locutor: integer('locutor').notNull(),
    texto: text('texto').notNull()
  },
  (t) => [index('falas_reuniao_idx').on(t.reuniaoId, t.de)]
)

/** Nomes dados às pessoas de cada reunião ("Pessoa 1" → "Ana") */
export const locutores = sqliteTable(
  'reunioes_locutores',
  {
    reuniaoId: integer('reuniao_id')
      .notNull()
      .references(() => reunioes.id, { onDelete: 'cascade' }),
    numero: integer('numero').notNull(),
    nome: text('nome').notNull()
  },
  (t) => [primaryKey({ columns: [t.reuniaoId, t.numero] })]
)

// ───────────────────────── Agenda ─────────────────────────

/** Agendas lidas pelo "endereço secreto no formato iCal" do Google Agenda (só leitura). */
export const agendas = sqliteTable('agendas', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nome: text('nome').notNull(),
  /** Endereço secreto: é como uma senha de leitura. Fica só no banco local. */
  url: text('url').notNull(),
  cor: text('cor').notNull().default('azul'),
  ativa: integer('ativa', { mode: 'boolean' }).notNull().default(true),
  ultimaSincronizacao: text('ultima_sincronizacao'),
  erro: text('erro'),
  criadoEm: text('criado_em').notNull().$defaultFn(agora)
})

/** Cada ocorrência de evento (repetições já expandidas), numa janela de semanas em volta de hoje. */
export const eventos = sqliteTable(
  'eventos',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    agendaId: integer('agenda_id')
      .notNull()
      .references(() => agendas.id, { onDelete: 'cascade' }),
    /** uid do evento + início da ocorrência: identifica a mesma reunião entre sincronizações */
    chave: text('chave').notNull(),
    titulo: text('titulo').notNull(),
    inicio: text('inicio').notNull(),
    fim: text('fim').notNull(),
    diaInteiro: integer('dia_inteiro', { mode: 'boolean' }).notNull().default(false),
    local: text('local'),
    /** Link do Google Meet (ou Zoom/Teams) encontrado no evento */
    linkReuniao: text('link_reuniao'),
    /** JSON: { nome, email, organizador, resposta }[] */
    participantes: text('participantes').notNull().default('[]'),
    /** Você recusou o convite */
    recusado: integer('recusado', { mode: 'boolean' }).notNull().default(false)
  },
  (t) => [index('eventos_inicio_idx').on(t.inicio), index('eventos_chave_idx').on(t.agendaId, t.chave)]
)
