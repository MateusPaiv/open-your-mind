import { Extension, mergeAttributes } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import Mention from '@tiptap/extension-mention'
import type { SuggestionOptions } from '@tiptap/suggestion'
import { REGEX_ETIQUETA, TIPO_LINK_NOTA } from '@shared/doc'

/** Destaca #etiquetas no texto (sem alterar o conteúdo salvo). */
export const DestaqueEtiquetas = Extension.create({
  name: 'destaqueEtiquetas',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('destaqueEtiquetas'),
        props: {
          decorations(state) {
            const decos: Decoration[] = []
            state.doc.descendants((node, pos) => {
              if (!node.isText || !node.text) return
              for (const m of node.text.matchAll(REGEX_ETIQUETA)) {
                const inicio = pos + (m.index ?? 0) + m[1].length
                decos.push(
                  Decoration.inline(inicio, inicio + 1 + m[2].length, {
                    class: 'etiqueta-nota',
                    'data-etiqueta': m[2].toLowerCase()
                  })
                )
              }
            })
            return DecorationSet.create(state.doc, decos)
          }
        }
      })
    ]
  }
})

export interface ItemSugestao {
  id: number | null
  label: string
  criar?: boolean
}

/** Link para outra nota: digite [[ e escolha. */
export function criarLinkNota(suggestion: Omit<SuggestionOptions<ItemSugestao>, 'editor'>) {
  return Mention.extend({ name: TIPO_LINK_NOTA }).configure({
    deleteTriggerWithBackspace: true,
    renderText: ({ node }) => `[[${node.attrs.label ?? ''}]]`,
    renderHTML: ({ node }) => [
      'span',
      mergeAttributes({
        'data-type': TIPO_LINK_NOTA,
        'data-id': node.attrs.id,
        'data-label': node.attrs.label,
        'data-link-nota': node.attrs.id,
        class: 'link-nota'
      }),
      node.attrs.label || 'Sem título'
    ],
    suggestion: {
      char: '[[',
      allowSpaces: true,
      allowedPrefixes: null,
      ...suggestion
    }
  })
}
