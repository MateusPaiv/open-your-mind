import { app, BrowserWindow, ipcMain, nativeTheme, protocol, shell, dialog } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { Configuracoes, InfoApp, Navegacao } from '../shared/api'
import { METODOS_KANBAN, METODOS_NOTAS } from '../shared/api'
import { resolverCaminhos, pastaMigracoes, pastaIcones, type Caminhos } from './caminhos'
import { abrirBanco, fecharBanco, gravarConfig, lerConfig } from './db'
import { obterConfiguracoes, salvarConfiguracoes, abertoAoLigar } from './configuracoes'
import { Backups } from './backup'
import { verificarDadosNoGit } from './protecao-git'
import { criarBandeja, estadoGravacaoNaBandeja } from './bandeja'
import { kanban, prepararKanban } from './kanban'
import { notasApi, prepararNotas } from './notas'
import { abrirEntradaRapida, fecharEntradaRapida } from './entrada-rapida'
import { estaGravando, fecharGravacoesAbertas, prepararReunioes, reunioesApi } from './reunioes'
import { METODOS_REUNIOES } from '../shared/reunioes'
import { agendaApi, prepararAgenda } from './agenda'
import { METODOS_AGENDA } from '../shared/agenda'
import { encerrarResumo, prepararResumo, resumoApi } from './resumo'
import { METODOS_RESUMO } from '../shared/resumo'
import { capturarSeSolicitado } from './captura'

app.setName('Open your mind')
// Windows: necessário para as notificações (avisos de reunião) funcionarem
if (process.platform === 'win32') app.setAppUserModelId('com.openyourmind.app')

let gravandoAgora: number | null = null

// Áudios das reuniões servidos ao player (precisa ser registrado antes do app ficar pronto)
protocol.registerSchemesAsPrivileged([
  { scheme: 'oym-audio', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true } }
])

/**
 * Onde ficam os modelos de transcrição:
 * - rodando pelo npm: modelos/ na pasta do projeto;
 * - app instalado: modelos/ ao lado de dados/ (se existir), senão na pasta interna do app.
 */
function pastaModelos(c: Caminhos): string {
  if (!app.isPackaged) return join(app.getAppPath(), 'modelos')
  const juntoDosDados = join(c.base, 'modelos')
  return existsSync(juntoDosDados) ? juntoDosDados : join(app.getPath('userData'), 'modelos')
}

let janela: BrowserWindow | null = null
let saindo = false
let caminhos: Caminhos
let backups: Backups
let infoApp: InfoApp

// Testes em desenvolvimento com outra pasta de dados: usa outra pasta interna também,
// para não esbarrar na trava de "uma cópia por vez" do app que você está usando.
if (!app.isPackaged && process.env.OYM_PASTA_BASE) app.setPath('userData', join(process.env.OYM_PASTA_BASE, '.app-interno'))

// Só uma cópia do app por vez (duas cópias no mesmo banco = risco de perder dados)
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => mostrarJanela())
  app.whenReady().then(iniciar).catch((e) => {
    dialog.showErrorBox('Open your mind não conseguiu iniciar', String(e?.stack ?? e))
    app.exit(1)
  })
}

async function iniciar(): Promise<void> {
  caminhos = await resolverCaminhos()
  const primeiroUso = !existsSync(caminhos.banco)
  abrirBanco(caminhos.banco, pastaMigracoes())
  if (primeiroUso) gravarConfig('criado_em', new Date().toISOString())
  if (!lerConfig('criado_em')) gravarConfig('criado_em', new Date().toISOString())

  prepararDados()
  aplicarTema(obterConfiguracoes())

  backups = new Backups(caminhos, pastaMigracoes())
  backups.rotina()
  setInterval(() => backups.rotina(), 60 * 60 * 1000) // de hora em hora (app fica aberto na bandeja)

  infoApp = {
    versao: app.getVersion(),
    plataforma: process.platform,
    pastaBase: caminhos.base,
    pastaDados: caminhos.dados,
    pastaBackups: caminhos.backups,
    primeiroUso,
    avisoGit: await verificarDadosNoGit(caminhos.base),
    instalado: app.isPackaged
  }

  prepararReunioes(caminhos, pastaModelos(caminhos), {
    mudou: (id) => {
      for (const w of BrowserWindow.getAllWindows()) w.webContents.send('reunioes:mudou', id)
    },
    estadoGravacao: (g) => {
      gravandoAgora = g?.id ?? null
      estadoGravacaoNaBandeja(g)
    }
  })
  prepararResumo((a) => {
    for (const w of BrowserWindow.getAllWindows()) w.webContents.send('resumo:mudou', a)
  })
  prepararAgenda({
    mudou: () => {
      for (const w of BrowserWindow.getAllWindows()) w.webContents.send('agenda:mudou')
    },
    gravarEvento: (eventoId) => executarNaJanela(`window.__oymGravarEvento ? window.__oymGravarEvento(${Number(eventoId)}) : 'O app ainda está abrindo'`),
    pararGravacao: () => {
      if (gravandoAgora) executarNaJanela('window.__oymAlternarGravacao ? window.__oymAlternarGravacao() : null')
    },
    gravacaoAtual: () => gravandoAgora
  })
  registrarIpc()
  criarJanela()
  criarBandeja({
    abrir: mostrarJanela,
    novaIdeia: abrirEntradaRapida,
    notaDoDia: async () => {
      const nota = await notasApi.notaDoDia()
      navegar({ pagina: 'notas', notaId: nota.id })
    },
    minhaSemana: () => navegar({ pagina: 'inicio' }),
    alternarGravacao,
    sair
  })
}

/** Garante o que precisa existir: quadro "Caixa de entrada", pasta "Diário", limpeza da lixeira. */
function prepararDados(): void {
  prepararKanban()
  prepararNotas()
}

function navegar(n: Navegacao): void {
  mostrarJanela()
  const enviar = () => janela?.webContents.send('navegar', n)
  if (janela?.webContents.isLoading()) janela.webContents.once('did-finish-load', enviar)
  else enviar()
}

/** Liga/desliga a gravação pela barra do sistema. A captura acontece na janela (mesmo escondida). */
function alternarGravacao(): void {
  executarNaJanela('window.__oymAlternarGravacao ? window.__oymAlternarGravacao() : "O app ainda está abrindo"')
}

/** Roda um comando da gravação na janela, contando como clique do usuário (exigido para capturar o som do sistema). */
function executarNaJanela(codigo: string): void {
  if (!janela) criarJanela()
  const executar = () =>
    janela?.webContents
      .executeJavaScript(codigo, true)
      .then((erro: string | null) => {
        if (erro) navegar({ pagina: 'reunioes' }) // mostra o motivo na tela de Reuniões
      })
      .catch(() => navegar({ pagina: 'reunioes' }))
  if (janela?.webContents.isLoading()) janela.webContents.once('did-finish-load', () => setTimeout(executar, 300))
  else executar()
}

function avisarMudanca(area: 'kanban' | 'notas'): void {
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send('dados:mudou', area)
}

function criarJanela(): void {
  const mac = process.platform === 'darwin'
  janela = new BrowserWindow({
    width: 1200,
    height: 780,
    minWidth: 860,
    minHeight: 560,
    show: false,
    title: app.getName(),
    icon: join(pastaIcones(), 'icon.png'),
    titleBarStyle: mac ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 16, y: 16 },
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0b0b0f' : '#ffffff',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // continua gravando com a janela escondida na barra do sistema
      backgroundThrottling: false
    }
  })

  janela.once('ready-to-show', () => {
    // aberto sozinho ao ligar o computador: fica só no ícone da barra do sistema
    if (!process.env.OYM_CAPTURA && !abertoAoLigar()) janela?.show()
  })

  // Fechar a janela só esconde: o app continua na barra do sistema
  janela.on('close', (e) => {
    if (!saindo) {
      e.preventDefault()
      janela?.hide()
    }
  })

  // Links externos abrem no navegador, nunca dentro do app
  janela.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })

  // Nunca sai do app dentro da janela: links externos vão para o navegador
  janela.webContents.on('will-navigate', (e, url) => {
    const interno = url.startsWith('file:') || (process.env.ELECTRON_RENDERER_URL && url.startsWith(process.env.ELECTRON_RENDERER_URL))
    if (!interno) {
      e.preventDefault()
      if (/^https?:\/\//.test(url)) shell.openExternal(url)
    }
  })

  capturarSeSolicitado(janela, sair)

  const pagina = process.env.OYM_PAGINA ? `#${process.env.OYM_PAGINA}` : ''
  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) {
    janela.loadURL(process.env.ELECTRON_RENDERER_URL + pagina)
  } else {
    janela.loadFile(join(__dirname, '../renderer/index.html'), { hash: pagina.slice(1) })
  }
}

function mostrarJanela(): void {
  if (!janela) return criarJanela()
  if (janela.isMinimized()) janela.restore()
  janela.show()
  janela.focus()
}

function aplicarTema(c: Configuracoes): void {
  nativeTheme.themeSource = c.tema === 'claro' ? 'light' : c.tema === 'escuro' ? 'dark' : 'system'
}

function sair(): void {
  if (estaGravando()) {
    const r = dialog.showMessageBoxSync({
      type: 'warning',
      buttons: ['Parar e sair', 'Continuar gravando'],
      defaultId: 1,
      cancelId: 1,
      message: 'Uma reunião está sendo gravada',
      detail: 'O que já foi gravado fica salvo e será transcrito quando você abrir o app de novo.'
    })
    if (r !== 0) return
  }
  saindo = true
  app.quit()
}

app.on('before-quit', () => {
  saindo = true
})

// Backup ao fechar o app + fechamento limpo do banco
app.on('will-quit', () => {
  encerrarResumo()
  fecharGravacoesAbertas()
  try {
    if (backups) {
      backups.fazer('fechamento')
      backups.limpar()
    }
  } catch (e) {
    console.error('Falha no backup de fechamento', e)
  }
  fecharBanco()
})

// No Mac, clicar no ícone do Dock reabre a janela
app.on('activate', () => mostrarJanela())

// Com a bandeja, fechar todas as janelas não encerra o app
app.on('window-all-closed', () => {})

function registrarIpc(): void {
  ipcMain.handle('app:info', () => infoApp)
  ipcMain.handle('config:obter', () => obterConfiguracoes())
  ipcMain.handle('config:salvar', (_e, parcial: Partial<Configuracoes>) => {
    const c = salvarConfiguracoes(parcial ?? {})
    aplicarTema(c)
    return c
  })
  ipcMain.handle('backups:listar', () => backups.listar())
  ipcMain.handle('backups:fazer', () => {
    const b = backups.fazer('manual')
    return b
  })
  ipcMain.handle('backups:restaurar', (_e, arquivo: string) => {
    backups.restaurar(String(arquivo))
    prepararDados()
    avisarMudanca('kanban')
    avisarMudanca('notas')
    for (const w of BrowserWindow.getAllWindows()) w.webContents.send('reunioes:mudou', 0)
  })
  ipcMain.handle('pasta:dados', () => shell.openPath(caminhos.dados).then(() => undefined))
  ipcMain.handle('pasta:backups', () => shell.openPath(caminhos.backups).then(() => undefined))

  // Kanban e Notas: um canal por método ("kanban:criarCartao", "notas:salvar"...)
  for (const m of METODOS_KANBAN) {
    const fn = kanban[m] as (...a: unknown[]) => Promise<unknown>
    ipcMain.handle(`kanban:${m}`, async (_e, ...args) => {
      const r = await fn(...args)
      if (m === 'criarIdeia') avisarMudanca('kanban')
      return r
    })
  }
  for (const m of METODOS_NOTAS) {
    const fn = notasApi[m] as (...a: unknown[]) => Promise<unknown>
    ipcMain.handle(`notas:${m}`, (_e, ...args) => fn(...args))
  }

  for (const m of METODOS_AGENDA) {
    const fn = agendaApi[m] as (...a: unknown[]) => Promise<unknown>
    ipcMain.handle(`agenda:${m}`, (_e, ...args) => fn(...args))
  }
  for (const m of METODOS_REUNIOES) {
    const fn = reunioesApi[m] as (...a: unknown[]) => Promise<unknown>
    ipcMain.handle(`reunioes:${m}`, (_e, ...args) => fn(...args))
  }
  for (const m of METODOS_RESUMO) {
    const fn = resumoApi[m] as (...a: unknown[]) => Promise<unknown>
    ipcMain.handle(`resumo:${m}`, (_e, ...args) => fn(...args))
  }

  ipcMain.handle('entrada-rapida:fechar', () => fecharEntradaRapida())
}
