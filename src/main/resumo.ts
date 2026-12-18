// Resumo da reunião com um modelo de linguagem rodando neste computador (llama.cpp).
// O programa só fica aberto enquanto resume: abre, lê a transcrição, escreve e fecha (libera a memória).
// Ele atende apenas este computador (127.0.0.1), numa porta sorteada e com uma senha que muda a cada vez.
import { spawn, type ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createServer } from 'node:net'
import { PROMPT_RESUMO_PADRAO, montarPrompt, type AndamentoResumo, type ResumoApi } from '../shared/resumo'
import { gravarConfig, lerConfig } from './db'
import { estaTranscrevendo, guardarResumo, reunioesApi } from './reunioes'
import { ferramentasResumo } from './transcritor'

/** Espaço reservado para o resumo, em tokens (pedaços de palavra) */
const MAX_RESPOSTA = 4096
/** Tamanho máximo de conversa que cabe na memória: umas 3 horas de reunião */
const MAX_CONTEXTO = 65536

let avisar: (a: AndamentoResumo) => void = () => {}
let atual: AndamentoResumo | null = null
let controle: AbortController | null = null
let processo: ChildProcess | null = null

export function prepararResumo(aoMudar: (a: AndamentoResumo) => void): void {
  avisar = aoMudar
}

/** Ao fechar o app: não deixa o modelo aberto ocupando memória. */
export function encerrarResumo(): void {
  controle?.abort()
  processo?.kill('SIGKILL')
}

function mudar(dados: Partial<AndamentoResumo>): void {
  if (!atual) return
  atual = { ...atual, ...dados }
  avisar(atual)
}

function portaLivre(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer()
    s.once('error', reject)
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address() as { port: number }
      s.close(() => resolve(port))
    })
  })
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))

const prompt = () => lerConfig('resumo.prompt') ?? PROMPT_RESUMO_PADRAO

interface Pedaco {
  choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[]
  prompt_progress?: { total: number; processed: number }
  error?: { message?: string }
}

async function resumir(texto: string, sinal: AbortSignal): Promise<string> {
  const { programa, modelo } = ferramentasResumo()
  if (!programa || !modelo) throw new Error('O modelo de resumo não está instalado neste computador.')

  // português dá uns 3 caracteres por token; 2,5 deixa uma folga
  const contexto = Math.ceil((texto.length / 2.5 + MAX_RESPOSTA) / 4096) * 4096
  if (contexto > MAX_CONTEXTO) throw new Error('Esta reunião é longa demais para resumir aqui. Use "Copiar prompt + transcrição".')

  const porta = await portaLivre()
  const senha = randomBytes(24).toString('hex')
  const base = `http://127.0.0.1:${porta}`
  const p = spawn(
    programa,
    ['-m', modelo, '-c', String(contexto), '-np', '1', '--host', '127.0.0.1', '--port', String(porta), '--offline', '--cache-ram', '0'],
    // a senha vai pelo ambiente para não aparecer na lista de programas abertos
    { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true, env: { ...process.env, LLAMA_API_KEY: senha } }
  )
  processo = p
  let fim: string | null = null
  let erros = ''
  p.stderr?.on('data', (d: Buffer) => (erros = (erros + d.toString()).slice(-2000)))
  p.once('error', (e) => (fim = String(e.message)))
  p.once('exit', (codigo) => (fim ??= `fechou sozinho (código ${codigo})`))

  try {
    // abre o modelo (a primeira vez demora mais)
    const limite = Date.now() + 5 * 60_000
    for (;;) {
      if (sinal.aborted) throw new Error('cancelado')
      if (fim) {
        console.error('llama-server:', fim, erros.slice(-600))
        throw new Error('O modelo de resumo não abriu. Pode ser falta de memória: feche outros programas e tente de novo.')
      }
      if (Date.now() > limite) throw new Error('O modelo de resumo demorou demais para abrir.')
      if (await fetch(`${base}/health`, { signal: sinal }).then((r) => r.ok, () => false)) break
      await esperar(300)
    }

    mudar({ estado: 'lendo' })
    const r = await fetch(`${base}/v1/chat/completions`, {
      method: 'POST',
      signal: sinal,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${senha}` },
      body: JSON.stringify({
        messages: [{ role: 'user', content: texto }],
        stream: true,
        return_progress: true,
        temperature: 0.3,
        max_tokens: MAX_RESPOSTA,
        chat_template_kwargs: { enable_thinking: false }
      })
    })
    if (!r.ok || !r.body) {
      console.error('llama-server:', r.status, (await r.text()).slice(0, 500))
      throw new Error(r.status === 400 ? 'Esta reunião é longa demais para resumir aqui. Use "Copiar prompt + transcrição".' : 'O modelo de resumo não conseguiu responder.')
    }

    let escrito = ''
    let cortado = false
    let resto = ''
    let ultimoAviso = 0
    const leitor = new TextDecoder()
    for await (const parte of r.body as unknown as AsyncIterable<Uint8Array>) {
      resto += leitor.decode(parte, { stream: true })
      const linhas = resto.split('\n')
      resto = linhas.pop() ?? ''
      for (const l of linhas) {
        if (!l.startsWith('data:')) continue
        const dado = l.slice(5).trim()
        if (dado === '[DONE]') continue
        const j = JSON.parse(dado) as Pedaco
        if (j.error) throw new Error('O modelo de resumo parou no meio. Tente de novo.')
        if (j.prompt_progress) mudar({ progresso: Math.round((j.prompt_progress.processed / Math.max(1, j.prompt_progress.total)) * 100) })
        const c = j.choices?.[0]
        if (c?.finish_reason === 'length') cortado = true
        if (c?.delta?.content) escrito += c.delta.content
      }
      if (escrito && Date.now() - ultimoAviso > 150) {
        ultimoAviso = Date.now()
        mudar({ estado: 'escrevendo', progresso: 100, texto: escrito })
      }
    }
    escrito = escrito.trim()
    if (!escrito) throw new Error('O modelo não escreveu nada. Tente de novo.')
    return cortado ? `${escrito}\n\n(O resumo ficou longo demais e foi cortado aqui.)` : escrito
  } finally {
    p.kill('SIGKILL')
    if (processo === p) processo = null
  }
}

export const resumoApi: ResumoApi = {
  async status() {
    const f = ferramentasResumo()
    return { programa: !!f.programa, modelo: f.modelo?.split(/[\\/]/).pop() ?? null, pronto: !!f.programa && !!f.modelo }
  },

  async obterPrompt() {
    return prompt()
  },

  async salvarPrompt(p) {
    const texto = String(p ?? '').trim().slice(0, 20_000)
    gravarConfig('resumo.prompt', texto || PROMPT_RESUMO_PADRAO)
  },

  async textoParaCopiar(id) {
    return montarPrompt(prompt(), await reunioesApi.obter(id))
  },

  async gerar(id) {
    if (controle) throw new Error('Já tem um resumo sendo feito. Espere ele terminar.')
    if (estaTranscrevendo()) throw new Error('Uma reunião está sendo transcrita. Espere terminar para resumir.')
    const meu = new AbortController()
    controle = meu
    try {
      const r = await reunioesApi.obter(id)
      if (!r.falas.length) throw new Error('Esta reunião ainda não tem transcrição.')
      atual = { id, estado: 'abrindo', progresso: 0, texto: '', erro: null }
      avisar(atual)
      void resumir(montarPrompt(prompt(), r), meu.signal)
        .then((texto) => {
          if (meu.signal.aborted) return
          guardarResumo(id, texto)
          mudar({ estado: 'pronto', texto })
        })
        .catch((e) => {
          if (!meu.signal.aborted) mudar({ estado: 'erro', erro: String((e as Error)?.message ?? e) })
        })
        .finally(() => {
          if (controle === meu) controle = null
        })
    } catch (e) {
      controle = null
      throw e
    }
  },

  async cancelar() {
    if (!controle || !atual) return
    controle.abort()
    processo?.kill('SIGKILL')
    const { id } = atual
    atual = null
    avisar({ id, estado: 'pronto', progresso: 0, texto: '', erro: null })
  },

  async andamento() {
    return atual
  },

  async salvar(id, texto) {
    guardarResumo(id, String(texto ?? '').slice(0, 200_000))
  }
}
