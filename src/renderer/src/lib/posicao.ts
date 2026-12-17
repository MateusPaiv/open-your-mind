/** Posição entre dois vizinhos (ordem por números com casas decimais). */
export function entre(antes?: number, depois?: number): number {
  if (antes === undefined && depois === undefined) return 1
  if (antes === undefined) return depois! - 1
  if (depois === undefined) return antes + 1
  return (antes + depois) / 2
}
