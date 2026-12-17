import { useCallback, useEffect, useMemo, useState } from 'react'
import { CircleAlert, CircleCheck, Loader, Mic, Search, Square, Users, X } from 'lucide-react'
import type { PermissoesGravacao, ResultadoBuscaReuniao, ReuniaoResumo, StatusTranscricao } from '@shared/reunioes'
import { dataISO } from '@shared/doc'
import { Button } from '@/components/ui/button'
import { diasAte, rotuloDia } from '@/lib/datas'
import { gravacao, tempo, useAgora, useGravacao } from '@/lib/gravacaoAtual'
import { useNavegacao } from '@/lib/navegacao'
import { cn } from '@/lib/utils'
import { DetalheReuniao } from './DetalheReuniao'
import { ProximasReunioes } from '@/components/ProximasReunioes'

function rotuloGrupo(iso: string): string {
  const dia = dataISO(new Date(iso))
  return diasAte(dia) === -1 ? 'Ontem' : rotuloDia(dia)
}

const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

function Selo({ r, gravandoDesde }: { r: ReuniaoResumo; gravandoDesde: number | null }) {
  const agora = useAgora(1000, gravandoDesde !== null)
  if (r.status === 'gravando')
    return (
      <span className="flex items-center gap-1 text-[11px] font-medium text-destructive">
        <span className="size-1.5 animate-pulse rounded-full bg-destructive" />
        {gravandoDesde !== null ? tempo((agora - gravandoDesde) / 1000) : 'gravando'}
      </span>
    )
  if (r.status === 'na_fila') return <span className="text-[11px] text-muted-foreground">na fila</span>
  if (r.status === 'transcrevendo')
    return (
      <span className="flex items-center gap-1 text-[11px] text-primary">
        <Loader className="size-3 animate-spin" /> {r.progresso}%
      </span>
    )
  if (r.status === 'erro') return <span className="text-[11px] text-destructive">erro</span>
  return null
}

function Permissoes({ perm, aoMudar }: { perm: PermissoesGravacao; aoMudar: () => void }) {
  const mac = navigator.userAgent.includes('Mac')
  const linhas = [
    {
      nome: 'Microfone',
      ok: perm.microfone === 'granted',
      acao: async () => {
        if (!(await window.api.reunioes.pedirMicrofone())) await window.api.reunioes.abrirAjustes('microfone')
        aoMudar()
      }
    },
    ...(mac ? [{ nome: 'Áudio do sistema', ok: perm.tela === 'granted', acao: () => window.api.reunioes.pedirTela() }] : [])
  ]
  if (linhas.every((l) => l.ok)) return null
  return (
    <div className="mx-3 mb-2 flex flex-col gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/5 p-2.5 text-xs">
      {linhas.map((l) => (
        <div key={l.nome} className="flex items-center gap-2">
          {l.ok ? <CircleCheck className="size-3.5 text-emerald-500" /> : <CircleAlert className="size-3.5 text-amber-500" />}
          <span className="flex-1">{l.nome}</span>
          {!l.ok && (
            <button className="font-medium text-primary hover:underline" onClick={l.acao}>
              Permitir
            </button>
          )}
        </div>
      ))}
      {mac && perm.tela !== 'granted' && (
        <p className="text-muted-foreground">Ative <strong>Electron</strong> no Ajustes e abra o app de novo.</p>
      )}
    </div>
  )
}

export function Reunioes() {
  const { destino } = useNavegacao()
  const g = useGravacao()
  const [lista, setLista] = useState<ReuniaoResumo[]>([])
  const [atual, setAtual] = useState<number | null>(destino.reuniaoId ?? null)
  const [busca, setBusca] = useState('')
  const [resultados, setResultados] = useState<ResultadoBuscaReuniao[] | null>(null)
  const [perm, setPerm] = useState<PermissoesGravacao | null>(null)
  const [status, setStatus] = useState<StatusTranscricao | null>(null)

  const carregar = useCallback(async () => setLista(await window.api.reunioes.listar()), [])

  useEffect(() => {
    void carregar()
    window.api.reunioes.status().then(setStatus)
    window.api.reunioes.permissoes().then(setPerm)
    const t = setInterval(() => window.api.reunioes.permissoes().then(setPerm), 4000)
    return () => clearInterval(t)
  }, [carregar])

  useEffect(() => window.api.reunioes.aoMudar(() => void carregar()), [carregar])

  // vindo de outro lugar (barra lateral, barra do sistema)
  useEffect(() => {
    if (destino.reuniaoId) setAtual(destino.reuniaoId)
  }, [destino.reuniaoId, destino.vez])

  // abre a gravação em andamento ou, sem nada escolhido, a mais recente
  useEffect(() => {
    if (g.fase === 'gravando') setAtual(g.reuniaoId)
  }, [g.fase === 'gravando' ? g.reuniaoId : null])
  useEffect(() => {
    if (atual === null && lista.length) setAtual(lista[0].id)
    if (atual !== null && lista.length && !lista.some((r) => r.id === atual)) setAtual(lista[0]?.id ?? null)
  }, [lista, atual])

  useEffect(() => {
    const termo = busca.trim()
    if (!termo) return setResultados(null)
    const t = setTimeout(() => window.api.reunioes.buscar(termo).then(setResultados), 200)
    return () => clearTimeout(t)
  }, [busca])

  const grupos = useMemo(() => {
    const m = new Map<string, ReuniaoResumo[]>()
    for (const r of lista) {
      const k = rotuloGrupo(r.inicio)
      m.set(k, [...(m.get(k) ?? []), r])
    }
    return [...m.entries()]
  }, [lista])

  const gravando = g.fase === 'gravando' || g.fase === 'parando'
  const gravandoDesde = g.fase === 'gravando' ? g.inicio : null

  return (
    <div className="flex h-full">
      <section className="flex w-80 shrink-0 flex-col border-r border-border">
        <div className="arrastavel flex h-[88px] items-end justify-between gap-2 px-4 pb-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Reuniões</h1>
            <p className="text-xs text-muted-foreground">
              {lista.length} {lista.length === 1 ? 'gravação' : 'gravações'}
            </p>
          </div>
        </div>

        <div className="px-3 pb-3">
          {gravando ? (
            <Button variante="perigo" className="w-full" disabled={g.fase === 'parando'} onClick={() => gravacao.parar()}>
              {g.fase === 'parando' ? <Loader className="animate-spin" /> : <Square />} Parar gravação
            </Button>
          ) : (
            <Button className="w-full" disabled={g.fase === 'iniciando' || status?.pronto === false} onClick={() => gravacao.iniciar()}>
              {g.fase === 'iniciando' ? <Loader className="animate-spin" /> : <Mic />} Gravar reunião
            </Button>
          )}
          {g.fase === 'parado' && g.erro && (
            <p className="mt-2 flex items-start gap-1.5 text-xs text-destructive">
              <span className="flex-1">{g.erro}</span>
              <button onClick={() => gravacao.limparErro()}>
                <X className="size-3.5" />
              </button>
            </p>
          )}
          {status && !status.pronto && (
            <p className="mt-2 text-xs text-muted-foreground">
              Transcritor não encontrado neste computador. Veja o README (seção “Teste de gravação”) para instalar.
            </p>
          )}
          {status?.pronto && !status.separador && (
            <p className="mt-2 text-xs text-muted-foreground">Separação de pessoas indisponível: a chamada aparecerá como uma pessoa só.</p>
          )}
        </div>

        {perm && <Permissoes perm={perm} aoMudar={() => window.api.reunioes.permissoes().then(setPerm)} />}

        <div className="mx-3 mb-3 rounded-lg border border-border p-1.5">
          <div className="px-2 pb-1 pt-0.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Na agenda</div>
          <ProximasReunioes compacto limite={4} />
        </div>

        <div className="px-3 pb-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && setBusca('')}
              placeholder="Buscar no que foi dito…"
              className="h-8 w-full rounded-lg border border-border bg-background pl-8 pr-2 text-sm outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/40"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-2 pb-3">
          {resultados ? (
            resultados.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">Nada encontrado.</p>
            ) : (
              resultados.map((r) => (
                <button
                  key={r.id}
                  onClick={() => setAtual(r.id)}
                  className={cn('mb-0.5 flex w-full flex-col gap-1 rounded-lg px-3 py-2.5 text-left', atual === r.id ? 'bg-accent' : 'hover:bg-muted')}
                >
                  <span className="truncate text-sm font-medium">{r.titulo}</span>
                  <span className="text-[11px] text-muted-foreground">
                    {rotuloGrupo(r.inicio)}, {hora(r.inicio)}
                  </span>
                  <span className="line-clamp-2 text-xs text-muted-foreground" dangerouslySetInnerHTML={{ __html: r.trecho }} />
                </button>
              ))
            )
          ) : lista.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
              <Mic className="size-8 text-muted-foreground/50" />
              <p className="text-sm text-muted-foreground">Nenhuma reunião ainda. Entre na chamada e clique em Gravar reunião.</p>
            </div>
          ) : (
            grupos.map(([grupo, itens]) => (
              <div key={grupo} className="mb-2">
                <div className="px-3 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{grupo}</div>
                {itens.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => setAtual(r.id)}
                    className={cn('mb-0.5 flex w-full flex-col gap-1 rounded-lg px-3 py-2.5 text-left', atual === r.id ? 'bg-accent' : 'hover:bg-muted')}
                  >
                    <div className="flex items-center gap-2">
                      <span className="flex-1 truncate text-sm font-medium">{r.titulo}</span>
                      <Selo r={r} gravandoDesde={r.status === 'gravando' && g.fase === 'gravando' && g.reuniaoId === r.id ? gravandoDesde : null} />
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                      <span>{hora(r.inicio)}</span>
                      {r.status !== 'gravando' && <span>· {tempo(r.duracaoSeg)}</span>}
                      {r.pessoas > 0 && (
                        <span className="flex items-center gap-0.5">
                          · <Users className="size-3" /> {r.pessoas + 1}
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            ))
          )}
        </div>
      </section>

      {atual !== null ? (
        <DetalheReuniao key={atual} id={atual} aoExcluir={() => setAtual(null)} />
      ) : (
        <div className="arrastavel flex flex-1 items-center justify-center text-sm text-muted-foreground">
          Suas reuniões gravadas aparecem aqui.
        </div>
      )}
    </div>
  )
}
