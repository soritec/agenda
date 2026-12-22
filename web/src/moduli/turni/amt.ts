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
