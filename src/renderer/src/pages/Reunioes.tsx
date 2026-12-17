import { useCallback, useEffect, useRef, useState } from 'react'
import { CircleCheck, CircleAlert, FlaskConical, FolderOpen, Headphones, Loader, Mic, Square, Trash2, Volume2, Wand } from 'lucide-react'
import type { GravacaoTeste, PermissoesGravacao, StatusTranscritor } from '@shared/gravacao'
import { Cabecalho } from '@/components/Cabecalho'
import { Button } from '@/components/ui/button'
import { Card, CardCabecalho, CardConteudo, CardDescricao, CardTitulo } from '@/components/ui/card'
import { mensagemErro } from '@/lib/erros'
import { Gravador, type Niveis } from '@/lib/gravador'
import { formatarBytes } from '@/lib/utils'
import { cn } from '@/lib/utils'

const IDIOMA: Record<string, string> = { pt: 'português', es: 'espanhol', en: 'inglês' }
const tempo = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`

function Medidor({ rotulo, icone: Icone, nivel, ativo }: { rotulo: string; icone: typeof Mic; nivel: number; ativo: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <Icone className="size-4 text-muted-foreground" />
      <span className="w-20 text-sm">{rotulo}</span>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
        <div className={cn('h-full rounded-full transition-[width] duration-75', ativo ? 'bg-emerald-500' : 'bg-muted-foreground/30')} style={{ width: `${Math.round(nivel * 100)}%` }} />
      </div>
    </div>
  )
}

function Permissao({ nome, status, acao }: { nome: string; status: string; acao: () => void }) {
  const ok = status === 'granted'
  return (
    <div className="flex items-center gap-3 text-sm">
      {ok ? <CircleCheck className="size-4 text-emerald-500" /> : <CircleAlert className="size-4 text-amber-500" />}
      <span className="flex-1">{nome}</span>
      {ok ? (
        <span className="text-xs text-muted-foreground">Permitido</span>
      ) : (
        <Button tamanho="pequeno" variante="contorno" onClick={acao}>
          Permitir
        </Button>
      )}
    </div>
  )
}

export function Reunioes() {
  const [perm, setPerm] = useState<PermissoesGravacao | null>(null)
  const [transcritor, setTranscritor] = useState<StatusTranscritor | null>(null)
  const [lista, setLista] = useState<GravacaoTeste[]>([])
  const [gravando, setGravando] = useState(false)
  const [segundos, setSegundos] = useState(0)
  const [niveis, setNiveis] = useState<Niveis>({ eu: 0, chamada: 0 })
  const [semSistema, setSemSistema] = useState(false)
  const [transcrevendo, setTranscrevendo] = useState<{ id: string; pct: number } | null>(null)
  const [aberta, setAberta] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const gravador = useRef<Gravador | null>(null)

  const carregar = useCallback(async () => {
    setPerm(await window.api.gravacao.permissoes())
    setTranscritor(await window.api.gravacao.statusTranscritor())
    setLista(await window.api.gravacao.listar())
  }, [])

  useEffect(() => {
    carregar()
    const t = setInterval(() => window.api.gravacao.permissoes().then(setPerm), 3000)
    return () => clearInterval(t)
  }, [carregar])

  useEffect(() => window.api.gravacao.aoProgresso((p) => setTranscrevendo((t) => (t && t.id === p.id ? { ...t, pct: p.pct } : t))), [])

  // atualiza medidores e cronômetro
  useEffect(() => {
    if (!gravando) return
    let quadro = 0
    const loop = () => {
      if (gravador.current) {
        setNiveis(gravador.current.niveis())
        setSegundos(gravador.current.segundos())
      }
      quadro = requestAnimationFrame(loop)
    }
    loop()
    return () => cancelAnimationFrame(quadro)
  }, [gravando])

  const iniciar = async () => {
    setErro(null)
    try {
      if (perm?.microfone !== 'granted') await window.api.gravacao.pedirMicrofone()
      const g = new Gravador()
      await g.iniciar()
      gravador.current = g
      setSemSistema(g.semSomDoSistema)
      setGravando(true)
    } catch (e) {
      setErro('Não consegui começar a gravar: ' + mensagemErro(e))
    }
  }

  const parar = async () => {
    const id = await gravador.current?.parar()
    gravador.current = null
    setGravando(false)
    setNiveis({ eu: 0, chamada: 0 })
    await carregar()
    if (id) setAberta(id)
  }

  const transcrever = async (id: string) => {
    setErro(null)
    setAberta(id)
    setTranscrevendo({ id, pct: 0 })
    try {
      await window.api.gravacao.transcrever(id)
      await carregar()
    } catch (e) {
      setErro(mensagemErro(e))
    } finally {
      setTranscrevendo(null)
    }
  }

  const ehMac = navigator.userAgent.includes('Mac')

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <Cabecalho titulo="Reuniões" descricao="Gravação e transcrição chegam na Fase 2. Por enquanto, um teste para validar o caminho." />
      <div className="flex max-w-4xl flex-col gap-5 px-8 py-6">
        <Card className="border-primary/30">
          <CardCabecalho>
            <CardTitulo className="flex items-center gap-2">
              <FlaskConical className="size-4 text-primary" /> Teste de gravação
            </CardTitulo>
            <CardDescricao>
              Entre numa chamada do Google Meet, clique em Gravar e converse por 1 ou 2 minutos. O app grava <strong>você</strong> (microfone) e{' '}
              <strong>a chamada</strong> (som do computador) em arquivos separados. Use <strong>fones de ouvido</strong> para a sua voz não se
              misturar com a dos outros.
            </CardDescricao>
          </CardCabecalho>
          <CardConteudo className="flex flex-col gap-5">
            {perm && (
              <div className="flex flex-col gap-2 rounded-lg bg-muted/60 p-3">
                <Permissao nome="Microfone" status={perm.microfone} acao={async () => {
                  const ok = await window.api.gravacao.pedirMicrofone()
                  if (!ok) window.api.gravacao.abrirAjustes('microfone')
                  carregar()
                }} />
                {ehMac && (
                  <Permissao nome="Áudio do sistema (Gravação de Tela e Áudio do Sistema)" status={perm.tela} acao={() => window.api.gravacao.pedirTela()} />
                )}
                {ehMac && perm.tela !== 'granted' && (
                  <p className="text-xs text-muted-foreground">
                    Clique em Permitir, ative <strong>Electron</strong> na lista que abrir e depois <strong>feche e abra o app de novo</strong>. Sem isso, só a sua voz é gravada.
                  </p>
                )}
              </div>
            )}

            <div className="flex items-center gap-4">
              {gravando ? (
                <Button variante="perigo" onClick={parar}>
                  <Square /> Parar
                </Button>
              ) : (
                <Button onClick={iniciar} disabled={!!transcrevendo}>
                  <Mic /> Gravar
                </Button>
              )}
              <span className={cn('font-mono text-lg tabular-nums', gravando ? 'text-destructive' : 'text-muted-foreground')}>
                {gravando && <span className="mr-2 inline-block size-2.5 animate-pulse rounded-full bg-destructive align-middle" />}
                {tempo(segundos)}
              </span>
              <span className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
                <Headphones className="size-3.5" /> Fones recomendados
              </span>
            </div>

            <div className="flex flex-col gap-2.5">
              <Medidor rotulo="Você" icone={Mic} nivel={niveis.eu} ativo={gravando} />
              <Medidor rotulo="Chamada" icone={Volume2} nivel={niveis.chamada} ativo={gravando && !semSistema} />
              {gravando && semSistema && (
                <p className="text-xs text-amber-600 dark:text-amber-400">O som do sistema não está sendo captado — confira a permissão acima.</p>
              )}
            </div>
            {erro && <p className="text-sm text-destructive">{erro}</p>}
          </CardConteudo>
        </Card>

        <Card>
          <CardCabecalho className="flex-row items-center justify-between">
            <div>
              <CardTitulo>Gravações de teste</CardTitulo>
              <CardDescricao className="mt-1">
                {transcritor?.pronto ? (
                  <>Transcrição local pronta ({transcritor.modelo?.split('/').pop()}) — português, espanhol e inglês.</>
                ) : (
                  <>Transcritor {transcritor?.programa ? 'instalado' : 'não encontrado'} · modelo {transcritor?.modelo ? 'ok' : 'não encontrado (pasta modelos/)'}</>
                )}
              </CardDescricao>
            </div>
            <Button variante="fantasma" tamanho="pequeno" onClick={() => window.api.gravacao.abrirPasta()}>
              <FolderOpen /> Pasta
            </Button>
          </CardCabecalho>
          <CardConteudo className="flex flex-col gap-2">
            {lista.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">Nenhuma gravação ainda.</p>}
            {lista.map((g) => {
              const t = g.transcricao
              const ativa = aberta === g.id
              const processando = transcrevendo?.id === g.id
              return (
                <div key={g.id} className="rounded-lg border border-border">
                  <div className="flex items-center gap-3 px-4 py-2.5 text-sm">
                    <button className="flex flex-1 items-center gap-3 text-left" onClick={() => setAberta(ativa ? null : g.id)}>
                      <span className="tabular-nums">{new Date(g.inicio).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</span>
                      <span className="text-muted-foreground">{tempo(g.duracaoSeg)}</span>
                      <span className="text-xs text-muted-foreground">{formatarBytes(g.bytes)}</span>
                      {t && <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">transcrita</span>}
                    </button>
                    {processando ? (
                      <span className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Loader className="size-3.5 animate-spin" /> Transcrevendo… {transcrevendo.pct > 0 && `${transcrevendo.pct}%`}
                      </span>
                    ) : (
                      <Button tamanho="pequeno" variante={t ? 'fantasma' : 'primario'} disabled={!transcritor?.pronto || !!transcrevendo || g.gravando} onClick={() => transcrever(g.id)}>
                        <Wand /> {t ? 'Transcrever de novo' : 'Transcrever'}
                      </Button>
                    )}
                    <Button variante="fantasma" tamanho="icone" title="Abrir pasta" onClick={() => window.api.gravacao.abrirPasta(g.id)}>
                      <FolderOpen />
                    </Button>
                    <Button variante="fantasma" tamanho="icone" title="Excluir" disabled={!!transcrevendo} onClick={async () => {
                      await window.api.gravacao.excluir(g.id)
                      carregar()
                    }}>
                      <Trash2 />
                    </Button>
                  </div>
                  {ativa && t && (
                    <div className="select-text border-t border-border px-4 py-3">
                      <p className="mb-3 text-xs text-muted-foreground">
                        Idioma detectado — você: {IDIOMA[t.idiomas.eu ?? ''] ?? t.idiomas.eu ?? '—'} · chamada:{' '}
                        {IDIOMA[t.idiomas.chamada ?? ''] ?? t.idiomas.chamada ?? '—'} · processado em {t.segundosProcessando}s
                      </p>
                      {t.segmentos.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma fala reconhecida.</p>}
                      <div className="flex flex-col gap-1.5">
                        {t.segmentos.map((s, i) => (
                          <div key={i} className="flex gap-3 text-sm">
                            <span className="w-12 shrink-0 font-mono text-xs leading-5 text-muted-foreground">{tempo(s.de / 1000)}</span>
                            <span className={cn('w-16 shrink-0 font-medium', s.quem === 'eu' ? 'text-primary' : 'text-emerald-600 dark:text-emerald-400')}>
                              {s.quem === 'eu' ? 'Você' : 'Chamada'}
                            </span>
                            <span className="flex-1">{s.texto}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </CardConteudo>
        </Card>
      </div>
    </div>
  )
}
