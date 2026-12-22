import { useMemo, useState } from 'react'
import { istante } from '../../../nucleo/calendario'
import * as F from '../../../nucleo/formati'
import { elimina, ripristina, salva, salvaImpostazioni } from '../../../dati/archivio'
import { useCollezione, useImpostazioni } from '../../../dati/hooks'
import { fileUtili } from '../fileUtili'
import { annoAccademico, FERIE_ANNUE, ferieUsate, nomeAnnoAccademico } from '../../turni/ferie'
import type { Collegamento, EsameOLezione } from '../../../dati/modello'
import { Campo, Foglio, mostraAvviso } from '../../../interfaccia/componenti'
import { IconaArticolo, IconaAttestato, IconaCalcolatrice, IconaCappello, IconaEuro, IconaImpostazioni, IconaLavagna, IconaLibro, IconaLogbook, IconaMicroscopio, IconaCalendario } from '../../../interfaccia/icone'
import { assegnazioneDelMese } from '../../turni/assegnazioni'
import { areaDelMese, MESI_PER_ROTAZIONE, TITOLI_AREA } from '../../turni/rotazione'
import { chiaveGiorno, giornoDaChiave, oggi, perId } from '../../turni/supporto'
import { creditiAnno } from '../../studio/logica'
import { ANNI_PREDEFINITI, annoDiCorso, conteggi, eConcluso, statoTassa } from '../logica'

const dataBreve = (giorno: string) => {
  const g = giornoDaChiave(giorno)
  return g ? F.dataBreve(istante(g.anno, g.mese, g.giorno, 12)) : giorno
}

/** Specializzazione: anno di corso, rotazione e un riquadro per ogni sezione. */
export function Specializzazione() {
  const fileTurni = (useCollezione('allegati') ?? []).filter((a) => a.collegatoA === 'file-turni').sort((a, b) => b.creatoIl - a.creatoIl)
  const giornate = useCollezione('ferie')
  const diario = (useCollezione('diarioTurni') ?? []).filter((d) => d.imparato || d.approfondire || d.risorse?.length)
  const numeroFileUtili = fileUtili(useCollezione('allegati') ?? []).length
  const impostazioni = useImpostazioni()
  const procedure = useCollezione('procedure')
  const esami = useCollezione('esami')
  const corsi = useCollezione('corsi')
  const journal = useCollezione('journalClub')
  const prossimoJournal = (journal ?? []).filter((j) => !j.presentato && j.giorno >= chiaveGiorno(oggi())).sort((a, b) => a.giorno.localeCompare(b.giorno))[0]
  const tasse = useCollezione('tasse')
  const periodi = useCollezione('periodiRotazione')
  const assegnazioni = useCollezione('assegnazioni')
  const sedi = useCollezione('sedi')
  const collegamenti = useCollezione('collegamenti')
  const [modificaLink, setModificaLink] = useState<{ record?: Collegamento } | undefined>()

  const g0 = oggi()
  const oggiChiave = chiaveGiorno(g0)
  const anni = impostazioni?.anniSpecializzazione ?? ANNI_PREDEFINITI
  const anno = annoDiCorso(impostazioni?.inizioSpecializzazione, oggiChiave, anni)
  const area = periodi ? areaDelMese(periodi, g0.anno, g0.mese) : undefined
  const ospedale = assegnazioni ? assegnazioneDelMese(assegnazioni, g0.anno, g0.mese) : undefined
  const nomeOspedale = ospedale ? perId(sedi).get(ospedale.periodo.sedeId)?.nome : undefined
  const c = useMemo(() => conteggi(procedure ?? []), [procedure])
  const prossimo = (tipo: string): EsameOLezione | undefined =>
    [...(esami ?? [])].filter((e) => e.tipo === tipo && !eConcluso(e, oggiChiave)).sort((a, b) => a.giorno.localeCompare(b.giorno))[0]
  const prossimoEsame = prossimo('esame'), prossimaLezione = prossimo('lezione'), prossimaRiunione = prossimo('riunione')
  const daPagare = (tasse ?? []).filter((t) => t.stato !== 'pagato')
  const totaleDaPagare = daPagare.reduce((s, t) => s + t.importoCent, 0)
  const statoPeggiore = daPagare.map((t) => statoTassa(t, oggiChiave)).sort((a, b) => ['scaduta', 'inScadenza', 'daPagare'].indexOf(a) - ['scaduta', 'inScadenza', 'daPagare'].indexOf(b))[0]
  const link = [...(collegamenti ?? [])].sort((a, b) => a.ordine - b.ordine || a.titolo.localeCompare(b.titolo))

  return (
    <div className="schermata">
      <header className="intestazione">
        <div>
          {anno && <div className="sopratitolo">{anno}° anno di {anni}</div>}
          <h1 className="titolo-grande">Specializzazione</h1>
        </div>
        <div className="riga-azioni">
          <a className="pulsante tondo" href="#/specializzazione/impostazioni" aria-label="Impostazioni della specializzazione"><IconaImpostazioni dimensione={18} /></a>
        </div>
      </header>

      {impostazioni && !impostazioni.inizioSpecializzazione && (
        <div className="scheda" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
          <span>Imposta il mese di inizio: calcolo da solo l'anno di corso.</span>
          <a className="pulsante primario" href="#/specializzazione/impostazioni">Imposta</a>
        </div>
      )}

      <div className="tessere">
        <a className="tessera" href="#/turni" style={{ color: 'var(--testo)' }}>
          <span className="secondario piccolo">Rotazione</span>
          <span style={{ fontWeight: 700, fontSize: 16 }}>{area ? TITOLI_AREA[area.area] : '—'}</span>
          <span className="secondario piccolo">{area ? `mese ${area.meseDellaRotazione} di ${MESI_PER_ROTAZIONE}` : 'da scegliere nei Turni'}</span>
        </a>
        <a className="tessera" href="#/turni" style={{ color: 'var(--testo)' }}>
          <span className="secondario piccolo">Ospedale</span>
          <span style={{ fontWeight: 700, fontSize: 16 }}>{nomeOspedale ?? '—'}</span>
          <span className="secondario piccolo">{ospedale ? `mese ${ospedale.meseDelPeriodo} di ${ospedale.periodo.mesi}` : 'da scegliere nei Turni'}</span>
        </a>
      </div>

      <div className="sezioni-spec">
        <a className="riquadro-sezione" href="#/specializzazione/logbook">
          <span className="titolo"><span className="icona-sezione quadratino" style={{ color: '#1C7A5C', background: '#E1F2EA' }}><IconaLogbook dimensione={18} /></span>Logbook</span>
          <span className="valore">{c.totale}</span>
          <span className="dettaglio">{c.perRuolo.primo} da 1° operatore{anno && c.perAnno.get(anno) ? ` · ${c.perAnno.get(anno)} quest'anno` : ''}</span>
        </a>
        <a className="riquadro-sezione" href="#/specializzazione/esami">
          <span className="titolo"><span className="icona-sezione quadratino" style={{ color: '#A4472A', background: '#F8E6DF' }}><IconaCappello dimensione={18} /></span>Esami</span>
          <span className="dettaglio">{prossimoEsame ? <><strong style={{ color: 'var(--testo)' }}>{prossimoEsame.titolo}</strong><br />{dataBreve(prossimoEsame.giorno)}</> : 'Nessun esame in programma'}</span>
        </a>
        <a className="riquadro-sezione" href="#/specializzazione/lezioni">
          <span className="titolo"><span className="icona-sezione quadratino" style={{ color: '#2D6AA6', background: '#E3EEF9' }}><IconaLavagna dimensione={18} /></span>Lezioni</span>
          <span className="dettaglio">{prossimaLezione ? <><strong style={{ color: 'var(--testo)' }}>{prossimaLezione.titolo}</strong><br />{dataBreve(prossimaLezione.giorno)}</> : 'Nessuna lezione in programma'}</span>
        </a>
        <a className="riquadro-sezione" href="#/specializzazione/tasse">
          <span className="titolo"><span className="icona-sezione quadratino" style={{ color: '#8A6516', background: '#F7EEDB' }}><IconaEuro dimensione={18} /></span>Tasse {statoPeggiore && statoPeggiore !== 'daPagare' && <span className={`etichetta-tipo colore-${statoPeggiore}`}>{statoPeggiore === 'scaduta' ? 'scaduta' : 'in scadenza'}</span>}</span>
          <span className="valore">{daPagare.length ? F.importo(totaleDaPagare) : '—'}</span>
          <span className="dettaglio">{daPagare.length ? `${daPagare.length} da pagare` : 'Niente da pagare'}</span>
        </a>
        <a className="riquadro-sezione" href="#/specializzazione/calcolatori">
          <span className="titolo"><span className="icona-sezione quadratino" style={{ color: '#534AB7', background: '#ECEAFB' }}><IconaCalcolatrice dimensione={18} /></span>Calcolatori</span>
          <span className="dettaglio">EG e DPP, peso fetale, Bishop, Robson, rischio TEV, β-hCG e altri</span>
        </a>
        <a className="riquadro-sezione" href="#/specializzazione/ecm">
          <span className="titolo"><span className="icona-sezione quadratino" style={{ color: '#1F6E8C', background: '#DDEFF5' }}><IconaAttestato dimensione={18} /></span>Corsi, congressi ed ECM</span>
          <span className="valore">{creditiAnno(corsi ?? [], chiaveGiorno(oggi()).slice(0, 4)) || '—'}</span>
          <span className="dettaglio">crediti ECM nel {chiaveGiorno(oggi()).slice(0, 4)}</span>
        </a>
        <a className="riquadro-sezione" href="#/specializzazione/journal">
          <span className="titolo"><span className="icona-sezione quadratino" style={{ color: '#8C4F7A', background: '#F3E3EE' }}><IconaArticolo dimensione={18} /></span>Journal club</span>
          <span className="dettaglio">{prossimoJournal ? <><strong style={{ color: 'var(--testo)' }}>{prossimoJournal.titolo}</strong><br />{dataBreve(prossimoJournal.giorno)}</> : 'Nessun articolo in programma'}</span>
        </a>
        <a className="riquadro-sezione" href="#/specializzazione/fileturni">
          <span className="titolo"><span className="icona-sezione quadratino" style={{ color: '#3E6E78', background: '#E1EEF0' }}><IconaCalendario dimensione={18} /></span>File dei turni</span>
          <span className="valore">{fileTurni.length || '—'}</span>
          <span className="dettaglio">{fileTurni[0] ? `ultimo: ${fileTurni[0].nome}` : 'Excel e PDF dei turni e delle guardie'}</span>
        </a>
        <a className="riquadro-sezione" href="#/specializzazione/riunioni">
          <span className="titolo"><span className="icona-sezione quadratino" style={{ color: '#8C4F7A', background: '#F3E3EE' }}><IconaLavagna dimensione={18} /></span>Riunioni</span>
          <span className="dettaglio">{prossimaRiunione ? <><strong style={{ color: 'var(--testo)' }}>{prossimaRiunione.titolo}</strong><br />{dataBreve(prossimaRiunione.giorno)}</> : 'Nessuna in programma'}</span>
        </a>
        <a className="riquadro-sezione" href="#/specializzazione/diario">
          <span className="titolo"><span className="icona-sezione quadratino" style={{ color: '#2F4A2A', background: '#E1EEDD' }}><IconaLibro dimensione={18} /></span>Diario dei turni</span>
          <span className="valore">{diario.length || '—'}</span>
          <span className="dettaglio">Cosa ho imparato e cosa approfondire</span>
        </a>
        <a className="riquadro-sezione" href="#/specializzazione/ferie">
          <span className="titolo"><span className="icona-sezione quadratino" style={{ color: '#5E5A54', background: '#ECE9E4' }}><IconaCalendario dimensione={18} /></span>Ferie e malattia</span>
          <span className="valore">{ferieUsate(giornate ?? [], annoAccademico(chiaveGiorno(oggi())))}</span>
          <span className="dettaglio">ferie su {FERIE_ANNUE} nel {nomeAnnoAccademico(annoAccademico(chiaveGiorno(oggi())))}</span>
        </a>
        <a className="riquadro-sezione" href="#/specializzazione/fileutili">
          <span className="titolo"><span className="icona-sezione quadratino" style={{ color: '#6E5A3E', background: '#F0E9DC' }}><IconaLibro dimensione={18} /></span>File utili</span>
          <span className="valore">{numeroFileUtili || '—'}</span>
          <span className="dettaglio">Istruzioni, protocolli e moduli</span>
        </a>
        <a className="riquadro-sezione in-arrivo" href="#/specializzazione/ricerca">
          <span className="titolo"><span className="icona-sezione quadratino" style={{ color: '#6B6862', background: '#EEECE8' }}><IconaMicroscopio dimensione={18} /></span>Ricerca</span>
          <span className="dettaglio">Da sviluppare più avanti</span>
        </a>
      </div>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="intestazione" style={{ alignItems: 'center' }}>
          <h2 className="titolo-sezione">Servizi di ateneo</h2>
          <button type="button" className="link" onClick={() => setModificaLink({})}>Aggiungi</button>
        </div>
        {impostazioni && (
          <div className="matricole">
            <Matricola etichetta="Matricola ospedaliera" valore={impostazioni.matricolaOspedale} onSalva={(v) => void salvaImpostazioni({ matricolaOspedale: v })} />
            <Matricola etichetta="Matricola universitaria" valore={impostazioni.matricolaUniversita} onSalva={(v) => void salvaImpostazioni({ matricolaUniversita: v })} />
          </div>
        )}
        <div className="lista">
          {link.length === 0 && <div className="vuoto piccolo">Aggiungi i link che usi: segreteria online, e-learning, posta…</div>}
          {link.map((l) => (
            <div key={l.id} className="riga" style={{ cursor: 'default' }}>
              <a href={l.url} target="_blank" rel="noreferrer" className="crescente" style={{ color: 'var(--testo)' }}>
                <span style={{ fontWeight: 500 }}>{l.titolo}</span>
                <span className="secondario piccolo" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.url.replace(/^https?:\/\//, '')}</span>
              </a>
              <button type="button" className="link piccolo" onClick={() => setModificaLink({ record: l })}>Modifica</button>
            </div>
          ))}
        </div>
      </section>

      {modificaLink && <FormCollegamento record={modificaLink.record} ordine={link.length} onChiudi={() => setModificaLink(undefined)} />}
    </div>
  )
}

/** Matricola sempre in vista: tocco su "Copia" per incollarla nei moduli, "Modifica" per cambiarla. */
function Matricola({ etichetta, valore, onSalva }: { etichetta: string; valore?: string; onSalva: (v: string | undefined) => void }) {
  const [modifica, setModifica] = useState(!valore)
  const [testo, setTesto] = useState(valore ?? '')
  const conferma = () => { const v = testo.trim(); onSalva(v || undefined); setModifica(!v) }
  return (
    <div className="matricola">
      <span className="secondario piccolo">{etichetta}</span>
      {modifica ? (
        <span className="riga-azioni" style={{ gap: 6, flexWrap: 'nowrap' }}>
          <input value={testo} placeholder="Scrivi la matricola" aria-label={etichetta} onChange={(e) => setTesto(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') conferma() }} />
          <button type="button" className="pillola" disabled={!testo.trim() && !valore} onClick={conferma}>Salva</button>
        </span>
      ) : (
        <span className="riga-azioni" style={{ gap: 6, flexWrap: 'nowrap' }}>
          <strong className="numeri valore-matricola">{valore}</strong>
          <button type="button" className="pillola piccola" onClick={() => void navigator.clipboard?.writeText(valore ?? '').then(() => mostraAvviso(`${etichetta} copiata`))}>Copia</button>
          <button type="button" className="link piccolo" onClick={() => { setTesto(valore ?? ''); setModifica(true) }}>Modifica</button>
        </span>
      )}
    </div>
  )
}

/** Sezione della specializzazione non ancora sviluppata. */
export function SezioneInArrivo({ titolo, testo }: { titolo: string; testo: string }) {
  return (
    <div className="schermata" style={{ maxWidth: 720 }}>
      <header>
        <a href="#/specializzazione" className="piccolo">‹ Specializzazione</a>
        <h1 className="titolo-grande">{titolo}</h1>
      </header>
      <p className="secondario">{testo}</p>
    </div>
  )
}

function FormCollegamento({ record, ordine, onChiudi }: { record?: Collegamento; ordine: number; onChiudi: () => void }) {
  const [titolo, setTitolo] = useState(record?.titolo ?? '')
  const [url, setUrl] = useState(record?.url ?? '')
  const indirizzo = url.trim() && !/^https?:\/\//.test(url.trim()) ? `https://${url.trim()}` : url.trim()
  const valido = titolo.trim() !== '' && /^https?:\/\/[^\s.]+\.[^\s]+$/.test(indirizzo)
  async function conferma() {
    if (!valido) return
    await salva('collegamenti', { ...record, titolo: titolo.trim(), url: indirizzo, categoria: record?.categoria ?? 'ateneo', ordine: record?.ordine ?? ordine })
    onChiudi()
  }
  return (
    <Foglio aperto titolo={record ? 'Collegamento' : 'Nuovo collegamento'} onChiudi={onChiudi}
      azione={<button type="button" className="link" style={{ fontSize: 17, fontWeight: 600 }} disabled={!valido} onClick={() => void conferma()}>Salva</button>}>
      <div className="modulo">
        <Campo etichetta="Nome"><input value={titolo} placeholder="es. Segreteria online" onChange={(e) => setTitolo(e.target.value)} /></Campo>
        <Campo etichetta="Indirizzo"><input value={url} placeholder="es. https://…" inputMode="url" autoCapitalize="off" spellCheck={false} onChange={(e) => setUrl(e.target.value)} /></Campo>
        {record && (
          <button type="button" className="pulsante pericolo"
            onClick={() => void elimina('collegamenti', record.id).then(() => { onChiudi(); mostraAvviso(`Eliminato: ${record.titolo}`, () => void ripristina('collegamenti', record.id)) })}>
            Elimina
          </button>
        )}
      </div>
    </Foglio>
  )
}
