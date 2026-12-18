// Reuniões: gravação em disco, fila de transcrição, separação de pessoas, busca e áudio para o player.
import { desktopCapturer, powerSaveBlocker, protocol, session, shell, systemPreferences, utilityProcess } from 'electron'
import { and, desc, eq, inArray, notInArray } from 'drizzle-orm'
import { closeSync, createReadStream, existsSync, mkdirSync, openSync, readdirSync, readFileSync, rmSync, statSync, writeSync } from 'node:fs'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import type { Canal, Fala, Locutor, Reuniao, ReuniaoResumo, ReunioesApi } from '../shared/reunioes'
import type { Caminhos } from './caminhos'
import { banco, sqliteAtual } from './db'
import { falas, locutores, notas, reunioes } from './db/schema'
import { cabecalhoWav, corrigirCabecalho, duracaoArquivo, lerAmostras, medidorDeVoz } from './audio'
import { consultaFts, escaparHtml, notasApi, pastaEspecial } from './notas'
import { eventoAgora, eventoPorChave, eventoPorId } from './agenda'
import type { Participante } from '../shared/agenda'
import { definirPastaModelos, ferramentas, statusTranscricao, transcreverCanal, type ResultadoCanal } from './transcritor'

const CANAIS: Canal[] = ['eu', 'chamada']
/** Quanto menor, mais facilmente duas vozes parecidas viram pessoas diferentes */
// testado numa daily real: 0.5 picava 5 pessoas em mais de 40 vozes
const LIMIAR_PESSOAS = 0.7

const agora = () => new Date().toISOString()

let caminhos: Caminhos
let aoMudar: (id: number) => void = () => {}
let aoEstadoGravacao: (g: { id: number; inicio: number } | null) => void = () => {}
const abertos = new Map<number, Record<Canal, { fd: number; bytes: number }>>()
let bloqueioSono: number | null = null

type Linha = typeof reunioes.$inferSelect

const pastaDe = (r: Pick<Linha, 'pasta'>) => join(caminhos.audios, r.pasta)
const arquivo = (r: Pick<Linha, 'pasta'>, canal: Canal) => join(pastaDe(r), `${canal}.wav`)

function linha(id: number): Linha {
  const r = banco().select().from(reunioes).where(eq(reunioes.id, id)).get()
  if (!r) throw new Error('Reunião não encontrada')
  return r
}

function atualizar(id: number, dados: Partial<Linha>): void {
  banco()
    .update(reunioes)
    .set({ ...dados, atualizadoEm: agora() })
    .where(eq(reunioes.id, id))
    .run()
  aoMudar(id)
}

function indexar(id: number): void {
  const r = linha(id)
  const texto = banco()
    .select({ texto: falas.texto })
    .from(falas)
    .where(eq(falas.reuniaoId, id))
    .orderBy(falas.de)
    .all()
    .map((f) => f.texto)
    .concat(r.resumo ?? []) // o resumo também entra na busca
    .join('\n')
  const db = sqliteAtual()
  db.prepare('DELETE FROM reunioes_fts WHERE rowid = ?').run(id)
  // nomes dos participantes também entram na busca ("reuniões com a Ana")
  // e os nomes dados às vozes em "Quem é quem"
  const daAgenda = (JSON.parse(r.participantes) as Participante[]).map((p) => p.nome)
  const dasVozes = banco().select({ nome: locutores.nome }).from(locutores).where(eq(locutores.reuniaoId, id)).all().map((l) => l.nome)
  const nomes = [...new Set([...daAgenda, ...dasVozes])].join(' ')
  db.prepare('INSERT INTO reunioes_fts (rowid, titulo, texto) VALUES (?, ?, ?)').run(id, `${r.titulo} ${nomes}`.trim(), texto)
}

/** Junta falas seguidas da mesma pessoa (depois de juntar pessoas ou trocar quem falou). */
function juntarFalasSeguidas(id: number, pessoa: number): void {
  const lista = banco().select().from(falas).where(eq(falas.reuniaoId, id)).orderBy(falas.de).all()
  const apagar: number[] = []
  let atual: (typeof lista)[number] | null = null
  for (const f of lista) {
    if (atual && f.locutor === pessoa && f.locutor === atual.locutor && f.de - atual.ate < 1500 && f.ate - atual.de < 30_000) {
      atual.ate = Math.max(atual.ate, f.ate)
      atual.texto = `${atual.texto} ${f.texto}`.trim()
      banco().update(falas).set({ ate: atual.ate, texto: atual.texto }).where(eq(falas.id, atual.id)).run()
      apagar.push(f.id)
    } else atual = f
  }
  if (apagar.length) banco().delete(falas).where(inArray(falas.id, apagar)).run()
}

/** Numera as pessoas da chamada de novo (1, 2, 3…) pela ordem em que falaram, levando os nomes junto. */
function renumerarPessoas(id: number): void {
  const db = banco()
  const lista = db.select({ locutor: falas.locutor }).from(falas).where(eq(falas.reuniaoId, id)).orderBy(falas.de).all()
  const ordem = [...new Set(lista.map((f) => f.locutor).filter((n) => n > 0))]
  const novo = new Map(ordem.map((n, i) => [n, i + 1]))
  if (ordem.every((n, i) => n === i + 1)) {
    // só limpa nomes de pessoas que não falam mais
    db.delete(locutores).where(and(eq(locutores.reuniaoId, id), notInArray(locutores.numero, [0, ...ordem]))).run()
    return
  }
  const nomes = db.select().from(locutores).where(eq(locutores.reuniaoId, id)).all()
  db.transaction(() => {
    // passa por números negativos para não colidir (3→1 enquanto 1→2)
    for (const [de, para] of novo) db.update(falas).set({ locutor: -para }).where(and(eq(falas.reuniaoId, id), eq(falas.locutor, de))).run()
    for (const para of novo.values()) db.update(falas).set({ locutor: para }).where(and(eq(falas.reuniaoId, id), eq(falas.locutor, -para))).run()
    db.delete(locutores).where(eq(locutores.reuniaoId, id)).run()
    for (const l of nomes) {
      const n = l.numero === 0 ? 0 : novo.get(l.numero)
      if (n !== undefined) db.insert(locutores).values({ reuniaoId: id, numero: n, nome: l.nome }).run()
    }
  })
}

function tituloPadrao(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `Reunião de ${p(d.getDate())}/${p(d.getMonth() + 1)} às ${p(d.getHours())}:${p(d.getMinutes())}`
}

function nomePasta(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  const base = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`
  let nome = base
  for (let i = 2; existsSync(join(caminhos.audios, nome)); i++) nome = `${base}_${i}`
  return nome
}

function resumo(r: Linha): ReuniaoResumo {
  const pessoas = sqliteAtual()
    .prepare('SELECT COUNT(DISTINCT locutor) AS n FROM falas WHERE reuniao_id = ? AND locutor > 0')
    .get(r.id) as { n: number }
  return {
    id: r.id,
    titulo: r.titulo,
    inicio: r.inicio,
    duracaoSeg: r.duracaoSeg,
    status: r.status,
    progresso: r.progresso,
    etapa: r.etapa,
    erro: r.erro,
    notaId: r.notaId,
    pessoas: pessoas.n,
    temAudio: !r.audioExcluido && existsSync(arquivo(r, 'eu'))
  }
}

// ───────────────────── fila de transcrição ─────────────────────

const fila: number[] = []
let trabalhando = false

function enfileirar(id: number): void {
  if (!fila.includes(id)) fila.push(id)
  void proximo()
}

async function proximo(): Promise<void> {
  if (trabalhando) return
  const id = fila.shift()
  if (id === undefined) return
  trabalhando = true
  try {
    await processar(id)
  } catch (e) {
    console.error('Falha ao transcrever reunião', id, e)
    try {
      atualizar(id, { status: 'erro', erro: String((e as Error)?.message ?? e), etapa: null })
    } catch {
      /* reunião excluída no meio */
    }
  } finally {
    trabalhando = false
    void proximo()
  }
}

/** Separa as pessoas da chamada num processo à parte. */
function separarPessoas(wav: string, maxPessoas: number): Promise<{ de: number; ate: number; pessoa: number }[] | null> {
  const f = ferramentas()
  if (!f.segmentacao || !f.voz) return Promise.resolve(null)
  return new Promise((resolve, reject) => {
    const p = utilityProcess.fork(join(__dirname, 'locutores.js'), [], { serviceName: 'Separação de vozes' })
    let terminou = false
    p.once('message', (m: { ok: boolean; segmentos?: { de: number; ate: number; pessoa: number }[]; erro?: string }) => {
      terminou = true
      p.kill()
      if (m.ok) resolve(m.segmentos ?? [])
      else reject(new Error(m.erro))
    })
    p.once('exit', (codigo) => {
      if (!terminou) reject(new Error(`A separação de vozes parou (código ${codigo})`))
    })
    p.postMessage({ wav, segmentacao: f.segmentacao, voz: f.voz, limiar: LIMIAR_PESSOAS, maxPessoas })
  })
}

async function processar(id: number): Promise<void> {
  const r = linha(id)
  if (r.audioExcluido || !existsSync(arquivo(r, 'eu'))) throw new Error('O áudio desta reunião foi excluído')
  const trabalho = join(pastaDe(r), 'trabalho')
  mkdirSync(trabalho, { recursive: true })
  if (!r.duracaoSeg) atualizar(id, { duracaoSeg: Math.round(duracaoArquivo(arquivo(r, 'eu'))) })

  let ultimo = -1
  const progresso = (pct: number, etapa: string) => {
    const p = Math.round(pct)
    if (p === ultimo) return
    ultimo = p
    atualizar(id, { status: 'transcrevendo', progresso: p, etapa, erro: null })
  }

  try {
    const temSom = (c: Canal) => existsSync(arquivo(r, c)) && duracaoArquivo(arquivo(r, c)) > 0.5
    progresso(0, 'Transcrevendo você')
    const eu = temSom('eu') ? await transcreverCanal(arquivo(r, 'eu'), trabalho, (p) => progresso(p * 0.4, 'Transcrevendo você')) : null

    progresso(40, 'Transcrevendo a chamada')
    const chamada =
      !r.semSomDoSistema && temSom('chamada')
        ? await transcreverCanal(arquivo(r, 'chamada'), trabalho, (p) => progresso(40 + p * 0.4, 'Transcrevendo a chamada'))
        : null

    let pessoas: { de: number; ate: number; pessoa: number }[] | null = null
    if (chamada && chamada.palavras.length) {
      progresso(82, 'Separando as pessoas')
      try {
        // convidados da agenda (sem você e sem quem recusou) = no máximo essa quantidade de vozes
        const convidados = (JSON.parse(r.participantes) as Participante[]).filter((p) => !p.eu && p.resposta !== 'recusado').length
        pessoas = await separarPessoas(arquivo(r, 'chamada'), convidados)
      } catch (e) {
        console.error('Separação de pessoas falhou; seguindo com "Pessoa 1"', e)
      }
    }

    const novas = montarFalas(r, eu, chamada, pessoas)
    const db = banco()
    db.transaction(() => {
      db.delete(falas).where(eq(falas.reuniaoId, id)).run()
      for (const f of novas) db.insert(falas).values({ reuniaoId: id, ...f }).run()
      // nomes dados a pessoas que não existem mais (nova separação) saem
      const numeros = [...new Set(novas.map((f) => f.locutor))]
      db.delete(locutores)
        .where(and(eq(locutores.reuniaoId, id), notInArray(locutores.numero, numeros.length ? numeros : [-1])))
        .run()
    })
    indexar(id)
    const idiomas = [...new Set([eu?.idioma, chamada?.idioma].filter(Boolean))].join(',')
    atualizar(id, { status: 'transcrita', progresso: 100, etapa: null, erro: null, idiomas })
  } finally {
    rmSync(trabalho, { recursive: true, force: true })
  }
}

type NovaFala = Omit<Fala, 'id'>

/** Junta as palavras dos dois canais em falas, cada uma com quem falou. */
function montarFalas(
  r: Linha,
  eu: ResultadoCanal | null,
  chamada: ResultadoCanal | null,
  pessoas: { de: number; ate: number; pessoa: number }[] | null
): NovaFala[] {
  const resultado: NovaFala[] = []

  const agrupar = (palavras: { de: number; ate: number; texto: string; fimDeTrecho: boolean; locutor: number }[]) => {
    let atual: NovaFala | null = null
    let anterior: (typeof palavras)[number] | null = null
    for (const p of palavras) {
      const quebra =
        !atual ||
        p.locutor !== atual.locutor ||
        p.de - atual.ate > 1500 ||
        (anterior?.fimDeTrecho && atual.ate - atual.de > 20000)
      if (quebra) {
        if (atual) resultado.push(atual)
        atual = { de: p.de, ate: p.ate, locutor: p.locutor, texto: p.texto }
      } else if (atual) {
        atual.texto += ' ' + p.texto
        atual.ate = Math.max(atual.ate, p.ate)
      }
      anterior = p
    }
    if (atual) resultado.push(atual)
  }

  if (eu) agrupar(eu.palavras.map((p) => ({ ...p, locutor: 0 })))

  if (chamada) {
    const quem = (de: number, ate: number): number => {
      if (!pessoas?.length) return 0
      const meio = (de + ate) / 2
      let melhor = pessoas[0]
      let distancia = Infinity
      for (const s of pessoas) {
        const d = meio < s.de ? s.de - meio : meio > s.ate ? meio - s.ate : 0
        if (d < distancia) {
          distancia = d
          melhor = s
        }
        if (d === 0) break
      }
      return melhor.pessoa
    }
    const brutas = chamada.palavras.map((p) => ({ ...p, bruto: quem(p.de, p.ate) }))

    // suaviza: 1 ou 2 palavras soltas de outra pessoa no meio da fala de alguém
    for (let i = 0; i < brutas.length; ) {
      let j = i
      while (j < brutas.length && brutas[j].bruto === brutas[i].bruto) j++
      const antes = brutas[i - 1]?.bruto
      const depois = brutas[j]?.bruto
      const curta = j - i <= 2 && brutas[j - 1].ate - brutas[i].de < 1000
      if (curta && antes !== undefined && antes === depois) for (let k = i; k < j; k++) brutas[k].bruto = antes
      i = j
    }

    // numera na ordem em que cada pessoa aparece: Pessoa 1, Pessoa 2...
    const numeros = new Map<number, number>()
    for (const p of brutas) if (!numeros.has(p.bruto)) numeros.set(p.bruto, numeros.size + 1)
    agrupar(brutas.map((p) => ({ ...p, locutor: numeros.get(p.bruto)! })))
  }

  // descarta falas sem voz de verdade no áudio (frases inventadas no silêncio)
  const medidores = new Map<Canal, ReturnType<typeof medidorDeVoz>>()
  const medidor = (c: Canal) => {
    if (!medidores.has(c)) medidores.set(c, medidorDeVoz(lerAmostras(arquivo(r, c))))
    return medidores.get(c)!
  }
  return resultado
    .map((f) => ({ ...f, de: Math.round(f.de), ate: Math.round(f.ate), texto: f.texto.replace(/\s+([,.;:!?])/g, '$1').trim() }))
    .filter((f) => f.texto && medidor(f.locutor === 0 ? 'eu' : 'chamada').msComVoz(f.de, f.ate) >= 100)
    .sort((a, b) => a.de - b.de)
}

// ───────────────────── preparação (ao abrir o app) ─────────────────────

export function prepararReunioes(
  c: Caminhos,
  pastaModelos: string,
  eventos: { mudou: (id: number) => void; estadoGravacao: (g: { id: number; inicio: number } | null) => void }
): void {
  caminhos = c
  aoMudar = eventos.mudou
  aoEstadoGravacao = eventos.estadoGravacao
  definirPastaModelos(pastaModelos)
  mkdirSync(caminhos.audios, { recursive: true })

  // "Captura de tela com áudio" pedida pela interface = som do sistema (loopback); o vídeo é descartado
  session.defaultSession.setDisplayMediaRequestHandler(
    (_req, callback) => {
      desktopCapturer
        .getSources({ types: ['screen'] })
        .then((fontes) => callback({ video: fontes[0], audio: 'loopback' }))
        .catch(() => callback({}))
    },
    { useSystemPicker: false }
  )

  registrarAudio()
  importarTestes()
  recuperar()
}

/** O app fechou (ou caiu) no meio de uma gravação ou transcrição: arruma e põe na fila. */
function recuperar(): void {
  const db = banco()
  for (const r of db.select().from(reunioes).where(inArray(reunioes.status, ['gravando', 'transcrevendo'])).all()) {
    if (abertos.has(r.id)) continue
    let duracao = r.duracaoSeg
    for (const c of CANAIS) if (existsSync(arquivo(r, c))) duracao = Math.max(duracao, Math.round(corrigirCabecalho(arquivo(r, c))))
    db.update(reunioes).set({ status: 'na_fila', duracaoSeg: duracao, progresso: 0, etapa: null }).where(eq(reunioes.id, r.id)).run()
  }
  const pendentes = db.select({ id: reunioes.id }).from(reunioes).where(eq(reunioes.status, 'na_fila')).orderBy(reunioes.inicio).all()
  for (const { id } of pendentes) enfileirar(id)
}

/** Gravações feitas na tela de teste viram reuniões (uma vez). */
function importarTestes(): void {
  const pasta = join(caminhos.audios, 'testes')
  if (!existsSync(pasta)) return
  const db = banco()
  for (const nome of readdirSync(pasta)) {
    const rel = `testes/${nome}`
    const info = join(pasta, nome, 'info.json')
    if (!existsSync(info) || !existsSync(join(pasta, nome, 'eu.wav'))) continue
    if (db.select({ id: reunioes.id }).from(reunioes).where(eq(reunioes.pasta, rel)).get()) continue
    const dados = JSON.parse(readFileSync(info, 'utf8')) as { inicio: string; duracaoSeg?: number }
    const r = db
      .insert(reunioes)
      .values({
        titulo: 'Teste de gravação',
        inicio: dados.inicio,
        duracaoSeg: Math.round(dados.duracaoSeg ?? duracaoArquivo(join(pasta, nome, 'eu.wav'))),
        pasta: rel,
        status: 'na_fila'
      })
      .returning()
      .get()
    indexar(r.id)
  }
}

/** Serve os áudios para o player: oym-audio://reuniao/<id>/<canal>.wav (com suporte a pular trechos). */
function registrarAudio(): void {
  protocol.handle('oym-audio', async (req) => {
    const m = new URL(req.url).pathname.match(/^\/(\d+)\/(eu|chamada)\.wav$/)
    if (!m) return new Response(null, { status: 404 })
    const r = banco().select().from(reunioes).where(eq(reunioes.id, Number(m[1]))).get()
    if (!r) return new Response(null, { status: 404 })
    const caminho = arquivo(r, m[2] as Canal)
    if (!existsSync(caminho)) return new Response(null, { status: 404 })
    const tamanho = statSync(caminho).size
    const cabecalhos: Record<string, string> = { 'Content-Type': 'audio/wav', 'Accept-Ranges': 'bytes' }
    const faixa = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') ?? '')
    if (faixa) {
      const ini = faixa[1] ? Number(faixa[1]) : 0
      const fim = faixa[2] ? Math.min(Number(faixa[2]), tamanho - 1) : tamanho - 1
      const corpo = Readable.toWeb(createReadStream(caminho, { start: ini, end: fim })) as ReadableStream
      return new Response(corpo, {
        status: 206,
        headers: { ...cabecalhos, 'Content-Range': `bytes ${ini}-${fim}/${tamanho}`, 'Content-Length': String(fim - ini + 1) }
      })
    }
    const corpo = Readable.toWeb(createReadStream(caminho)) as ReadableStream
    return new Response(corpo, { headers: { ...cabecalhos, 'Content-Length': String(tamanho) } })
  })
}

/** Chamado ao sair do app: fecha os arquivos de uma gravação em andamento (transcreve na próxima abertura). */
export function fecharGravacoesAbertas(): void {
  for (const id of [...abertos.keys()]) {
    try {
      const duracao = fecharArquivos(id)
      banco().update(reunioes).set({ status: 'na_fila', duracaoSeg: Math.round(duracao) }).where(eq(reunioes.id, id)).run()
    } catch (e) {
      console.error(e)
    }
  }
}

export const estaGravando = () => abertos.size > 0
export const estaTranscrevendo = () => trabalhando

/** Guarda o resumo da reunião (vazio apaga). */
export function guardarResumo(id: number, texto: string): void {
  const limpo = texto.trim()
  linha(id) // avisa se a reunião não existe mais
  atualizar(id, { resumo: limpo || null, resumoEm: limpo ? agora() : null })
  indexar(id)
}

function fecharArquivos(id: number): number {
  const a = abertos.get(id)
  if (!a) return 0
  for (const c of CANAIS) closeSync(a[c].fd)
  abertos.delete(id)
  const r = linha(id)
  let duracao = 0
  for (const c of CANAIS) duracao = Math.max(duracao, corrigirCabecalho(arquivo(r, c)))
  if (abertos.size === 0 && bloqueioSono !== null) {
    powerSaveBlocker.stop(bloqueioSono)
    bloqueioSono = null
  }
  return duracao
}

// ───────────────────── API ─────────────────────

export const reunioesApi: ReunioesApi = {
  async listar() {
    return banco().select().from(reunioes).orderBy(desc(reunioes.inicio)).all().map(resumo)
  },

  async obter(id) {
    const r = linha(id)
    const lista = banco().select().from(falas).where(eq(falas.reuniaoId, id)).orderBy(falas.de).all()
    const nomes = new Map(
      banco()
        .select()
        .from(locutores)
        .where(eq(locutores.reuniaoId, id))
        .all()
        .map((l) => [l.numero, l.nome])
    )
    const numeros = [...new Set([0, ...lista.map((f) => f.locutor)])].sort((a, b) => a - b)
    const pessoas: Locutor[] = numeros.map((n) => ({
      numero: n,
      nome: nomes.get(n) ?? (n === 0 ? 'Você' : `Pessoa ${n}`),
      automatico: !nomes.has(n)
    }))
    const bytesAudio = CANAIS.reduce((s, c) => s + (existsSync(arquivo(r, c)) ? statSync(arquivo(r, c)).size : 0), 0)
    return {
      ...resumo(r),
      falas: lista.map(({ id: fid, de, ate, locutor, texto }) => ({ id: fid, de, ate, locutor, texto })),
      locutores: pessoas,
      idiomas: r.idiomas ? r.idiomas.split(',') : [],
      semSomDoSistema: r.semSomDoSistema,
      bytesAudio,
      participantes: JSON.parse(r.participantes) as Participante[],
      linkReuniao: r.linkReuniao,
      eventoChave: r.eventoChave,
      resumo: r.resumo,
      resumoEm: r.resumoEm
    } satisfies Reuniao
  },

  async buscar(termo) {
    const consulta = consultaFts(String(termo ?? ''))
    if (!consulta) return []
    const linhas = sqliteAtual()
      .prepare(
        `SELECT r.id, r.titulo, r.inicio, snippet(reunioes_fts, -1, char(1), char(2), '…', 14) AS trecho
           FROM reunioes_fts JOIN reunioes r ON r.id = reunioes_fts.rowid
          WHERE reunioes_fts MATCH ?
          ORDER BY bm25(reunioes_fts, 5.0, 1.0) LIMIT 100`
      )
      .all(consulta) as { id: number; titulo: string; inicio: string; trecho: string }[]
    return linhas.map((l) => ({
      ...l,
      trecho: escaparHtml(l.trecho ?? '').replace(/\u0001/g, '<mark>').replace(/\u0002/g, '</mark>')
    }))
  },

  async renomear(id, titulo) {
    const t = String(titulo ?? '').trim().slice(0, 200) || 'Reunião sem título'
    const r = linha(id)
    atualizar(id, { titulo: t })
    indexar(id)
    // a nota da reunião acompanha o nome
    if (r.notaId) {
      const n = banco().select({ titulo: notas.titulo, excluidaEm: notas.excluidaEm }).from(notas).where(eq(notas.id, r.notaId)).get()
      if (n && !n.excluidaEm && n.titulo === r.titulo) await notasApi.salvar(r.notaId, { titulo: t })
    }
  },

  async renomearLocutor(id, numero, nome) {
    const n = String(nome ?? '').trim().slice(0, 80)
    const db = banco()
    db.delete(locutores).where(and(eq(locutores.reuniaoId, id), eq(locutores.numero, numero))).run()
    if (n) db.insert(locutores).values({ reuniaoId: id, numero, nome: n }).run()
    indexar(id)
    aoMudar(id)
  },

  async juntarPessoas(id, de, para) {
    if (de === para) return
    const db = banco()
    const nomes = new Map(db.select().from(locutores).where(eq(locutores.reuniaoId, id)).all().map((l) => [l.numero, l.nome]))
    db.transaction(() => {
      db.update(falas).set({ locutor: para }).where(and(eq(falas.reuniaoId, id), eq(falas.locutor, de))).run()
      // se só a pessoa que sumiu tinha nome, o nome passa para a que ficou
      if (!nomes.has(para) && nomes.has(de)) db.insert(locutores).values({ reuniaoId: id, numero: para, nome: nomes.get(de)! }).run()
      db.delete(locutores).where(and(eq(locutores.reuniaoId, id), eq(locutores.numero, de))).run()
    })
    juntarFalasSeguidas(id, para)
    renumerarPessoas(id)
    indexar(id)
    aoMudar(id)
  },

  async trocarPessoaDaFala(falaId, locutor) {
    const f = banco().select().from(falas).where(eq(falas.id, falaId)).get()
    if (!f) throw new Error('Fala não encontrada')
    let alvo = locutor
    if (alvo === null) {
      // pessoa nova: o próximo número livre
      const maior = banco().select({ l: falas.locutor }).from(falas).where(eq(falas.reuniaoId, f.reuniaoId)).all()
      alvo = Math.max(0, ...maior.map((x) => x.l)) + 1
    }
    banco().update(falas).set({ locutor: alvo }).where(eq(falas.id, falaId)).run()
    juntarFalasSeguidas(f.reuniaoId, alvo)
    renumerarPessoas(f.reuniaoId)
    indexar(f.reuniaoId)
    aoMudar(f.reuniaoId)
  },

  async nomesConhecidos() {
    // nomes já dados em outras reuniões, os mais usados primeiro
    return sqliteAtual()
      .prepare(`SELECT nome FROM reunioes_locutores WHERE numero > 0 GROUP BY lower(nome) ORDER BY count(*) DESC, max(reuniao_id) DESC LIMIT 200`)
      .all()
      .map((l) => (l as { nome: string }).nome)
  },

  async excluir(id) {
    if (abertos.has(id)) throw new Error('Pare a gravação antes de excluir')
    const r = linha(id)
    const i = fila.indexOf(id)
    if (i >= 0) fila.splice(i, 1)
    if (r.status === 'transcrevendo') throw new Error('Espere a transcrição terminar para excluir')
    rmSync(pastaDe(r), { recursive: true, force: true })
    sqliteAtual().prepare('DELETE FROM reunioes_fts WHERE rowid = ?').run(id)
    banco().delete(reunioes).where(eq(reunioes.id, id)).run()
    aoMudar(id)
  },

  async excluirAudio(id) {
    const r = linha(id)
    if (abertos.has(id) || r.status === 'transcrevendo' || r.status === 'na_fila') throw new Error('Espere a transcrição terminar')
    for (const c of CANAIS) rmSync(arquivo(r, c), { force: true })
    atualizar(id, { audioExcluido: true })
  },

  async transcreverDeNovo(id) {
    const r = linha(id)
    if (r.status === 'gravando' || r.status === 'transcrevendo') return
    atualizar(id, { status: 'na_fila', progresso: 0, etapa: null, erro: null })
    enfileirar(id)
  },

  async criarNota(id) {
    const r = linha(id)
    const nota = await notasApi.criar(pastaEspecial('reunioes').id, r.titulo)
    atualizar(id, { notaId: nota.id })
    return nota.id
  },

  async abrirPasta(id) {
    const r = linha(id)
    if (existsSync(pastaDe(r))) await shell.openPath(pastaDe(r))
  },

  async status() {
    return statusTranscricao()
  },

  // ───── permissões ─────

  async permissoes() {
    if (process.platform !== 'darwin' && process.platform !== 'win32') return { microfone: 'granted', tela: 'granted' }
    return {
      microfone: systemPreferences.getMediaAccessStatus('microphone'),
      tela: process.platform === 'darwin' ? systemPreferences.getMediaAccessStatus('screen') : 'granted'
    }
  },

  async pedirMicrofone() {
    if (process.platform !== 'darwin') return true
    return systemPreferences.askForMediaAccess('microphone')
  },

  /** Faz o macOS colocar o app na lista "Gravação de Tela e Áudio do Sistema" e abre o Ajustes. */
  async pedirTela() {
    if (process.platform !== 'darwin') return
    try {
      await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1, height: 1 } })
    } catch {
      /* sem permissão ainda: esperado */
    }
    if (systemPreferences.getMediaAccessStatus('screen') !== 'granted') await reunioesApi.abrirAjustes('tela')
  },

  async abrirAjustes(tipo) {
    if (process.platform === 'darwin') {
      const painel = tipo === 'microfone' ? 'Privacy_Microphone' : 'Privacy_ScreenCapture'
      await shell.openExternal(`x-apple.systempreferences:com.apple.preference.security?${painel}`)
    } else if (process.platform === 'win32') {
      await shell.openExternal('ms-settings:privacy-microphone')
    }
  },

  // ───── gravação ─────

  async iniciarGravacao(semSomDoSistema, eventoId) {
    const inicio = new Date()
    const pasta = nomePasta(inicio)
    mkdirSync(join(caminhos.audios, pasta), { recursive: true })
    // reunião da agenda: título e participantes vêm do convite
    const evento = eventoId ? eventoPorId(eventoId) : eventoAgora(inicio.getTime())
    const titulo = evento?.titulo ?? tituloPadrao(inicio)
    const nota = await notasApi.criar(pastaEspecial('reunioes').id, titulo)
    const r = banco()
      .insert(reunioes)
      .values({
        titulo,
        inicio: inicio.toISOString(),
        pasta,
        status: 'gravando',
        notaId: nota.id,
        semSomDoSistema: !!semSomDoSistema,
        eventoChave: evento?.chave ?? null,
        participantes: JSON.stringify(evento?.participantes ?? []),
        linkReuniao: evento?.linkReuniao ?? null
      })
      .returning()
      .get()
    const arquivos = {} as Record<Canal, { fd: number; bytes: number }>
    for (const c of CANAIS) {
      const fd = openSync(arquivo(r, c), 'w')
      writeSync(fd, cabecalhoWav(0))
      arquivos[c] = { fd, bytes: 0 }
    }
    abertos.set(r.id, arquivos)
    if (bloqueioSono === null) bloqueioSono = powerSaveBlocker.start('prevent-app-suspension')
    indexar(r.id)
    aoMudar(r.id)
    return resumo(r)
  },

  async vincularEvento(id, eventoId) {
    const r = linha(id)
    if (eventoId === null) {
      atualizar(id, { eventoChave: null, participantes: '[]', linkReuniao: null })
      indexar(id)
      return
    }
    const e = eventoPorId(eventoId)
    if (!e) throw new Error('Evento não encontrado na agenda')
    // título automático (ou o do evento anterior) passa a ser o do evento; título escrito por você fica
    const tituloAnterior = r.eventoChave ? eventoPorChave(r.eventoChave)?.titulo : null
    const automatico = /^Reunião de \d{2}\/\d{2} às \d{2}:\d{2}$/.test(r.titulo) || r.titulo === 'Teste de gravação' || r.titulo === tituloAnterior
    atualizar(id, { eventoChave: e.chave, participantes: JSON.stringify(e.participantes), linkReuniao: e.linkReuniao })
    if (automatico) await reunioesApi.renomear(id, e.titulo)
    else indexar(id)
  },

  async bloco(id, canal, dados) {
    const a = abertos.get(id)?.[canal]
    if (!a) return
    const buf = Buffer.from(dados)
    writeSync(a.fd, buf, 0, buf.length, 44 + a.bytes)
    a.bytes += buf.length
  },

  async finalizarGravacao(id, duracaoSeg) {
    if (!abertos.has(id)) return
    const duracao = fecharArquivos(id)
    atualizar(id, { status: 'na_fila', duracaoSeg: Math.round(Math.max(duracao, duracaoSeg || 0)) })
    enfileirar(id)
  },

  async avisarEstado(gravando) {
    aoEstadoGravacao(gravando)
  }
}
