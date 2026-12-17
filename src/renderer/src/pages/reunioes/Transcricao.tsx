import { useEffect, useRef, useState } from 'react'
import { Pencil, UserRound, Users } from 'lucide-react'
import { Menu } from '@/components/ui/menu'
import type { Reuniao } from '@shared/reunioes'
import { tempo } from '@/lib/gravacaoAtual'
import { cn } from '@/lib/utils'

/** Cor de cada pessoa (0 = você) */
const CORES = [
  { texto: 'text-primary', fundo: 'bg-primary' },
  { texto: 'text-emerald-600 dark:text-emerald-400', fundo: 'bg-emerald-500' },
  { texto: 'text-sky-600 dark:text-sky-400', fundo: 'bg-sky-500' },
  { texto: 'text-amber-600 dark:text-amber-400', fundo: 'bg-amber-500' },
  { texto: 'text-rose-600 dark:text-rose-400', fundo: 'bg-rose-500' },
  { texto: 'text-cyan-600 dark:text-cyan-400', fundo: 'bg-cyan-500' },
  { texto: 'text-orange-600 dark:text-orange-400', fundo: 'bg-orange-500' }
]
export const corDe = (n: number) => CORES[n === 0 ? 0 : ((n - 1) % (CORES.length - 1)) + 1]

function NomeEditavel({ nome, aoSalvar, sugestoes }: { nome: string; aoSalvar: (n: string) => void; sugestoes: string[] }) {
  const [editando, setEditando] = useState(false)
  const [valor, setValor] = useState(nome)
  useEffect(() => setValor(nome), [nome])
  if (!editando)
    return (
      <button className="group flex items-center gap-1 hover:underline" onClick={() => setEditando(true)} title="Renomear">
        {nome}
        <Pencil className="hidden size-3 opacity-60 group-hover:inline" />
      </button>
    )
  const fim = (salvar: boolean) => {
    setEditando(false)
    if (salvar && valor.trim() !== nome) aoSalvar(valor.trim())
    else setValor(nome)
  }
  return (
    <input
      autoFocus
      list="sugestoes-nomes"
      placeholder={sugestoes.length ? 'Escolha ou digite' : undefined}
      value={valor}
      onChange={(e) => setValor(e.target.value)}
      onBlur={() => fim(true)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') fim(true)
        if (e.key === 'Escape') fim(false)
      }}
      className="w-40 rounded border border-border bg-background px-1.5 py-0.5 text-sm outline-none focus:ring-2 focus:ring-primary/40"
    />
  )
}

interface Props {
  reuniao: Reuniao
  tempoAtual: number
  tocando: boolean
  aoTocar: (seg: number) => void
  aoRenomearLocutor: (numero: number, nome: string) => void
  nomesConhecidos: string[]
  aoAbrirQuemEQuem: () => void
}

export function Transcricao({ reuniao, tempoAtual, tocando, aoTocar, aoRenomearLocutor, nomesConhecidos, aoAbrirQuemEQuem }: Props) {
  const nomes = new Map(reuniao.locutores.map((l) => [l.numero, l.nome]))
  const ms = tempoAtual * 1000
  const ativa = reuniao.falas.find((f) => ms >= f.de && ms <= f.ate + 300)?.id
  const refs = useRef(new Map<number, HTMLDivElement>())

  // acompanha o áudio rolando até a fala que está tocando
  useEffect(() => {
    if (tocando && ativa) refs.current.get(ativa)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [ativa, tocando])

  if (reuniao.falas.length === 0)
    return <p className="py-10 text-center text-sm text-muted-foreground">Nenhuma fala reconhecida nesta gravação.</p>

  // participantes do convite viram sugestões ao renomear "Pessoa 1"
  const usados = new Set(reuniao.locutores.filter((l) => !l.automatico).map((l) => l.nome))
  const sugestoes = [...new Set([...reuniao.participantes.filter((p) => !p.eu).map((p) => p.nome), ...nomesConhecidos])].filter((n) => !usados.has(n))
  const semNome = reuniao.locutores.filter((l) => l.numero > 0 && l.automatico && reuniao.falas.some((f) => f.locutor === l.numero)).length
  const falantes = reuniao.locutores.filter((l) => reuniao.falas.some((f) => f.locutor === l.numero))

  const contagem = new Map<number, number>()
  for (const f of reuniao.falas) contagem.set(f.locutor, (contagem.get(f.locutor) ?? 0) + 1)

  return (
    <div className="flex flex-col gap-5">
      <datalist id="sugestoes-nomes">
        {sugestoes.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      {semNome > 0 && (
        <button
          onClick={aoAbrirQuemEQuem}
          className="flex items-center gap-2 rounded-lg border border-primary/30 bg-accent/60 px-3 py-2 text-left text-sm text-accent-foreground hover:bg-accent"
        >
          <Users className="size-4 shrink-0" />
          <span className="flex-1">
            {semNome === 1 ? '1 pessoa ainda está sem nome.' : `${semNome} pessoas ainda estão sem nome.`} Ouça as vozes e escolha quem é quem.
          </span>
          <span className="font-medium">Quem é quem →</span>
        </button>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-muted/60 px-3 py-2 text-sm">
        <span className="text-xs text-muted-foreground">Quem falou{sugestoes.length > 0 && ' — clique no nome para trocar'}</span>
        {reuniao.locutores
          .filter((l) => contagem.has(l.numero))
          .map((l) => (
            <span key={l.numero} className={cn('flex items-center gap-1.5 font-medium', corDe(l.numero).texto)}>
              <span className={cn('size-2 rounded-full', corDe(l.numero).fundo)} />
              {l.numero === 0 ? l.nome : <NomeEditavel nome={l.nome} sugestoes={sugestoes} aoSalvar={(n) => aoRenomearLocutor(l.numero, n)} />}
              <span className="text-xs font-normal text-muted-foreground">{contagem.get(l.numero)}</span>
            </span>
          ))}
      </div>

      <div className="flex select-text flex-col gap-1">
        {reuniao.falas.map((f, i) => {
          const mesma = reuniao.falas[i - 1]?.locutor === f.locutor
          return (
            <div
              key={f.id}
              ref={(el) => {
                if (el) refs.current.set(f.id, el)
                else refs.current.delete(f.id)
              }}
              className={cn('group flex gap-3 rounded-lg px-2 py-1.5 transition-colors', ativa === f.id ? 'bg-accent' : 'hover:bg-muted/60', !mesma && i > 0 && 'mt-2')}
            >
              <button
                onClick={() => aoTocar(f.de / 1000)}
                disabled={!reuniao.temAudio}
                title={reuniao.temAudio ? 'Ouvir deste ponto' : undefined}
                className="w-12 shrink-0 pt-0.5 text-left font-mono text-xs text-muted-foreground tabular-nums hover:text-primary disabled:hover:text-muted-foreground"
              >
                {tempo(f.de / 1000)}
              </button>
              <div className="min-w-0 flex-1">
                {!mesma && <div className={cn('mb-0.5 text-xs font-semibold', corDe(f.locutor).texto)}>{nomes.get(f.locutor)}</div>}
                <p className="text-sm leading-relaxed">{f.texto}</p>
              </div>
              <Menu
                className="opacity-0 transition-opacity group-hover:opacity-100 has-[div]:opacity-100"
                gatilho={(abrir) => (
                  <button onClick={abrir} title="Quem disse isso?" className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
                    <UserRound className="size-3.5" />
                  </button>
                )}
                itens={[
                  ...falantes
                    .filter((l) => l.numero !== f.locutor)
                    .map((l) => ({ rotulo: `Foi ${l.nome}`, aoClicar: () => void window.api.reunioes.trocarPessoaDaFala(f.id, l.numero) })),
                  'separador' as const,
                  { rotulo: 'Foi outra pessoa', aoClicar: () => void window.api.reunioes.trocarPessoaDaFala(f.id, null) }
                ]}
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Texto para copiar e colar (ata, e-mail, outro assistente). */
export function transcricaoComoTexto(r: Reuniao): string {
  const nomes = new Map(r.locutores.map((l) => [l.numero, l.nome]))
  const linhas = [`${r.titulo} — ${new Date(r.inicio).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`]
  const convidados = r.participantes.filter((p) => p.resposta !== 'recusado').map((p) => p.nome)
  if (convidados.length) linhas.push(`Participantes: ${convidados.join(', ')}`)
  linhas.push('')
  for (const f of r.falas) linhas.push(`[${tempo(f.de / 1000)}] ${nomes.get(f.locutor)}: ${f.texto}`)
  return linhas.join('\n')
}
