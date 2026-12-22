import { useState } from 'react'
import { IconaPiu } from '../../../interfaccia/icone'

/** Sede di un turno AMT con un tocco: le sedi già usate sono pulsanti, "Altra sede" apre il campo per scriverne una nuova. */
export function SceltaSede({ titolo, proposte, attuale, senza, disabilitato, onScegli, onAnnulla }: {
  titolo: string; proposte: string[]; attuale?: string; /** Testo del pulsante per non indicare la sede; assente = pulsante nascosto. */ senza?: string
  disabilitato?: boolean; onScegli: (nome: string) => void; onAnnulla?: () => void
}) {
  const [nuova, setNuova] = useState<string | undefined>(proposte.length === 0 ? '' : undefined)
  return (
    <div className="scelta-sede" role="group" aria-label={titolo}>
      <span className="secondario piccolo">{titolo}</span>
      <div className="sedi-rapide">
        {proposte.map((n) => (
          <button key={n} type="button" className="pulsante" disabled={disabilitato} aria-pressed={n === attuale} onClick={() => onScegli(n)}>{n}</button>
        ))}
        {nuova === undefined && <button type="button" className="pulsante con-icona" onClick={() => setNuova('')}><IconaPiu dimensione={15} /> Altra sede</button>}
      </div>
      {nuova !== undefined && (
        <form className="sede-nuova" onSubmit={(e) => { e.preventDefault(); if (nuova.trim()) onScegli(nuova.trim()) }}>
          <input value={nuova} autoFocus autoComplete="off" autoCapitalize="words" placeholder="Nome della sede" aria-label="Nome della nuova sede" onChange={(e) => setNuova(e.target.value)} />
          <button type="submit" className="pulsante primario" disabled={disabilitato || !nuova.trim()}>OK</button>
        </form>
      )}
      {(senza || onAnnulla) && (
        <div className="riga-azioni">
          {senza && <button type="button" className="link piccolo" disabled={disabilitato} onClick={() => onScegli('')}>{senza}</button>}
          {onAnnulla && <button type="button" className="link piccolo" onClick={onAnnulla}>Annulla</button>}
        </div>
      )}
    </div>
  )
}
