import { useCallback, useEffect, useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import type { Configuracoes as Cfg, InfoApp } from '@shared/api'
import { BarraLateral } from '@/components/BarraLateral'
import { useTema } from '@/hooks/useTema'
import { NavegacaoContexto, type Destino } from '@/lib/navegacao'
import { IDS_PAGINAS, type IdPagina } from '@/paginas'
import { Inicio } from '@/pages/Inicio'
import { Kanban } from '@/pages/kanban/Kanban'
import { Notas } from '@/pages/notas/Notas'
import { Configuracoes } from '@/pages/Configuracoes'
import { EntradaRapida } from '@/pages/EntradaRapida'
import { Reunioes } from '@/pages/reunioes/Reunioes'

const paginaInicial = (): IdPagina => {
  const h = window.location.hash.slice(1) as IdPagina
  return IDS_PAGINAS.includes(h) ? h : 'inicio'
}

export function App() {
  if (window.location.hash === '#entrada-rapida') return <JanelaEntradaRapida />
  return <JanelaPrincipal />
}

function JanelaEntradaRapida() {
  const [cfg, setCfg] = useState<Cfg | null>(null)
  useEffect(() => {
    window.api.configuracoes.obter().then(setCfg)
  }, [])
  useTema(cfg?.tema)
  return <EntradaRapida />
}

function JanelaPrincipal() {
  const [info, setInfo] = useState<InfoApp | null>(null)
  const [cfg, setCfg] = useState<Cfg | null>(null)
  const [destino, setDestino] = useState<Destino>({ pagina: paginaInicial() })
  const [recolhida, setRecolhida] = useState(() => localStorage.getItem('menu-recolhido') === '1')

  useEffect(() => {
    window.api.info().then(setInfo)
    window.api.configuracoes.obter().then(setCfg)
  }, [])

  const navegar = useCallback((d: Destino) => setDestino({ ...d, vez: Date.now() }), [])

  // Pedidos vindos da barra do sistema (Nota do dia, Minha semana)
  useEffect(() => window.api.aoNavegar((n) => navegar(n as Destino)), [navegar])

  useTema(cfg?.tema)

  const salvar = async (p: Partial<Cfg>) => setCfg(await window.api.configuracoes.salvar(p))
  const alternarMenu = () => {
    localStorage.setItem('menu-recolhido', recolhida ? '0' : '1')
    setRecolhida(!recolhida)
  }

  if (!info || !cfg) return null
  const pagina = destino.pagina

  return (
    <NavegacaoContexto.Provider value={{ destino, navegar }}>
      <div className="flex h-full">
        <BarraLateral
          atual={pagina}
          aoNavegar={(id) => navegar({ pagina: id })}
          recolhida={recolhida}
          aoRecolher={alternarMenu}
          mac={info.plataforma === 'darwin'}
        />
        <main className="flex min-w-0 flex-1 flex-col">
          {info.avisoGit && (
            <div className="flex items-start gap-2 border-b border-warning-border bg-warning-bg px-6 py-2.5 text-sm text-warning-fg">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" />
              <span>{info.avisoGit}</span>
            </div>
          )}
          <div className="min-h-0 flex-1">
            {pagina === 'inicio' && <Inicio info={info} />}
            {pagina === 'kanban' && <Kanban />}
            {pagina === 'notas' && <Notas />}
            {pagina === 'reunioes' && <Reunioes />}
            {pagina === 'configuracoes' && <Configuracoes info={info} cfg={cfg} aoSalvar={salvar} />}
          </div>
        </main>
      </div>
    </NavegacaoContexto.Provider>
  )
}
