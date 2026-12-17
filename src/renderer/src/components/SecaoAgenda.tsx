import { useCallback, useEffect, useState } from 'react'
import { CalendarCheck, CircleAlert, Loader, RefreshCw, Trash2 } from 'lucide-react'
import type { Configuracoes } from '@shared/api'
import type { Agenda } from '@shared/agenda'
import { Button } from '@/components/ui/button'
import { Card, CardCabecalho, CardConteudo, CardDescricao, CardTitulo } from '@/components/ui/card'
import { Confirmar } from '@/components/ui/dialogo'
import { Input } from '@/components/ui/input'
import { COR_PONTO } from '@/lib/cores'
import { tempoRelativo } from '@/lib/datas'
import { mensagemErro } from '@/lib/erros'
import { cn } from '@/lib/utils'

function Interruptor({ ligado, aoMudar, rotulo, descricao }: { ligado: boolean; aoMudar: (v: boolean) => void; rotulo: string; descricao?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <button
        type="button"
        role="switch"
        aria-checked={ligado}
        onClick={() => aoMudar(!ligado)}
        className={cn('relative mt-0.5 block h-5 w-9 shrink-0 rounded-full p-0 transition-colors', ligado ? 'bg-primary' : 'bg-muted-foreground/30')}
      >
        <span className={cn('absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow transition-transform', ligado ? 'translate-x-4' : 'translate-x-0')} />
      </button>
      <span className="text-sm">
        {rotulo}
        {descricao && <span className="block text-xs text-muted-foreground">{descricao}</span>}
      </span>
    </label>
  )
}

export function SecaoAgenda({ cfg, aoSalvar }: { cfg: Configuracoes; aoSalvar: (p: Partial<Configuracoes>) => void }) {
  const [agendas, setAgendas] = useState<Agenda[]>([])
  const [nome, setNome] = useState('')
  const [url, setUrl] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [remover, setRemover] = useState<Agenda | null>(null)
  const [sincronizando, setSincronizando] = useState(false)

  const carregar = useCallback(() => window.api.agenda.listarAgendas().then(setAgendas), [])
  useEffect(() => {
    void carregar()
  }, [carregar])
  useEffect(() => window.api.agenda.aoMudar(() => void carregar()), [carregar])

  const adicionar = async () => {
    setErro(null)
    setOcupado(true)
    try {
      await window.api.agenda.adicionarAgenda(nome, url)
      setNome('')
      setUrl('')
      await carregar()
    } catch (e) {
      setErro(mensagemErro(e))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Card>
      <CardCabecalho>
        <CardTitulo>Agenda</CardTitulo>
        <CardDescricao>
          Lê a sua agenda do Google (só leitura) para dar título e participantes às gravações e avisar antes das reuniões.
        </CardDescricao>
      </CardCabecalho>
      <CardConteudo className="flex flex-col gap-5">
        {agendas.length > 0 && (
          <div className="flex flex-col gap-2">
            {agendas.map((a) => (
              <div key={a.id} className="flex items-start gap-3 rounded-lg border border-border px-3 py-2.5">
                <span className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', COR_PONTO[a.cor] ?? 'bg-blue-500')} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium">{a.nome}</span>
                    {!a.ativa && <span className="rounded bg-muted px-1.5 text-[10px] uppercase text-muted-foreground">pausada</span>}
                  </div>
                  <div className="truncate font-mono text-[11px] text-muted-foreground">{a.urlMascarada}</div>
                  {a.erro ? (
                    <div className="mt-1 flex items-start gap-1 text-xs text-destructive">
                      <CircleAlert className="mt-0.5 size-3.5 shrink-0" /> {a.erro}
                    </div>
                  ) : (
                    <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                      <CalendarCheck className="size-3.5" />
                      {a.ultimaSincronizacao ? `${a.eventos} eventos · atualizada ${tempoRelativo(a.ultimaSincronizacao)}` : 'Ainda não sincronizada'}
                    </div>
                  )}
                </div>
                <Button variante="fantasma" tamanho="pequeno" onClick={() => window.api.agenda.editarAgenda(a.id, { ativa: !a.ativa })}>
                  {a.ativa ? 'Pausar' : 'Ativar'}
                </Button>
                <Button variante="fantasma" tamanho="icone" title="Remover" onClick={() => setRemover(a)}>
                  <Trash2 />
                </Button>
              </div>
            ))}
            <div>
              <Button
                variante="contorno"
                tamanho="pequeno"
                disabled={sincronizando}
                onClick={async () => {
                  setSincronizando(true)
                  await window.api.agenda.sincronizar()
                  setSincronizando(false)
                }}
              >
                {sincronizando ? <Loader className="animate-spin" /> : <RefreshCw />} Atualizar agora
              </Button>
              <span className="ml-2 text-xs text-muted-foreground">Atualiza sozinha a cada 5 minutos.</span>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-3 rounded-lg bg-muted/60 p-4">
          <p className="text-sm font-medium">{agendas.length ? 'Adicionar outra agenda' : 'Conectar a agenda do Google'}</p>
          <ol className="list-decimal space-y-1 pl-5 text-xs text-muted-foreground">
            <li>
              No computador, abra <strong>calendar.google.com</strong> com a conta da empresa.
            </li>
            <li>
              Em <strong>Minhas agendas</strong> (à esquerda), passe o mouse na sua agenda → <strong>⋮</strong> →{' '}
              <strong>Configurações e compartilhamento</strong>.
            </li>
            <li>
              Desça até <strong>Integrar agenda</strong> e copie o <strong>Endereço secreto no formato iCal</strong>.
            </li>
            <li>Cole aqui embaixo.</li>
          </ol>
          <Input placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" value={url} onChange={(e) => setUrl(e.target.value)} />
          <div className="flex gap-2">
            <Input placeholder="Nome (opcional, ex.: Trabalho)" value={nome} onChange={(e) => setNome(e.target.value)} className="flex-1" />
            <Button disabled={!url.trim() || ocupado} onClick={adicionar}>
              {ocupado ? <Loader className="animate-spin" /> : null} Conectar
            </Button>
          </div>
          {erro && <p className="text-xs text-destructive">{erro}</p>}
          <p className="text-[11px] text-muted-foreground">
            Esse endereço funciona como uma senha de leitura da agenda: não compartilhe. Ele fica guardado só neste computador. Se vazar, use
            “Redefinir” no próprio Google e cole o novo aqui.
          </p>
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex items-start gap-3">
            <Interruptor
              ligado={cfg.avisarReunioes}
              aoMudar={(v) => aoSalvar({ avisarReunioes: v })}
              rotulo="Avisar antes das reuniões"
              descricao="Clique no aviso para entrar no Meet e já começar a gravar."
            />
            {cfg.avisarReunioes && (
              <select
                value={cfg.minutosAviso}
                onChange={(e) => aoSalvar({ minutosAviso: Number(e.target.value) })}
                className="ml-auto h-8 rounded-lg border border-border bg-background px-2 text-sm"
              >
                {[0, 1, 2, 5, 10].map((m) => (
                  <option key={m} value={m}>
                    {m === 0 ? 'Na hora' : `${m} min antes`}
                  </option>
                ))}
              </select>
            )}
          </div>
          <Interruptor
            ligado={cfg.perguntarAoTerminar}
            aoMudar={(v) => aoSalvar({ perguntarAoTerminar: v })}
            rotulo="Perguntar se pode parar quando a reunião terminar"
            descricao="Se a gravação continuar 2 minutos depois do fim marcado na agenda."
          />
        </div>
      </CardConteudo>

      <Confirmar
        aberto={!!remover}
        titulo="Remover agenda?"
        texto="O app para de ler essa agenda. As reuniões já gravadas continuam com o título e os participantes."
        rotulo="Remover"
        aoCancelar={() => setRemover(null)}
        aoConfirmar={async () => {
          if (remover) await window.api.agenda.removerAgenda(remover.id)
          setRemover(null)
        }}
      />
    </Card>
  )
}
