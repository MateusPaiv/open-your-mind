import { BrowserWindow, app, screen } from 'electron'
import { join } from 'node:path'

let janela: BrowserWindow | null = null

/** Janelinha flutuante para anotar uma ideia sem abrir o app inteiro. */
export function abrirEntradaRapida(): void {
  if (janela && !janela.isDestroyed()) {
    janela.show()
    janela.focus()
    return
  }
  const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  const largura = 520
  const altura = 168
  janela = new BrowserWindow({
    width: largura,
    height: altura,
    x: Math.round(workArea.x + (workArea.width - largura) / 2),
    y: Math.round(workArea.y + workArea.height * 0.22),
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    transparent: process.platform === 'darwin',
    vibrancy: process.platform === 'darwin' ? 'popover' : undefined,
    backgroundColor: process.platform === 'darwin' ? '#00000000' : undefined,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  janela.once('ready-to-show', () => {
    if (process.platform === 'darwin') app.focus({ steal: true })
    janela?.show()
    janela?.focus()
  })
  janela.on('blur', () => fecharEntradaRapida())
  janela.on('closed', () => (janela = null))

  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) {
    janela.loadURL(process.env.ELECTRON_RENDERER_URL + '#entrada-rapida')
  } else {
    janela.loadFile(join(__dirname, '../renderer/index.html'), { hash: 'entrada-rapida' })
  }
}

export function fecharEntradaRapida(): void {
  if (janela && !janela.isDestroyed()) janela.close()
}
