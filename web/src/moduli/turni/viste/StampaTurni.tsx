import { useMemo, useState } from 'react'
import { aggiungiGiorni, giornoDi, intervalloMese, istante } from '../../../nucleo/calendario'
import { creaIcs, type EventoIcs } from '../../../export/ics'
import { eFestivo } from '../../../nucleo/festivita'
import * as F from '../../../nucleo/formati'
import { useCollezione, useImpostazioni } from '../../../dati/hooks'
import { condividiOScarica, creaPdf, scarica, type CellaPdf, type Colore, type RigaPdf } from '../../../export/pdf'
import type { Turno } from '../../../dati/modello'
import { Avviso } from '../../../interfaccia/componenti'
import { IconaAvanti, IconaIndietro } from '../../../interfaccia/icone'
import { parametroMese } from '../../../interfaccia/navigazione'
import { COLORI_AMT, coloreAmtDa } from '../amt'
import { giorniMalattia, saltato, turniFatti } from '../malattia'
import { calcolaRiepilogo } from '../riepilogo'
import type { GenereScuola } from '../scuola'
import { useVociScuola, VoceScuola } from './VoceScuola'
import { areaDelMese, MESI_PER_ROTAZIONE, TITOLI_AREA } from '../rotazione'
import { ETICHETTE_GIORNATA, minuti, TIPI_GIORNATA, tipoGiornataDa, tipoTurnoDa, TITOLI_GIORNATA, type TipoGiornata, type TipoTurno } from '../tipi'
import { celleMese, chiaveGiorno, classeSigla, coloreDi, datiConSede, datiDa, fasceDelGiorno, giornoDaChiave, oggi, sedeEffettiva, orarioCompatto, perId, siglaTurno, titoloTurno, turniPerGiorno } from '../supporto'

const GIORNI = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom']
const INTESTAZIONI = ['Data', 'Turno', 'Orario', 'Ore', 'Sede', 'Note']

/** Toni chiari dei tipi di turno per il PDF (stessa famiglia di colori dell'app). */
const COLORI_PDF: Record<TipoTurno, Colore> = {
  guardiaNotturna: [214, 223, 238],
  guardiaDiurna: [242, 232, 210],
  reparto: [224, 235, 221],
  ambulatorio: [221, 231, 242],
  sostituzioneMMG: [236, 224, 234],
  amt: COLORI_AMT.corallo.pdf,
  festivo: [244, 224, 214],
  domiciliare: [233, 228, 220],
  ecografia: [216, 236, 233],
  salaOperatoria: [238, 226, 217],
  altro: [238, 236, 232],
}

/** Colori delle giornate senza turno nel PDF. */
const COLORI_GIORNATA: Record<TipoGiornata, Colore> = {
  ferie: [236, 233, 228],
  riposo: [226, 238, 245],
  malattia: [245, 224, 224],
  congresso: [230, 239, 217],
  smontoNotte: [230, 230, 241],
}

/** Impegni della scuola nel PDF: testo nel calendario, sfondo tenue nell'elenco. */
const COLORI_SCUOLA: Record<GenereScuola, { testo: Colore; tenue: Colore }> = {
  journal: { testo: [15, 110, 86], tenue: [221, 240, 233] },
  goi: { testo: [133, 79, 11], tenue: [247, 236, 215] },
  lezione: { testo: [153, 53, 86], tenue: [247, 228, 235] },
  riunione: { testo: [83, 74, 183], tenue: [232, 230, 250] },
}

interface Riga extends RigaPdf {
  chiave: string
  ordine: number
  tipo?: TipoTurno
  coloreAmt?: string
  saltato?: boolean
  giornata?: TipoGiornata
  scuola?: GenereScuola
}

/** Turni del mese impaginati per il foglio A4, con stampa, PDF e condivisione. */
export function StampaTurni({ anno, mese }: { anno: number; mese: number }) {
  const turni = useCollezione('turni')
  const modelli = useCollezione('modelliTurno')
  const sedi = useCollezione('sedi')
  const ferie = useCollezione('ferie')
  const assegnazioni = useCollezione('assegnazioni')
  const periodi = useCollezione('periodiRotazione')
  const impostazioni = useImpostazioni()
  const scuola = useVociScuola(anno, mese)
  const [stato, setStato] = useState<string>()
  const [statoCalendario, setStatoCalendario] = useState<string>()
  const sabatoFestivo = impostazioni?.sabatoFestivo

  const mappaModelli = useMemo(() => perId(modelli), [modelli])
  const mappaSedi = useMemo(() => perId(sedi), [sedi])
  const perGiorno = useMemo(() => turniPerGiorno(turni ?? []), [turni])
  const fasce = useMemo(() => fasceDelGiorno(perGiorno), [perGiorno])
  const qui = parametroMese(anno, mese)
  const delMese = useMemo(() => {
    const { inizio, fine } = intervalloMese(anno, mese)
    return (turni ?? []).filter((t) => t.inizio >= inizio && t.inizio < fine).sort((a, b) => a.inizio - b.inizio)
  }, [turni, anno, mese])
  const giornateMese = useMemo(
    () => new Map((ferie ?? []).filter((f) => f.giorno.startsWith(qui)).map((f) => [f.giorno, tipoGiornataDa(f.tipo)] as const)),
    [ferie, qui],
  )
  const malattia = useMemo(() => giorniMalattia(ferie), [ferie])
  const colorePdf = (t: Turno): Colore => (saltato(t, malattia) ? [238, 236, 232] : tipoTurnoDa(t.tipo) === 'amt' ? COLORI_AMT[coloreAmtDa(coloreDi(t, mappaModelli))].pdf : COLORI_PDF[tipoTurnoDa(t.tipo)])
  const riepilogo = useMemo(() => calcolaRiepilogo(turniFatti(delMese, malattia).map((t) => datiConSede(t, assegnazioni)), anno, mese, { sabatoFestivo }), [delMese, malattia, assegnazioni, anno, mese, sabatoFestivo])

  const nomeMese = F.mese(istante(anno, mese, 1))
  const titolo = `Turni · ${nomeMese.charAt(0).toUpperCase()}${nomeMese.slice(1)}`
  const area = periodi ? areaDelMese(periodi, anno, mese) : undefined
  const sottotitolo = area ? `Rotazione in ${TITOLI_AREA[area.area]} · mese ${area.meseDellaRotazione} di ${MESI_PER_ROTAZIONE}` : undefined

  // Righe: turni e giorni di ferie in ordine di data.
  const righe = useMemo(() => {
    const elenco: Riga[] = delMese.map((t) => {
      const tipo = tipoTurnoDa(t.tipo)
      const nonFatto = saltato(t, malattia)
      const m = nonFatto ? 0 : minuti(datiDa(t))
      return {
        chiave: t.id,
        ordine: t.inizio + (t.tuttoIlGiorno ? (perGiorno.get(chiaveGiorno(giornoDi(t.inizio))) ?? []).findIndex((x) => x.id === t.id) : 0),
        tipo,
        coloreAmt: coloreDi(t, mappaModelli),
        saltato: nonFatto,
        colore: colorePdf(t),
        evidenza: eFestivo(t.inizio, { sabatoFestivo }) ? 'festivo' : undefined,
        celle: [
          F.dataBreve(t.inizio),
          `${fasce.has(t.id) ? `(${fasce.get(t.id)}) ` : ''}${titoloTurno(t, mappaModelli)}${nonFatto ? ' (malattia)' : ''}`,
          t.tuttoIlGiorno ? '' : `${F.ora(t.inizio)} – ${F.ora(t.fine)}`,
          m > 0 ? F.durata(m) : '',
          mappaSedi.get(sedeEffettiva(t, assegnazioni) ?? '')?.nome ?? '',
          t.note ?? '',
        ],
      }
    })
    for (const [g, tipo] of giornateMese) {
      const [a, m, gg] = g.split('-').map(Number)
      const i = istante(a!, m!, gg!, 12)
      elenco.push({ chiave: `giornata-${g}`, ordine: i - 1, colore: COLORI_GIORNATA[tipo], giornata: tipo, celle: [F.dataBreve(i), TITOLI_GIORNATA[tipo], '', '', '', ''] })
    }
    for (const [g, voci] of scuola) {
      const [a, m, gg] = g.split('-').map(Number)
      const i = istante(a!, m!, gg!, 12)
      voci.forEach((v, n) => elenco.push({
        chiave: v.chiave, ordine: istante(a!, m!, gg!) + (v.minuto ?? 0) * 60_000 + n, scuola: v.genere, colore: COLORI_SCUOLA[v.genere].tenue,
        celle: [F.dataBreve(i), `→ ${v.nome}`, v.ora ?? '', '', '', ''],
      }))
    }
    // Stesso giorno: la data compare una volta sola e tra le righe non c'è linea.
    return elenco.sort((x, y) => x.ordine - y.ordine).map((r, i, tutte) => ({
      ...r,
      senzaLinea: tutte[i + 1]?.celle[0] === r.celle[0],
      celle: tutte[i - 1]?.celle[0] === r.celle[0] ? ['', ...r.celle.slice(1)] : r.celle,
    }))
  }, // eslint-disable-next-line react-hooks/exhaustive-deps
  [delMese, perGiorno, malattia, giornateMese, mappaModelli, mappaSedi, sabatoFestivo, assegnazioni, scuola, fasce])

  const caselle = [
    { etichetta: 'ore lavorate', valore: F.durata(riepilogo.minutiTotali) },
    { etichetta: 'turni', valore: String(riepilogo.numeroTurni) },
    { etichetta: 'guardie di giorno', valore: String(riepilogo.guardieGiorno) },
    { etichetta: 'guardie di notte', valore: String(riepilogo.notti) },
    { etichetta: 'festivi', valore: String(riepilogo.turniFestivi) },
    ...(riepilogo.turniAmt > 0 ? [{ etichetta: riepilogo.minutiAmt > 0 ? `AMT, a parte · ${F.durata(riepilogo.minutiAmt)}` : 'turni AMT, a parte', valore: String(riepilogo.turniAmt) }] : []),
    ...TIPI_GIORNATA.map((tipo) => ({ tipo, n: [...giornateMese.values()].filter((x) => x === tipo).length }))
      .filter((x) => x.n > 0)
      .map((x) => ({ etichetta: TITOLI_GIORNATA[x.tipo].toLowerCase(), valore: String(x.n) })),
  ]
  const esclusiAmt = riepilogo.turniAmt > 0 ? 'esclusi i turni AMT' : ''
  const nomeFile = `Turni ${nomeMese}.pdf`

  async function calendario(periodo: 'mese' | 'futuro') {
    const g0 = oggi()
    const { inizio: inizioMese, fine: fineMese } = intervalloMese(anno, mese)
    const daOggi = istante(g0.anno, g0.mese, g0.giorno)
    const dentro = (ms: number) => (periodo === 'mese' ? ms >= inizioMese && ms < fineMese : ms >= daOggi)
    const eventi: EventoIcs[] = turniFatti(turni ?? [], malattia).filter((t) => dentro(t.inizio)).map((t) => ({
      uid: `turno-${t.id}@agenda`,
      titolo: `${siglaTurno(t, mappaModelli)} · ${titoloTurno(t, mappaModelli)}`,
      inizio: t.inizio, fine: t.fine, tuttoIlGiorno: t.tuttoIlGiorno,
      luogo: mappaSedi.get(sedeEffettiva(t, assegnazioni) ?? '')?.nome, note: t.note, modificatoIl: t.modificatoIl,
    }))
    for (const g of ferie ?? []) {
      const gg = giornoDaChiave(g.giorno)
      if (!gg) continue
      const inizio = istante(gg.anno, gg.mese, gg.giorno)
      if (!dentro(inizio)) continue
      const dopo = aggiungiGiorni(gg, 1)
      eventi.push({ uid: `giornata-${g.id}@agenda`, titolo: TITOLI_GIORNATA[tipoGiornataDa(g.tipo)], inizio, fine: istante(dopo.anno, dopo.mese, dopo.giorno), tuttoIlGiorno: true, modificatoIl: g.modificatoIl })
    }
    if (eventi.length === 0) { setStatoCalendario('Non ci sono turni o giornate da esportare in questo periodo.'); return }
    const blob = new Blob([creaIcs(eventi, 'Turni')], { type: 'text/calendar' })
    const nome = periodo === 'mese' ? `Turni ${nomeMese}.ics` : 'Turni da oggi.ics'
    const esito = await condividiOScarica(blob, nome, 'Turni')
    setStatoCalendario(esito === 'scaricato' ? `File "${nome}" scaricato con ${eventi.length} voci: ora aprilo dalla cartella Download con un doppio clic.` : undefined)
  }

  const calendarioPdf: CellaPdf[] = celleMese(anno, mese).map((g) => {
    if (!g) return null
    const k = chiaveGiorno(g)
    const giornata = giornateMese.get(k)
    return {
      giorno: g.giorno,
      festivo: eFestivo(istante(g.anno, g.mese, g.giorno, 12), { sabatoFestivo }),
      giornata: giornata ? { testo: ETICHETTE_GIORNATA[giornata], colore: COLORI_GIORNATA[giornata] } : undefined,
      sigle: (perGiorno.get(k) ?? []).map((t) => ({ testo: `${fasce.has(t.id) ? `(${fasce.get(t.id)}) ` : ''}${siglaTurno(t, mappaModelli)}`, colore: colorePdf(t) })),
      voci: (scuola.get(k) ?? []).map((v) => ({ testo: `${v.nome}${v.ora ? ` ${v.ora}` : ''}`, colore: COLORI_SCUOLA[v.genere].testo })),
    }
  })

  async function pdf(azione: 'condividi' | 'scarica') {
    setStato('Preparo il PDF…')
    try {
      const blob = await creaPdf({
        titolo, sottotitolo, riepilogo: caselle, intestazioni: INTESTAZIONI, calendario: calendarioPdf,
        // La freccia non esiste nel carattere del PDF.
        righe: righe.map((r) => ({ ...r, celle: r.celle.map((c) => c.replace('→', '›')) })),
        colonneGrassetto: [0, 1], colonnaColore: 1, colonneDestra: [3], colonnaNote: 5,
        totaleTabella: ['Totale ore', esclusiAmt, '', F.durata(riepilogo.minutiTotali), '', ''],
        piede: `Agenda · creato ${F.dataEstesa(Date.now())}`,
      })
      if (azione === 'scarica') scarica(blob, nomeFile)
      else await condividiOScarica(blob, nomeFile, titolo)
      setStato(undefined)
    } catch {
      setStato('Non è stato possibile creare il PDF. Riprova.')
    }
  }

  const precedente = mese === 1 ? parametroMese(anno - 1, 12) : parametroMese(anno, mese - 1)
  const successivo = mese === 12 ? parametroMese(anno + 1, 1) : parametroMese(anno, mese + 1)

  return (
    <div className="schermata stampa" style={{ maxWidth: 900 }}>
      <div className="intestazione non-stampare">
        <a href={`#/turni?mese=${qui}`} className="piccolo">‹ Turni</a>
        <div className="riga-azioni">
          <a className="pulsante tondo" href={`#/turni/stampa?mese=${precedente}`} aria-label="Mese precedente"><IconaIndietro dimensione={18} /></a>
          <a className="pulsante tondo" href={`#/turni/stampa?mese=${successivo}`} aria-label="Mese successivo"><IconaAvanti dimensione={18} /></a>
          <button type="button" className="pulsante" onClick={() => window.print()}>Stampa</button>
          <button type="button" className="pulsante" onClick={() => void pdf('scarica')}>Scarica PDF</button>
          {'share' in navigator && <button type="button" className="pulsante primario" onClick={() => void pdf('condividi')}>Condividi</button>}
        </div>
      </div>
      {stato && <div className="non-stampare"><Avviso>{stato}</Avviso></div>}

      <header className="testata-stampa">
        <h1 className="titolo-grande" style={{ fontSize: 28 }}>{titolo}</h1>
        {sottotitolo && <div className="secondario" style={{ fontWeight: 500 }}>{sottotitolo}</div>}
      </header>

      <div className="tessere foglio-stampa">
        {caselle.map((c) => (
          <div key={c.etichetta} className="tessera">
            <span className="valore">{c.valore}</span>
            <span className="secondario piccolo">{c.etichetta}</span>
          </div>
        ))}
      </div>

      <section className="mese foglio-stampa" aria-label="Calendario del mese">
        <div className="giorni-settimana">{GIORNI.map((g) => <span key={g}>{g}</span>)}</div>
        <div className="griglia">
          {celleMese(anno, mese).map((g, i) => {
            if (!g) return <span key={`v${i}`} />
            const k = chiaveGiorno(g)
            const festivo = eFestivo(istante(g.anno, g.mese, g.giorno, 12), { sabatoFestivo })
            return (
              <div key={k} className={`cella${festivo ? ' festivo' : ''}${giornateMese.has(k) ? ` g-${giornateMese.get(k)}` : ''}`} style={{ cursor: 'default', minHeight: 58 }}>
                <span className="testa-cella">
                  <span className="numero" style={{ width: 'auto', height: 22, fontWeight: 600 }}>{g.giorno}</span>
                  {giornateMese.has(k) && <span className={`etichetta-giornata g-${giornateMese.get(k)}`}>{ETICHETTE_GIORNATA[giornateMese.get(k)!]}</span>}
                </span>
                <span className="sigle">
                  {(perGiorno.get(k) ?? []).map((t) => (
                    <span key={t.id} className="turno-mini">
                      <span className={`${classeSigla(t.tipo, coloreDi(t, mappaModelli))} barra-turno${malattia.has(k) ? ' saltato' : ''}`}>{fasce.has(t.id) && <small className="fascia">({fasce.get(t.id)})</small>}{siglaTurno(t, mappaModelli)}</span>
                      {orarioCompatto(t) && <span className="orario-mini">{orarioCompatto(t)}</span>}
                    </span>
                  ))}
                  {(scuola.get(k) ?? []).map((v) => <VoceScuola key={v.chiave} voce={v} />)}
                </span>
              </div>
            )
          })}
        </div>
      </section>

      <h2 className="titolo-elenco">{titolo} · elenco</h2>
      <table className="tabella-stampa">
        <thead><tr>{INTESTAZIONI.map((h, i) => <th key={h} style={i === 3 ? { textAlign: 'right' } : undefined}>{h}</th>)}</tr></thead>
        <tbody>
          {righe.length === 0 && <tr><td colSpan={6} className="secondario">Nessun turno in questo mese.</td></tr>}
          {righe.map((r) => (
            <tr key={r.chiave} className={[r.giornata && 'riga-giornata-stampa', r.senzaLinea && 'senza-linea'].filter(Boolean).join(' ') || undefined}>
              <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }} className={r.evidenza === 'festivo' ? 'data-festiva' : undefined}>{r.celle[0]}</td>
              <td style={{ fontWeight: r.scuola ? 500 : 700 }} className={r.scuola ? `testo-scuola s-${r.scuola}` : undefined}>
                {r.tipo && <span className={classeSigla(r.tipo, r.coloreAmt)} style={{ minWidth: 10, width: 10, height: 10, padding: 0, marginRight: 6, verticalAlign: 'middle' }} />}
                {r.giornata && <span className={`pallino-giornata g-${r.giornata}`} style={{ width: 10, height: 10, marginRight: 6, verticalAlign: 'middle' }} />}
                {r.saltato ? <s>{r.celle[1]}</s> : r.celle[1]}
              </td>
              <td className="numeri" style={{ whiteSpace: 'nowrap' }}>{r.celle[2]}</td>
              <td className="numeri" style={{ textAlign: 'right', fontWeight: 600 }}>{r.celle[3]}</td>
              <td>{r.celle[4]}</td>
              <td className="secondario" style={{ fontStyle: 'italic' }}>{r.celle[5]}</td>
            </tr>
          ))}
        </tbody>
        {righe.length > 0 && (
          <tfoot>
            <tr>
              <td colSpan={3} style={{ fontWeight: 700 }}>Totale ore{esclusiAmt && <span className="secondario piccolo" style={{ fontWeight: 400 }}> {esclusiAmt}</span>}</td>
              <td className="numeri" style={{ textAlign: 'right', fontWeight: 700 }}>{F.durata(riepilogo.minutiTotali)}</td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        )}
      </table>

      <p className="secondario piccolo non-stampare">
        Su iPhone, "Condividi" apre il foglio di condivisione (Mail, WhatsApp, File…). "Stampa" permette anche di salvare come PDF.
      </p>

      <section className="scheda modulo non-stampare">
        <h2 className="titolo-sezione">Calendario Apple</h2>
        <p className="secondario" style={{ margin: 0 }}>
          Crea un file con i turni e le giornate (ferie, riposo…). Su Mac il file finisce in Download: aprilo con un doppio clic e scegli il calendario.
          Su iPhone, nel foglio di condivisione scegli <strong>Salva su File</strong>, poi apri il file dall'app File e aggiungi gli eventi.
          Ti conviene creare prima nel Calendario un calendario chiamato "Turni".
        </p>
        <div className="riga-azioni">
          <button type="button" className="pulsante primario" onClick={() => void calendario('mese')}>Turni di {nomeMese}</button>
          <button type="button" className="pulsante" onClick={() => void calendario('futuro')}>Tutti da oggi in poi</button>
        </div>
        {statoCalendario && <Avviso>{statoCalendario}</Avviso>}
      </section>
      <span className="solo-stampa secondario piccolo">Agenda · stampato {F.dataEstesa(Date.now())}</span>
    </div>
  )
}
