// Reuniões: gravação, transcrição e separação de pessoas
import type { Participante } from './agenda'

export type StatusReuniao = 'gravando' | 'na_fila' | 'transcrevendo' | 'transcrita' | 'erro'

export interface ReuniaoResumo {
  id: number
  titulo: string
  inicio: string
  duracaoSeg: number
  status: StatusReuniao
  progresso: number
  etapa: string | null
  erro: string | null
  notaId: number | null
  /** Pessoas da chamada (sem contar você) */
  pessoas: number
  temAudio: boolean
}

export interface Fala {
  id: number
  /** milissegundos desde o início */
  de: number
  ate: number
  /** 0 = você; 1, 2, 3... = pessoas da chamada */
  locutor: number
  texto: string
}

export interface Locutor {
  numero: number
  nome: string
  /** true quando ainda é o nome automático ("Pessoa 1") */
  automatico: boolean
}

export interface Reuniao extends ReuniaoResumo {
  falas: Fala[]
  locutores: Locutor[]
  idiomas: string[]
  semSomDoSistema: boolean
  bytesAudio: number
  /** Da agenda (quando a reunião está ligada a um evento) */
  participantes: Participante[]
  linkReuniao: string | null
  eventoChave: string | null
  /** Resumo em texto simples (## títulos, - listas, **negrito**) */
  resumo: string | null
  resumoEm: string | null
}

export interface ResultadoBuscaReuniao {
  id: number
  titulo: string
  inicio: string
  /** HTML com <mark> nos termos encontrados */
  trecho: string
}

export type StatusPermissao = 'not-determined' | 'granted' | 'denied' | 'restricted' | 'unknown'

export interface PermissoesGravacao {
  microfone: StatusPermissao
  tela: StatusPermissao
}

export interface StatusTranscricao {
  /** Programa de transcrição encontrado */
  transcritor: boolean
  /** Modelo de transcrição encontrado */
  modelo: string | null
  /** Detector de fala (corta silêncios) */
  detectorFala: boolean
  /** Separação de pessoas disponível */
  separador: boolean
  pronto: boolean
}

export type Canal = 'eu' | 'chamada'

export interface ReunioesApi {
  listar(): Promise<ReuniaoResumo[]>
  obter(id: number): Promise<Reuniao>
  buscar(termo: string): Promise<ResultadoBuscaReuniao[]>
  renomear(id: number, titulo: string): Promise<void>
  renomearLocutor(id: number, numero: number, nome: string): Promise<void>
  /** "Quem é quem": a pessoa `de` é a mesma que `para` (junta as falas das duas). */
  juntarPessoas(id: number, de: number, para: number): Promise<void>
  /** Troca quem disse uma fala. null = uma pessoa nova. */
  trocarPessoaDaFala(falaId: number, locutor: number | null): Promise<void>
  /** Nomes já usados em outras reuniões, para sugerir. */
  nomesConhecidos(): Promise<string[]>
  /** Apaga áudio e transcrição. A nota da reunião continua em Notas. */
  excluir(id: number): Promise<void>
  /** Apaga só os arquivos de áudio (libera espaço), mantendo a transcrição. */
  excluirAudio(id: number): Promise<void>
  transcreverDeNovo(id: number): Promise<void>
  criarNota(id: number): Promise<number>
  abrirPasta(id: number): Promise<void>
  status(): Promise<StatusTranscricao>

  permissoes(): Promise<PermissoesGravacao>
  pedirMicrofone(): Promise<boolean>
  pedirTela(): Promise<void>
  abrirAjustes(tipo: 'microfone' | 'tela'): Promise<void>

  /** Sem eventoId, liga sozinho ao evento da agenda que está acontecendo agora (se houver). */
  iniciarGravacao(semSomDoSistema: boolean, eventoId?: number | null): Promise<ReuniaoResumo>
  /** Liga a reunião a um evento da agenda (título e participantes), ou desliga com null. */
  vincularEvento(id: number, eventoId: number | null): Promise<void>
  bloco(id: number, canal: Canal, dados: ArrayBuffer): Promise<void>
  finalizarGravacao(id: number, duracaoSeg: number): Promise<void>
  /** A interface avisa quando começa/termina de gravar (atualiza a barra do sistema). */
  avisarEstado(gravando: { id: number; inicio: number } | null): Promise<void>
}

export const METODOS_REUNIOES: (keyof ReunioesApi)[] = [
  'listar', 'obter', 'buscar', 'renomear', 'renomearLocutor', 'juntarPessoas', 'trocarPessoaDaFala', 'nomesConhecidos', 'excluir', 'excluirAudio', 'transcreverDeNovo',
  'criarNota', 'abrirPasta', 'status', 'permissoes', 'pedirMicrofone', 'pedirTela', 'abrirAjustes',
  'iniciarGravacao', 'vincularEvento', 'bloco', 'finalizarGravacao', 'avisarEstado'
]

/** Endereço do áudio de um canal, para o player (servido pelo próprio app). */
export const urlAudio = (id: number, canal: Canal) => `oym-audio://reuniao/${id}/${canal}.wav`
