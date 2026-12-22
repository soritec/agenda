import { elenca, salva } from '../../dati/archivio'
import type { ModelloTurno, Sede, Turno } from '../../dati/modello'

/** Nomi delle sedi da proporre per un turno AMT: prima quelle già usate nei turni AMT (dalla più recente), poi le altre. */
export function sediProposte(sedi: Sede[], turni: Pick<Turno, 'tipo' | 'inizio' | 'sedeId'>[], modelli: Pick<ModelloTurno, 'tipo' | 'sedeId'>[]): string[] {
  const usate = [...turni].filter((t) => t.tipo === 'amt').sort((a, b) => b.inizio - a.inizio).map((t) => t.sedeId)
  const ordine = [...new Set([...usate, ...modelli.filter((m) => m.tipo === 'amt').map((m) => m.sedeId), ...sedi.map((s) => s.id)])]
  return ordine.flatMap((id) => sedi.find((s) => s.id === id)?.nome ?? [])
}

/** Dalla sede scritta alla sede salvata: se non c'è ancora, si crea. Testo vuoto = nessuna sede. */
export async function sedeDaNome(testo: string): Promise<string | undefined> {
  const nome = testo.trim()
  if (!nome) return undefined
  const esistente = (await elenca('sedi')).find((s) => s.nome.trim().toLowerCase() === nome.toLowerCase())
  return (esistente ?? await salva('sedi', { nome })).id
}
