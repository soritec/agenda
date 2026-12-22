import { giornoDi } from '../../nucleo/calendario'
import type { GiornataSpeciale, Turno } from '../../dati/modello'
import { chiaveGiorno } from './supporto'
import { tipoGiornataDa } from './tipi'

/** Giorni segnati come malattia: i turni di quei giorni restano visibili ma sbarrati, e non contano. */
export const giorniMalattia = (giornate: Pick<GiornataSpeciale, 'giorno' | 'tipo'>[] | undefined): Set<string> =>
  new Set((giornate ?? []).filter((g) => tipoGiornataDa(g.tipo) === 'malattia').map((g) => g.giorno))

export const saltato = (t: Pick<Turno, 'inizio'>, malattia: Set<string>): boolean => malattia.has(chiaveGiorno(giornoDi(t.inizio)))

export const turniFatti = <T extends Pick<Turno, 'inizio'>>(turni: T[], malattia: Set<string>): T[] => turni.filter((t) => !saltato(t, malattia))
