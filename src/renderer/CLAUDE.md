# src/renderer: a tela do app

React 19 + Tailwind CSS v4. A tela **não acessa disco nem banco**: tudo passa por `window.api` (veja o `CLAUDE.md` da raiz).

## Onde fica cada coisa

| Pasta / arquivo | O que tem |
|---|---|
| `src/App.tsx` | Esqueleto: barra lateral + página atual |
| `src/paginas.ts` | Lista de páginas da barra lateral |
| `src/pages/` | Uma pasta por área: `kanban/`, `notas/`, `reunioes/`, e as páginas `Inicio` e `Configuracoes` |
| `src/components/ui/` | Peças básicas feitas à mão: `Button`, `Card`, `Input`, `Dialogo`/`Confirmar`, `Menu` |
| `src/components/editor/` | Editor de texto (Tiptap): `[[links]]`, `#etiquetas`, checklist |
| `src/lib/gravador.ts` | Captura microfone + som do sistema e manda os pedaços para o motor |
| `src/lib/gravacaoAtual.ts` | Estado da gravação, compartilhado por todas as telas (`useGravacao`) |
| `src/lib/navegacao.tsx` | Trocar de página (`useNavegacao().navegar(...)`) |
| `src/lib/cores.ts` | Cores dos quadros, pastas e agendas |

## Jeito de escrever

- **Use as peças de `components/ui/`** antes de criar outra. Ícones: `lucide-react`.
- **Cores pelo tema** (`bg-primary`, `text-muted-foreground`, `border-border`…), nunca cor fixa: o app tem modo claro e escuro.
- **Textos em português simples**, falando com o usuário ("Clique para gravar", não "Iniciar captura").
- Para recarregar quando algo muda, escute `window.api.<area>.aoMudar(...)` num `useEffect` e devolva a função de cancelar.
- A política de segurança (CSP em `index.html`) bloqueia `fetch` para fora. Áudio é tocado pelo endereço `oym-audio://`.

## Conferir como ficou

Para tirar uma foto da tela sem mexer nos dados reais:

```bash
OYM_PASTA_BASE=/tmp/oym-teste OYM_PAGINA=kanban OYM_CAPTURA=/tmp/kanban.png npx electron .
```

(rode `npm run build` antes; com `OYM_PASTA_BASE` não precisa fechar o app aberto. `OYM_JS` só roda junto com `OYM_CAPTURA`)
