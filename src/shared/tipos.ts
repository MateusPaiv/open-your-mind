// Tipos de dados usados pela interface e pelo processo principal.

export type Prioridade = 'alta' | 'media' | 'baixa'

export const CORES = ['violeta', 'azul', 'verde', 'amarelo', 'laranja', 'vermelho', 'rosa', 'cinza'] as const
export type Cor = (typeof CORES)[number]

export interface Quadro {
  id: number
  nome: string
  cor: string
  posicao: number
  padrao: boolean
  arquivado: boolean
}

export interface Coluna {
  id: number
  quadroId: number
  nome: string
  posicao: number
  finaliza: boolean
}

export interface Etiqueta {
  id: number
  nome: string
  cor: string
}

export interface ItemChecklist {
  id: number
  cartaoId: number
  texto: string
  feito: boolean
  posicao: number
}

export interface Cartao {
  id: number
  quadroId: number
  colunaId: number
  titulo: string
  descricao: string | null
  prazo: string | null
  prioridade: Prioridade | null
  posicao: number
  arquivado: boolean
  criadoEm: string
  atualizadoEm: string
  concluidoEm: string | null
  etiquetas: number[]
  checklist: { total: number; feitos: number }
}

export interface CartaoDetalhe extends Cartao {
  itens: ItemChecklist[]
}

export interface QuadroCompleto {
  quadro: Quadro
  colunas: Coluna[]
  cartoes: Cartao[]
}

export interface CartaoSemana extends Cartao {
  quadroNome: string
  quadroCor: string
  colunaNome: string
}

export interface Pasta {
  id: number
  nome: string
  paiId: number | null
  posicao: number
  especial: string | null
}

export interface NotaResumo {
  id: number
  titulo: string
  pastaId: number | null
  fixada: boolean
  diaria: string | null
  criadoEm: string
  atualizadoEm: string
  excluidaEm: string | null
  previa: string
}

export interface Nota extends NotaResumo {
  conteudo: string
  etiquetas: string[]
  mencionadaEm: { id: number; titulo: string }[]
}

export interface ResultadoBusca {
  id: number
  titulo: string
  pastaId: number | null
  /** Trecho já escapado, com <mark> nos termos encontrados */
  trecho: string
}

export interface FiltroNotas {
  pastaId?: number | null
  etiqueta?: string
  lixeira?: boolean
  fixadas?: boolean
}
