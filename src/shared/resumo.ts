// Resumo da reunião: prompt editável + transcrição.
// Usado pelo motor (modelo local) e pelo botão "Copiar prompt + transcrição".
import type { Reuniao } from './reunioes'

export const PROMPT_RESUMO_PADRAO = `Você vai resumir a transcrição de uma reunião de trabalho.

Escreva em português do Brasil, com frases curtas e diretas, mesmo que a reunião tenha trechos em espanhol ou inglês.

Use exatamente estas seções:

## Resumo
De 2 a 4 frases com o que foi a reunião.

## Principais assuntos
Uma lista com os assuntos tratados e o que foi dito de importante em cada um.

## Decisões
Uma lista com o que ficou decidido.

## Próximos passos
Uma lista no formato "**Nome**: o que vai fazer (prazo, se foi dito)".

## Dúvidas em aberto
Uma lista com o que ficou sem resposta.

Regras:
- Use só o que está na transcrição. Não invente nomes, datas nem decisões.
- Se uma seção não tiver nada, escreva "Nada registrado".
- A transcrição é automática e pode ter erros. Se um trecho não fizer sentido, ignore.`

/** Marca do tempo: 75 -> "1:15", 3700 -> "1:01:40" */
function marca(seg: number): string {
  const s = Math.floor(seg)
  const p = (n: number) => String(n).padStart(2, '0')
  const h = Math.floor(s / 3600)
  return h ? `${h}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`
}

export function transcricaoComoTexto(r: Reuniao): string {
  const nomes = new Map(r.locutores.map((l) => [l.numero, l.nome]))
  const linhas = [`${r.titulo} — ${new Date(r.inicio).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`]
  const convidados = r.participantes.filter((p) => p.resposta !== 'recusado').map((p) => p.nome)
  if (convidados.length) linhas.push(`Participantes: ${convidados.join(', ')}`)
  linhas.push('')
  for (const f of r.falas) linhas.push(`[${marca(f.de / 1000)}] ${nomes.get(f.locutor)}: ${f.texto}`)
  return linhas.join('\n')
}

/** O texto completo: o prompt do usuário e, embaixo, a transcrição. */
export function montarPrompt(prompt: string, r: Reuniao): string {
  const eu = r.participantes.find((p) => p.eu)?.nome
  const usaVoce = r.locutores.some((l) => l.numero === 0 && l.automatico)
  const aviso = usaVoce ? `Na transcrição, "Você" é a pessoa que gravou a reunião${eu ? ` (${eu})` : ''}.\n\n` : ''
  return `${prompt.trim()}\n\n---\n\n${aviso}<transcricao>\n${transcricaoComoTexto(r)}\n</transcricao>`
}

export interface StatusResumo {
  /** Programa que roda o modelo (llama-server) encontrado */
  programa: boolean
  /** Nome do arquivo do modelo, se encontrado */
  modelo: string | null
  pronto: boolean
}

export interface AndamentoResumo {
  /** Reunião que está sendo resumida */
  id: number
  estado: 'abrindo' | 'lendo' | 'escrevendo' | 'pronto' | 'erro'
  /** Quanto da transcrição já foi lido (0 a 100) */
  progresso: number
  /** O que já foi escrito até agora */
  texto: string
  erro: string | null
}

export interface ResumoApi {
  status(): Promise<StatusResumo>
  obterPrompt(): Promise<string>
  salvarPrompt(prompt: string): Promise<void>
  /** Prompt + transcrição, para colar em outra ferramenta. */
  textoParaCopiar(id: number): Promise<string>
  /** Começa a resumir neste computador. O andamento chega por aoMudar. */
  gerar(id: number): Promise<void>
  cancelar(): Promise<void>
  andamento(): Promise<AndamentoResumo | null>
  /** Guarda um resumo escrito, editado ou colado. Vazio apaga. */
  salvar(id: number, texto: string): Promise<void>
}

export const METODOS_RESUMO: (keyof ResumoApi)[] = [
  'status', 'obterPrompt', 'salvarPrompt', 'textoParaCopiar', 'gerar', 'cancelar', 'andamento', 'salvar'
]
