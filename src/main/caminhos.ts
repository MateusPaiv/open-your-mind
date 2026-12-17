import { app, dialog } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export interface Caminhos {
  /** Pasta que contém dados/ e backups/ */
  base: string
  dados: string
  audios: string
  backups: string
  banco: string
}

/** Arquivo pequeno, só desta máquina, que lembra onde ficam os dados (usado no app instalado). */
const arquivoLocal = () => join(app.getPath('userData'), 'onde-estao-os-dados.json')

function lerBaseSalva(): string | undefined {
  try {
    const { base } = JSON.parse(readFileSync(arquivoLocal(), 'utf8'))
    return typeof base === 'string' && existsSync(base) ? base : undefined
  } catch {
    return undefined
  }
}

async function perguntarBase(): Promise<string> {
  const padrao = join(app.getPath('documents'), 'Open your mind')
  await dialog.showMessageBox({
    type: 'info',
    title: 'Open your mind',
    message: 'Onde você quer guardar seus dados?',
    detail:
      'Escolha uma pasta. Dentro dela serão criadas "dados" (suas notas, quadros e reuniões) e "backups".\n\n' +
      'Para levar tudo para outro computador, basta copiar essa pasta com o app fechado.',
    buttons: ['Escolher pasta']
  })
  const r = await dialog.showOpenDialog({
    title: 'Pasta dos dados do Open your mind',
    defaultPath: padrao,
    properties: ['openDirectory', 'createDirectory']
  })
  const base = r.canceled || !r.filePaths[0] ? padrao : r.filePaths[0]
  mkdirSync(base, { recursive: true })
  writeFileSync(arquivoLocal(), JSON.stringify({ base }, null, 2))
  return base
}

export async function resolverCaminhos(): Promise<Caminhos> {
  let base: string
  if (process.env.OYM_PASTA_BASE) {
    base = process.env.OYM_PASTA_BASE // usado em testes
  } else if (!app.isPackaged) {
    base = app.getAppPath() // rodando da pasta do projeto: dados/ fica dentro dela
  } else {
    base = lerBaseSalva() ?? (await perguntarBase())
  }

  const c: Caminhos = {
    base,
    dados: join(base, 'dados'),
    audios: join(base, 'dados', 'audios'),
    backups: join(base, 'backups'),
    banco: join(base, 'dados', 'banco.db')
  }
  for (const p of [c.dados, c.audios, c.backups]) mkdirSync(p, { recursive: true })
  return c
}

/** Arquivos que vêm junto com o app (ícones, migrações do banco). */
export function recurso(...partes: string[]): string {
  return app.isPackaged
    ? join(process.resourcesPath, ...partes)
    : join(app.getAppPath(), ...partes)
}

export const pastaIcones = () => (app.isPackaged ? recurso('recursos') : recurso('resources'))
export const pastaMigracoes = () => recurso('drizzle')
