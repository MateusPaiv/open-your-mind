import { useCallback, useEffect, useState } from 'react'
import {
  CalendarDays,
  CircleAlert,
  ExternalLink,
  Copy,
  Ellipsis,
  FolderOpen,
  Loader,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Square,
  Trash2,
  Users,
  Volume2,
  VolumeX
} from 'lucide-react'
import type { Reuniao } from '@shared/reunioes'
import { transcricaoComoTexto } from '@shared/resumo'
import { Button } from '@/components/ui/button'
import { Confirmar } from '@/components/ui/dialogo'
import { Menu } from '@/components/ui/menu'
import { mensagemErro } from '@/lib/erros'
import { gravacao, tempo, useAgora, useGravacao } from '@/lib/gravacaoAtual'
import { cn, formatarBytes } from '@/lib/utils'
import { NotaReuniao } from './NotaReuniao'
import { LigarEvento } from './LigarEvento'
import { QuemEQuem } from './QuemEQuem'
import { ResumoReuniao } from './ResumoReuniao'
import { Transcricao } from './Transcricao'
import { usePlayer } from './usePlayer'

const IDIOMA: Record<string, string> = { pt: 'Português', es: 'Espanhol', en: 'Inglês' }

function Medidor({ rotulo, icone: Icone, nivel, ativo }: { rotulo: string; icone: typeof Mic; nivel: number; ativo: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <Icone className="size-4 text-muted-foreground" />
      <span className="w-16 text-sm">{rotulo}</span>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
        <div
          className={cn('h-full rounded-full transition-[width] duration-75', ativo ? 'bg-emerald-500' : 'bg-muted-foreground/30')}
          style={{ width: `${Math.round(nivel * 100)}%` }}
        />
      </div>
    </div>
  )
}

/** Painel enquanto grava: cronômetro, barras de som e botão de parar. */
function PainelGravacao() {
  const g = useGravacao()
  const [niveis, setNiveis] = useState({ eu: 0, chamada: 0 })
  const gravando = g.fase === 'gravando'
  useEffect(() => {
    if (!gravando) return
    let quadro = 0
    const loop = () => {
      setNiveis(gravacao.niveis())
      quadro = requestAnimationFrame(loop)
    }
    loop()
    return () => cancelAnimationFrame(quadro)
  }, [gravando])
  const agora = useAgora(500, gravando)
  const seg = gravando ? (agora - g.inicio) / 1000 : 0

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
      <div className="flex items-center gap-4">
        <span className="relative flex size-3">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-destructive opacity-60" />
          <span className="relative inline-flex size-3 rounded-full bg-destructive" />
        </span>
        <span className="font-mono text-2xl tabular-nums">{tempo(seg)}</span>
        <span className="text-sm text-muted-foreground">Gravando — pode trocar de tela ou fechar a janela</span>
        <Button variante="perigo" className="ml-auto" disabled={!gravando} onClick={() => gravacao.parar()}>
          {g.fase === 'parando' ? <Loader className="animate-spin" /> : <Square />} Parar
        </Button>
      </div>
      <div className="flex flex-col gap-2">
        <Medidor rotulo="Você" icone={Mic} nivel={niveis.eu} ativo={gravando} />
        <Medidor rotulo="Chamada" icone={Volume2} nivel={niveis.chamada} ativo={gravando && !(gravando && g.semSomDoSistema)} />
        {gravando && g.semSomDoSistema && (
          <p className="text-xs text-amber-600 dark:text-amber-400">
            O som do computador não está sendo captado — só a sua voz será gravada. Confira a permissão de Áudio do sistema.
          </p>
        )}
      </div>
    </div>
  )
}

function BarraPlayer({ p }: { p: ReturnType<typeof usePlayer> }) {
  const velocidades = [1, 1.25, 1.5, 2]
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2">
      <Button variante="fantasma" tamanho="icone" onClick={p.alternar} title={p.tocando ? 'Pausar' : 'Ouvir'}>
        {p.tocando ? <Pause /> : <Play />}
      </Button>
      <span className="w-12 font-mono text-xs tabular-nums text-muted-foreground">{tempo(p.tempo)}</span>
      <input
        type="range"
        min={0}
        max={Math.max(1, p.duracao)}
        step={0.1}
        value={Math.min(p.tempo, p.duracao)}
        onChange={(e) => p.ir(Number(e.target.value))}
        className="h-1 flex-1 cursor-pointer accent-primary"
      />
      <span className="w-12 text-right font-mono text-xs tabular-nums text-muted-foreground">{tempo(p.duracao)}</span>
      <button
        className="w-11 rounded-md py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
        onClick={() => p.setVelocidade(velocidades[(velocidades.indexOf(p.velocidade) + 1) % velocidades.length])}
        title="Velocidade"
      >
        {p.velocidade}×
      </button>
    </div>
  )
}

interface Props {
  id: number
  aoExcluir: () => void
}

export function DetalheReuniao({ id, aoExcluir }: Props) {
  const [r, setR] = useState<Reuniao | null>(null)
  const [titulo, setTitulo] = useState('')
  const [aba, setAba] = useState<'transcricao' | 'resumo' | 'pessoas' | 'notas'>('transcricao')
  const [nomesConhecidos, setNomesConhecidos] = useState<string[]>([])
  const [confirmar, setConfirmar] = useState<'reuniao' | 'audio' | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [ligando, setLigando] = useState(false)
  const g = useGravacao()
  const gravandoEsta = (g.fase === 'gravando' || g.fase === 'parando') && g.reuniaoId === id

  const carregar = useCallback(async () => {
    try {
      const nova = await window.api.reunioes.obter(id)
      setR(nova)
      setTitulo((t) => (document.activeElement?.id === 'titulo-reuniao' ? t : nova.titulo))
    } catch {
      setR(null)
    }
  }, [id])

  useEffect(() => {
    setR(null)
    setAviso(null)
    void carregar()
  }, [carregar])

  useEffect(() => window.api.reunioes.aoMudar((mudou) => (mudou === id || mudou === 0) && void carregar()), [id, carregar])

  // gravando: começa nas anotações; depois, na transcrição
  useEffect(() => {
    if (!r) return
    setAba(r.status === 'gravando' ? 'notas' : 'transcricao')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, r?.status === 'gravando'])

  const comAudio = !!r && r.temAudio && r.status !== 'gravando'
  const player = usePlayer(id, comAudio, r?.duracaoSeg ?? 0)
  useEffect(() => {
    window.api.reunioes.nomesConhecidos().then(setNomesConhecidos)
  }, [id, r?.locutores.map((l) => l.nome).join('|')])

  if (!r) return <div className="flex-1" />

  const salvarTitulo = async () => {
    if (titulo.trim() && titulo !== r.titulo) await window.api.reunioes.renomear(id, titulo)
    else setTitulo(r.titulo)
  }

  const copiar = async () => {
    await navigator.clipboard.writeText(transcricaoComoTexto(r))
    setAviso('Transcrição copiada')
    setTimeout(() => setAviso(null), 2000)
  }

  const participantes = r.participantes.filter((p) => !p.eu)
  const falaram = new Set(r.falas.map((f) => f.locutor))
  const semNome = r.locutores.filter((l) => l.numero > 0 && l.automatico && falaram.has(l.numero)).length
  const pessoas = r.locutores.filter((l) => l.numero > 0 && r.falas.some((f) => f.locutor === l.numero)).length
  const emAndamento = r.status === 'na_fila' || r.status === 'transcrevendo'

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="arrastavel flex items-start gap-3 border-b border-border px-8 pb-4 pt-6">
        <div className="min-w-0 flex-1">
          <input
            id="titulo-reuniao"
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            onBlur={salvarTitulo}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            className="w-full truncate bg-transparent text-2xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground"
            placeholder="Título da reunião"
          />
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span>{new Date(r.inicio).toLocaleString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</span>
            {r.status !== 'gravando' && <span>· {tempo(r.duracaoSeg)}</span>}
            {pessoas > 0 && (
              <span className="flex items-center gap-1">
                · <Users className="size-3" /> você + {pessoas} {pessoas === 1 ? 'pessoa' : 'pessoas'}
              </span>
            )}
            {r.idiomas.length > 0 && <span>· {r.idiomas.map((i) => IDIOMA[i] ?? i).join(', ')}</span>}
            {r.semSomDoSistema && (
              <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400">
                · <VolumeX className="size-3" /> sem som da chamada
              </span>
            )}
            {aviso && <span className="text-emerald-600 dark:text-emerald-400">· {aviso}</span>}
          </div>
          {participantes.length > 0 && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {participantes.map((p) => (
                <span
                  key={p.email ?? p.nome}
                  title={[p.email, p.organizador ? 'organizador(a)' : null, p.resposta === 'recusado' ? 'recusou' : p.resposta === 'talvez' ? 'talvez' : null].filter(Boolean).join(' · ')}
                  className={cn('rounded-full bg-muted px-2 py-0.5 text-xs', p.resposta === 'recusado' && 'text-muted-foreground line-through')}
                >
                  {p.nome}
                </span>
              ))}
              {r.linkReuniao && (
                <a href={r.linkReuniao} className="flex items-center gap-1 px-1 text-xs text-primary hover:underline" title={r.linkReuniao}>
                  <ExternalLink className="size-3" /> link da chamada
                </a>
              )}
            </div>
          )}
        </div>
        {!gravandoEsta && (
          <Menu
            gatilho={(abrir) => (
              <Button variante="fantasma" tamanho="icone" onClick={abrir} title="Mais opções">
                <Ellipsis />
              </Button>
            )}
            itens={[
              { rotulo: 'Copiar transcrição', icone: Copy, aoClicar: copiar, desativado: r.falas.length === 0 },
              { rotulo: r.eventoChave ? 'Trocar evento da agenda…' : 'Ligar a evento da agenda…', icone: CalendarDays, aoClicar: () => setLigando(true) },
              { rotulo: 'Transcrever de novo', icone: RotateCcw, aoClicar: () => window.api.reunioes.transcreverDeNovo(id), desativado: !r.temAudio || emAndamento },
              { rotulo: 'Abrir pasta do áudio', icone: FolderOpen, aoClicar: () => window.api.reunioes.abrirPasta(id), desativado: !r.temAudio },
              'separador',
              { rotulo: `Excluir só o áudio${r.bytesAudio ? ` (${formatarBytes(r.bytesAudio)})` : ''}`, icone: VolumeX, aoClicar: () => setConfirmar('audio'), desativado: !r.temAudio || emAndamento },
              { rotulo: 'Excluir reunião', icone: Trash2, perigo: true, aoClicar: () => setConfirmar('reuniao'), desativado: r.status === 'transcrevendo' }
            ]}
          />
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-3xl flex-col gap-4 px-8 py-5">
          {gravandoEsta && <PainelGravacao />}

          {emAndamento && (
            <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4">
              <div className="flex items-center gap-2 text-sm">
                <Loader className="size-4 animate-spin text-primary" />
                {r.status === 'na_fila' ? 'Na fila para transcrever…' : `${r.etapa ?? 'Transcrevendo'}…`}
                <span className="ml-auto text-xs tabular-nums text-muted-foreground">{r.status === 'transcrevendo' && `${r.progresso}%`}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${r.progresso}%` }} />
              </div>
              <p className="text-xs text-muted-foreground">Roda no seu computador, sem internet. Pode continuar usando o app.</p>
            </div>
          )}

          {r.status === 'erro' && (
            <div className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
              <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
              <div className="min-w-0 flex-1">
                <p className="font-medium">A transcrição falhou</p>
                <p className="mt-0.5 break-words text-xs text-muted-foreground">{r.erro}</p>
              </div>
              {r.temAudio && (
                <Button tamanho="pequeno" variante="contorno" onClick={() => window.api.reunioes.transcreverDeNovo(id)}>
                  <RotateCcw /> Tentar de novo
                </Button>
              )}
            </div>
          )}

          {comAudio && <BarraPlayer p={player} />}

          <div className="flex gap-1 border-b border-border">
            {(
              [
                ['transcricao', `Transcrição${r.falas.length ? ` (${r.falas.length})` : ''}`],
                ['resumo', 'Resumo'],
                ['pessoas', `Quem é quem${semNome ? ` (${semNome})` : ''}`],
                ['notas', 'Anotações']
              ] as const
            ).map(([k, rotulo]) => (
              <button
                key={k}
                onClick={() => setAba(k)}
                className={cn(
                  '-mb-px border-b-2 px-3 py-2 text-sm transition-colors',
                  aba === k ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
                )}
              >
                {rotulo}
              </button>
            ))}
          </div>

          {aba === 'transcricao' ? (
            r.status === 'transcrita' || r.falas.length > 0 ? (
              <Transcricao
                reuniao={r}
                tempoAtual={player.tempo}
                tocando={player.tocando}
                aoTocar={(seg) => player.ir(seg, true)}
                aoRenomearLocutor={(n, nome) => window.api.reunioes.renomearLocutor(id, n, nome)}
                nomesConhecidos={nomesConhecidos}
                aoAbrirQuemEQuem={() => setAba('pessoas')}
              />
            ) : (
              <p className="py-10 text-center text-sm text-muted-foreground">
                {r.status === 'gravando' ? 'A transcrição começa sozinha quando você parar de gravar.' : 'A transcrição aparece aqui quando terminar.'}
              </p>
            )
          ) : aba === 'resumo' ? (
            <ResumoReuniao key={id} reuniao={r} pessoasSemNome={semNome} aoAbrirQuemEQuem={() => setAba('pessoas')} />
          ) : aba === 'pessoas' ? (
            r.falas.length > 0 ? (
              <QuemEQuem reuniao={r} nomesConhecidos={nomesConhecidos} />
            ) : (
              <p className="py-10 text-center text-sm text-muted-foreground">Depois da transcrição, aqui você dá nome a cada voz.</p>
            )
          ) : (
            <NotaReuniao reuniaoId={id} notaId={r.notaId} gravando={gravandoEsta} />
          )}
        </div>
      </div>

      <LigarEvento aberto={ligando} reuniaoId={id} inicio={r.inicio} chaveAtual={r.eventoChave} aoFechar={() => setLigando(false)} />
      <Confirmar
        aberto={confirmar === 'reuniao'}
        titulo="Excluir reunião?"
        texto="O áudio e a transcrição serão apagados de vez. As anotações continuam em Notas → Reuniões."
        aoCancelar={() => setConfirmar(null)}
        aoConfirmar={async () => {
          setConfirmar(null)
          try {
            await window.api.reunioes.excluir(id)
            aoExcluir()
          } catch (e) {
            setAviso(mensagemErro(e))
          }
        }}
      />
      <Confirmar
        aberto={confirmar === 'audio'}
        titulo="Excluir só o áudio?"
        texto="Libera espaço no disco. A transcrição e as anotações continuam, mas não dá mais para ouvir nem transcrever de novo."
        rotulo="Excluir áudio"
        aoCancelar={() => setConfirmar(null)}
        aoConfirmar={async () => {
          setConfirmar(null)
          try {
            await window.api.reunioes.excluirAudio(id)
          } catch (e) {
            setAviso(mensagemErro(e))
          }
        }}
      />
    </div>
  )
}
