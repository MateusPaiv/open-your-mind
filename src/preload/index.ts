import { contextBridge, ipcRenderer } from 'electron'
import {
  METODOS_KANBAN,
  METODOS_NOTAS,
  type Api,
  type KanbanApi,
  type Navegacao,
  type NotasApi
} from '../shared/api'
import { METODOS_REUNIOES, type ReunioesApi } from '../shared/reunioes'

/** Monta um objeto { metodo: (...args) => invoke('area:metodo', ...args) } */
function ponte<T>(area: string, metodos: readonly string[]): T {
  return Object.fromEntries(
    metodos.map((m) => [m, (...args: unknown[]) => ipcRenderer.invoke(`${area}:${m}`, ...args)])
  ) as T
}

function ouvir<T>(canal: string, cb: (v: T) => void): () => void {
  const fn = (_e: unknown, v: T) => cb(v)
  ipcRenderer.on(canal, fn)
  return () => ipcRenderer.removeListener(canal, fn)
}

const api: Api = {
  info: () => ipcRenderer.invoke('app:info'),
  configuracoes: {
    obter: () => ipcRenderer.invoke('config:obter'),
    salvar: (parcial) => ipcRenderer.invoke('config:salvar', parcial)
  },
  backups: {
    listar: () => ipcRenderer.invoke('backups:listar'),
    fazerAgora: () => ipcRenderer.invoke('backups:fazer'),
    restaurar: (arquivo) => ipcRenderer.invoke('backups:restaurar', arquivo)
  },
  abrirPastaDados: () => ipcRenderer.invoke('pasta:dados'),
  abrirPastaBackups: () => ipcRenderer.invoke('pasta:backups'),

  kanban: ponte<KanbanApi>('kanban', METODOS_KANBAN),
  notas: ponte<NotasApi>('notas', METODOS_NOTAS),
  reunioes: {
    ...ponte<ReunioesApi>('reunioes', METODOS_REUNIOES),
    aoMudar: (cb) => ouvir<number>('reunioes:mudou', cb)
  },

  entradaRapida: { fechar: () => ipcRenderer.invoke('entrada-rapida:fechar') },

  aoMudarDados: (cb) => ouvir<'kanban' | 'notas'>('dados:mudou', cb),
  aoNavegar: (cb) => ouvir<Navegacao>('navegar', cb)
}

contextBridge.exposeInMainWorld('api', api)
