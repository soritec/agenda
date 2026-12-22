import { minuti, tipoTurnoDa, type DatiTurno } from './tipi'

/** Turni AMT (casa di comunità): ogni turno tipo ha il suo colore, con un bordo che lo distingue dalla specializzazione. */
export const COLORI_AMT = {
  corallo: { nome: 'Corallo', pdf: [250, 214, 201] },
  rosa: { nome: 'Rosa', pdf: [248, 208, 222] },
  viola: { nome: 'Viola', pdf: [221, 218, 250] },
  ambra: { nome: 'Ambra', pdf: [250, 222, 170] },
  verde: { nome: 'Verde', pdf: [211, 232, 184] },
  blu: { nome: 'Blu', pdf: [196, 220, 245] },
} as const satisfies Record<string, { nome: string; pdf: [number, number, number] }>
export type ColoreAmt = keyof typeof COLORI_AMT
export const NOMI_COLORI_AMT = Object.keys(COLORI_AMT) as ColoreAmt[]

export const coloreAmtDa = (c: string | undefined): ColoreAmt => (c && c in COLORI_AMT ? (c as ColoreAmt) : 'corallo')

/** Primo colore non ancora usato, per il prossimo turno tipo AMT. */
export function coloreLibero(usati: (string | undefined)[]): ColoreAmt {
  return NOMI_COLORI_AMT.find((c) => !usati.includes(c)) ?? NOMI_COLORI_AMT[usati.length % NOMI_COLORI_AMT.length]!
}

/**
 * Compenso di un turno: quello scritto a mano, se c'è; per i turni AMT, altrimenti, ore × tariffa oraria.
 * Senza ore (turno "tutto il giorno" ancora da completare) o senza tariffa non c'è compenso.
 */
export function compensoDi(t: Pick<DatiTurno, 'inizio' | 'fine' | 'tuttoIlGiorno' | 'minutiManuali' | 'compensoCent'> & { tipo: string }, tariffaCent: number | undefined): number | undefined {
  if (t.compensoCent !== undefined || !tariffaCent || tipoTurnoDa(t.tipo) !== 'amt') return t.compensoCent
  return Math.round((minuti({ ...t, tipo: 'amt' } as DatiTurno) * tariffaCent) / 60) || undefined
}

/** Lordo di un turno AMT: sempre ore × tariffa lorda (l'importo scritto a mano è quello ricevuto, quindi netto). */
export const lordoDi = (t: Parameters<typeof compensoDi>[0], tariffaLordaCent: number | undefined): number | undefined =>
  compensoDi({ ...t, compensoCent: undefined }, tariffaLordaCent)

/** Tariffa che conta nei conti: il netto; se c'è solo il lordo, quello. */
export const tariffaPerIConti = (i: { tariffaAmtCent?: number; tariffaAmtLordaCent?: number } | undefined): number | undefined =>
  i?.tariffaAmtCent || i?.tariffaAmtLordaCent
