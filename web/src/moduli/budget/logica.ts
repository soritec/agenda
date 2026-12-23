import { compensoDi } from '../turni/amt'
import type { CategoriaBudget, Movimento, ObiettivoRisparmio, Ricorrente, Tassa, Turno } from '../../dati/modello'
import { componenti, giornoDi } from '../../nucleo/calendario'
import { chiaveGiorno, giornoDaChiave } from '../turni/supporto'
import { tipoTurnoDa } from '../turni/tipi'

export type TipoMovimento = 'entrata' | 'uscita'
/** Anche i soldi messi da parte e quelli ripresi dai risparmi: non sono né entrate né uscite. */
export type TipoVoce = TipoMovimento | 'risparmio' | 'prelievo'
export const CATEGORIA_RISPARMI = 'risparmi'

/** Categorie di partenza (id fissi, così due dispositivi non creano doppioni). L'utente può modificarle e aggiungerne. */
export const CATEGORIE_PREDEFINITE: Omit<CategoriaBudget, 'id' | 'creatoIl' | 'modificatoIl' | 'ordine'>[] = [
  { nome: 'Stipendio', tipo: 'entrata', colore: '#1D9E75' },
  { nome: 'Sostituzioni MMG', tipo: 'entrata', colore: '#5DCAA5', extra: true },
  { nome: 'Libera professione', tipo: 'entrata', colore: '#0F6E56', extra: true },
  { nome: 'Altre entrate', tipo: 'entrata', colore: '#97C459' },
  { nome: 'Casa', tipo: 'uscita', colore: '#85B7EB' },
  { nome: 'Spesa', tipo: 'uscita', colore: '#5DCAA5' },
  { nome: 'Trasporti', tipo: 'uscita', colore: '#B4B2A9' },
  { nome: 'Salute', tipo: 'uscita', colore: '#F0997B' },
  { nome: 'Svago', tipo: 'uscita', colore: '#ED93B1' },
  { nome: 'Abbonamenti', tipo: 'uscita', colore: '#FAC775' },
  { nome: 'Congressi e corsi', tipo: 'uscita', colore: '#AFA9EC', lavoro: true },
  { nome: 'Libri', tipo: 'uscita', colore: '#7F77DD', lavoro: true },
  { nome: 'Ordine e ENPAM', tipo: 'uscita', colore: '#534AB7', lavoro: true },
  { nome: 'Assicurazione professionale', tipo: 'uscita', colore: '#CECBF6', lavoro: true },
  { nome: 'Tasse universitarie', tipo: 'uscita', colore: '#3C3489', lavoro: true },
  { nome: 'Altre uscite', tipo: 'uscita', colore: '#D3D1C7' },
]
/**
 * Profili diversi da quello principale (es. chi studia all'estero): le categorie di partenza sono queste.
 * Quelle di lavoro del profilo principale, se mai usate, si tolgono.
 */
export const CATEGORIE_STUDENTE: Omit<CategoriaBudget, 'id' | 'creatoIl' | 'modificatoIl' | 'ordine'>[] = [
  { nome: 'Paghetta', tipo: 'entrata', colore: '#1D9E75' },
  { nome: 'Regali', tipo: 'entrata', colore: '#5DCAA5' },
  { nome: 'Rimborsi', tipo: 'entrata', colore: '#0F6E56' },
  { nome: 'Lavoretti', tipo: 'entrata', colore: '#97C459' },
  { nome: 'Borsa di studio', tipo: 'entrata', colore: '#3B6D11' },
  { nome: 'Altre entrate', tipo: 'entrata', colore: '#C0DD97' },
  { nome: 'Casa', tipo: 'uscita', colore: '#85B7EB' },
  { nome: 'Spesa', tipo: 'uscita', colore: '#5DCAA5' },
  { nome: 'Trasporti', tipo: 'uscita', colore: '#B4B2A9' },
  { nome: 'Uscite e cene', tipo: 'uscita', colore: '#ED93B1' },
  { nome: 'Università e libri', tipo: 'uscita', colore: '#AFA9EC' },
  { nome: "Voli per l'Italia", tipo: 'uscita', colore: '#F0997B' },
  { nome: 'Telefono', tipo: 'uscita', colore: '#FAC775' },
  { nome: 'Vestiti e cura', tipo: 'uscita', colore: '#F4C0D1' },
  { nome: 'Abbonamenti', tipo: 'uscita', colore: '#EF9F27' },
  { nome: 'Salute', tipo: 'uscita', colore: '#F5C4B3' },
  { nome: 'Altre uscite', tipo: 'uscita', colore: '#D3D1C7' },
]
export const idPredefinita = (nome: string) => `predefinita-${nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-')}`

/** Importo scritto dall'utente ("45", "45,50", "1.234,5", "12.5") → centesimi. */
export function centesimiDa(testo: string): number | undefined {
  let t = testo.trim().replace(/€/g, '').replace(/\s/g, '')
  if (!t) return undefined
  if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
  const n = Number(t)
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : undefined
}

/**
 * Aggiunta veloce: "Spesa 45", "Sostituzione 180", "45 farmacia". L'importo è il numero nel testo;
 * la categoria è quella il cui nome inizia con una delle parole (altrimenti nessuna); il resto diventa la nota.
 */
export function leggiMovimentoVeloce(testo: string, categorie: CategoriaBudget[]): { importoCent?: number; categoria?: CategoriaBudget; nota?: string } {
  const numero = testo.match(/(\d[\d.,]*)\s*€?/)
  const importoCent = numero ? centesimiDa(numero[1]!) : undefined
  const resto = (numero ? testo.replace(numero[0], ' ') : testo).replace(/\s+/g, ' ').trim()
  const parole = resto.toLowerCase().split(' ').filter((p) => p.length >= 3)
  const simili = (a: string, b: string) => {
    let i = 0
    while (i < a.length && a[i] === b[i]) i++
    return a.startsWith(b) || b.startsWith(a) || i >= Math.max(4, Math.min(a.length, b.length) - 2)
  }
  const nomi = (c: CategoriaBudget) => c.nome.toLowerCase().split(/\s+/).filter((n) => n.length >= 3)
  const categoria = categorie.find((c) => parole.some((p) => nomi(c).some((n) => simili(n, p))))
  const usate = categoria ? parole.filter((p) => !nomi(categoria).some((n) => simili(n, p))) : parole
  const nota = categoria ? resto.split(' ').filter((p) => usate.includes(p.toLowerCase())).join(' ') : resto
  return { importoCent, categoria, nota: nota || undefined }
}

const meseDi = (giorno: string) => giorno.slice(0, 7)
const ultimoGiorno = (anno: number, mese: number) => new Date(Date.UTC(anno, mese, 0)).getUTCDate()

/** Giorno in cui cade una ricorrente nel mese dato (o undefined se quel mese non vale). */
export function giornoNelMese(r: Ricorrente, mese: string): string | undefined {
  const inizio = giornoDaChiave(r.inizio)
  if (!inizio || mese < meseDi(r.inizio) || (r.fine && mese > r.fine) || r.saltati?.includes(mese)) return undefined
  const [anno, m] = mese.split('-').map(Number) as [number, number]
  if (r.frequenza === 'anno' && m !== inizio.mese) return undefined
  return chiaveGiorno({ anno, mese: m, giorno: Math.min(inizio.giorno, ultimoGiorno(anno, m)) })
}

/** Una voce del budget: movimento salvato, volta di una ricorrente o compenso di un turno. */
export interface Voce {
  chiave: string
  origine: 'movimento' | 'ricorrente' | 'turno' | 'tassa' | 'casa' | 'amt'
  id: string
  tipo: TipoVoce
  importoCent: number
  giorno: string
  categoriaId?: string
  titolo: string
  daIncassare?: boolean
  /** Voci AMT: i turni compresi nel pagamento. */
  turni?: string[]
  obiettivoId?: string
  /** Risparmio/prelievo che sposta soldi da/verso "Ti restano". */
  colMese?: boolean
}

export interface DatiBudget {
  categorie: CategoriaBudget[]
  movimenti: Movimento[]
  ricorrenti: Ricorrente[]
  turni?: Turno[]
  /** Tariffa oraria dei turni AMT: calcola il compenso di quelli in cui non è scritto a mano. */
  tariffaAmtCent?: number
  giornoPagamentoAmt?: number
  tasse?: Tassa[]
  obiettivi?: ObiettivoRisparmio[]
  /** Voci calcolate da altre sezioni (es. la Casa: affitto, bills, quote delle coinquiline). */
  altreVoci?: (mese: string) => Voce[]
}

const tipoDa = (t: string): TipoVoce => (t === 'entrata' || t === 'risparmio' || t === 'prelievo' ? t : 'uscita')
const titoloRisparmio = (t: TipoVoce) => (t === 'risparmio' ? 'Messo da parte' : t === 'prelievo' ? 'Ripreso dai risparmi' : undefined)

/** Categoria delle entrate da turni (compenso scritto nel turno): sostituzioni MMG o libera professione. */
const categoriaTurno = (t: Turno) => idPredefinita(t.tipo === 'sostituzioneMMG' ? 'Sostituzioni MMG' : 'Libera professione')

/**
 * Giorno in cui una tassa toglie i soldi: la scadenza, anche se è già segnata pagata prima;
 * se è stata pagata dopo, il giorno del pagamento. Senza scadenza conta solo quando è pagata.
 */
function giornoTassa(t: Tassa): string | undefined {
  const pagata = t.stato === 'pagato' ? t.pagatoIl : undefined
  if (!t.scadenza) return pagata
  return pagata && pagata > t.scadenza ? pagata : t.scadenza
}

/** Giorno in cui si ricevono i turni AMT fatti nel mese dato: il mese successivo, il giorno scelto (predefinito 27). */
export function giornoPagamentoAmt(meseLavorato: string, giorno: number | undefined): string {
  const [anno, mese] = spostaMese(meseLavorato, 1).split('-').map(Number) as [number, number]
  return chiaveGiorno({ anno, mese, giorno: Math.min(Math.max(1, giorno ?? GIORNO_PAGAMENTO_AMT), ultimoGiorno(anno, mese)) })
}
export const GIORNO_PAGAMENTO_AMT = 27

/**
 * Turni AMT pagati nel mese dato, cioè quelli fatti nel mese prima: una voce sola da incassare.
 * Quelli già incassati insieme (`incassoId`) sono nel loro movimento; quelli segnati pagati a mano fanno una voce a parte.
 */
function vociAmt(d: DatiBudget, mese: string): Voce[] {
  const lavorato = spostaMese(mese, -1)
  const movimenti = new Set(d.movimenti.map((m) => m.id))
  const turni = (d.turni ?? []).filter((t) => tipoTurnoDa(t.tipo) === 'amt' && meseDi(chiaveGiorno(giornoDi(t.inizio))) === lavorato
    && !(t.incassoId && movimenti.has(t.incassoId)) && compensoDi(t, d.tariffaAmtCent))
  const nomeMese = MESI[Number(lavorato.slice(5)) - 1]!
  return [false, true].flatMap((pagati): Voce[] => {
    const gruppo = turni.filter((t) => (t.stato === 'pagato' && !t.incassoId) === pagati)
    if (gruppo.length === 0) return []
    return [{
      chiave: `amt:${lavorato}:${pagati ? 'pagati' : 'attesi'}`, origine: 'amt', id: lavorato, tipo: 'entrata', turni: gruppo.map((t) => t.id),
      importoCent: gruppo.reduce((s, t) => s + (compensoDi(t, d.tariffaAmtCent) ?? 0), 0), giorno: giornoPagamentoAmt(lavorato, d.giornoPagamentoAmt),
      categoriaId: idPredefinita('Libera professione'), titolo: `AMT di ${nomeMese} · ${gruppo.length === 1 ? '1 turno' : `${gruppo.length} turni`}`, daIncassare: !pagati,
    }]
  })
}
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre']

/** AMT dei mesi prima di `mese` la cui data di pagamento è passata senza incasso. */
export const amtInRitardo = (d: DatiBudget, mese: string, oggi: string): Voce[] =>
  Array.from({ length: 12 }, (_, i) => vociAmt(d, spostaMese(mese, -1 - i))).flat().filter((v) => v.daIncassare && v.giorno <= oggi)

/** Tutte le voci di un mese ("2026-10"). */
export function vociDelMese(d: DatiBudget, mese: string): Voce[] {
  const nomi = new Map(d.categorie.map((c) => [c.id, c.nome]))
  const voci: Voce[] = []
  for (const m of d.movimenti) {
    if (meseDi(m.giorno) !== mese) continue
    voci.push({ chiave: `m:${m.id}`, origine: 'movimento', id: m.id, tipo: tipoDa(m.tipo), importoCent: m.importoCent, giorno: m.giorno, categoriaId: m.categoriaId, titolo: m.nota || titoloRisparmio(tipoDa(m.tipo)) || nomi.get(m.categoriaId) || 'Movimento', daIncassare: m.daIncassare, obiettivoId: m.obiettivoId, colMese: m.colMese })
  }
  for (const r of d.ricorrenti) {
    const giorno = giornoNelMese(r, mese)
    if (!giorno) continue
    voci.push({ chiave: `r:${r.id}:${mese}`, origine: 'ricorrente', id: r.id, tipo: tipoDa(r.tipo), importoCent: r.importoCent, giorno, categoriaId: r.categoriaId, titolo: r.descrizione || titoloRisparmio(tipoDa(r.tipo)) || nomi.get(r.categoriaId) || 'Fisso', obiettivoId: r.obiettivoId, colMese: r.colMese })
  }
  for (const t of d.turni ?? []) {
    if (tipoTurnoDa(t.tipo) === 'amt' || !t.compensoCent) continue
    const giorno = chiaveGiorno(giornoDi(t.inizio))
    if (meseDi(giorno) !== mese) continue
    voci.push({ chiave: `t:${t.id}`, origine: 'turno', id: t.id, tipo: 'entrata', importoCent: t.compensoCent, giorno, categoriaId: categoriaTurno(t), titolo: nomi.get(categoriaTurno(t)) ?? 'Compenso turno', daIncassare: t.stato !== 'pagato' })
  }
  voci.push(...vociAmt(d, mese))
  // Le tasse universitarie (sezione Specializzazione) contano come uscite, senza riscriverle qui.
  for (const t of d.tasse ?? []) {
    const giorno = giornoTassa(t)
    if (!giorno || meseDi(giorno) !== mese) continue
    voci.push({ chiave: `k:${t.id}`, origine: 'tassa', id: t.id, tipo: 'uscita', importoCent: t.importoCent, giorno, categoriaId: idPredefinita('Tasse universitarie'), titolo: t.descrizione })
  }
  voci.push(...(d.altreVoci?.(mese) ?? []))
  return voci.sort((a, b) => b.giorno.localeCompare(a.giorno) || a.titolo.localeCompare(b.titolo))
}

export interface Riepilogo {
  /** Messo da parte meno ripreso, nel mese (fino a oggi). Non entra in "Ti restano". */
  risparmiatoCent: number
  /** Parte di risparmiatoCent che è uscita dai (o rientrata nei) soldi del mese. */
  spostatoCent: number
  entrateCent: number
  extraCent: number
  usciteCent: number
  restoCent: number
  daIncassare: Voce[]
  /** Uscite per categoria, dalla più grande. */
  perCategoria: { categoria: CategoriaBudget; cent: number; tettoCent?: number }[]
}

/**
 * Riepilogo del mese. Le voci future (dopo `oggi`) e quelle da incassare non entrano nei totali:
 * le future sono "scadenze", le da incassare stanno nel loro elenco.
 */
export function riepilogo(d: DatiBudget, mese: string, oggi: string): Riepilogo {
  const categorie = new Map(d.categorie.map((c) => [c.id, c]))
  const voci = vociDelMese(d, mese)
  const contano = voci.filter((v) => v.giorno <= oggi && !v.daIncassare)
  const entrate = contano.filter((v) => v.tipo === 'entrata')
  const uscite = contano.filter((v) => v.tipo === 'uscita')
  const somma = (l: Voce[]) => l.reduce((s, v) => s + v.importoCent, 0)
  const perCat = new Map<string, number>()
  for (const v of uscite) perCat.set(v.categoriaId ?? '', (perCat.get(v.categoriaId ?? '') ?? 0) + v.importoCent)
  const conTetto = d.categorie.filter((c) => c.tipo === 'uscita' && c.tettoCent && !perCat.has(c.id))
  return {
    entrateCent: somma(entrate),
    extraCent: somma(entrate.filter((v) => categorie.get(v.categoriaId ?? '')?.extra)),
    usciteCent: somma(uscite),
    risparmiatoCent: somma(contano.filter((v) => v.tipo === 'risparmio')) - somma(contano.filter((v) => v.tipo === 'prelievo')),
    // Solo i risparmi presi dai soldi del mese (e i prelievi rimessi nel mese) cambiano "Ti restano".
    restoCent: somma(entrate) - somma(uscite) - (somma(contano.filter((v) => v.tipo === 'risparmio' && v.colMese)) - somma(contano.filter((v) => v.tipo === 'prelievo' && v.colMese))),
    spostatoCent: somma(contano.filter((v) => v.tipo === 'risparmio' && v.colMese)) - somma(contano.filter((v) => v.tipo === 'prelievo' && v.colMese)),
    daIncassare: voci.filter((v) => v.daIncassare),
    perCategoria: [
      ...[...perCat].map(([id, cent]) => ({ categoria: categorie.get(id) ?? { id, nome: 'Senza categoria', tipo: 'uscita', colore: '#D3D1C7', ordine: 999, creatoIl: 0, modificatoIl: 0 }, cent, tettoCent: categorie.get(id)?.tettoCent })),
      ...conTetto.map((c) => ({ categoria: c, cent: 0, tettoCent: c.tettoCent })),
    ].sort((a, b) => b.cent - a.cent || a.categoria.ordine - b.categoria.ordine),
  }
}

/** Mese "2026-10" spostato di n mesi. */
export function spostaMese(mese: string, n: number): string {
  const [a, m] = mese.split('-').map(Number) as [number, number]
  const t = a * 12 + (m - 1) + n
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`
}

/** Uscite in arrivo nei prossimi `giorni`: fissi, movimenti con data futura e tasse universitarie. */
export function prossimeScadenze(d: DatiBudget, oggi: string, giorni = 120): { chiave: string; giorno: string; titolo: string; importoCent: number; link: string }[] {
  const g = giornoDaChiave(oggi)!
  const limite = chiaveGiorno(giornoDi(Date.UTC(g.anno, g.mese - 1, g.giorno + giorni, 12)))
  const out: { chiave: string; giorno: string; titolo: string; importoCent: number; link: string }[] = []
  const mesi = Array.from({ length: Math.ceil(giorni / 28) + 1 }, (_, i) => spostaMese(meseDi(oggi), i))
  for (const mese of mesi) {
    // Le tasse da pagare si aggiungono qui sotto (anche quelle già scadute).
    for (const v of vociDelMese({ ...d, turni: [], tasse: d.tasse?.filter((t) => t.stato === 'pagato') }, mese)) {
      if (v.tipo === 'uscita' && v.giorno > oggi && v.giorno <= limite) out.push({ chiave: v.chiave, giorno: v.giorno, titolo: v.titolo, importoCent: v.importoCent, link: '#/budget' })
    }
  }
  for (const t of d.tasse ?? []) {
    if (t.stato !== 'pagato' && t.scadenza && t.scadenza <= limite) out.push({ chiave: `tassa:${t.id}`, giorno: t.scadenza, titolo: t.descrizione, importoCent: t.importoCent, link: '#/specializzazione/tasse' })
  }
  return out.sort((a, b) => a.giorno.localeCompare(b.giorno))
}

/** Giorno di oggi in ora italiana. */
export const oggiChiave = () => { const c = componenti(Date.now()); return chiaveGiorno(c) }

/** Primo mese con dati (movimenti o ricorrenti), per sommare i risparmi da sempre. */
function primoMese(d: DatiBudget, oggi: string): string {
  const mesi = [...d.movimenti.map((m) => m.giorno.slice(0, 7)), ...d.ricorrenti.map((r) => r.inizio.slice(0, 7))]
  return mesi.length ? mesi.reduce((a, b) => (a < b ? a : b)) : oggi.slice(0, 7)
}

/**
 * Quanto resta dai mesi precedenti (entrate − uscite − messo da parte, mese per mese, fino a quello prima di `mese`):
 * è la base da cui parte "Ti restano", come i risparmi che si accumulano.
 */
export function riportoDaiMesiPrima(d: DatiBudget, mese: string, oggi: string): number {
  let totale = 0
  let m = primoMese(d, oggi)
  for (let i = 0; m < mese && i < 600; i++, m = spostaMese(m, 1)) totale += riepilogo(d, m, oggi).restoCent
  return totale
}

/**
 * Risparmi accumulati fino a oggi: totale e per obiettivo (messo da parte − ripreso).
 * Per ogni obiettivo con una data: quanto mettere da parte al mese per arrivarci.
 */
export function statoRisparmi(d: DatiBudget, oggi: string) {
  let totale = 0
  const perObiettivo = new Map<string, number>()
  for (let mese = primoMese(d, oggi); mese <= oggi.slice(0, 7); mese = spostaMese(mese, 1)) {
    for (const v of vociDelMese({ ...d, turni: [], tasse: [] }, mese)) {
      if ((v.tipo !== 'risparmio' && v.tipo !== 'prelievo') || v.giorno > oggi) continue
      const segno = v.tipo === 'risparmio' ? 1 : -1
      totale += segno * v.importoCent
      if (v.obiettivoId) perObiettivo.set(v.obiettivoId, (perObiettivo.get(v.obiettivoId) ?? 0) + segno * v.importoCent)
    }
  }
  const obiettivi = (d.obiettivi ?? []).map((o) => {
    const raccolto = perObiettivo.get(o.id) ?? 0
    const mancano = Math.max(0, o.importoCent - raccolto)
    const mesiRimasti = o.entro ? Math.max(1, (Number(o.entro.slice(0, 4)) - Number(oggi.slice(0, 4))) * 12 + Number(o.entro.slice(5, 7)) - Number(oggi.slice(5, 7)) + 1) : undefined
    return { obiettivo: o, raccoltoCent: raccolto, mancanoCent: mancano, alMeseCent: mesiRimasti && mancano ? Math.ceil(mancano / mesiRimasti / 100) * 100 : undefined }
  })
  return { totaleCent: totale, obiettivi }
}

/**
 * Entrate attese guardando un mese: quelle da incassare (anche AMT in ritardo) e le entrate fisse non ancora arrivate,
 * che dal loro giorno contano da sole. Nel mese di oggi si vedono anche quelle del mese dopo.
 */
export function entrateAttese(d: DatiBudget, mese: string, oggi: string): Voce[] {
  const mesi = mese === meseDi(oggi) ? [mese, spostaMese(mese, 1)] : [mese]
  const attese = mesi.flatMap((m) => vociDelMese(d, m).filter((v) => (m === mese && v.daIncassare)
    || (v.giorno > oggi && (v.origine === 'amt' ? v.daIncassare : v.origine === 'ricorrente' && v.tipo === 'entrata'))))
  return [...amtInRitardo(d, mese, oggi), ...attese].sort((a, b) => a.giorno.localeCompare(b.giorno))
}
