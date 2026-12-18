import { useEffect, useState, type ReactNode } from 'react'
import { Archive, Check, FolderOpen, HardDrive, Monitor, Moon, RotateCcw, Sun } from 'lucide-react'
import { MODELO_DIARIO_PADRAO } from '@shared/doc'
import { Textarea } from '@/components/ui/input'
import type { Configuracoes as Cfg, InfoApp, InfoBackup, Tema, TipoBackup } from '@shared/api'
import { Cabecalho } from '@/components/Cabecalho'
import { Button } from '@/components/ui/button'
import { Card, CardCabecalho, CardConteudo, CardDescricao, CardTitulo } from '@/components/ui/card'
import { EditorPrompt } from '@/components/EditorPrompt'
import { SecaoAgenda } from '@/components/SecaoAgenda'
import { Interruptor } from '@/components/ui/interruptor'
import { cn, formatarBytes } from '@/lib/utils'

const NOME_TIPO: Record<TipoBackup, string> = {
  diario: 'Diário',
  semanal: 'Semanal',
  fechamento: 'Ao fechar',
  manual: 'Manual',
  'pre-restauracao': 'Antes de restaurar'
}

const TEMAS: { id: Tema; nome: string; icone: typeof Sun }[] = [
  { id: 'claro', nome: 'Claro', icone: Sun },
  { id: 'escuro', nome: 'Escuro', icone: Moon },
  { id: 'sistema', nome: 'Igual ao sistema', icone: Monitor }
]

function Secao({ titulo, descricao, children }: { titulo: string; descricao?: string; children: ReactNode }) {
  return (
    <Card>
      <CardCabecalho>
        <CardTitulo>{titulo}</CardTitulo>
        {descricao && <CardDescricao>{descricao}</CardDescricao>}
      </CardCabecalho>
      <CardConteudo>{children}</CardConteudo>
    </Card>
  )
}

function CampoNumero({ rotulo, valor, min, max, aoMudar }: { rotulo: string; valor: number; min: number; max: number; aoMudar: (n: number) => void }) {
  return (
    <label className="flex items-center justify-between gap-4 text-sm">
      <span>{rotulo}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={valor}
        onChange={(e) => aoMudar(Number(e.target.value))}
        className="h-8 w-20 rounded-md border border-border bg-background px-2 text-right"
      />
    </label>
  )
}

export function Configuracoes({ info, cfg, aoSalvar }: { info: InfoApp; cfg: Cfg; aoSalvar: (p: Partial<Cfg>) => void }) {
  const [backups, setBackups] = useState<InfoBackup[]>([])
  const [confirmar, setConfirmar] = useState<string | null>(null)
  const [mensagem, setMensagem] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const recarregar = () => window.api.backups.listar().then(setBackups)
  useEffect(() => {
    recarregar()
  }, [])

  const avisar = (m: string) => {
    setMensagem(m)
    setTimeout(() => setMensagem(null), 4000)
  }

  const fazerBackup = async () => {
    setOcupado(true)
    try {
      await window.api.backups.fazerAgora()
      await recarregar()
      avisar('Backup feito.')
    } finally {
      setOcupado(false)
    }
  }

  const restaurar = async (arquivo: string) => {
    setOcupado(true)
    try {
      await window.api.backups.restaurar(arquivo)
      setConfirmar(null)
      await recarregar()
      avisar('Backup restaurado. Uma cópia do estado anterior foi guardada como "Antes de restaurar".')
    } catch (e) {
      avisar('Não foi possível restaurar: ' + String(e))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <Cabecalho titulo="Configurações" />
      <div className="flex max-w-3xl flex-col gap-5 px-8 py-6">
        <Secao titulo="Aparência">
          <div className="grid grid-cols-3 gap-2">
            {TEMAS.map(({ id, nome, icone: Icone }) => (
              <button
                key={id}
                onClick={() => aoSalvar({ tema: id })}
                className={cn(
                  'flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm transition-colors',
                  cfg.tema === id ? 'border-primary bg-accent font-medium text-accent-foreground' : 'border-border hover:bg-muted'
                )}
              >
                <Icone className="size-4" /> {nome}
              </button>
            ))}
          </div>
        </Secao>

        <Secao titulo="Ao ligar o computador">
          {info.instalado ? (
            <Interruptor
              ligado={cfg.abrirAoLigar}
              aoMudar={(v) => aoSalvar({ abrirAoLigar: v })}
              rotulo="Abrir o Open your mind sozinho"
              descricao="Ele abre só no ícone da barra do sistema, sem janela, pronto para gravar e avisar das reuniões."
            />
          ) : (
            <p className="text-sm text-muted-foreground">Disponível no app instalado (Open your mind.app / .exe). Rodando pelo npm, essa opção fica desligada.</p>
          )}
        </Secao>

        <SecaoAgenda cfg={cfg} aoSalvar={aoSalvar} />

        <Secao titulo="Prompt do resumo" descricao="É o pedido que vai junto com a transcrição quando você resume uma reunião. Mude como quiser.">
          <EditorPrompt />
        </Secao>

        <ModeloDiario />

        <Secao titulo="Seus dados" descricao="Tudo fica neste computador. Para levar para outro, copie a pasta com o app fechado.">
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3 rounded-lg bg-muted px-3 py-2.5">
              <HardDrive className="size-4 shrink-0 text-muted-foreground" />
              <code className="flex-1 truncate text-xs select-text" title={info.pastaBase}>{info.pastaBase}</code>
            </div>
            <div className="flex gap-2">
              <Button variante="contorno" tamanho="pequeno" onClick={() => window.api.abrirPastaDados()}>
                <FolderOpen /> Abrir pasta de dados
              </Button>
              <Button variante="contorno" tamanho="pequeno" onClick={() => window.api.abrirPastaBackups()}>
                <Archive /> Abrir pasta de backups
              </Button>
            </div>
          </div>
        </Secao>

        <Secao titulo="Backups" descricao="Feitos sozinhos todo dia, toda semana e ao fechar o app. Os manuais nunca são apagados.">
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-6">
              <CampoNumero rotulo="Backups diários guardados" valor={cfg.backupDiarios} min={1} max={60} aoMudar={(n) => aoSalvar({ backupDiarios: n })} />
              <CampoNumero rotulo="Backups semanais guardados" valor={cfg.backupSemanais} min={0} max={52} aoMudar={(n) => aoSalvar({ backupSemanais: n })} />
            </div>

            <div className="flex items-center gap-3">
              <Button tamanho="pequeno" onClick={fazerBackup} disabled={ocupado}>
                <Archive /> Fazer backup agora
              </Button>
              {mensagem && (
                <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Check className="size-4 text-primary" /> {mensagem}
                </span>
              )}
            </div>

            <div className="overflow-hidden rounded-lg border border-border">
              {backups.length === 0 && <p className="p-4 text-sm text-muted-foreground">Nenhum backup ainda.</p>}
              {backups.map((b) => (
                <div key={b.arquivo} className="flex items-center gap-3 border-b border-border px-4 py-2.5 text-sm last:border-b-0">
                  <span className="w-40 tabular-nums">
                    {new Date(b.data).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
                  </span>
                  <span className="w-36 text-muted-foreground">{NOME_TIPO[b.tipo]}</span>
                  <span className="flex-1 text-xs text-muted-foreground">{formatarBytes(b.tamanhoBytes)}</span>
                  {confirmar === b.arquivo ? (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">Substituir os dados atuais?</span>
                      <Button tamanho="pequeno" variante="perigo" disabled={ocupado} onClick={() => restaurar(b.arquivo)}>
                        Restaurar
                      </Button>
                      <Button tamanho="pequeno" variante="fantasma" onClick={() => setConfirmar(null)}>
                        Cancelar
                      </Button>
                    </div>
                  ) : (
                    <Button tamanho="pequeno" variante="fantasma" onClick={() => setConfirmar(b.arquivo)}>
                      <RotateCcw /> Restaurar este
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </Secao>

        <Secao titulo="Sobre">
          <p className="text-sm text-muted-foreground">Open your mind — versão {info.versao}</p>
        </Secao>
      </div>
    </div>
  )
}

function ModeloDiario() {
  const [modelo, setModelo] = useState<string | null>(null)
  const [salvo, setSalvo] = useState(false)
  useEffect(() => {
    window.api.notas.obterModeloDiario().then(setModelo)
  }, [])
  if (modelo === null) return null
  const salvar = async (m: string) => {
    await window.api.notas.salvarModeloDiario(m)
    setSalvo(true)
    setTimeout(() => setSalvo(false), 2000)
  }
  return (
    <Secao
      titulo="Modelo da nota do dia"
      descricao='Usado ao criar a nota de cada dia. "## " vira subtítulo, "- [ ] " vira checkbox e "- " vira lista.'
    >
      <Textarea
        value={modelo}
        rows={9}
        onChange={(e) => setModelo(e.target.value)}
        onBlur={() => salvar(modelo)}
        className="font-mono text-xs leading-relaxed"
      />
      <div className="mt-2 flex items-center gap-3">
        <Button
          variante="fantasma"
          tamanho="pequeno"
          onClick={() => {
            setModelo(MODELO_DIARIO_PADRAO)
            salvar(MODELO_DIARIO_PADRAO)
          }}
        >
          <RotateCcw /> Voltar ao padrão
        </Button>
        {salvo && (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <Check className="size-3.5 text-primary" /> Salvo — vale a partir da próxima nota do dia
          </span>
        )}
      </div>
    </Secao>
  )
}
