import { useEffect, useRef, useState } from 'react'
import { Pencil } from 'lucide-react'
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
}

export function Transcricao({ reuniao, tempoAtual, tocando, aoTocar, aoRenomearLocutor }: Props) {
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
  const sugestoes = reuniao.participantes.filter((p) => !p.eu && !usados.has(p.nome)).map((p) => p.nome)

  const contagem = new Map<number, number>()
  for (const f of reuniao.falas) contagem.set(f.locutor, (contagem.get(f.locutor) ?? 0) + 1)

  return (
    <div className="flex flex-col gap-5">
      <datalist id="sugestoes-nomes">
        {sugestoes.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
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
