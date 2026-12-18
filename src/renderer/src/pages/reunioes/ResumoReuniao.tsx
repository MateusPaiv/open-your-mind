import { useEffect, useState } from 'react'
import { CircleAlert, ClipboardPaste, Copy, Cpu, Loader, Pencil, RotateCcw, SlidersHorizontal, X } from 'lucide-react'
import type { Reuniao } from '@shared/reunioes'
import type { AndamentoResumo, StatusResumo } from '@shared/resumo'
import { EditorPrompt } from '@/components/EditorPrompt'
import { TextoFormatado } from '@/components/TextoFormatado'
import { Button } from '@/components/ui/button'
import { Confirmar, Dialogo } from '@/components/ui/dialogo'
import { Textarea } from '@/components/ui/input'
import { mensagemErro } from '@/lib/erros'

const ETAPA = { abrindo: 'Abrindo o modelo…', lendo: 'Lendo a transcrição…', escrevendo: 'Escrevendo o resumo…' }

interface Props {
  reuniao: Reuniao
  pessoasSemNome: number
  aoAbrirQuemEQuem: () => void
}

/** Aba Resumo: resumir neste computador ou copiar prompt + transcrição para colar em outra ferramenta. */
export function ResumoReuniao({ reuniao: r, pessoasSemNome, aoAbrirQuemEQuem }: Props) {
  const [status, setStatus] = useState<StatusResumo | null>(null)
  const [andamento, setAndamento] = useState<AndamentoResumo | null>(null)
  const [editando, setEditando] = useState<string | null>(null)
  const [promptAberto, setPromptAberto] = useState(false)
  const [confirmar, setConfirmar] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    window.api.resumo.status().then(setStatus)
    window.api.resumo.andamento().then(setAndamento)
    return window.api.resumo.aoMudar(setAndamento)
  }, [])

  if (!r.falas.length)
    return <p className="py-10 text-center text-sm text-muted-foreground">Depois da transcrição, aqui você faz o resumo da reunião.</p>

  const trabalhando = !!andamento && andamento.estado !== 'pronto' && andamento.estado !== 'erro'
  const nesta = andamento?.id === r.id ? andamento : null
  const resumindoEsta = trabalhando && !!nesta
  const erroVisivel = erro ?? (nesta?.estado === 'erro' ? nesta.erro : null)

  const avisar = (t: string) => {
    setAviso(t)
    setTimeout(() => setAviso(null), 4000)
  }
  const tentar = async (f: () => Promise<void>) => {
    setErro(null)
    try {
      await f()
    } catch (e) {
      setErro(mensagemErro(e))
    }
  }
  const gerar = () => tentar(() => window.api.resumo.gerar(r.id))
  const copiarPrompt = () =>
    tentar(async () => {
      await navigator.clipboard.writeText(await window.api.resumo.textoParaCopiar(r.id))
      avisar('Copiado: prompt + transcrição. Agora é só colar.')
    })

  return (
    <div className="flex flex-col gap-4">
      {pessoasSemNome > 0 && !resumindoEsta && (
        <p className="text-xs text-muted-foreground">
          Dica: {pessoasSemNome === 1 ? 'uma pessoa ainda está sem nome' : `${pessoasSemNome} pessoas ainda estão sem nome`}. Com os nomes, o resumo diz quem falou o quê.{' '}
          <button className="text-primary hover:underline" onClick={aoAbrirQuemEQuem}>
            Dar nomes
          </button>
        </p>
      )}

      {editando === null && !resumindoEsta && (
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4">
            <p className="text-sm font-medium">Resumir neste computador</p>
            <p className="flex-1 text-xs text-muted-foreground">
              {status && !status.pronto
                ? status.programa
                  ? 'Falta baixar o modelo (5,7 GB, uma vez só). Na pasta do projeto, rode: npm run modelos:resumo'
                  : 'Falta instalar o llama.cpp. No Mac, rode: brew install llama.cpp'
                : 'Sem internet: nada sai daqui. Costuma levar por volta de um minuto e usa bastante memória (uns 6 GB) enquanto trabalha.'}
            </p>
            <Button tamanho="pequeno" className="self-start" disabled={!status?.pronto || trabalhando} onClick={() => (r.resumo ? setConfirmar(true) : gerar())}>
              {r.resumo ? <RotateCcw /> : <Cpu />} {r.resumo ? 'Resumir de novo' : 'Resumir aqui'}
            </Button>
            {trabalhando && <p className="text-xs text-muted-foreground">Outra reunião está sendo resumida agora.</p>}
          </div>
          <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4">
            <p className="text-sm font-medium">Usar outra ferramenta</p>
            <p className="flex-1 text-xs text-muted-foreground">
              Copia o prompt e a transcrição juntos, para você colar onde quiser. Ao colar num site, a conversa sai do seu computador.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button tamanho="pequeno" variante="contorno" onClick={copiarPrompt}>
                <Copy /> Copiar prompt + transcrição
              </Button>
              {!r.resumo && (
                <Button tamanho="pequeno" variante="fantasma" onClick={() => setEditando('')}>
                  <ClipboardPaste /> Colar resumo
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {editando === null && !resumindoEsta && (
        <div className="flex min-h-5 items-center justify-between text-xs">
          <button className="flex items-center gap-1 text-muted-foreground hover:text-foreground" onClick={() => setPromptAberto(true)}>
            <SlidersHorizontal className="size-3.5" /> Editar o prompt
          </button>
          {aviso && <span className="text-emerald-600 dark:text-emerald-400">{aviso}</span>}
        </div>
      )}

      {erroVisivel && !resumindoEsta && (
        <div className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" /> {erroVisivel}
        </div>
      )}

      {resumindoEsta && nesta && (
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-2 text-sm">
            <Loader className="size-4 animate-spin text-primary" />
            {ETAPA[nesta.estado as keyof typeof ETAPA]}
            {nesta.estado === 'lendo' && <span className="text-xs tabular-nums text-muted-foreground">{nesta.progresso}%</span>}
            <Button tamanho="pequeno" variante="fantasma" className="ml-auto" onClick={() => window.api.resumo.cancelar()}>
              <X /> Cancelar
            </Button>
          </div>
          {nesta.texto ? (
            <TextoFormatado texto={nesta.texto} />
          ) : (
            <p className="text-xs text-muted-foreground">Roda no seu computador, sem internet. Pode continuar usando o app.</p>
          )}
        </div>
      )}

      {editando !== null ? (
        <div className="flex flex-col gap-2">
          <Textarea
            autoFocus
            value={editando}
            rows={20}
            onChange={(e) => setEditando(e.target.value)}
            placeholder="Cole ou escreva o resumo aqui…"
            className="leading-relaxed"
          />
          <div className="flex items-center gap-2">
            <Button
              tamanho="pequeno"
              onClick={() =>
                tentar(async () => {
                  await window.api.resumo.salvar(r.id, editando)
                  setEditando(null)
                })
              }
            >
              Salvar
            </Button>
            <Button tamanho="pequeno" variante="fantasma" onClick={() => setEditando(null)}>
              Cancelar
            </Button>
            <span className="ml-auto text-xs text-muted-foreground">## vira título, - vira lista, **negrito**</span>
          </div>
        </div>
      ) : (
        r.resumo &&
        !resumindoEsta && (
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="mb-3 flex items-center gap-1 text-xs text-muted-foreground">
              <span className="flex-1">{r.resumoEm && `Salvo em ${new Date(r.resumoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`}</span>
              <Button
                tamanho="pequeno"
                variante="fantasma"
                onClick={() =>
                  tentar(async () => {
                    await navigator.clipboard.writeText(r.resumo ?? '')
                    avisar('Resumo copiado')
                  })
                }
              >
                <Copy /> Copiar
              </Button>
              <Button tamanho="pequeno" variante="fantasma" onClick={() => setEditando(r.resumo ?? '')}>
                <Pencil /> Editar
              </Button>
            </div>
            <TextoFormatado texto={r.resumo} />
          </div>
        )
      )}

      <Dialogo aberto={promptAberto} largo titulo="Prompt do resumo" aoFechar={() => setPromptAberto(false)} rodape={<Button onClick={() => setPromptAberto(false)}>Pronto</Button>}>
        <p className="mb-3 text-xs text-muted-foreground">Vale para todas as reuniões, aqui e no texto copiado. A transcrição entra sozinha no final.</p>
        <EditorPrompt />
      </Dialogo>
      <Confirmar
        aberto={confirmar}
        titulo="Resumir de novo?"
        texto="O resumo atual, com as suas edições, será trocado pelo novo quando ele terminar."
        rotulo="Resumir de novo"
        aoCancelar={() => setConfirmar(false)}
        aoConfirmar={() => {
          setConfirmar(false)
          void gerar()
        }}
      />
    </div>
  )
}
