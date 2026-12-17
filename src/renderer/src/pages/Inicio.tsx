import { useEffect, useState } from 'react'
import { ArrowRight, CalendarDays, FileText, Lightbulb, NotebookPen, Sparkles, Sun, Video } from 'lucide-react'
import type { CartaoSemana, NotaResumo } from '@shared/tipos'
import type { InfoApp } from '@shared/api'
import { Cabecalho } from '@/components/Cabecalho'
import { Button } from '@/components/ui/button'
import { Card, CardCabecalho, CardConteudo, CardDescricao, CardTitulo } from '@/components/ui/card'
import { ProximasReunioes } from '@/components/ProximasReunioes'
import { COR_PONTO } from '@/lib/cores'
import { diasAte, rotuloDia, tempoRelativo } from '@/lib/datas'
import { useNavegacao } from '@/lib/navegacao'
import { cn } from '@/lib/utils'
import { PRIORIDADE } from './kanban/CartaoItem'

function saudacao(): string {
  const h = new Date().getHours()
  if (h < 12) return 'Bom dia'
  if (h < 18) return 'Boa tarde'
  return 'Boa noite'
}

export function Inicio({ info }: { info: InfoApp }) {
  const { navegar, destino } = useNavegacao()
  const [semana, setSemana] = useState<CartaoSemana[]>([])
  const [recentes, setRecentes] = useState<NotaResumo[]>([])
  const [ideia, setIdeia] = useState('')
  const [salvouIdeia, setSalvouIdeia] = useState(false)

  const carregar = () => {
    window.api.kanban.minhaSemana().then(setSemana)
    window.api.notas.recentes(6).then(setRecentes)
  }
  useEffect(carregar, [destino])
  useEffect(() => window.api.aoMudarDados(carregar), [])

  const hoje = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })

  const abrirNotaDoDia = async () => {
    const n = await window.api.notas.notaDoDia()
    navegar({ pagina: 'notas', notaId: n.id })
  }

  const salvarIdeia = async () => {
    if (!ideia.trim()) return
    await window.api.kanban.criarIdeia(ideia.trim())
    setIdeia('')
    setSalvouIdeia(true)
    setTimeout(() => setSalvouIdeia(false), 2000)
  }

  // Agrupa por dia: vencidos primeiro
  const grupos = new Map<string, CartaoSemana[]>()
  for (const c of semana) {
    const chave = diasAte(c.prazo!) < 0 ? 'vencidos' : c.prazo!
    grupos.set(chave, [...(grupos.get(chave) ?? []), c])
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <Cabecalho titulo={`${saudacao()}!`} descricao={hoje.charAt(0).toUpperCase() + hoje.slice(1)} />
      <div className="flex flex-col gap-5 px-8 py-6">
        {info.primeiroUso && (
          <Card className="border-primary/30 bg-accent">
            <CardCabecalho>
              <CardTitulo className="flex items-center gap-2 text-accent-foreground">
                <Sparkles className="size-4" /> Bem-vindo ao Open your mind
              </CardTitulo>
              <CardDescricao>
                Seus dados ficam só neste computador, na pasta <code className="text-xs">{info.pastaDados}</code>. Um backup é feito todo dia,
                automaticamente.
              </CardDescricao>
            </CardCabecalho>
          </Card>
        )}

        <Card>
          <CardCabecalho className="flex-row items-center justify-between">
            <CardTitulo className="flex items-center gap-2">
              <Video className="size-4 text-primary" /> Próximas reuniões
            </CardTitulo>
            <button className="text-xs text-muted-foreground hover:text-foreground" onClick={() => navegar({ pagina: 'reunioes' })}>
              Ver gravações →
            </button>
          </CardCabecalho>
          <CardConteudo>
            <ProximasReunioes />
          </CardConteudo>
        </Card>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Nota do dia */}
          <Card>
            <CardCabecalho>
              <CardTitulo className="flex items-center gap-2">
                <NotebookPen className="size-4 text-primary" /> Nota do dia
              </CardTitulo>
              <CardDescricao>Prioridades, anotações e ideias de hoje.</CardDescricao>
            </CardCabecalho>
            <CardConteudo>
              <Button onClick={abrirNotaDoDia}>
                <Sun /> Abrir nota de hoje
              </Button>
            </CardConteudo>
          </Card>

          {/* Ideia rápida */}
          <Card>
            <CardCabecalho>
              <CardTitulo className="flex items-center gap-2">
                <Lightbulb className="size-4 text-primary" /> Ideia rápida
              </CardTitulo>
              <CardDescricao>Vai para a coluna Ideias da Caixa de entrada. Também dá pelo ícone na barra do sistema.</CardDescricao>
            </CardCabecalho>
            <CardConteudo className="flex gap-2">
              <input
                value={ideia}
                onChange={(e) => setIdeia(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && salvarIdeia()}
                placeholder={salvouIdeia ? 'Salva! ✓' : 'Anote e aperte Enter…'}
                className="h-9 flex-1 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary/60"
              />
            </CardConteudo>
          </Card>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[3fr_2fr]">
          {/* Minha semana */}
          <Card>
            <CardCabecalho className="flex-row items-center justify-between">
              <CardTitulo className="flex items-center gap-2">
                <CalendarDays className="size-4 text-primary" /> Minha semana
              </CardTitulo>
              <span className="text-xs text-muted-foreground">próximos 7 dias</span>
            </CardCabecalho>
            <CardConteudo>
              {semana.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">Nada com prazo nos próximos dias. 🎉</p>
              ) : (
                <div className="flex flex-col gap-4">
                  {[...grupos.entries()].map(([chave, itens]) => (
                    <div key={chave}>
                      <h4
                        className={cn(
                          'mb-1.5 text-xs font-semibold uppercase tracking-wide',
                          chave === 'vencidos' ? 'text-destructive' : 'text-muted-foreground'
                        )}
                      >
                        {chave === 'vencidos' ? 'Vencidos' : rotuloDia(chave)}
                      </h4>
                      <div className="flex flex-col gap-1">
                        {itens.map((c) => (
                          <button
                            key={c.id}
                            onClick={() => navegar({ pagina: 'kanban', quadroId: c.quadroId, cartaoId: c.id })}
                            className="group flex items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-muted"
                          >
                            <span className={cn('size-2 shrink-0 rounded-full', COR_PONTO[c.quadroCor])} />
                            <span className="flex-1 truncate text-sm">{c.titulo}</span>
                            {c.prioridade && (
                              <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-medium', PRIORIDADE[c.prioridade].classe)}>
                                {PRIORIDADE[c.prioridade].rotulo}
                              </span>
                            )}
                            <span className="max-w-48 shrink-0 truncate text-right text-xs text-muted-foreground">
                              {c.quadroNome} · {c.colunaNome}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardConteudo>
          </Card>

          {/* Notas recentes */}
          <Card>
            <CardCabecalho className="flex-row items-center justify-between">
              <CardTitulo className="flex items-center gap-2">
                <FileText className="size-4 text-primary" /> Notas recentes
              </CardTitulo>
              <button onClick={() => navegar({ pagina: 'notas' })} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                Ver todas <ArrowRight className="size-3" />
              </button>
            </CardCabecalho>
            <CardConteudo>
              {recentes.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma nota ainda.</p>
              ) : (
                <div className="flex flex-col gap-1">
                  {recentes.map((n) => (
                    <button
                      key={n.id}
                      onClick={() => navegar({ pagina: 'notas', notaId: n.id })}
                      className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-muted"
                    >
                      <span className="flex-1 truncate text-sm">{n.titulo || 'Sem título'}</span>
                      <span className="text-xs text-muted-foreground">{tempoRelativo(n.atualizadoEm)}</span>
                    </button>
                  ))}
                </div>
              )}
            </CardConteudo>
          </Card>
        </div>
      </div>
    </div>
  )
}
