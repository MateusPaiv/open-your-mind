// Funções sobre o conteúdo do editor (JSON), usadas tanto na interface quanto no processo principal.

export interface NoDoc {
  type?: string
  text?: string
  attrs?: Record<string, unknown>
  content?: NoDoc[]
  marks?: unknown[]
}

export const TIPO_LINK_NOTA = 'linkNota'

const BLOCOS = new Set(['paragraph', 'heading', 'blockquote', 'listItem', 'taskItem', 'codeBlock', 'horizontalRule'])

export function lerDoc(json: string | null | undefined): NoDoc | null {
  if (!json) return null
  try {
    return JSON.parse(json) as NoDoc
  } catch {
    return null
  }
}

/** Texto puro do documento (para busca, prévia e etiquetas). */
export function textoDoDoc(doc: NoDoc | null): string {
  if (!doc) return ''
  const partes: string[] = []
  const visitar = (n: NoDoc) => {
    if (n.type === 'text') partes.push(n.text ?? '')
    else if (n.type === TIPO_LINK_NOTA) partes.push(String(n.attrs?.label ?? ''))
    else if (n.type === 'hardBreak') partes.push('\n')
    n.content?.forEach(visitar)
    if (n.type && BLOCOS.has(n.type)) partes.push('\n')
  }
  visitar(doc)
  return partes.join('').replace(/\n{3,}/g, '\n\n').trim()
}

/** IDs das notas linkadas no documento. */
export function linksDoDoc(doc: NoDoc | null): number[] {
  const ids = new Set<number>()
  const visitar = (n: NoDoc) => {
    if (n.type === TIPO_LINK_NOTA) {
      const id = Number(n.attrs?.id)
      if (Number.isInteger(id)) ids.add(id)
    }
    n.content?.forEach(visitar)
  }
  if (doc) visitar(doc)
  return [...ids]
}

export const REGEX_ETIQUETA = /(^|[\s(])#([\p{L}\p{N}][\p{L}\p{N}_\-/]*)/gu

/** Etiquetas (#exemplo) encontradas no texto, em minúsculas e sem repetição. */
export function etiquetasDoTexto(texto: string): string[] {
  const achadas = new Set<string>()
  for (const m of texto.matchAll(REGEX_ETIQUETA)) achadas.add(m[2].toLowerCase())
  return [...achadas]
}

/** Troca o nome exibido nos links que apontam para uma nota renomeada. Devolve null se nada mudou. */
export function renomearLinks(doc: NoDoc, idNota: number, novoTitulo: string): NoDoc | null {
  let mudou = false
  const visitar = (n: NoDoc): NoDoc => {
    if (n.type === TIPO_LINK_NOTA && Number(n.attrs?.id) === idNota && n.attrs?.label !== novoTitulo) {
      mudou = true
      return { ...n, attrs: { ...n.attrs, label: novoTitulo } }
    }
    return n.content ? { ...n, content: n.content.map(visitar) } : n
  }
  const novo = visitar(doc)
  return mudou ? novo : null
}

/**
 * Converte o modelo da nota do dia (texto simples) para o formato do editor.
 *   "## Título"  -> subtítulo      "- [ ] item" -> checkbox
 *   "- item"     -> lista          linha vazia  -> ignorada
 *   {data}       -> data de hoje
 */
export function modeloParaDoc(modelo: string, data: string): NoDoc {
  const conteudo: NoDoc[] = []
  let lista: NoDoc | null = null
  const par = (t: string): NoDoc => ({ type: 'paragraph', content: t ? [{ type: 'text', text: t }] : [] })

  for (const bruta of modelo.replaceAll('{data}', data).split('\n')) {
    const linha = bruta.trimEnd()
    let m: RegExpMatchArray | null
    if ((m = linha.match(/^- \[( |x)\] ?(.*)$/i))) {
      if (lista?.type !== 'taskList') conteudo.push((lista = { type: 'taskList', content: [] }))
      lista.content!.push({ type: 'taskItem', attrs: { checked: m[1].toLowerCase() === 'x' }, content: [par(m[2])] })
      continue
    }
    if ((m = linha.match(/^[-*](?: (.*))?$/))) {
      if (lista?.type !== 'bulletList') conteudo.push((lista = { type: 'bulletList', content: [] }))
      lista.content!.push({ type: 'listItem', content: [par(m[1] ?? '')] })
      continue
    }
    lista = null
    if (!linha.trim()) continue
    if ((m = linha.match(/^(#{1,3}) (.*)$/))) {
      conteudo.push({ type: 'heading', attrs: { level: m[1].length }, content: [{ type: 'text', text: m[2] }] })
    } else {
      conteudo.push(par(linha))
    }
  }
  // Sempre termina com um parágrafo vazio para começar a escrever
  conteudo.push(par(''))
  return { type: 'doc', content: conteudo }
}

export const MODELO_DIARIO_PADRAO = `## Prioridades
- [ ] 

## Anotações


## Ideias
- `

/** "2026-12-16" no fuso local */
export function dataISO(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** "16/12/2026 — quarta-feira" */
export function tituloDiario(iso: string): string {
  const [a, m, d] = iso.split('-').map(Number)
  const data = new Date(a, m - 1, d)
  const semana = data.toLocaleDateString('pt-BR', { weekday: 'long' })
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${a} — ${semana}`
}
