import { Menu, Tray, nativeImage, app } from 'electron'
import { join } from 'node:path'
import { pastaIcones } from './caminhos'

let bandeja: Tray | null = null

export interface AcoesBandeja {
  abrir: () => void
  novaIdeia: () => void
  notaDoDia: () => void
  minhaSemana: () => void
  sair: () => void
}

/** Ícone na barra de menus (Mac) ou na bandeja perto do relógio (Windows). */
export function criarBandeja(a: AcoesBandeja): void {
  const mac = process.platform === 'darwin'
  const icone = nativeImage.createFromPath(join(pastaIcones(), mac ? 'trayTemplate.png' : 'tray.png'))
  if (mac) icone.setTemplateImage(true)

  bandeja = new Tray(icone)
  bandeja.setToolTip(app.getName())
  bandeja.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Nova ideia…', click: a.novaIdeia },
      { label: 'Nota do dia', click: a.notaDoDia },
      { label: 'Minha semana', click: a.minhaSemana },
      { type: 'separator' },
      { label: `Abrir ${app.getName()}`, click: a.abrir },
      { type: 'separator' },
      { label: 'Sair', click: a.sair }
    ])
  )
  // No Windows, clique simples no ícone abre a janela
  if (!mac) bandeja.on('click', a.abrir)
}
