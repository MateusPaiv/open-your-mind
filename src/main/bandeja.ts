import { Menu, Tray, nativeImage, app } from 'electron'
import { join } from 'node:path'
import { pastaIcones } from './caminhos'

let bandeja: Tray | null = null
let acoes: AcoesBandeja
let gravando: { inicio: number } | null = null
let relogio: ReturnType<typeof setInterval> | null = null

export interface AcoesBandeja {
  abrir: () => void
  novaIdeia: () => void
  notaDoDia: () => void
  minhaSemana: () => void
  alternarGravacao: () => void
  sair: () => void
}

const mac = process.platform === 'darwin'

function tempo(ms: number): string {
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const p = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}` : `${p(Math.floor(s / 60))}:${p(s % 60)}`
}

function montarMenu(): void {
  if (!bandeja) return
  bandeja.setContextMenu(
    Menu.buildFromTemplate([
      gravando
        ? { label: `Parar gravação (${tempo(Date.now() - gravando.inicio)})`, click: acoes.alternarGravacao }
        : { label: 'Gravar reunião', click: acoes.alternarGravacao },
      { type: 'separator' },
      { label: 'Nova ideia…', click: acoes.novaIdeia },
      { label: 'Nota do dia', click: acoes.notaDoDia },
      { label: 'Minha semana', click: acoes.minhaSemana },
      { type: 'separator' },
      { label: `Abrir ${app.getName()}`, click: acoes.abrir },
      { type: 'separator' },
      { label: 'Sair', click: acoes.sair }
    ])
  )
}

function atualizarRelogio(): void {
  if (!bandeja) return
  const texto = gravando ? `● ${tempo(Date.now() - gravando.inicio)}` : ''
  if (mac) bandeja.setTitle(texto ? ` ${texto}` : '')
  bandeja.setToolTip(gravando ? `${app.getName()} — gravando ${tempo(Date.now() - gravando.inicio)}` : app.getName())
}

/** Ícone na barra de menus (Mac) ou na bandeja perto do relógio (Windows). */
export function criarBandeja(a: AcoesBandeja): void {
  acoes = a
  const icone = nativeImage.createFromPath(join(pastaIcones(), mac ? 'trayTemplate.png' : 'tray.png'))
  if (mac) icone.setTemplateImage(true)
  bandeja = new Tray(icone)
  bandeja.setToolTip(app.getName())
  montarMenu()
  // No Windows, clique simples no ícone abre a janela
  if (!mac) bandeja.on('click', a.abrir)
}

/** Mostra "● 12:34" ao lado do ícone enquanto grava, e troca o item do menu. */
export function estadoGravacaoNaBandeja(g: { inicio: number } | null): void {
  gravando = g
  if (relogio) clearInterval(relogio)
  relogio = null
  if (g) {
    relogio = setInterval(() => {
      atualizarRelogio()
      // o menu só é reconstruído a cada 10 s (o título já mostra os segundos)
      if (Math.floor((Date.now() - g.inicio) / 1000) % 10 === 0) montarMenu()
    }, 1000)
  }
  atualizarRelogio()
  montarMenu()
}
