// Agenda (Google Agenda pelo endereço secreto iCal, só leitura)

export interface Participante {
  nome: string
  email: string | null
  organizador: boolean
  resposta: 'aceito' | 'recusado' | 'talvez' | 'pendente'
  /** É você (o dono da agenda) */
  eu: boolean
}

export interface Agenda {
  id: number
  nome: string
  cor: string
  ativa: boolean
  ultimaSincronizacao: string | null
  erro: string | null
  /** Endereço com o meio escondido, para mostrar na tela */
  urlMascarada: string
  eventos: number
}

export interface Evento {
  id: number
  agendaId: number
  chave: string
  titulo: string
  inicio: string
  fim: string
  diaInteiro: boolean
  local: string | null
  linkReuniao: string | null
  participantes: Participante[]
  recusado: boolean
  corAgenda: string
  /** Reunião gravada ligada a este evento */
  reuniaoId: number | null
}

export interface AgendaApi {
  listarAgendas(): Promise<Agenda[]>
  /** Confere o endereço baixando a agenda antes de salvar. */
  adicionarAgenda(nome: string, url: string): Promise<Agenda>
  editarAgenda(id: number, dados: { nome?: string; cor?: string; ativa?: boolean }): Promise<void>
  removerAgenda(id: number): Promise<void>
  sincronizar(): Promise<void>
  /** Eventos entre duas datas (ISO), sem os de dia inteiro e os recusados, salvo pedido */
  eventos(de: string, ate: string, incluirTodos?: boolean): Promise<Evento[]>
  /** O evento acontecendo agora (ou prestes a começar), que uma gravação nova usaria */
  eventoAgora(): Promise<Evento | null>
  /** Abre o link do Meet no navegador */
  entrar(eventoId: number): Promise<void>
}

export const METODOS_AGENDA: (keyof AgendaApi)[] = [
  'listarAgendas', 'adicionarAgenda', 'editarAgenda', 'removerAgenda', 'sincronizar', 'eventos', 'eventoAgora', 'entrar'
]
