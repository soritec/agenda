import { componenti } from '../../nucleo/calendario'
import type { Turno } from '../../dati/modello'

type TurnoOrdinabile = Pick<Turno, 'id' | 'inizio' | 'tuttoIlGiorno' | 'ordine'>

/** Posizione nella giornata: i turni con orario seguono l'orario, quelli senza orario il posto scelto trascinandoli. */
const posizione = (t: Omit<TurnoOrdinabile, 'id'>) => {
  if (t.tuttoIlGiorno) return t.ordine ?? 0
  const c = componenti(t.inizio)
  return c.ora * 60 + c.minuto
}

/** Turni di uno stesso giorno in ordine. Se l'unico altro turno ha già un orario di mattina, quello senza orario va dopo. */
export function ordinaGiorno<T extends TurnoOrdinabile & Pick<Turno, 'tipo'>>(turni: T[]): T[] {
  const ordinati = [...turni].sort((a, b) => posizione(a) - posizione(b))
  const [a, b] = ordinati
  if (ordinati.length === 2 && a!.tuttoIlGiorno && a!.ordine === undefined && !b!.tuttoIlGiorno && posizione(b!) < 13 * 60 && !b!.tipo.startsWith('guardia')) return [b!, a!]
  return ordinati
}

/**
 * Scambia di posto due turni dello stesso giorno. Restituisce i turni da salvare (solo quelli senza orario),
 * oppure undefined se hanno tutti e due un orario: in quel caso decide l'orario.
 */
export function scambiaNelGiorno<T extends TurnoOrdinabile & Pick<Turno, 'tipo'>>(delGiorno: T[], idA: string, idB: string): T[] | undefined {
  const ordinati = ordinaGiorno(delGiorno)
  const a = ordinati.findIndex((t) => t.id === idA), b = ordinati.findIndex((t) => t.id === idB)
  if (a < 0 || b < 0 || a === b || (!ordinati[a]!.tuttoIlGiorno && !ordinati[b]!.tuttoIlGiorno)) return undefined
  ;[ordinati[a], ordinati[b]] = [ordinati[b]!, ordinati[a]!]
  const daSalvare: T[] = []
  let precedente = -1
  for (const t of ordinati) {
    if (t.tuttoIlGiorno) {
      precedente += 1
      if (t.ordine !== precedente) daSalvare.push({ ...t, ordine: precedente })
    } else precedente = Math.max(precedente, posizione(t))
  }
  return daSalvare
}
