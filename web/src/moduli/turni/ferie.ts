import { giornoSettimana, istante } from '../../nucleo/calendario'
import { festivitaDel } from '../../nucleo/festivita'
import type { GiornataSpeciale } from '../../dati/modello'
import { giornoDaChiave } from './supporto'
import { tipoGiornataDa } from './tipi'

export const FERIE_ANNUE = 30

/** L'anno accademico va dal 1° novembre al 31 ottobre: si indica con l'anno in cui comincia. */
const MESE_INIZIO = 11

/** Anno accademico di un giorno ("2027-01-10" → 2026). */
export function annoAccademico(giorno: string): number {
  const anno = Number(giorno.slice(0, 4))
  return Number(giorno.slice(5, 7)) >= MESE_INIZIO ? anno : anno - 1
}

/** "2026/27" */
export const nomeAnnoAccademico = (anno: number) => `${anno}/${String((anno + 1) % 100).padStart(2, '0')}`

/** Un giorno scala dalle ferie solo se è dal lunedì al venerdì e non è festivo. */
export function contaComeFerie(giorno: string): boolean {
  const g = giornoDaChiave(giorno)
  return !!g && giornoSettimana(g) <= 5 && !festivitaDel(istante(g.anno, g.mese, g.giorno, 12))
}

/** Giorni di ferie usati nell'anno accademico che comincia in `anno`. */
export function ferieUsate(giornate: Pick<GiornataSpeciale, 'giorno' | 'tipo'>[], anno: number): number {
  return giornate.filter((f) => annoAccademico(f.giorno) === anno && tipoGiornataDa(f.tipo) === 'ferie' && contaComeFerie(f.giorno)).length
}
