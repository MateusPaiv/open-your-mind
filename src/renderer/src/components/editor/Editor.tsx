import { useEffect, useMemo, useRef, type MouseEvent } from 'react'
import { EditorContent, ReactRenderer, useEditor, type AnyExtension, type Content, type Editor as TEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { TaskList } from '@tiptap/extension-task-list'
import { TaskItem } from '@tiptap/extension-task-item'
import { Placeholder } from '@tiptap/extension-placeholder'
import {
  Bold,
  Heading1,
  Heading2,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Quote,
  type LucideIcon
} from 'lucide-react'
import { lerDoc } from '@shared/doc'
import { cn } from '@/lib/utils'
import { DestaqueEtiquetas, criarLinkNota, type ItemSugestao } from './extensoes'
import { ListaSugestoes, type ListaSugestoesRef } from './ListaSugestoes'

interface Props {
  conteudo: string | null
  aoMudar: (json: string) => void
  placeholder?: string
  /** Sem barra de ferramentas e sem links entre notas (ex.: descrição do cartão) */
  compacto?: boolean
  notaId?: number
  aoAbrirNota?: (id: number) => void
  aoClicarEtiqueta?: (etiqueta: string) => void
  autoFoco?: boolean
  className?: string
}

function posicionar(el: HTMLElement, rect: (() => DOMRect | null) | null | undefined) {
  const r = rect?.()
  if (!r) return
  const alturaLista = el.offsetHeight || 200
  const abaixo = r.bottom + 6 + alturaLista < window.innerHeight
  el.style.left = `${Math.min(r.left, window.innerWidth - 300)}px`
  el.style.top = abaixo ? `${r.bottom + 6}px` : `${r.top - alturaLista - 6}px`
}

export function Editor({
  conteudo,
  aoMudar,
  placeholder = 'Comece a escrever…',
  compacto,
  notaId,
  aoAbrirNota,
  aoClicarEtiqueta,
  autoFoco,
  className
}: Props) {
  // refs para os callbacks sempre verem os valores atuais
  const aoMudarRef = useRef(aoMudar)
  aoMudarRef.current = aoMudar
  const notaIdRef = useRef(notaId)
  notaIdRef.current = notaId

  const extensoes = useMemo(() => {
    const lista: AnyExtension[] = [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: { openOnClick: true, autolink: true, HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer' } }
      }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder }),
      DestaqueEtiquetas
    ]
    if (!compacto) {
      lista.push(
        criarLinkNota({
          items: async ({ query }): Promise<ItemSugestao[]> => {
            const q = query.trim()
            const achadas = await window.api.notas.sugerir(q, notaIdRef.current)
            const itens: ItemSugestao[] = achadas.map((n) => ({ id: n.id, label: n.titulo }))
            if (q && !achadas.some((n) => n.titulo.toLowerCase() === q.toLowerCase()))
              itens.push({ id: null, label: q, criar: true })
            return itens
          },
          command: ({ editor, range, props }) => {
            const inserir = (id: number, label: string) =>
              editor
                .chain()
                .focus()
                .insertContentAt(range, [
                  { type: 'linkNota', attrs: { id, label } },
                  { type: 'text', text: ' ' }
                ])
                .run()
            if (props.criar) {
              window.api.notas.criar(null, props.label).then((n) => inserir(n.id, n.titulo))
            } else if (props.id !== null) {
              inserir(props.id, props.label)
            }
          },
          render: () => {
            let comp: ReactRenderer<ListaSugestoesRef> | null = null
            let caixa: HTMLDivElement | null = null
            return {
              onStart: (props) => {
                comp = new ReactRenderer(ListaSugestoes, { props, editor: props.editor })
                caixa = document.createElement('div')
                caixa.style.position = 'fixed'
                caixa.style.zIndex = '60'
                caixa.appendChild(comp.element)
                document.body.appendChild(caixa)
                requestAnimationFrame(() => caixa && posicionar(caixa, props.clientRect))
              },
              onUpdate: (props) => {
                comp?.updateProps(props)
                if (caixa) posicionar(caixa, props.clientRect)
              },
              onKeyDown: ({ event }) => {
                if (event.key === 'Escape') {
                  caixa?.remove()
                  return true
                }
                return comp?.ref?.onKeyDown(event) ?? false
              },
              onExit: () => {
                caixa?.remove()
                comp?.destroy()
                caixa = null
                comp = null
              }
            }
          }
        })
      )
    }
    return lista
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compacto, placeholder])

  const editor = useEditor({
    extensions: extensoes,
    content: (lerDoc(conteudo) as Content) ?? '',
    autofocus: autoFoco ? 'end' : false,
    editorProps: {
      attributes: { class: cn('conteudo-editor outline-none', compacto ? 'min-h-24' : 'min-h-[50vh]') }
    },
    onUpdate: ({ editor }) => aoMudarRef.current(JSON.stringify(editor.getJSON()))
  })

  useEffect(() => () => editor?.destroy(), [editor])

  const clique = (e: MouseEvent) => {
    const alvo = e.target as HTMLElement
    const link = alvo.closest('[data-link-nota]')
    if (link && aoAbrirNota) {
      e.preventDefault()
      aoAbrirNota(Number(link.getAttribute('data-link-nota')))
      return
    }
    const etiqueta = alvo.closest('[data-etiqueta]')
    if (etiqueta && aoClicarEtiqueta && (e.metaKey || e.ctrlKey)) {
      aoClicarEtiqueta(etiqueta.getAttribute('data-etiqueta')!)
    }
  }

  return (
    <div className={cn('flex flex-col', className)} onClick={clique}>
      {!compacto && editor && <BarraFerramentas editor={editor} />}
      <EditorContent editor={editor} className="select-text" />
    </div>
  )
}

function BarraFerramentas({ editor }: { editor: TEditor }) {
  const botoes: { icone: LucideIcon; titulo: string; ativo?: boolean; acao: () => void }[] = [
    { icone: Heading1, titulo: 'Título', ativo: editor.isActive('heading', { level: 1 }), acao: () => editor.chain().focus().toggleHeading({ level: 1 }).run() },
    { icone: Heading2, titulo: 'Subtítulo', ativo: editor.isActive('heading', { level: 2 }), acao: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
    { icone: Bold, titulo: 'Negrito (Cmd/Ctrl+B)', ativo: editor.isActive('bold'), acao: () => editor.chain().focus().toggleBold().run() },
    { icone: Italic, titulo: 'Itálico (Cmd/Ctrl+I)', ativo: editor.isActive('italic'), acao: () => editor.chain().focus().toggleItalic().run() },
    { icone: List, titulo: 'Lista', ativo: editor.isActive('bulletList'), acao: () => editor.chain().focus().toggleBulletList().run() },
    { icone: ListOrdered, titulo: 'Lista numerada', ativo: editor.isActive('orderedList'), acao: () => editor.chain().focus().toggleOrderedList().run() },
    { icone: ListChecks, titulo: 'Checklist', ativo: editor.isActive('taskList'), acao: () => editor.chain().focus().toggleTaskList().run() },
    { icone: Quote, titulo: 'Citação', ativo: editor.isActive('blockquote'), acao: () => editor.chain().focus().toggleBlockquote().run() },
    { icone: Link2, titulo: 'Link para outra nota ([[)', acao: () => editor.chain().focus().insertContent('[[').run() }
  ]
  return (
    <div className="mb-3 flex flex-wrap items-center gap-0.5 border-b border-border pb-2">
      {botoes.map(({ icone: Icone, titulo, ativo, acao }) => (
        <button
          key={titulo}
          title={titulo}
          onMouseDown={(e) => e.preventDefault()}
          onClick={acao}
          className={cn(
            'rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground',
            ativo && 'bg-accent text-accent-foreground'
          )}
        >
          <Icone className="size-4" />
        </button>
      ))}
    </div>
  )
}
