import { app, type BrowserWindow } from 'electron'
import { writeFileSync } from 'node:fs'

/**
 * Só para desenvolvimento: com OYM_CAPTURA=/caminho/tela.png o app abre,
 * salva uma imagem da janela e fecha. Útil para conferir a interface sem clicar.
 */
export function capturarSeSolicitado(janela: BrowserWindow, sair: () => void): void {
  const destino = process.env.OYM_CAPTURA
  if (!destino || app.isPackaged) return
  janela.webContents.once('did-finish-load', () => {
    setTimeout(async () => {
      // OYM_JS: comando opcional para preparar a tela antes da foto (ex.: clicar em algo)
      if (process.env.OYM_JS) {
        await janela.webContents
          .executeJavaScript(process.env.OYM_JS)
          .then((r) => r !== undefined && console.log('OYM_JS resultado:', JSON.stringify(r)))
          .catch((e) => console.log('OYM_JS erro:', String(e?.message ?? e)))
        await new Promise((r) => setTimeout(r, 1200))
      }
      const img = await janela.webContents.capturePage()
      writeFileSync(destino, img.toPNG())
      sair()
    }, 1500)
  })
}
