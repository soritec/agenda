import { useState } from 'react'
import { Campo } from '../../../interfaccia/componenti'
import { elencoNomi } from '../supporto'

/** Campo per nomi (colleghi, sedi): mentre si scrive propone quelli già usati. `piu` = più nomi separati da virgola. */
export function CampoNomi({ etichetta, valore, proposte, piu, esempio = 'Cognome', onCambia }: { etichetta: string; valore: string; proposte: string[]; piu?: boolean; esempio?: string; onCambia: (v: string) => void }) {
  const [attivo, setAttivo] = useState(false)
  const parti = piu ? valore.split(',') : [valore]
  const inCorso = parti[parti.length - 1]!.trim().toLowerCase()
  const scelti = elencoNomi(valore).map((n) => n.toLowerCase())
  const visibili = attivo ? proposte.filter((n) => !scelti.includes(n.toLowerCase()) && n.toLowerCase().includes(inCorso)).slice(0, 6) : []
  function scegli(nome: string) {
    const prima = piu ? parti.slice(0, -1).map((p) => p.trim()).filter(Boolean) : []
    onCambia([...prima, nome].join(', ') + (piu ? ', ' : ''))
  }
  return (
    <Campo etichetta={etichetta}>
      <input value={valore} autoComplete="off" autoCapitalize="words" placeholder={piu ? 'Più nomi separati da virgola' : esempio}
        onChange={(e) => onCambia(e.target.value)} onFocus={() => setAttivo(true)} onBlur={() => setAttivo(false)} />
      {visibili.length > 0 && (
        <span className="nomi-proposti">
          {/* onPointerDown: il campo non perde il cursore prima della scelta. */}
          {visibili.map((n) => <button key={n} type="button" className="pillola" onPointerDown={(e) => { e.preventDefault(); scegli(n) }}>{n}</button>)}
        </span>
      )}
    </Campo>
  )
}
