// Contrato entre a janela (interface) e o processo principal (que acessa disco e banco).
import type {
  Cartao,
  CartaoDetalhe,
  CartaoSemana,
  Coluna,
  Etiqueta,
  FiltroNotas,
  ItemChecklist,
  Nota,
  NotaResumo,
  Pasta,
  Prioridade,
  Quadro,
  QuadroCompleto,
  ResultadoBusca
} from './tipos'
import type { ReunioesApi } from './reunioes'
import type { AgendaApi } from './agenda'
import type { AndamentoResumo, ResumoApi } from './resumo'

export type Tema = 'claro' | 'escuro' | 'sistema'

export type TipoBackup = 'diario' | 'semanal' | 'fechamento' | 'manual' | 'pre-restauracao'

export interface InfoBackup {
  arquivo: string
  tipo: TipoBackup
  data: string // ISO
  tamanhoBytes: number
}

export interface InfoApp {
  versao: string
  plataforma: string
  pastaBase: string
  pastaDados: string
  pastaBackups: string
  primeiroUso: boolean
  avisoGit: string | null
  /** true no app instalado (.app / .exe); false rodando pelo npm */
  instalado: boolean
}

export interface Configuracoes {
  tema: Tema
  backupDiarios: number
  backupSemanais: number
  /** Avisar antes das reuniões da agenda */
  avisarReunioes: boolean
  /** Quantos minutos antes avisar */
  minutosAviso: number
  /** Perguntar se pode parar a gravação quando a reunião da agenda termina */
  perguntarAoTerminar: boolean
  /** Abrir sozinho (só na barra do sistema) quando o computador liga. Só no app instalado. */
  abrirAoLigar: boolean
}

export interface KanbanApi {
  listarQuadros(incluirArquivados?: boolean): Promise<Quadro[]>
  criarQuadro(nome: string, cor: string): Promise<Quadro>
  atualizarQuadro(id: number, dados: Partial<Pick<Quadro, 'nome' | 'cor' | 'arquivado'>>): Promise<Quadro>
  excluirQuadro(id: number): Promise<void>
  obterQuadro(id: number): Promise<QuadroCompleto>

  criarColuna(quadroId: number, nome: string): Promise<Coluna>
  atualizarColuna(id: number, dados: Partial<Pick<Coluna, 'nome' | 'finaliza' | 'posicao'>>): Promise<Coluna>
  excluirColuna(id: number): Promise<void>

  criarCartao(colunaId: number, titulo: string): Promise<Cartao>
  obterCartao(id: number): Promise<CartaoDetalhe>
  atualizarCartao(
    id: number,
    dados: { titulo?: string; descricao?: string | null; prazo?: string | null; prioridade?: Prioridade | null }
  ): Promise<Cartao>
  moverCartao(id: number, colunaId: number, posicao: number): Promise<Cartao>
  moverCartaoParaQuadro(id: number, quadroId: number): Promise<Cartao>
  arquivarCartao(id: number, arquivado: boolean): Promise<void>
  listarArquivados(quadroId: number): Promise<Cartao[]>
  excluirCartao(id: number): Promise<void>

  listarEtiquetas(): Promise<Etiqueta[]>
  criarEtiqueta(nome: string, cor: string): Promise<Etiqueta>
  excluirEtiqueta(id: number): Promise<void>
  definirEtiquetas(cartaoId: number, etiquetaIds: number[]): Promise<void>

  adicionarItem(cartaoId: number, texto: string): Promise<ItemChecklist>
  atualizarItem(id: number, dados: Partial<Pick<ItemChecklist, 'texto' | 'feito'>>): Promise<void>
  excluirItem(id: number): Promise<void>

  minhaSemana(): Promise<CartaoSemana[]>
  criarIdeia(titulo: string, quadroId?: number): Promise<Cartao>
}

export interface NotasApi {
  listarPastas(): Promise<Pasta[]>
  criarPasta(nome: string, paiId: number | null): Promise<Pasta>
  renomearPasta(id: number, nome: string): Promise<void>
  moverPasta(id: number, paiId: number | null): Promise<void>
  excluirPasta(id: number): Promise<void>

  listar(filtro: FiltroNotas): Promise<NotaResumo[]>
  recentes(limite: number): Promise<NotaResumo[]>
  obter(id: number): Promise<Nota>
  criar(pastaId: number | null, titulo?: string): Promise<Nota>
  salvar(id: number, dados: { titulo?: string; conteudo?: string }): Promise<NotaResumo>
  mover(id: number, pastaId: number | null): Promise<void>
  fixar(id: number, fixada: boolean): Promise<void>
  excluir(id: number): Promise<void>
  restaurar(id: number): Promise<void>
  excluirDefinitivo(id: number): Promise<void>
  esvaziarLixeira(): Promise<void>

  notaDoDia(): Promise<Nota>
  obterModeloDiario(): Promise<string>
  salvarModeloDiario(modelo: string): Promise<void>

  buscar(texto: string, filtro?: FiltroNotas): Promise<ResultadoBusca[]>
  sugerir(consulta: string, excetoId?: number): Promise<{ id: number; titulo: string }[]>
  etiquetas(): Promise<{ etiqueta: string; total: number }[]>
}

/** Nomes dos métodos — usados para montar a ponte automaticamente. */
export const METODOS_KANBAN: (keyof KanbanApi)[] = [
  'listarQuadros', 'criarQuadro', 'atualizarQuadro', 'excluirQuadro', 'obterQuadro',
  'criarColuna', 'atualizarColuna', 'excluirColuna',
  'criarCartao', 'obterCartao', 'atualizarCartao', 'moverCartao', 'moverCartaoParaQuadro',
  'arquivarCartao', 'listarArquivados', 'excluirCartao',
  'listarEtiquetas', 'criarEtiqueta', 'excluirEtiqueta', 'definirEtiquetas',
  'adicionarItem', 'atualizarItem', 'excluirItem',
  'minhaSemana', 'criarIdeia'
]

export const METODOS_NOTAS: (keyof NotasApi)[] = [
  'listarPastas', 'criarPasta', 'renomearPasta', 'moverPasta', 'excluirPasta',
  'listar', 'recentes', 'obter', 'criar', 'salvar', 'mover', 'fixar',
  'excluir', 'restaurar', 'excluirDefinitivo', 'esvaziarLixeira',
  'notaDoDia', 'obterModeloDiario', 'salvarModeloDiario',
  'buscar', 'sugerir', 'etiquetas'
]

/** Pedidos de navegação vindos da barra do sistema. */
export type Navegacao =
  | { pagina: 'inicio' | 'kanban' | 'notas' | 'reunioes' | 'configuracoes' }
  | { pagina: 'notas'; notaId: number }
  | { pagina: 'kanban'; quadroId: number; cartaoId?: number }
  | { pagina: 'reunioes'; reuniaoId: number }

export interface Api {
  info(): Promise<InfoApp>
  configuracoes: {
    obter(): Promise<Configuracoes>
    salvar(parcial: Partial<Configuracoes>): Promise<Configuracoes>
  }
  backups: {
    listar(): Promise<InfoBackup[]>
    fazerAgora(): Promise<InfoBackup>
    restaurar(arquivo: string): Promise<void>
  }
  abrirPastaDados(): Promise<void>
  abrirPastaBackups(): Promise<void>

  kanban: KanbanApi
  notas: NotasApi
  agenda: AgendaApi & { aoMudar(cb: () => void): () => void }
  reunioes: ReunioesApi & { aoMudar(cb: (id: number) => void): () => void }
  resumo: ResumoApi & { aoMudar(cb: (a: AndamentoResumo) => void): () => void }

  /** Janela de entrada rápida */
  entradaRapida: { fechar(): Promise<void> }

  /** Avisos do processo principal */
  aoMudarDados(cb: (area: 'kanban' | 'notas') => void): () => void
  aoNavegar(cb: (n: Navegacao) => void): () => void
}
