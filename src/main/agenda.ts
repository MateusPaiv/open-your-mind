// Agenda do Google pelo "endereço secreto no formato iCal" (só leitura).
// Baixa a agenda, expande as repetições numa janela em volta de hoje e guarda as ocorrências.
// Também avisa antes das reuniões e pergunta se pode parar a gravação quando a reunião acaba.
import { Notification, net, shell } from 'electron'
import ICAL from 'ical.js'
import { and, asc, desc, eq, gte, inArray, lte } from 'drizzle-orm'
import type { Agenda, AgendaApi, Evento, Participante } from '../shared/agenda'
import { banco } from './db'
import { agendas, eventos, reunioes } from './db/schema'
import { obterConfiguracoes } from './configuracoes'

const DIA = 24 * 60 * 60 * 1000
const JANELA_ANTES = 14 * DIA
const JANELA_DEPOIS = 35 * DIA
const SINCRONIZAR_A_CADA = 5 * 60 * 1000

const agora = () => new Date().toISOString()

let aoMudar: () => void = () => {}
let acoes: {
  gravarEvento: (eventoId: number) => void
  pararGravacao: () => void
  gravacaoAtual: () => number | null
} | null = null

// ───────────────────── ler o arquivo da agenda ─────────────────────

const LINK = /https:\/\/(?:meet\.google\.com\/[a-z]{3,4}-[a-z]{3,4}-[a-z]{3,4}|[\w.-]*zoom\.us\/j\/[\w?=&%.-]+|teams\.microsoft\.com\/l\/meetup-join\/[^\s"<>]+)/i

const RESPOSTA: Record<string, Participante['resposta']> = {
  ACCEPTED: 'aceito',
  DECLINED: 'recusado',
  TENTATIVE: 'talvez',
  'NEEDS-ACTION': 'pendente'
}

interface Ocorrencia {
  chave: string
  titulo: string
  inicio: string
  fim: string
  diaInteiro: boolean
  local: string | null
  linkReuniao: string | null
  participantes: Participante[]
  recusado: boolean
}

function emailDe(valor: unknown): string | null {
  const v = String(valor ?? '')
  const m = v.match(/^mailto:(.+)$/i)
  const e = (m ? m[1] : v).trim().toLowerCase()
  return e.includes('@') ? e : null
}

function nomeBonito(cn: string | null, email: string | null): string {
  if (cn && !cn.includes('@')) return cn
  if (!email) return cn ?? 'Sem nome'
  // "ana.souza@empresa.com" → "Ana Souza"
  return email
    .split('@')[0]
    .split(/[._-]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ')
}

function lerEvento(ev: ICAL.Event, meuEmail: string | null): Omit<Ocorrencia, 'chave' | 'inicio' | 'fim' | 'diaInteiro'> {
  const comp = ev.component
  const descricao = String(comp.getFirstPropertyValue('description') ?? '')
  const conferencia = String(comp.getFirstPropertyValue('x-google-conference') ?? '')
  const local = (comp.getFirstPropertyValue('location') as string | null) ?? null
  const link = (conferencia.match(LINK) ?? descricao.match(LINK) ?? (local ?? '').match(LINK))?.[0] ?? null

  const vistos = new Set<string>()
  const participantes: Participante[] = []
  const org = comp.getFirstProperty('organizer')
  const emailOrg = org ? emailDe(org.getFirstValue()) : null
  for (const p of comp.getAllProperties('attendee')) {
    const email = emailDe(p.getFirstValue())
    const cn = (p.getParameter('cn') as string | undefined) ?? null
    // salas de reunião e recursos não são pessoas
    if (p.getParameter('cutype') === 'RESOURCE' || p.getParameter('cutype') === 'ROOM' || email?.endsWith('resource.calendar.google.com')) continue
    const k = email ?? cn ?? ''
    if (!k || vistos.has(k)) continue
    vistos.add(k)
    participantes.push({
      nome: nomeBonito(cn, email),
      email,
      organizador: !!email && email === emailOrg,
      resposta: RESPOSTA[String(p.getParameter('partstat') ?? 'NEEDS-ACTION').toUpperCase()] ?? 'pendente',
      eu: !!email && email === meuEmail
    })
  }
  // organizador que não está na lista de convidados
  if (org && emailOrg && !vistos.has(emailOrg)) {
    participantes.unshift({
      nome: nomeBonito((org.getParameter('cn') as string | undefined) ?? null, emailOrg),
      email: emailOrg,
      organizador: true,
      resposta: 'aceito',
      eu: emailOrg === meuEmail
    })
  }
  return {
    titulo: (ev.summary ?? '').trim() || '(sem título)',
    local,
    linkReuniao: link,
    participantes,
    recusado: participantes.some((p) => p.eu && p.resposta === 'recusado')
  }
}

/** Lê o texto .ics e devolve as ocorrências dentro da janela [de, ate]. */
export function lerAgenda(texto: string, de: Date, ate: Date): { nome: string | null; ocorrencias: Ocorrencia[] } {
  const raiz = new ICAL.Component(ICAL.parse(texto))
  for (const vtz of raiz.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(new ICAL.Timezone(vtz))
  const nomeAgenda = (raiz.getFirstPropertyValue('x-wr-calname') as string | null) ?? null
  const meuEmail = emailDe(nomeAgenda) // a agenda principal do Google tem o seu e-mail como nome

  // agrupa por uid: evento principal + exceções (ocorrências alteradas)
  const principais = new Map<string, ICAL.Component>()
  const excecoes = new Map<string, ICAL.Component[]>()
  for (const c of raiz.getAllSubcomponents('vevent')) {
    const uid = String(c.getFirstPropertyValue('uid') ?? '')
    if (c.hasProperty('recurrence-id')) excecoes.set(uid, [...(excecoes.get(uid) ?? []), c])
    else principais.set(uid, c)
  }

  const deT = ICAL.Time.fromJSDate(de, true)
  const ocorrencias: Ocorrencia[] = []
  const adicionar = (item: ICAL.Event, inicio: ICAL.Time, fim: ICAL.Time, idOcorrencia: ICAL.Time) => {
    if (String(item.component.getFirstPropertyValue('status') ?? '').toUpperCase() === 'CANCELLED') return
    const i = inicio.toJSDate()
    const f = fim.toJSDate()
    if (f < de || i > ate) return
    ocorrencias.push({
      chave: `${item.uid}|${idOcorrencia.toString()}`,
      inicio: i.toISOString(),
      fim: (f > i ? f : new Date(i.getTime() + 30 * 60 * 1000)).toISOString(),
      diaInteiro: inicio.isDate,
      ...lerEvento(item, meuEmail)
    })
  }

  for (const [uid, comp] of principais) {
    const ev = new ICAL.Event(comp)
    for (const ex of excecoes.get(uid) ?? []) ev.relateException(ex)
    excecoes.delete(uid)
    if (!ev.isRecurring()) {
      adicionar(ev, ev.startDate, ev.endDate ?? ev.startDate, ev.startDate)
      continue
    }
    const it = ev.iterator()
    let proxima: ICAL.Time | null
    let guarda = 0
    while ((proxima = it.next()) && guarda++ < 5000) {
      if (proxima.toJSDate() > ate) break
      const d = ev.getOccurrenceDetails(proxima)
      if (d.endDate.compare(deT) < 0) continue
      adicionar(d.item, d.startDate, d.endDate, d.recurrenceId)
    }
  }
  // exceções cujo evento principal não veio no arquivo
  for (const lista of excecoes.values())
    for (const c of lista) {
      const ev = new ICAL.Event(c)
      adicionar(ev, ev.startDate, ev.endDate ?? ev.startDate, ev.recurrenceId ?? ev.startDate)
    }

  return { nome: nomeAgenda, ocorrencias }
}

// ───────────────────── baixar ─────────────────────

function normalizarUrl(url: string): string {
  let u = String(url ?? '').trim()
  if (u.startsWith('webcal://')) u = 'https://' + u.slice('webcal://'.length)
  let parsed: URL
  try {
    parsed = new URL(u)
  } catch {
    throw new Error('Isso não parece um endereço. Cole o "Endereço secreto no formato iCal" inteiro.')
  }
  const local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'
  if (parsed.protocol !== 'https:' && !(local && parsed.protocol === 'http:'))
    throw new Error('O endereço precisa começar com https://')
  return parsed.toString()
}

async function baixar(url: string): Promise<string> {
  let r: Response
  try {
    r = await net.fetch(url, { headers: { Accept: 'text/calendar' }, cache: 'no-store' })
  } catch {
    throw new Error('Sem conexão com a agenda (internet ou rede da empresa).')
  }
  if (r.status === 404 || r.status === 410)
    throw new Error('Endereço não encontrado. Se você redefiniu o endereço secreto no Google, cole o novo.')
  if (r.status === 401 || r.status === 403) throw new Error('O Google recusou o acesso. A empresa pode ter desativado o endereço secreto.')
  if (!r.ok) throw new Error(`A agenda respondeu com erro ${r.status}.`)
  const texto = await r.text()
  if (!texto.includes('BEGIN:VCALENDAR')) throw new Error('Esse endereço não devolveu uma agenda. Confira se copiou o endereço no formato iCal.')
  return texto
}

function mascarar(url: string): string {
  try {
    const u = new URL(url)
    const caminho = u.pathname
    return `${u.host}${caminho.slice(0, 18)}…${caminho.slice(-8)}`
  } catch {
    return '…'
  }
}

async function sincronizarAgenda(id: number): Promise<void> {
  const db = banco()
  const a = db.select().from(agendas).where(eq(agendas.id, id)).get()
  if (!a) return
  try {
    const texto = await baixar(a.url)
    const hoje = Date.now()
    const { ocorrencias } = lerAgenda(texto, new Date(hoje - JANELA_ANTES), new Date(hoje + JANELA_DEPOIS))
    db.transaction(() => {
      db.delete(eventos).where(eq(eventos.agendaId, id)).run()
      for (const o of ocorrencias)
        db.insert(eventos)
          .values({ agendaId: id, ...o, participantes: JSON.stringify(o.participantes) })
          .run()
      db.update(agendas).set({ ultimaSincronizacao: agora(), erro: null }).where(eq(agendas.id, id)).run()
    })
  } catch (e) {
    db.update(agendas)
      .set({ erro: String((e as Error)?.message ?? e) })
      .where(eq(agendas.id, id))
      .run()
  }
}

let sincronizando: Promise<void> | null = null

export function sincronizarTudo(): Promise<void> {
  if (sincronizando) return sincronizando
  sincronizando = (async () => {
    const ativas = banco().select({ id: agendas.id }).from(agendas).where(eq(agendas.ativa, true)).all()
    for (const { id } of ativas) await sincronizarAgenda(id)
    aoMudar()
  })().finally(() => {
    sincronizando = null
  })
  return sincronizando
}

// ───────────────────── consultas ─────────────────────

type LinhaEvento = typeof eventos.$inferSelect

function paraEvento(e: LinhaEvento, cor: string): Evento {
  const ligada = banco()
    .select({ id: reunioes.id })
    .from(reunioes)
    .where(eq(reunioes.eventoChave, e.chave))
    .orderBy(desc(reunioes.inicio))
    .get()
  return {
    id: e.id,
    agendaId: e.agendaId,
    chave: e.chave,
    titulo: e.titulo,
    inicio: e.inicio,
    fim: e.fim,
    diaInteiro: e.diaInteiro,
    local: e.local,
    linkReuniao: e.linkReuniao,
    participantes: JSON.parse(e.participantes) as Participante[],
    recusado: e.recusado,
    corAgenda: cor,
    reuniaoId: ligada?.id ?? null
  }
}

function eventosEntre(de: string, ate: string, incluirTodos = false): Evento[] {
  const ativas = banco().select().from(agendas).where(eq(agendas.ativa, true)).all()
  if (!ativas.length) return []
  const cores = new Map(ativas.map((a) => [a.id, a.cor]))
  const linhas = banco()
    .select()
    .from(eventos)
    .where(and(inArray(eventos.agendaId, [...cores.keys()]), lte(eventos.inicio, ate), gte(eventos.fim, de)))
    .orderBy(asc(eventos.inicio))
    .all()
  // a mesma reunião pode aparecer em duas agendas: mostra uma vez
  const vistos = new Set<string>()
  return linhas
    .filter((e) => incluirTodos || (!e.diaInteiro && !e.recusado))
    .filter((e) => {
      const k = `${e.chave}`
      if (vistos.has(k)) return false
      vistos.add(k)
      return true
    })
    .map((e) => paraEvento(e, cores.get(e.agendaId) ?? 'azul'))
}

export function eventoPorId(id: number): Evento | null {
  const e = banco().select().from(eventos).where(eq(eventos.id, id)).get()
  if (!e) return null
  const a = banco().select({ cor: agendas.cor }).from(agendas).where(eq(agendas.id, e.agendaId)).get()
  return paraEvento(e, a?.cor ?? 'azul')
}

export function eventoPorChave(chave: string): Evento | null {
  const e = banco().select().from(eventos).where(eq(eventos.chave, chave)).get()
  return e ? eventoPorId(e.id) : null
}

/** A reunião da agenda que está acontecendo (ou começa nos próximos 10 min). */
export function eventoAgora(momento = Date.now()): Evento | null {
  const de = new Date(momento).toISOString()
  const ate = new Date(momento + 10 * 60 * 1000).toISOString()
  const candidatos = eventosEntre(de, ate).filter((e) => new Date(e.fim).getTime() > momento)
  if (!candidatos.length) return null
  // prefere quem tem link de reunião e começou/começa mais perto de agora
  const pontos = (e: Evento) => (e.linkReuniao ? 0 : 1e9) + Math.abs(new Date(e.inicio).getTime() - momento)
  return candidatos.sort((a, b) => pontos(a) - pontos(b))[0]
}

// ───────────────────── avisos ─────────────────────

const avisados = new Set<string>()
const perguntados = new Set<number>()
const abertos = new Set<Notification>() // mantém a notificação viva até o clique

function notificar(titulo: string, corpo: string, aoClicar: () => void): void {
  if (!Notification.isSupported()) return
  const n = new Notification({ title: titulo, body: corpo })
  abertos.add(n)
  n.on('click', () => {
    abertos.delete(n)
    aoClicar()
  })
  n.on('close', () => abertos.delete(n))
  n.show()
}

function verificarAvisos(): void {
  if (!acoes) return
  const cfg = obterConfiguracoes()
  const momento = Date.now()
  const gravando = acoes.gravacaoAtual()

  if (cfg.avisarReunioes) {
    const limite = new Date(momento + cfg.minutosAviso * 60 * 1000 + 30 * 1000).toISOString()
    for (const e of eventosEntre(new Date(momento - 60 * 1000).toISOString(), limite)) {
      const comeca = new Date(e.inicio).getTime()
      if (avisados.has(e.chave) || comeca < momento - 60 * 1000 || comeca > new Date(limite).getTime()) continue
      avisados.add(e.chave)
      if (gravando) continue
      const min = Math.round((comeca - momento) / 60000)
      notificar(
        e.titulo,
        `${min > 0 ? `Começa em ${min} min` : 'Começando agora'} — clique para ${e.linkReuniao ? 'entrar e gravar' : 'gravar'}`,
        () => {
          if (e.linkReuniao) void shell.openExternal(e.linkReuniao)
          if (!acoes?.gravacaoAtual()) acoes?.gravarEvento(e.id)
        }
      )
    }
  }

  if (cfg.perguntarAoTerminar && gravando && !perguntados.has(gravando)) {
    const r = banco().select({ chave: reunioes.eventoChave }).from(reunioes).where(eq(reunioes.id, gravando)).get()
    const e = r?.chave ? eventoPorChave(r.chave) : null
    if (e && momento > new Date(e.fim).getTime() + 2 * 60 * 1000) {
      perguntados.add(gravando)
      notificar(`${e.titulo} terminou`, 'Ainda gravando — clique para parar a gravação', () => acoes?.pararGravacao())
    }
  }
}

// ───────────────────── início e API ─────────────────────

export function prepararAgenda(eventos_: {
  mudou: () => void
  gravarEvento: (eventoId: number) => void
  pararGravacao: () => void
  gravacaoAtual: () => number | null
}): void {
  aoMudar = eventos_.mudou
  acoes = eventos_
  void sincronizarTudo()
  setInterval(() => void sincronizarTudo(), SINCRONIZAR_A_CADA)
  setInterval(verificarAvisos, 30 * 1000)
  setTimeout(verificarAvisos, 5000)
}

export const agendaApi: AgendaApi = {
  async listarAgendas() {
    return banco()
      .select()
      .from(agendas)
      .orderBy(agendas.id)
      .all()
      .map(
        (a): Agenda => ({
          id: a.id,
          nome: a.nome,
          cor: a.cor,
          ativa: a.ativa,
          ultimaSincronizacao: a.ultimaSincronizacao,
          erro: a.erro,
          urlMascarada: mascarar(a.url),
          eventos: banco().select({ id: eventos.id }).from(eventos).where(eq(eventos.agendaId, a.id)).all().length
        })
      )
  },

  async adicionarAgenda(nome, url) {
    const endereco = normalizarUrl(url)
    const texto = await baixar(endereco) // confere antes de salvar
    let nomeFinal = String(nome ?? '').trim()
    if (!nomeFinal) nomeFinal = lerAgenda(texto, new Date(), new Date()).nome ?? 'Minha agenda'
    const a = banco().insert(agendas).values({ nome: nomeFinal.slice(0, 80), url: endereco }).returning().get()
    await sincronizarAgenda(a.id)
    aoMudar()
    return (await agendaApi.listarAgendas()).find((x) => x.id === a.id)!
  },

  async editarAgenda(id, dados) {
    const p: Partial<typeof agendas.$inferInsert> = {}
    if (dados.nome !== undefined) p.nome = String(dados.nome).trim().slice(0, 80) || 'Agenda'
    if (dados.cor !== undefined) p.cor = String(dados.cor)
    if (dados.ativa !== undefined) p.ativa = !!dados.ativa
    banco().update(agendas).set(p).where(eq(agendas.id, id)).run()
    if (dados.ativa) await sincronizarAgenda(id)
    aoMudar()
  },

  async removerAgenda(id) {
    banco().delete(agendas).where(eq(agendas.id, id)).run()
    aoMudar()
  },

  sincronizar: () => sincronizarTudo(),

  async eventos(de, ate, incluirTodos) {
    return eventosEntre(String(de), String(ate), !!incluirTodos)
  },

  async eventoAgora() {
    return eventoAgora()
  },

  async entrar(eventoId) {
    const e = eventoPorId(eventoId)
    if (e?.linkReuniao) await shell.openExternal(e.linkReuniao)
  }
}
