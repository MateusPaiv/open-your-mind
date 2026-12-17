import { createContext, useContext } from 'react'
import type { IdPagina } from '@/paginas'

export interface Destino {
  pagina: IdPagina
  quadroId?: number
  cartaoId?: number
  notaId?: number
  reuniaoId?: number
  /** muda a cada navegação, para a página reagir mesmo indo ao mesmo lugar */
  vez?: number
}

export const NavegacaoContexto = createContext<{ destino: Destino; navegar: (d: Destino) => void }>({
  destino: { pagina: 'inicio' },
  navegar: () => {}
})

export const useNavegacao = () => useContext(NavegacaoContexto)
