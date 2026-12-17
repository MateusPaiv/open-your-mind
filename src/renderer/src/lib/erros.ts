/** Tira o prefixo técnico das mensagens de erro vindas do processo principal. */
export function mensagemErro(e: unknown): string {
  return String(e instanceof Error ? e.message : e)
    .replace(/^Error invoking remote method '[^']+': /, '')
    .replace(/^Error: /, '')
}
