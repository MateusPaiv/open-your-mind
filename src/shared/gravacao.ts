// Tipos do teste de gravação (Fase 2, experimental)

export type StatusPermissao = 'not-determined' | 'granted' | 'denied' | 'restricted' | 'unknown'

export interface PermissoesGravacao {
  microfone: StatusPermissao
  tela: StatusPermissao
}

export interface StatusTranscritor {
  programa: string | null
  modelo: string | null
  pronto: boolean
}

export interface SegmentoTranscricao {
  /** milissegundos desde o início */
  de: number
  ate: number
  texto: string
  quem: 'eu' | 'chamada'
}

export interface Transcricao {
  idiomas: { eu: string | null; chamada: string | null }
  segmentos: SegmentoTranscricao[]
  segundosProcessando: number
  modelo: string
}

export interface GravacaoTeste {
  id: string
  inicio: string
  duracaoSeg: number
  bytes: number
  gravando: boolean
  transcricao: Transcricao | null
}

export interface GravacaoApi {
  permissoes(): Promise<PermissoesGravacao>
  pedirMicrofone(): Promise<boolean>
  pedirTela(): Promise<void>
  abrirAjustes(tipo: 'microfone' | 'tela'): Promise<void>
  iniciar(): Promise<string>
  bloco(id: string, canal: 'eu' | 'chamada', dados: ArrayBuffer): Promise<void>
  finalizar(id: string, duracaoSeg: number): Promise<GravacaoTeste>
  listar(): Promise<GravacaoTeste[]>
  excluir(id: string): Promise<void>
  abrirPasta(id?: string): Promise<void>
  statusTranscritor(): Promise<StatusTranscritor>
  transcrever(id: string): Promise<Transcricao>
}

export const METODOS_GRAVACAO: (keyof GravacaoApi)[] = [
  'permissoes', 'pedirMicrofone', 'pedirTela', 'abrirAjustes', 'iniciar', 'bloco', 'finalizar',
  'listar', 'excluir', 'abrirPasta', 'statusTranscritor', 'transcrever'
]
