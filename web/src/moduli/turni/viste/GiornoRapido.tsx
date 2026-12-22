import { Fragment, useMemo, useState } from 'react'
import { aggiungiGiorni, istante } from '../../../nucleo/calendario'
import * as F from '../../../nucleo/formati'
import { salva } from '../../../dati/archivio'
import { useCollezione } from '../../../dati/hooks'
import type { ModelloTurno, Turno } from '../../../dati/modello'
import { Avviso, Foglio, mostraAvviso } from '../../../interfaccia/componenti'
import { IconaAvanti, IconaIndietro } from '../../../interfaccia/icone'
import { avvisi } from '../controlli'
import { sedeDaNome, sediProposte } from '../sedi'
import { SceltaSede } from './SceltaSede'
import { aggiungiSmonti, eliminaTurno, segnaGiornate, togliGiornata } from '../smonto'
import { intervallo, intervalloTuttoIlGiorno } from '../orari'
import { TIPI_GIORNATA, TIPI_TURNO, TITOLI_GIORNATA, TITOLI_TIPO_TURNO, tipoGiornataDa, tipoTurnoDa, type TipoGiornata, type TipoTurno } from '../tipi'
import { chiaveGiorno, classeSigla, coloreDi, datiDa, giornoDaChiave, orarioDaMinuti, perId, siglaTurno, testoColleghi, titoloTurno, turniPerGiorno } from '../supporto'

/** Ordine dei gruppi di turni tipo nel pannello: prima i più usati. */
const ORDINE_GRUPPI: TipoTurno[] = ['amt', 'guardiaDiurna', 'guardiaNotturna', 'reparto', 'ambulatorio', 'ecografia', 'salaOperatoria',
  ...TIPI_TURNO.filter((t) => !['amt', 'guardiaDiurna', 'guardiaNotturna', 'reparto', 'ambulatorio', 'ecografia', 'salaOperatoria'].includes(t))]

/**
 * Pannello di un giorno: si aggiunge un turno con un tocco sul turno tipo, si segnano le giornate
 * (ferie, riposo…) e si passa al giorno prima o dopo senza tornare alla griglia.
 */
export function GiornoRapido({ giorno, onCambia, onChiudi }: { giorno: string | undefined; onCambia: (g: string) => void; onChiudi: () => void }) {
  const turni = useCollezione('turni')
  const modelli = useCollezione('modelliTurno')
  const giornate = useCollezione('ferie')
  const sedi = useCollezione('sedi')
  const [filtro, setFiltro] = useState('')
  /** Turno AMT scelto: prima di aggiungerlo si chiede la sede di quel giorno. */
  const [amt, setAmt] = useState<{ modello: ModelloTurno; giorno: string }>()
  /** Turno AMT già inserito di cui si sta cambiando la sede. */
  const [cambiaSede, setCambiaSede] = useState<string>()
  const [salvando, setSalvando] = useState(false)
  const proposteSedi = useMemo(() => sediProposte(sedi ?? [], turni ?? [], modelli ?? []), [sedi, turni, modelli])
  const g = giorno ? giornoDaChiave(giorno) : undefined

  const mappaModelli = useMemo(() => perId(modelli), [modelli])
  const delGiorno = useMemo(() => (giorno ? turniPerGiorno(turni ?? []).get(giorno) ?? [] : []), [turni, giorno])
  const giornata = (giornate ?? []).find((x) => x.giorno === giorno)
  const malato = tipoGiornataDa(giornata?.tipo ?? 'riposo') === 'malattia'
  const gruppi = useMemo(() => {
    const testo = filtro.trim().toLowerCase()
    const elenco = [...(modelli ?? [])]
      .filter((m) => !testo || m.sigla.toLowerCase().includes(testo) || m.nome.toLowerCase().includes(testo))
      .sort((a, b) => a.ordine - b.ordine || a.nome.localeCompare(b.nome))
    return ORDINE_GRUPPI.map((tipo) => ({ tipo, voci: elenco.filter((m) => tipoTurnoDa(m.tipo) === tipo) })).filter((x) => x.voci.length > 0)
  }, [modelli, filtro])
  const sovrapposti = useMemo(() => {
    const tutti = (turni ?? []).map(datiDa)
    return delGiorno.filter((t) => avvisi(datiDa(t), tutti).length > 0).map((t) => titoloTurno(t, mappaModelli))
  }, [delGiorno, turni, mappaModelli])

  if (!g || !giorno) return <Foglio aperto={false} titolo="" onChiudi={onChiudi}>{null}</Foglio>
  const mezzogiorno = istante(g.anno, g.mese, g.giorno, 12)

  async function sedeDelTurno(t: Turno, nome: string) {
    await salva('turni', { ...t, sedeId: await sedeDaNome(nome) })
    setCambiaSede(undefined)
    mostraAvviso(`Sede: ${nome}`, () => void salva('turni', t))
  }

  async function aggiungiAmt(sede: string) {
    if (!amt || salvando) return
    setSalvando(true)
    try { await aggiungi(amt.modello, await sedeDaNome(sede), sede); setAmt(undefined) } finally { setSalvando(false) }
  }

  async function aggiungi(m: ModelloTurno, sedeId = m.sedeId, sede = '') {
    if (!g) return
    const orari = m.tuttoIlGiorno ? intervalloTuttoIlGiorno(g) : intervallo(g, m.minutoInizio, m.minutoFine)
    const nuovo = await salva('turni', {
      ...orari, tipo: m.tipo, tuttoIlGiorno: m.tuttoIlGiorno, stato: 'pianificato', sedeId, modelloId: m.id, origine: 'manuale',
    })
    await aggiungiSmonti([nuovo])
    mostraAvviso(`Aggiunto: ${m.nome}${sede ? ` · ${sede}` : ''} · ${F.dataBreve(mezzogiorno)}`, () => void eliminaTurno(nuovo.id))
  }

  async function cambiaGiornata(tipo: TipoGiornata) {
    if (!giorno) return
    if (giornata && tipoGiornataDa(giornata.tipo) === tipo) {
      const annulla = await togliGiornata(giornata)
      mostraAvviso(`Tolto: ${TITOLI_GIORNATA[tipo]}`, () => void annulla())
      return
    }
    const annulla = await segnaGiornate([giorno], tipo)
    if (giornata || tipo === 'malattia') mostraAvviso(`Segnato: ${TITOLI_GIORNATA[tipo]}`, () => void annulla())
  }

  const sposta = (n: number) => onCambia(chiaveGiorno(aggiungiGiorni(g, n)))

  return (
    <Foglio aperto titolo={F.dataEstesa(mezzogiorno)} onChiudi={onChiudi}
      azione={<button type="button" className="link" style={{ fontSize: 17, fontWeight: 600 }} onClick={onChiudi}>Fine</button>}>
      <div className="giorno-rapido" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="navigazione-giorno">
          <button type="button" className="pulsante" onClick={() => sposta(-1)}><IconaIndietro dimensione={16} /> Giorno prima</button>
          <button type="button" className="pulsante" onClick={() => sposta(1)}>Giorno dopo <IconaAvanti dimensione={16} /></button>
        </div>

        {(delGiorno.length > 0 || giornata) && (
          <div className="lista">
            {giornata && (
              <div className="riga" style={{ cursor: 'default' }}>
                <span className={`etichetta-giornata g-${tipoGiornataDa(giornata.tipo)}`}>{TITOLI_GIORNATA[tipoGiornataDa(giornata.tipo)]}</span>
                <span className="crescente" />
                <button type="button" className="elimina-riga" aria-label={`Togli ${TITOLI_GIORNATA[tipoGiornataDa(giornata.tipo)]}`}
                  onClick={() => void cambiaGiornata(tipoGiornataDa(giornata.tipo))}>×</button>
              </div>
            )}
            {delGiorno.map((t) => {
              const nome = titoloTurno(t, mappaModelli)
              const eAmt = tipoTurnoDa(t.tipo) === 'amt'
              const sede = (sedi ?? []).find((s) => s.id === t.sedeId)?.nome
              return (
                <Fragment key={t.id}>
                <div className="riga" style={{ cursor: 'default' }}>
                  <a href={`#/turni/${t.id}`} style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 10, color: 'var(--testo)' }}>
                    <span className={`${classeSigla(t.tipo, coloreDi(t, mappaModelli))}${malato ? ' saltato' : ''}`}>{siglaTurno(t, mappaModelli)}</span>
                    <span className="crescente">
                      <span style={{ fontWeight: 500 }}>{nome}</span>
                      <span className="secondario piccolo numeri">{malato ? 'Non fatto per malattia' : t.tuttoIlGiorno ? 'Tutto il giorno' : `${F.ora(t.inizio)} – ${F.ora(t.fine)}`}</span>
                      {testoColleghi(t) && <span className="secondario piccolo" style={{ whiteSpace: 'pre-line' }}>{testoColleghi(t)}</span>}
                    </span>
                  </a>
                  {eAmt && sede && <button type="button" className="pillola" aria-label={`Sede: ${sede}. Cambia`} aria-expanded={cambiaSede === t.id} onClick={() => setCambiaSede(cambiaSede === t.id ? undefined : t.id)}>{sede}</button>}
                  <button type="button" className="elimina-riga" aria-label={`Elimina ${nome}`}
                    onClick={() => void eliminaTurno(t.id).then((annulla) => mostraAvviso(`Eliminato: ${nome}`, () => void annulla()))}>×</button>
                </div>
                {eAmt && sedi && (!sede || cambiaSede === t.id) && (
                  <div className="riga" style={{ cursor: 'default' }}>
                    <SceltaSede titolo={sede ? 'Cambia sede' : 'In quale sede?'} proposte={proposteSedi} attuale={sede} onScegli={(n) => void sedeDelTurno(t, n)} onAnnulla={sede ? () => setCambiaSede(undefined) : undefined} />
                  </div>
                )}
                </Fragment>
              )
            })}
          </div>
        )}
        {sovrapposti.length > 0 && <Avviso>Attenzione: {sovrapposti.join(', ')} si sovrappone a un altro turno.</Avviso>}

        <div className="gruppo-titolo">Giornata</div>
        <div className="scelte-rapide">
          {TIPI_GIORNATA.map((tipo) => (
            <button key={tipo} type="button" className={`scelta-rapida giornata g-${tipo}`} aria-pressed={giornata ? tipoGiornataDa(giornata.tipo) === tipo : false}
              onClick={() => void cambiaGiornata(tipo)}
              style={giornata && tipoGiornataDa(giornata.tipo) === tipo ? { borderColor: 'var(--primario)', borderWidth: 2 } : undefined}>
              <span className={`pallino-giornata g-${tipo}`} />
              <span className="nome">{TITOLI_GIORNATA[tipo]}</span>
            </button>
          ))}
        </div>

        <div className="gruppo-titolo">Aggiungi turno</div>
        {(modelli ?? []).length > 8 && (
          <input value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Cerca sigla o nome (es. E pom)"
            style={{ minHeight: 40, padding: '8px 12px', borderRadius: 10, border: '1px solid var(--linea-forte)', background: 'var(--superficie)' }} />
        )}
        {(modelli ?? []).length === 0 && (
          <span className="secondario piccolo">Non hai ancora turni tipo: aggiungili da <a href="#/turni/impostazioni" onClick={onChiudi}>Turni tipo e sedi</a>.</span>
        )}
        {gruppi.map(({ tipo, voci }) => (
          <div key={tipo} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span className="secondario piccolo">{TITOLI_TIPO_TURNO[tipo]}</span>
            <div className="scelte-rapide">
              {voci.map((m) => (
                <button key={m.id} type="button" className="scelta-rapida" aria-pressed={tipo === 'amt' ? amt?.modello.id === m.id && amt.giorno === giorno : undefined}
                  style={amt?.modello.id === m.id && amt.giorno === giorno ? { borderColor: 'var(--primario)' } : undefined}
                  onClick={() => (tipo === 'amt' ? setAmt({ modello: m, giorno }) : void aggiungi(m))}>
                  <span className={classeSigla(m.tipo, m.colore)} style={{ minWidth: 34 }}>{m.sigla}</span>
                  <span className="nome">
                    {m.nome}
                    {!m.tuttoIlGiorno && <span className="orario numeri" style={{ display: 'block' }}>{orarioDaMinuti(m.minutoInizio)} – {orarioDaMinuti(m.minutoFine)}</span>}
                  </span>
                </button>
              ))}
            </div>
            {tipo === 'amt' && amt && amt.giorno === giorno && (
              <div className="scheda">
                <SceltaSede key={amt.modello.id} titolo={`${amt.modello.nome}: tocca la sede e lo aggiungo`} disabilitato={salvando} attuale={(sedi ?? []).find((s) => s.id === amt.modello.sedeId)?.nome}
                  proposte={proposteSedi} senza="Aggiungi senza sede" onScegli={(n) => void aggiungiAmt(n)} onAnnulla={() => setAmt(undefined)} />
              </div>
            )}
          </div>
        ))}

        <a className="pulsante" href={`#/turni/nuovi?mese=${giorno.slice(0, 7)}&giorni=${giorno}`} onClick={onChiudi}>
          Più giorni insieme o orario personalizzato
        </a>
      </div>
    </Foglio>
  )
}
