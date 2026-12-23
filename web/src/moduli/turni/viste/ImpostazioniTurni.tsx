import { useEffect, useState, type ReactNode } from 'react'
import { elimina, ripristina, salva, salvaImpostazioni, salvaTanti } from '../../../dati/archivio'
import { useCollezione, useImpostazioni } from '../../../dati/hooks'
import type { ModelloTurno, Sede } from '../../../dati/modello'
import { linkGoogleMaps } from '../../../nucleo/viaggio'
import { Campo, Foglio, mostraAvviso } from '../../../interfaccia/componenti'
import { IconaAvanti } from '../../../interfaccia/icone'
import { TIPI_TURNO, TITOLI_TIPO_TURNO, tipoTurnoDa } from '../tipi'
import { GIORNO_PAGAMENTO_AMT } from '../../budget/logica'
import { COLORI_AMT, coloreAmtDa, coloreLibero, NOMI_COLORI_AMT } from '../amt'
import { centesimiDaTesto, classeSigla, minutiDaOrario, orarioDaMinuti, perId, testoDaCentesimi } from '../supporto'
import { infoMancanti, vociMancanti } from '../catalogoScuola'
import { conOrariFissi } from '../senzaOrari'

type Modifica = { tipo: 'modello'; record?: ModelloTurno; amt?: boolean } | { tipo: 'sede'; record?: Sede }

function Sezione({ titolo, onAggiungi, children }: { titolo: string; onAggiungi?: () => void; children: ReactNode }) {
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="intestazione" style={{ alignItems: 'center' }}>
        <h2 className="titolo-sezione">{titolo}</h2>
        {onAggiungi && <button type="button" className="link" onClick={onAggiungi}>Aggiungi</button>}
      </div>
      {children}
    </section>
  )
}

/** Tariffe orarie dei turni AMT: il netto va nel Budget, il lordo si mostra accanto. */
function TariffeAmt({ netta, lorda, giorno }: { netta?: number; lorda?: number; giorno?: number }) {
  const [b, setB] = useState<{ netta?: string; lorda?: string; giorno?: string }>({})
  const giornoTesto = b.giorno ?? String(giorno ?? GIORNO_PAGAMENTO_AMT)
  const g = /^\d{1,2}$/.test(giornoTesto.trim()) ? Number(giornoTesto) : 0
  const giornoValido = g >= 1 && g <= 31
  const testo = { netta: b.netta ?? testoDaCentesimi(netta), lorda: b.lorda ?? testoDaCentesimi(lorda) }
  const cent = { netta: centesimiDaTesto(testo.netta), lorda: centesimiDaTesto(testo.lorda) }
  const invertite = Boolean(cent.netta && cent.lorda && cent.netta > cent.lorda)
  const cambiato = b.netta !== undefined || b.lorda !== undefined || b.giorno !== undefined
  return (
    <form className="modulo" onSubmit={(e) => {
      e.preventDefault()
      if (cent.netta === null || cent.lorda === null || invertite || !giornoValido) return
      void salvaImpostazioni({ tariffaAmtCent: cent.netta || undefined, tariffaAmtLordaCent: cent.lorda || undefined, giornoPagamentoAmt: g }).then(() => { setB({}); mostraAvviso('Impostazioni AMT salvate') })
    }}>
      <div className="campi-affiancati">
        <Campo etichetta="Tariffa oraria netta (€)"><input id="tariffa-netta" inputMode="decimal" placeholder="Es. 25,50" autoComplete="off" value={testo.netta} onChange={(e) => setB({ ...b, netta: e.target.value })} /></Campo>
        <Campo etichetta="Tariffa oraria lorda (€)"><input id="tariffa-lorda" inputMode="decimal" placeholder="Es. 30,50" autoComplete="off" value={testo.lorda} onChange={(e) => setB({ ...b, lorda: e.target.value })} /></Campo>
      </div>
      <Campo etichetta="Giorno in cui ti pagano (del mese dopo)"><input id="giorno-amt" inputMode="numeric" autoComplete="off" value={giornoTesto} onChange={(e) => setB({ ...b, giorno: e.target.value })} /></Campo>
      {!giornoValido && <span className="piccolo" style={{ color: 'var(--pericolo)' }}>Scrivi un giorno da 1 a 31.</span>}
      {invertite && <span className="piccolo" style={{ color: 'var(--pericolo)' }}>La tariffa netta è più alta della lorda: controlla se le hai invertite.</span>}
      <div className="riga-azioni"><button type="submit" className="pulsante" disabled={!cambiato || cent.netta === null || cent.lorda === null || invertite || !giornoValido}>Salva</button></div>
      <span className="secondario piccolo">Il compenso di ogni turno è ore × tariffa. Nel Budget va il netto, in una voce sola per mese nel giorno del pagamento. Se nel turno scrivi un importo a mano, vale quello.</span>
    </form>
  )
}

export function ImpostazioniTurni() {
  const modelli = useCollezione('modelliTurno')
  const sedi = useCollezione('sedi')
  const impostazioni = useImpostazioni()
  const [modifica, setModifica] = useState<Modifica>()
  const [casa, setCasa] = useState<string>()
  const mappaSedi = perId(sedi)
  const tutti = [...(modelli ?? [])].sort((a, b) => a.ordine - b.ordine || a.nome.localeCompare(b.nome))
  const elencoAmt = tutti.filter((m) => tipoTurnoDa(m.tipo) === 'amt')
  const elencoModelli = tutti.filter((m) => tipoTurnoDa(m.tipo) !== 'amt')
  const [consultorio, setConsultorio] = useState<string>()
  const mancanti = modelli ? vociMancanti(elencoModelli) : []
  const daCompletare = modelli ? infoMancanti(elencoModelli) : []
  const senzaInfo = elencoModelli.filter((m) => !m.info && !daCompletare.some((x) => x.id === m.id))

  async function caricaSigleScuola() {
    const base = tutti.length
    const nuovi = await salvaTanti('modelliTurno', mancanti.map((v, i) => ({
      nome: v.nome, sigla: v.sigla, tipo: v.tipo, ordine: base + i,
      minutoInizio: v.orari[0], minutoFine: v.orari[1], tuttoIlGiorno: !conOrariFissi(v.tipo) || undefined, info: v.info,
    })))
    mostraAvviso(`${nuovi.length} turni tipo aggiunti`, () => void Promise.all(nuovi.map((n) => elimina('modelliTurno', n.id))))
  }

  useEffect(() => {
    if (impostazioni && casa === undefined) setCasa(impostazioni.indirizzoCasa ?? '')
  }, [impostazioni, casa])

  const rigaModello = (m: ModelloTurno) => (
      <div key={m.id} className="riga" style={{ cursor: 'default' }}>
        <button type="button" onClick={() => setModifica({ tipo: 'modello', record: m })}
          style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 12, background: 'none', border: 'none', padding: 0, textAlign: 'left', cursor: 'pointer', color: 'inherit' }}>
          <span className={classeSigla(m.tipo, m.colore)}>{m.sigla}</span>
          <span className="crescente">
            <span style={{ fontWeight: 500 }}>{m.nome}</span>
            <span className="secondario piccolo numeri">
              {m.tuttoIlGiorno ? 'Tutto il giorno' : `${orarioDaMinuti(m.minutoInizio)} – ${orarioDaMinuti(m.minutoFine)}`}{TITOLI_TIPO_TURNO[tipoTurnoDa(m.tipo)] && m.tipo !== 'amt' ? ` · ${TITOLI_TIPO_TURNO[tipoTurnoDa(m.tipo)]}` : ''}
              {m.sedeId && mappaSedi.get(m.sedeId) ? ` · ${mappaSedi.get(m.sedeId)!.nome}` : ''}
            </span>
            {m.info && <span className="secondario piccolo info-modello">{m.info}</span>}
          </span>
          <IconaAvanti dimensione={14} />
        </button>
        <button type="button" className="elimina-riga" aria-label={`Elimina ${m.nome}`}
          onClick={() => void elimina('modelliTurno', m.id).then(() => mostraAvviso(`Eliminato: ${m.nome}`, () => void ripristina('modelliTurno', m.id)))}>×</button>
      </div>
  )

  return (
    <div className="schermata" style={{ maxWidth: 720 }}>
      <header>
        <a href="#/turni" className="piccolo">‹ Turni</a>
        <h1 className="titolo-grande">Turni tipo e sedi</h1>
      </header>

      <Sezione titolo="Turni AMT (casa di comunità)">
        <div className="lista">
          {elencoAmt.length === 0 && <div className="vuoto">Crea un turno tipo per ogni sede in cui lavori: nome, sigla e colore.</div>}
          {elencoAmt.map(rigaModello)}
        </div>
        <div className="riga-azioni">
          <button type="button" className="pulsante primario" onClick={() => setModifica({ tipo: 'modello', amt: true })}>+ Nuovo turno AMT</button>
        </div>
        {impostazioni && <TariffeAmt netta={impostazioni.tariffaAmtCent} lorda={impostazioni.tariffaAmtLordaCent} giorno={impostazioni.giornoPagamentoAmt} />}
        <span className="secondario piccolo">Nel calendario hanno un bordo colorato. Le ore si contano a parte da quelle della specializzazione.</span>
      </Sezione>

      <Sezione titolo="Turni tipo della specializzazione">
        <div className="lista">
          {elencoModelli.length === 0 && <div className="vuoto">Nessun turno tipo. Aggiungine uno, per esempio "Notte 20–08".</div>}
          {elencoModelli.map(rigaModello)}
        </div>
        <div className="riga-azioni">
          <button type="button" className="pulsante primario" onClick={() => setModifica({ tipo: 'modello' })}>+ Nuovo turno tipo</button>
          {daCompletare.length > 0 && (
            <button type="button" className="pulsante" onClick={() => void salvaTanti('modelliTurno', daCompletare).then((x) => mostraAvviso(`Informazioni aggiunte a ${x.length} turni tipo`))}>
              Aggiungi le informazioni del vademecum ({daCompletare.length})
            </button>
          )}
          {mancanti.length > 0 && (
            <button type="button" className="pulsante" onClick={() => void caricaSigleScuola()}>
              Aggiungi le sigle della scuola ({mancanti.length})
            </button>
          )}
        </div>
        {senzaInfo.length > 0 && (
          <span className="secondario piccolo">Senza "dove e quando": {senzaInfo.map((m) => m.sigla).join(', ')}. Il vademecum non ne parla: puoi scriverlo tu aprendo il turno tipo.</span>
        )}
      </Sezione>

      <Sezione titolo="Consultorio">
        <div className="scheda modulo">
          <Campo etichetta="Sedi e orari, una riga per voce (giorno; sede; inizio; fine; nota)">
            <textarea rows={8} value={consultorio ?? impostazioni?.sediConsultorio ?? ''} placeholder="lunedì; Nome della sede; 8:30; 16:00; nota" onChange={(e) => setConsultorio(e.target.value)}
              onBlur={() => consultorio !== undefined && void salvaImpostazioni({ sediConsultorio: consultorio.trim() || undefined })} />
          </Campo>
          <span className="secondario piccolo">Il giorno prima di un consultorio, in Oggi ti chiedo quale sede scegliere tra quelle di quel giorno.</span>
        </div>
      </Sezione>

      <Sezione titolo="Casa">
        <div className="scheda modulo">
          <Campo etichetta="Indirizzo di casa (punto di partenza per i tempi di viaggio)">
            <input value={casa ?? ''} placeholder="Via, numero, città" autoComplete="street-address"
              onChange={(e) => setCasa(e.target.value)}
              onBlur={() => casa !== undefined && casa.trim() !== (impostazioni?.indirizzoCasa ?? '') && void salvaImpostazioni({ indirizzoCasa: casa.trim() || undefined })} />
          </Campo>
        </div>
      </Sezione>

      <Sezione titolo="Sedi" onAggiungi={() => setModifica({ tipo: 'sede' })}>
        <div className="lista">
          {(sedi ?? []).length === 0 && <div className="vuoto">Nessuna sede.</div>}
          {(sedi ?? []).map((s) => (
            <button key={s.id} type="button" className="riga" onClick={() => setModifica({ tipo: 'sede', record: s })}>
              <span className="crescente">
                <span style={{ fontWeight: 500 }}>{s.nome}</span>
                <span className="secondario piccolo">
                  {[s.indirizzo, s.minutiViaggio ? `${s.minutiViaggio} min di viaggio` : ''].filter(Boolean).join(' · ') || '—'}
                </span>
              </span>
              <IconaAvanti dimensione={14} />
            </button>
          ))}
        </div>
      </Sezione>

      {impostazioni && (
        <Sezione titolo="Regole di conteggio">
          <div className="scheda" style={{ paddingTop: 4, paddingBottom: 4 }}>
            <label className="interruttore" style={{ borderBottom: 'none' }}>
              <span>Il sabato è festivo</span>
              <input type="checkbox" checked={impostazioni.sabatoFestivo} onChange={(e) => salvaImpostazioni({ sabatoFestivo: e.target.checked })} />
            </label>
          </div>
        </Sezione>
      )}

      {modifica?.tipo === 'modello' && (
        <FormModello record={modifica.record} sedi={sedi ?? []} ordine={tutti.length} amt={modifica.amt} coloriUsati={elencoAmt.map((m) => m.colore)} onChiudi={() => setModifica(undefined)} />
      )}
      {modifica?.tipo === 'sede' && (
        <FormSede record={modifica.record} indirizzoCasa={impostazioni?.indirizzoCasa} onChiudi={() => setModifica(undefined)} />
      )}
    </div>
  )
}

function PulsanteElimina({ onElimina }: { onElimina: () => void }) {
  return <button type="button" className="pulsante pericolo" onClick={onElimina}>Elimina</button>
}

function FormModello({ record, sedi, ordine, amt, coloriUsati, onChiudi }: { record?: ModelloTurno; sedi: Sede[]; ordine: number; amt?: boolean; coloriUsati: (string | undefined)[]; onChiudi: () => void }) {
  const [b, setB] = useState({
    nome: record?.nome ?? '', sigla: record?.sigla ?? '', tipo: tipoTurnoDa(record?.tipo ?? (amt ? 'amt' : 'reparto')),
    colore: record ? coloreAmtDa(record.colore) : coloreLibero(coloriUsati),
    inizio: orarioDaMinuti(record?.minutoInizio ?? 8 * 60), fine: orarioDaMinuti(record?.minutoFine ?? 16 * 60),
    sedeId: record?.sedeId ?? '', tuttoIlGiorno: Boolean(record?.tuttoIlGiorno), info: record?.info ?? '',
  })
  const eAmt = b.tipo === 'amt'
  const mi = minutiDaOrario(b.inizio), mf = minutiDaOrario(b.fine)
  const valido = b.nome.trim() !== '' && mi !== undefined && mf !== undefined

  async function conferma() {
    if (!valido || mi === undefined || mf === undefined) return
    await salva('modelliTurno', {
      ...record, nome: b.nome.trim(), sigla: (b.sigla.trim() || (eAmt ? 'AMT' : b.nome.trim().charAt(0).toUpperCase())).slice(0, 6),
      tipo: b.tipo, minutoInizio: mi, minutoFine: mf, tuttoIlGiorno: b.tuttoIlGiorno || undefined, sedeId: b.sedeId || undefined, ordine: record?.ordine ?? ordine, colore: b.tipo === 'amt' ? b.colore : undefined, info: b.info.trim() || undefined,
    })
    onChiudi()
  }

  return (
    <Foglio aperto titolo={eAmt ? (record ? 'Turno AMT' : 'Nuovo turno AMT') : record ? 'Turno tipo' : 'Nuovo turno tipo'} onChiudi={onChiudi}
      azione={<button type="button" className="link" style={{ fontSize: 17, fontWeight: 600 }} disabled={!valido} onClick={conferma}>Salva</button>}>
      <div className="modulo">
        <div className="campi-affiancati">
          <Campo etichetta="Nome"><input value={b.nome} placeholder={eAmt ? 'es. AMT e il nome della sede' : 'es. Notte'} onChange={(e) => setB({ ...b, nome: e.target.value })} /></Campo>
          <Campo etichetta="Sigla (fino a 6 caratteri)"><input value={b.sigla} maxLength={6} placeholder={eAmt ? 'AMT' : 'N'} onChange={(e) => setB({ ...b, sigla: e.target.value })} /></Campo>
        </div>
        {eAmt ? (
          <div className="campo">
            <span>Colore</span>
            <div className="colori-amt" role="group" aria-label="Colore">
              {NOMI_COLORI_AMT.map((c) => (
                <button key={c} type="button" aria-pressed={b.colore === c} onClick={() => setB({ ...b, colore: c })}>
                  <span className={classeSigla('amt', c)}>{b.sigla || 'AMT'}</span><span className="piccolo">{COLORI_AMT[c].nome}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
        <Campo etichetta="Tipo">
          <select value={b.tipo} onChange={(e) => setB({ ...b, tipo: tipoTurnoDa(e.target.value) })}>
            {TIPI_TURNO.filter((t) => t !== 'amt').map((t) => <option key={t} value={t}>{TITOLI_TIPO_TURNO[t]}</option>)}
          </select>
        </Campo>
        )}
        <label className="interruttore" style={{ borderBottom: 'none', padding: '2px 0' }}>
          <span>Tutto il giorno (senza orari)</span>
          <input type="checkbox" checked={b.tuttoIlGiorno} onChange={(e) => setB({ ...b, tuttoIlGiorno: e.target.checked })} />
        </label>
        {!b.tuttoIlGiorno && (
          <div className="campi-affiancati">
            <Campo etichetta="Inizio"><input type="time" value={b.inizio} onChange={(e) => setB({ ...b, inizio: e.target.value })} /></Campo>
            <Campo etichetta="Fine"><input type="time" value={b.fine} onChange={(e) => setB({ ...b, fine: e.target.value })} /></Campo>
          </div>
        )}
        {!b.tuttoIlGiorno && mi !== undefined && mf !== undefined && mf <= mi && <span className="secondario piccolo">Finisce il giorno dopo.</span>}
        <Campo etichetta="Sede">
          <select value={b.sedeId} onChange={(e) => setB({ ...b, sedeId: e.target.value })}>
            <option value="">—</option>
            {sedi.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </select>
        </Campo>
        <Campo etichetta="Dove, come e quando (facoltativo)"><textarea rows={3} value={b.info} placeholder="es. piano -1, blocco F, alle 7:45 già cambiati" onChange={(e) => setB({ ...b, info: e.target.value })} /></Campo>
        {record && <PulsanteElimina onElimina={() => void elimina('modelliTurno', record.id).then(() => { onChiudi(); mostraAvviso(`Eliminato: ${record.nome}`, () => void ripristina('modelliTurno', record.id)) })} />}
      </div>
    </Foglio>
  )
}

function FormSede({ record, indirizzoCasa, onChiudi }: { record?: Sede; indirizzoCasa?: string; onChiudi: () => void }) {
  const [b, setB] = useState({ nome: record?.nome ?? '', indirizzo: record?.indirizzo ?? '', viaggio: record?.minutiViaggio?.toString() ?? '' })
  const viaggio = b.viaggio.trim() === '' ? undefined : Number(b.viaggio)
  const valido = b.nome.trim() !== '' && (viaggio === undefined || (Number.isInteger(viaggio) && viaggio >= 0))

  async function conferma() {
    if (!valido) return
    await salva('sedi', { ...record, nome: b.nome.trim(), indirizzo: b.indirizzo.trim() || undefined, minutiViaggio: viaggio })
    onChiudi()
  }

  const haIndirizzo = b.indirizzo.trim() !== ''
  return (
    <Foglio aperto titolo={record ? 'Sede' : 'Nuova sede'} onChiudi={onChiudi}
      azione={<button type="button" className="link" style={{ fontSize: 17, fontWeight: 600 }} disabled={!valido} onClick={conferma}>Salva</button>}>
      <div className="modulo">
        <Campo etichetta="Nome"><input value={b.nome} placeholder="es. Ospedale" onChange={(e) => setB({ ...b, nome: e.target.value })} /></Campo>
        <Campo etichetta="Indirizzo"><input value={b.indirizzo} placeholder="Via, numero, città" onChange={(e) => setB({ ...b, indirizzo: e.target.value })} /></Campo>
        {haIndirizzo && (
          <div className="riga-azioni">
            <a className="pulsante" href={linkGoogleMaps(b.indirizzo, indirizzoCasa)} target="_blank" rel="noreferrer">
              Percorso da {indirizzoCasa ? 'casa' : 'dove sei'} con traffico
            </a>
          </div>
        )}
        <span className="secondario piccolo">Google Maps mostra il tempo con il traffico del momento: scrivi qui i minuti che ti servono di solito.</span>
        <Campo etichetta="Minuti di viaggio">
          <input inputMode="numeric" value={b.viaggio} placeholder="es. 35" onChange={(e) => setB({ ...b, viaggio: e.target.value })} />
        </Campo>
        {record && <PulsanteElimina onElimina={() => void elimina('sedi', record.id).then(() => { onChiudi(); mostraAvviso(`Eliminata la sede ${record.nome}`, () => void ripristina('sedi', record.id)) })} />}
      </div>
    </Foglio>
  )
}
