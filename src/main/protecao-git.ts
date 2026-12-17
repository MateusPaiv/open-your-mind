import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Se o app roda de dentro de um repositório Git, confere se algum arquivo de
 * dados/ ou backups/ está sendo rastreado (o que o mandaria para o GitHub).
 * Devolve uma mensagem de aviso, ou null se estiver tudo certo.
 */
export function verificarDadosNoGit(base: string): Promise<string | null> {
  if (!existsSync(join(base, '.git'))) return Promise.resolve(null)
  return new Promise((resolve) => {
    execFile(
      'git',
      ['ls-files', '--', 'dados', 'backups', '*.db'],
      { cwd: base, timeout: 5000 },
      (erro, saida) => {
        if (erro) return resolve(null) // sem git instalado: nada a verificar
        const arquivos = saida.split('\n').filter(Boolean)
        resolve(
          arquivos.length
            ? `Atenção: ${arquivos.length} arquivo(s) dos seus dados estão no Git e podem ir para o GitHub ` +
                `(ex.: ${arquivos[0]}). Rode "git rm -r --cached dados backups" na pasta do app.`
            : null
        )
      }
    )
  })
}
