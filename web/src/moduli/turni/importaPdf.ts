/**
 * Lettura dei turni dai file PDF ed Excel della scuola (tabelle mensili), senza intelligenza artificiale.
 * Riceve i pezzi di testo con la loro posizione (da pdf.js) e cerca il nome dell'utente in due forme di tabella:
 * - nome nelle caselle (es. guardie: colonne "… G" / "… N", righe = giorni) → la sigla viene dall'intestazione;
 * - nome nell'intestazione (es. una colonna per persona) → la sigla è scritta nella casella del giorno;
 * - griglia del mese (una riga per persona, intestazione "2L 3M 4M…") → le sigle sono nelle caselle della riga.
 * Logica pura: l'utente conferma sempre prima che i turni vengano salvati.
 */

export interface PezzoTesto { testo: string; x: number; y: number; larghezza: number; pagina: number; /** Casella di Excel: `larghezza` è quella vera della casella, non del testo. */ casella?: boolean }
export interface TurnoLetto {
  /** "2026-11-17" */
  giorno: string
  sigla: string
  /** Intestazione della colonna da cui viene (per mostrarla nella conferma); vuota nella griglia del mese. */
  colonna: string
  /** Giornata senza turno (griglia del mese: RIPCO, F). */
  giornata?: 'riposo' | 'ferie'
  /** Sigla com'è scritta nel file, se diversa da `sigla`. */
  nelFile?: string
  /** Griglia del mese: turno solo di mattina o solo di pomeriggio. */
  fascia?: 'M' | 'P'
  /** Chi altro ha lo stesso turno quel giorno, secondo il file. */
  colleghi?: string[]
}

export const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre']
const RIGA_GIORNO = /^(lun|mar|mer|gio|ven|sab|dom)[a-zì]*\.?\s+(\d{1,2})$/i
/** Sigle che non sono turni (lo smonto lo segna già l'app dopo la notte). */
const DA_SALTARE = new Set(['smo', 'smonto', '-', '–', '/'])
/** Intestazione di una colonna della griglia del mese, es. "12G". */
const GIORNO_GRIGLIA = /^(\d{1,2})\s*[lmgvsd]$/i
/** Griglia del mese: sigle con un altro nome nell'app (la legenda del file è diversa da quella del vademecum). */
const SIGLE_GRIGLIA: Record<string, string> = { agi: 'Agiap', rgi: 'Rg', ros: 'R', pu: 'P', fisio: 'F', ar: 'A', rho: 'Rh', preric: 'PR', 'e pome': 'E pom' }
/** Sigle in cui contano le maiuscole: "cons" è il consultorio, "CONS" le consulenze genetiche. */
const SIGLE_ESATTE: Record<string, string> = { cons: 'Cs' }
const GIORNATE_GRIGLIA: Record<string, 'riposo' | 'ferie'> = { ripco: 'riposo', f: 'ferie' }

export const normalizza = (t: string) =>
  t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').replace(/[.\s]+$/, '').trim()

/** Mese della tabella ("2026-11") dal primo "Novembre 2026" trovato. */
export function meseDelFile(pezzi: PezzoTesto[]): string | undefined {
  for (const p of pezzi) {
    const m = normalizza(p.testo).match(new RegExp(`\\b(${MESI.join('|')})\\s+(\\d{4})\\b`))
    if (m) return `${m[2]}-${String(MESI.indexOf(m[1]!) + 1).padStart(2, '0')}`
  }
  return undefined
}

const GUARDIE: Record<string, string> = { g: 'giorno', gg: 'giorno', gsp: 'giorno', n: 'notte', gn: 'notte', nsp: 'notte' }
/** Durante una guardia interessa solo chi è in triage: chi è in sala parto (GSP, NSP) non si segna tra i colleghi. */
const IN_SALA_PARTO = new Set(['gsp', 'nsp'])
/** La sigla di un collega corrisponde al proprio turno? Guardie: stesso orario e collega in triage; il resto: stessa sigla. */
function stessoTurno(mia: string, collega: string): boolean {
  const a = normalizza(mia), b = normalizza(collega)
  return GUARDIE[a] ? GUARDIE[a] === GUARDIE[b] && !IN_SALA_PARTO.has(b) : a === b
}

/** "ROSSI" → "Rossi"; i nomi già scritti con le minuscole restano come sono. */
const nomePulito = (t: string) => {
  const s = t.replace(/\s+/g, ' ').trim()
  return s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (_, p: string, l: string) => p + l.toUpperCase()) : s
}
/** Un nome di persona: comincia con una lettera, almeno tre caratteri, niente numeri né sigle note. */
const sembraNome = (t: string) => /^\p{L}[\p{L}\s.'’-]{2,}$/u.test(t.trim()) && !DA_SALTARE.has(normalizza(t))

function conColleghi(t: TurnoLetto, nomi: string[]): TurnoLetto {
  const unici = [...new Map(nomi.map((n) => [normalizza(n), nomePulito(n)])).values()].sort((a, b) => a.localeCompare(b))
  return unici.length && !t.giornata ? { ...t, colleghi: unici } : t
}

interface Casella { testo: string; x: number; centro: number }

/** Righe della pagina (stessa altezza), con i pezzi vicini uniti in una casella. */
function righe(pezzi: PezzoTesto[]): Casella[][] {
  const ordinati = [...pezzi].sort((a, b) => a.y - b.y || a.x - b.x)
  const gruppi: PezzoTesto[][] = []
  for (const p of ordinati) {
    const ultimo = gruppi[gruppi.length - 1]
    if (ultimo && Math.abs(ultimo[0]!.y - p.y) <= 3) ultimo.push(p)
    else gruppi.push([p])
  }
  return gruppi.map((g) => {
    const caselle: { testo: string; x: number; fine: number }[] = []
    for (const p of g.sort((a, b) => a.x - b.x)) {
      const c = caselle[caselle.length - 1]
      if (c && p.x - c.fine < 6) { c.testo += (p.x - c.fine > 1 ? ' ' : '') + p.testo; c.fine = p.x + p.larghezza }
      else caselle.push({ testo: p.testo, x: p.x, fine: p.x + p.larghezza })
    }
    return caselle.map((c) => ({ testo: c.testo.trim(), x: c.x, centro: (c.x + c.fine) / 2 })).filter((c) => c.testo)
  })
}

/** Righe di testo di tutte le pagine di un PDF, una casella per ogni blocco separato. */
export const righeDelPdf = (pezzi: PezzoTesto[]): string[][] =>
  [...new Set(pezzi.map((p) => p.pagina))].flatMap((n) => righe(pezzi.filter((p) => p.pagina === n)).map((r) => r.map((c) => c.testo)))

/** Colonne dei giorni della griglia del mese: `inizio` è il bordo sinistro del giorno 1 (la sua intestazione può mancare). */
function colonneGriglia(pezzi: PezzoTesto[]): { y: number; inizio: number; passo: number; ultimo: number } | undefined {
  const letti = pezzi.flatMap((p) => {
    const m = p.testo.trim().match(GIORNO_GRIGLIA)
    return m ? [{ n: Number(m[1]), centro: p.x + p.larghezza / 2, y: p.y }] : []
  })
  const prima = letti[0]
  const stessaRiga = letti.filter((l) => prima && Math.abs(l.y - prima.y) <= 3).sort((a, b) => a.n - b.n)
  if (!prima || stessaRiga.length < 5) return undefined
  const a = stessaRiga[0]!
  const z = stessaRiga[stessaRiga.length - 1]!
  const passo = (z.centro - a.centro) / (z.n - a.n)
  return { y: prima.y, inizio: a.centro - (a.n - 0.5) * passo, passo, ultimo: z.n }
}

/** Griglia del mese: ogni giorno ha più caselle (mattina, pomeriggio…); pezzi uguali nello stesso giorno sono un turno solo. */
function turniDellaGriglia(pezzi: PezzoTesto[], griglia: NonNullable<ReturnType<typeof colonneGriglia>>, cercati: Set<string>, mese: string): TurnoLetto[] {
  const turni: TurnoLetto[] = []
  /** Turni di una riga: per ogni giorno e sigla, le caselle occupate (0 = mattina, 1 = pomeriggio, 2 = la terza). */
  const rigaDi = (y: number) => {
    const out = new Map<string, { t: TurnoLetto; caselle: Set<number> }>()
    for (const p of pezzi) {
      if (p.x < griglia.inizio || Math.abs(p.y - y) > 3) continue
      const n = Math.floor((p.x - griglia.inizio) / griglia.passo) + 1
      const scritta = p.testo.trim()
      const k = normalizza(scritta)
      if (n > griglia.ultimo || k === 'x' || DA_SALTARE.has(k)) continue
      const sigla = SIGLE_ESATTE[scritta] ?? SIGLE_GRIGLIA[k] ?? scritta
      const giorno = `${mese}-${String(n).padStart(2, '0')}`
      const chiave = `${giorno}|${normalizza(sigla)}`
      const voce = out.get(chiave) ?? { t: { giorno, sigla, colonna: '', giornata: GIORNATE_GRIGLIA[k], ...(sigla !== scritta ? { nelFile: scritta } : {}) }, caselle: new Set<number>() }
      const casellaA = (x: number) => Math.min(2, Math.max(0, Math.floor(((x - griglia.inizio - (n - 1) * griglia.passo) / griglia.passo) * 3)))
      // In Excel una casella unita copre più parti del giorno; nel PDF si conosce solo il testo, e conta il suo centro.
      const centro = p.x + p.larghezza / 2
      for (let c = casellaA(p.casella ? p.x + 1 : centro); c <= casellaA(p.casella ? p.x + p.larghezza - 1 : centro); c++) voce.caselle.add(c)
      out.set(chiave, voce)
    }
    return [...out.values()]
  }
  const fasciaDi = (t: TurnoLetto, c: Set<number>): 'M' | 'P' | undefined =>
    t.giornata || GUARDIE[normalizza(t.sigla)] ? undefined : c.has(0) ? (c.size === 1 ? 'M' : undefined) : c.has(1) ? 'P' : undefined
  for (const nome of pezzi.filter((p) => p.x < griglia.inizio && p.y > griglia.y && cercati.has(normalizza(p.testo)))) {
    // Gli altri nomi stanno nella stessa colonna del proprio (allineati a sinistra o al centro).
    const centro = nome.x + nome.larghezza / 2
    const altri = pezzi
      .filter((p) => p.x < griglia.inizio && p.y > griglia.y && Math.abs(p.y - nome.y) > 3 && !cercati.has(normalizza(p.testo)) && sembraNome(p.testo)
        && (Math.abs(p.x - nome.x) <= 4 || Math.abs(p.x + p.larghezza / 2 - centro) <= 4))
      .map((p) => ({ nome: p.testo, turni: rigaDi(p.y).filter((v) => !v.t.giornata) }))
    for (const { t, caselle } of rigaDi(nome.y)) {
      // Insieme solo nella stessa parte della giornata: chi è di mattina non è con chi è di pomeriggio. Le guardie durano tutto il turno.
      const insieme = altri.filter((x) => x.turni.some((v) => v.t.giorno === t.giorno && stessoTurno(t.sigla, v.t.sigla)
        && (GUARDIE[normalizza(t.sigla)] || [...v.caselle].some((c) => caselle.has(c)))))
      const fascia = fasciaDi(t, caselle)
      turni.push(conColleghi(fascia ? { ...t, fascia } : t, insieme.map((x) => x.nome)))
    }
  }
  return turni
}

/** Turni dell'utente (`nomi`: come compare nei file, anche più varianti) trovati nelle tabelle. */
export function leggiTurni(pezzi: PezzoTesto[], nomi: string[]): { mese?: string; turni: TurnoLetto[] } {
  const mese = meseDelFile(pezzi)
  const cercati = new Set(nomi.map(normalizza).filter(Boolean))
  if (!mese || cercati.size === 0) return { mese, turni: [] }
  const turni: TurnoLetto[] = []
  const pagine = [...new Set(pezzi.map((p) => p.pagina))]
  for (const pagina of pagine) {
    const griglia = colonneGriglia(pezzi.filter((p) => p.pagina === pagina))
    if (griglia) { turni.push(...turniDellaGriglia(pezzi.filter((p) => p.pagina === pagina), griglia, cercati, mese)); continue }
    let intestazione: Casella[] | undefined
    let precedente: Casella[] | undefined
    for (const riga of righe(pezzi.filter((p) => p.pagina === pagina))) {
      const giorno = riga[0]?.testo.match(RIGA_GIORNO)
      if (!giorno) { precedente = riga; intestazione = undefined; continue }
      // L'intestazione è la riga (con almeno due caselle) appena sopra il primo giorno della tabella.
      if (!intestazione) intestazione = precedente && precedente.length >= 2 ? precedente : undefined
      precedente = riga
      if (!intestazione) continue
      const colonne = intestazione.filter((c) => c.centro > riga[0]!.x + 40 || c.x > riga[0]!.x + 20)
      const n = Number(giorno[2])
      if (n < 1 || n > 31) continue
      const chiave = `${mese}-${String(n).padStart(2, '0')}`
      const colonnaDi = (c: Casella) => {
        let scelta: Casella | undefined
        for (const col of colonne) if (col.x - 6 <= c.centro) scelta = col
        return scelta
      }
      /** Sigla di una colonna con i nomi nelle caselle: l'ultima parola se corta (G, N, GSP…), altrimenti tutta l'intestazione. */
      const siglaColonna = (col: Casella) => {
        const ultima = col.testo.trim().split(/\s+/).pop() ?? ''
        return ultima.length <= 4 && /^[A-Za-z]+$/.test(ultima) ? ultima.toUpperCase() : col.testo
      }
      const sigleIn = (c: Casella) => c.testo.split(/[\s,+/]+/).filter((s) => s && !DA_SALTARE.has(normalizza(s)))
      const altreCaselle = riga.slice(1).flatMap((c) => { const col = colonnaDi(c); return col && !cercati.has(normalizza(col.testo)) && !cercati.has(normalizza(c.testo)) ? [{ c, col }] : [] })
      for (const c of riga.slice(1)) {
        const col = colonnaDi(c)
        if (!col) continue
        if (cercati.has(normalizza(col.testo))) {
          // Una colonna per persona: nella casella c'è la sigla.
          for (const s of sigleIn(c)) {
            turni.push(conColleghi({ giorno: chiave, sigla: s, colonna: col.testo },
              altreCaselle.filter((x) => sembraNome(x.col.testo) && sigleIn(x.c).some((y) => stessoTurno(s, y))).map((x) => x.col.testo)))
          }
        } else if (cercati.has(normalizza(c.testo))) {
          // Nome nella casella: la sigla viene dall'intestazione, i colleghi dalle altre colonne dello stesso turno.
          const sigla = siglaColonna(col)
          turni.push(conColleghi({ giorno: chiave, sigla, colonna: col.testo },
            altreCaselle.filter((x) => sembraNome(x.c.testo) && stessoTurno(sigla, siglaColonna(x.col))).map((x) => x.c.testo)))
        }
      }
    }
  }
  const visti = new Set<string>()
  return { mese, turni: turni.filter((t) => { const k = `${t.giorno}|${normalizza(t.sigla)}`; if (visti.has(k)) return false; visti.add(k); return true }).sort((a, b) => a.giorno.localeCompare(b.giorno)) }
}

/** Unisce i colleghi trovati in due file per lo stesso turno. */
export function unisciColleghi(a: string[] = [], b: string[] = []): string[] | undefined {
  const tutti = [...new Map([...a, ...b].map((n) => [normalizza(n), n])).values()]
  return tutti.length ? tutti : undefined
}

/** Turno tipo con la stessa sigla (senza badare a maiuscole, punti e spazi). */
export function modelloPerSigla<T extends { sigla: string }>(sigla: string, modelli: T[]): T | undefined {
  const k = (t: string) => normalizza(t).replace(/[^a-z0-9]/g, '')
  return modelli.find((m) => k(m.sigla) === k(sigla))
}

/** Mese ("2026-11") scritto nel nome del file, es. "Guardie novembre 2026.pdf"; se manca l'anno vale `annoPredefinito`. */
export function meseDelNome(nome: string, annoPredefinito?: number): string | undefined {
  const t = normalizza(nome).replace(/[_\-.]+/g, ' ')
  const m = t.match(new RegExp(`\\b(${MESI.join('|')})\\b(?:\\s+(\\d{4}))?`))
  const anno = m?.[2] ? Number(m[2]) : annoPredefinito
  return m && anno ? `${anno}-${String(MESI.indexOf(m[1]!) + 1).padStart(2, '0')}` : undefined
}
