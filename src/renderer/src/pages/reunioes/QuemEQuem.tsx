import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Merge, Pause, Play, SkipForward, X } from 'lucide-react'
import type { Fala, Locutor, Reuniao } from '@shared/reunioes'
import { urlAudio } from '@shared/reunioes'
import { Button } from '@/components/ui/button'
import { Confirmar } from '@/components/ui/dialogo'
import { Menu } from '@/components/ui/menu'
import { tempo } from '@/lib/gravacaoAtual'
import { cn } from '@/lib/utils'
import { corDe } from './Transcricao'

/** Trechos mais longos de cada pessoa: bons para reconhecer a voz. */
function melhoresTrechos(falas: Fala[], numero: number): Fala[] {
  return falas
    .filter((f) => f.locutor === numero && f.texto.trim().length > 0)
    .sort((a, b) => b.ate - b.de - (a.ate - a.de))
    .slice(0, 5)
}

/** Toca um pedaço do áudio da chamada (só a voz das outras pessoas, sem a sua). */
function useTrecho(reuniaoId: number, ativo: boolean) {
  const audio = useRef<HTMLAudioElement | null>(null)
  const fim = useRef(0)
  const [tocando, setTocando] = useState<number | null>(null)

  useEffect(() => {
    if (!ativo) return
    const a = new Audio(`${urlAudio(reuniaoId, 'chamada')}?v=${Date.now()}`)
    a.preload = 'metadata'
    const aoTempo = () => {
      if (a.currentTime >= fim.current) {
        a.pause()
        setTocando(null)
      }
    }
    a.addEventListener('timeupdate', aoTempo)
    a.addEventListener('ended', () => setTocando(null))
    audio.current = a
    return () => {
      a.pause()
      a.src = ''
      audio.current = null
      setTocando(null)
    }
  }, [reuniaoId, ativo])

  const tocar = (f: Fala) => {
    const a = audio.current
    if (!a) return
    if (tocando === f.id) {
      a.pause()
      setTocando(null)
      return
    }
    a.currentTime = Math.max(0, f.de / 1000 - 0.15)
    fim.current = Math.min(f.ate, f.de + 10_000) / 1000 + 0.2 // no máximo 10 s
    void a.play()
    setTocando(f.id)
  }
  return { tocando, tocar }
}

function CartaoPessoa({
  reuniao,
  pessoa,
  outros,
  sugestoes,
  trecho
}: {
  reuniao: Reuniao
  pessoa: Locutor
  outros: Locutor[]
  sugestoes: string[]
  trecho: ReturnType<typeof useTrecho>
}) {
  const trechos = useMemo(() => melhoresTrechos(reuniao.falas, pessoa.numero), [reuniao.falas, pessoa.numero])
  const [indice, setIndice] = useState(0)
  const [digitando, setDigitando] = useState('')
  const [juntarCom, setJuntarCom] = useState<Locutor | null>(null)
  const atual = trechos[indice % Math.max(1, trechos.length)]

  const minhas = reuniao.falas.filter((f) => f.locutor === pessoa.numero)
  const segundos = minhas.reduce((s, f) => s + (f.ate - f.de), 0) / 1000
  const cor = corDe(pessoa.numero)

  const nomear = (nome: string) => {
    const n = nome.trim()
    if (n) void window.api.reunioes.renomearLocutor(reuniao.id, pessoa.numero, n)
    setDigitando('')
  }

  return (
    <div className={cn('flex flex-col gap-3 rounded-xl border p-4', pessoa.automatico ? 'border-border' : 'border-primary/30 bg-accent/30')}>
      <div className="flex items-start gap-3">
        <span className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', cor.fundo)} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className={cn('text-base font-semibold', cor.texto)}>{pessoa.nome}</span>
            {pessoa.automatico ? (
              <span className="rounded bg-muted px-1.5 text-[10px] uppercase tracking-wide text-muted-foreground">sem nome</span>
            ) : (
              <button
                title="Tirar o nome"
                className="text-muted-foreground hover:text-foreground"
                onClick={() => window.api.reunioes.renomearLocutor(reuniao.id, pessoa.numero, '')}
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
          <div className="text-xs text-muted-foreground">
            {minhas.length} {minhas.length === 1 ? 'fala' : 'falas'} · falou por {tempo(segundos)} · aparece em {tempo(minhas[0].de / 1000)}
          </div>
        </div>
        {outros.length > 0 && (
          <Menu
            gatilho={(abrir) => (
              <Button variante="fantasma" tamanho="pequeno" onClick={abrir} title="Duas vozes da mesma pessoa? Junte as duas.">
                <Merge /> É a mesma que…
              </Button>
            )}
            itens={outros.map((o) => ({ rotulo: o.nome, aoClicar: () => setJuntarCom(o) }))}
          />
        )}
      </div>

      {atual && (
        <div className="flex items-start gap-2 rounded-lg bg-muted/60 p-2.5">
          {reuniao.temAudio && (
            <Button
              variante={trecho.tocando === atual.id ? 'primario' : 'contorno'}
              tamanho="icone"
              title={trecho.tocando === atual.id ? 'Parar' : 'Ouvir a voz'}
              onClick={() => trecho.tocar(atual)}
            >
              {trecho.tocando === atual.id ? <Pause /> : <Play />}
            </Button>
          )}
          <p className="line-clamp-3 flex-1 text-sm italic leading-relaxed text-foreground/90">“{atual.texto}”</p>
          {trechos.length > 1 && (
            <Button variante="fantasma" tamanho="icone" title="Outro trecho" onClick={() => setIndice((i) => i + 1)}>
              <SkipForward />
            </Button>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        {sugestoes.slice(0, 8).map((n) => (
          <button
            key={n}
            onClick={() => nomear(n)}
            className={cn(
              'rounded-full border px-2.5 py-1 text-xs transition-colors',
              n === pessoa.nome ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:border-primary hover:bg-accent'
            )}
          >
            {n === pessoa.nome && <Check className="mr-1 inline size-3" />}
            {n}
          </button>
        ))}
        <input
          list="nomes-conhecidos"
          value={digitando}
          onChange={(e) => setDigitando(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && nomear(digitando)}
          onBlur={() => digitando.trim() && nomear(digitando)}
          placeholder={sugestoes.length ? 'Outro nome…' : 'Digite o nome…'}
          className="h-7 w-36 rounded-full border border-dashed border-border bg-transparent px-3 text-xs outline-none focus:border-primary"
        />
      </div>

      <Confirmar
        aberto={!!juntarCom}
        titulo="Juntar as duas vozes?"
        texto={`Todas as falas de “${pessoa.nome}” passam a ser de “${juntarCom?.nome}”. Se errar, dá para trocar fala por fala na transcrição.`}
        rotulo="Juntar"
        aoCancelar={() => setJuntarCom(null)}
        aoConfirmar={async () => {
          if (juntarCom) await window.api.reunioes.juntarPessoas(reuniao.id, pessoa.numero, juntarCom.numero)
          setJuntarCom(null)
        }}
      />
    </div>
  )
}

/** "Quem é quem": ouvir cada voz da chamada e dar o nome certo. */
export function QuemEQuem({ reuniao, nomesConhecidos }: { reuniao: Reuniao; nomesConhecidos: string[] }) {
  const trecho = useTrecho(reuniao.id, reuniao.temAudio)
  const falaram = new Set(reuniao.falas.map((f) => f.locutor))
  const pessoas = reuniao.locutores.filter((l) => l.numero > 0 && falaram.has(l.numero))
  const semNome = pessoas.filter((p) => p.automatico).length

  // sugestões: convidados da agenda primeiro, depois nomes de outras reuniões
  const usados = new Set(pessoas.filter((p) => !p.automatico).map((p) => p.nome.toLowerCase()))
  const daAgenda = reuniao.participantes.filter((p) => !p.eu && p.resposta !== 'recusado').map((p) => p.nome)
  const sugestoesPara = (p: Locutor) => {
    const lista = [...daAgenda, ...(daAgenda.length ? [] : nomesConhecidos)]
    const vistos = new Set<string>()
    return lista.filter((n) => {
      const k = n.toLowerCase()
      if (vistos.has(k) || (usados.has(k) && n !== p.nome)) return false
      vistos.add(k)
      return true
    })
  }

  if (pessoas.length === 0)
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        {reuniao.semSomDoSistema ? 'Esta gravação só tem a sua voz.' : 'Nenhuma outra pessoa falou nesta gravação.'}
      </p>
    )

  return (
    <div className="flex flex-col gap-4">
      <datalist id="nomes-conhecidos">
        {[...new Set([...daAgenda, ...nomesConhecidos])].map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <p className="text-sm text-muted-foreground">
        {semNome > 0
          ? `Ouça cada voz e escolha quem é. ${semNome === 1 ? 'Falta 1 pessoa.' : `Faltam ${semNome} pessoas.`}`
          : 'Todas as vozes têm nome. ✓'}{' '}
        O nome vale para a transcrição inteira e entra na busca.
      </p>
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        {pessoas.map((p) => (
          <CartaoPessoa
            key={p.numero}
            reuniao={reuniao}
            pessoa={p}
            outros={pessoas.filter((o) => o.numero !== p.numero)}
            sugestoes={sugestoesPara(p)}
            trecho={trecho}
          />
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        A sua voz vem do microfone e já aparece como “Você”. Uma fala com a pessoa errada? Na Transcrição, passe o mouse na fala e use o botão de
        pessoa.
      </p>
    </div>
  )
}
