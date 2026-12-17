import { House, Mic, NotebookPen, Settings, SquareKanban, type LucideIcon } from 'lucide-react'

export type IdPagina = 'inicio' | 'kanban' | 'notas' | 'reunioes' | 'configuracoes'

export interface Pagina {
  id: IdPagina
  nome: string
  icone: LucideIcon
  emBreve?: string
}

export const PAGINAS: Pagina[] = [
  { id: 'inicio', nome: 'Início', icone: House },
  { id: 'kanban', nome: 'Kanban', icone: SquareKanban },
  { id: 'notas', nome: 'Notas', icone: NotebookPen },
  { id: 'reunioes', nome: 'Reuniões', icone: Mic, emBreve: 'Em breve' }
]

export const PAGINA_CONFIG: Pagina = { id: 'configuracoes', nome: 'Configurações', icone: Settings }

export const IDS_PAGINAS: IdPagina[] = [...PAGINAS.map((p) => p.id), PAGINA_CONFIG.id]
