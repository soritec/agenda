import { describe, expect, it } from 'vitest'
import { annoAccademico, ferieUsate, nomeAnnoAccademico } from '../src/moduli/turni/ferie'
import { giorniMalattia, turniFatti } from '../src/moduli/turni/malattia'
import { scambiaNelGiorno } from '../src/moduli/turni/ordineGiorno'
import { intervallo, intervalloTuttoIlGiorno } from '../src/moduli/turni/orari'
import { calcolaRiepilogo } from '../src/moduli/turni/riepilogo'
import { compensoDi, tariffaPerIConti } from '../src/moduli/turni/amt'
import { sediProposte } from '../src/moduli/turni/sedi'
import { smontiDaCreare } from '../src/moduli/turni/smonto'
import { classeSigla, datiDa, elencoNomi, fasceDelGiorno, nomiUsati, sedeEffettiva, testoAlPassaggio, turniPerGiorno } from '../src/moduli/turni/supporto'
import { conPosizioneIndicativa, impegniTra } from '../src/moduli/agenda/impegni'
import { amtInRitardo, entrateAttese, riepilogo, giornoPagamentoAmt, vociDelMese } from '../src/moduli/budget/logica'
import type { Turno } from '../src/dati/modello'

const g = (giorno: number) => ({ anno: 2026, mese: 12, giorno })
const base = { stato: 'pianificato', origine: 'manuale', creatoIl: 0, modificatoIl: 0 } as const
const intero = (id: string, giorno: number, extra: Partial<Turno> = {}): Turno => ({ ...base, id, tipo: 'ambulatorio', tuttoIlGiorno: true, ...intervalloTuttoIlGiorno(g(giorno)), ...extra })
const conOra = (id: string, giorno: number, da: number, a: number, extra: Partial<Turno> = {}): Turno => ({ ...base, id, tipo: 'ambulatorio', ...intervallo(g(giorno), da * 60, a * 60), ...extra })

describe('ferie per anno accademico', () => {
  it('va da novembre a ottobre e non si azzera a gennaio', () => {
    expect([annoAccademico('2026-10-31'), annoAccademico('2026-11-01'), annoAccademico('2027-01-04'), annoAccademico('2027-10-31')]).toEqual([2025, 2026, 2026, 2026])
    expect(nomeAnnoAccademico(2026)).toBe('2026/27')
    const f = ['2026-10-30', '2026-12-22', '2027-01-04', '2027-11-02'].map((giorno) => ({ giorno, tipo: 'ferie' }))
    expect([ferieUsate(f, 2025), ferieUsate(f, 2026), ferieUsate(f, 2027)]).toEqual([1, 2, 1])
    expect(ferieUsate([{ giorno: '2026-12-22', tipo: 'malattia' }], 2026)).toBe(0)
  })
})

describe('turni AMT', () => {
  const turni = [conOra('a', 10, 8, 14), conOra('b', 12, 14, 20, { tipo: 'amt', compensoCent: 24000 })]
  it('si contano a parte', () => {
    const r = calcolaRiepilogo(turni.map(datiDa), 2026, 12)
    expect([r.numeroTurni, r.minutiTotali, r.turniAmt, r.minutiAmt, r.compensoCent, r.turniFestivi]).toEqual([1, 360, 1, 360, 24000, 0])
  })
  it('il compenso si calcola con la tariffa oraria, se non è scritto a mano', () => {
    const amt = (id: string, giorno: number, extra: Partial<Turno> = {}) => conOra(id, giorno, 8, 14, { tipo: 'amt', ...extra })
    expect(compensoDi(amt('a', 1), 3000)).toBe(18000)
    expect(compensoDi(amt('a', 1, { minutiManuali: 390 }), 3001)).toBe(19507)
    expect(compensoDi(amt('a', 1, { compensoCent: 10000 }), 3000)).toBe(10000)
    expect(compensoDi(amt('a', 1, { tuttoIlGiorno: true }), 3000)).toBeUndefined()
    expect(compensoDi(amt('a', 1), undefined)).toBeUndefined()
    expect(compensoDi(conOra('b', 1, 8, 14), 3000)).toBeUndefined()
    const t = [amt('a', 1), amt('b', 2, { compensoCent: 10000 }), conOra('c', 3, 8, 14, { compensoCent: 500 })]
    const r = calcolaRiepilogo(t.map(datiDa), 2026, 12, { tariffaAmtCent: 3000 })
    expect([r.compensoAmtCent, r.compensoCent]).toEqual([28000, 28500])
    // Il lordo si calcola sempre dalle ore, anche se il ricevuto è scritto a mano.
    expect(calcolaRiepilogo(t.map(datiDa), 2026, 12, { tariffaAmtCent: 3000, tariffaAmtLordaCent: 4000 }).lordoAmtCent).toBe(48000)
    expect([tariffaPerIConti({ tariffaAmtCent: 3000, tariffaAmtLordaCent: 4000 }), tariffaPerIConti({ tariffaAmtLordaCent: 4000 }), tariffaPerIConti(undefined)]).toEqual([3000, 4000, undefined])
  })
  it('le entrate fisse si vedono tra quelle attese e dal loro giorno contano da sole', () => {
    const r = { ...base, id: 'r', tipo: 'entrata', importoCent: 100000, categoriaId: 'x', descrizione: 'Stipendio', frequenza: 'mese', inizio: '2027-01-24' }
    const affitto = { ...r, id: 's', tipo: 'uscita', descrizione: 'Affitto' }
    const d = { categorie: [], ricorrenti: [r, affitto], movimenti: [], tariffaAmtCent: 3000, turni: [conOra('a', 5, 8, 14, { tipo: 'amt' })] }
    const attese = (mese: string, oggi: string) => entrateAttese(d, mese, oggi).map((v) => [v.titolo, v.giorno])
    const amt = ['AMT di dicembre · 1 turno', '2027-01-27']
    expect(attese('2026-12', '2026-12-23')).toEqual([['Stipendio', '2027-01-24'], amt])
    expect(attese('2027-01', '2027-01-23')).toEqual([['Stipendio', '2027-01-24'], amt, ['Stipendio', '2027-02-24']])
    expect(attese('2027-01', '2027-01-24')).toEqual([amt, ['Stipendio', '2027-02-24']])
    expect([riepilogo(d, '2027-01', '2027-01-23').entrateCent, riepilogo(d, '2027-01', '2027-01-24').entrateCent]).toEqual([0, 100000])
  })
  it('hanno il loro colore e non prendono la sede dell’ospedale', () => {
    expect(classeSigla('amt', 'rosa')).toBe('sigla t-amt amt-rosa')
    expect(classeSigla('reparto', 'rosa')).toBe('sigla t-reparto')
    const a = [{ ...base, id: 'x', meseInizio: '2026-11', mesi: 12, sedeId: 'osp' }]
    expect([sedeEffettiva(turni[0]!, a), sedeEffettiva(turni[1]!, a)]).toEqual(['osp', undefined])
  })
  it('nel budget: una voce sola, nel giorno di pagamento del mese dopo', () => {
    const amt = (id: string, giorno: number, extra: Partial<Turno> = {}) => conOra(id, giorno, 8, 14, { tipo: 'amt', ...extra })
    const base = { categorie: [], ricorrenti: [], tariffaAmtCent: 3000 }
    const t = [amt('a', 1), amt('b', 20, { compensoCent: 10000 }), amt('c', 21, { stato: 'pagato' })]
    const leggi = (mese: string, d: Partial<Parameters<typeof vociDelMese>[0]> = {}) => vociDelMese({ ...base, movimenti: [], turni: t, ...d }, mese).map((x) => [x.titolo, x.importoCent, x.giorno, x.daIncassare])
    expect(leggi('2026-12')).toEqual([])
    expect(leggi('2027-01')).toEqual([['AMT di dicembre · 1 turno', 18000, '2027-01-27', false], ['AMT di dicembre · 2 turni', 28000, '2027-01-27', true]])
    expect(leggi('2027-01', { giornoPagamentoAmt: 10 })[0]![2]).toBe('2027-01-10')
    expect(giornoPagamentoAmt('2027-01', 31)).toBe('2027-02-28')
    // Incassati insieme: conta solo il movimento; se il movimento non c'è più, tornano da incassare.
    const incassati = t.slice(0, 2).map((x) => ({ ...x, stato: 'pagato' as const, incassoId: 'm1' }))
    const m = { ...incassati[0]!, id: 'm1', tipo: 'entrata', importoCent: 27500, giorno: '2027-01-27', categoriaId: 'x', nota: 'AMT' }
    expect(leggi('2027-01', { turni: incassati, movimenti: [m] })).toEqual([['AMT', 27500, '2027-01-27', undefined]])
    expect(leggi('2027-01', { turni: incassati })).toEqual([['AMT di dicembre · 2 turni', 28000, '2027-01-27', true]])
    expect(amtInRitardo({ ...base, movimenti: [], turni: t }, '2027-02', '2027-02-03').map((x) => x.importoCent)).toEqual([28000])
    expect(amtInRitardo({ ...base, movimenti: [], turni: t }, '2027-02', '2027-01-20')).toEqual([])
  })
})

describe('sede dei turni AMT', () => {
  it('propone prima quelle già usate nei turni AMT', () => {
    const sede = (id: string) => ({ ...base, id, nome: `Sede ${id}` })
    const t = [conOra('a', 1, 8, 14, { tipo: 'amt', sedeId: 'c' }), conOra('b', 2, 8, 14, { tipo: 'amt', sedeId: 'b' }), conOra('d', 3, 8, 14, { sedeId: 'a' })]
    expect(sediProposte(['a', 'b', 'c'].map(sede), t, [])).toEqual(['Sede b', 'Sede c', 'Sede a'])
  })
})

describe('malattia', () => {
  it('i turni del giorno non contano e la notte non dà smonto', () => {
    const giornate = [{ id: 'm', giorno: '2026-12-10', tipo: 'malattia', creatoIl: 0, modificatoIl: 0 }]
    const notte = conOra('n', 10, 20, 8, { tipo: 'guardiaNotturna' })
    expect(turniFatti([intero('a', 10), intero('b', 11)], giorniMalattia(giornate)).map((t) => t.id)).toEqual(['b'])
    expect(smontiDaCreare([notte], giornate)).toEqual([])
    expect(smontiDaCreare([notte], [])).toHaveLength(1)
    expect(impegniTra({ turni: [intero('a', 10), intero('b', 11)], giornate }, '2026-12-10', '2026-12-11').filter((i) => i.fonte === 'turno').map((i) => i.saltato)).toEqual([true, undefined])
  })
})

describe('mattina e pomeriggio', () => {
  const giorno = (t: Turno[]) => turniPerGiorno(t).get('2026-12-15')!.map((x) => x.id)
  it('due turni senza orario si scambiano, anche in agenda', () => {
    const t = [intero('a', 15), intero('b', 15)]
    const cambiati = scambiaNelGiorno(t, 'a', 'b')!
    const dopo = t.map((x) => cambiati.find((c) => c.id === x.id) ?? x)
    expect([giorno(t), giorno(dopo)]).toEqual([['a', 'b'], ['b', 'a']])
    expect(Object.fromEntries(fasceDelGiorno(turniPerGiorno(dopo)))).toEqual({ b: 'M', a: 'P' })
    expect(conPosizioneIndicativa(impegniTra({ turni: dopo }, '2026-12-15', '2026-12-15')).map((i) => [i.id, i.minutoInizio])).toEqual([['b', 480], ['a', 840]])
    // Di nuovo: torna come prima.
    const ancora = scambiaNelGiorno(dopo, 'a', 'b')!
    expect(giorno(dopo.map((x) => ancora.find((c) => c.id === x.id) ?? x))).toEqual(['a', 'b'])
  })
  it('con un turno di mattina già con orario, l’altro va al pomeriggio e si può spostare', () => {
    const t = [intero('a', 15), conOra('b', 15, 8, 14)]
    expect(giorno(t)).toEqual(['b', 'a'])
    const c = scambiaNelGiorno(t, 'a', 'b')!
    const dopo = t.map((x) => c.find((y) => y.id === x.id) ?? x)
    expect(giorno(dopo)).toEqual(['a', 'b'])
    expect(giorno(dopo.map((x) => scambiaNelGiorno(dopo, 'b', 'a')!.find((y) => y.id === x.id) ?? x))).toEqual(['b', 'a'])
  })
  it('due turni con orario non si scambiano; tre senza orario sì', () => {
    expect(scambiaNelGiorno([conOra('a', 15, 8, 12), conOra('b', 15, 14, 18)], 'a', 'b')).toBeUndefined()
    const t = [intero('a', 15), intero('b', 15), intero('c', 15)]
    const c = scambiaNelGiorno(t, 'a', 'c')!
    expect(giorno(t.map((x) => c.find((y) => y.id === x.id) ?? x))).toEqual(['c', 'b', 'a'])
  })
})

describe('colleghi', () => {
  it('testo al passaggio del cursore e nomi già usati', () => {
    expect(testoAlPassaggio({ strutturato: 'Rossi', specializzandi: 'Bianchi, Verdi', note: 'portare camice' })).toBe('Strutturato: Rossi\nSpecializzandi: Bianchi, Verdi\nNota: portare camice')
    expect(testoAlPassaggio({ note: 'solo nota' })).toBe('solo nota')
    expect(testoAlPassaggio({ note: 'badge' }, 'Sede A')).toBe('Sede: Sede A\nNota: badge')
    expect(testoAlPassaggio({})).toBeUndefined()
    expect(elencoNomi('Bianchi, bianchi; Verdi ')).toEqual(['Bianchi', 'Verdi'])
    expect(nomiUsati([intero('a', 1, { specializzandi: 'Verdi' }), intero('b', 2, { specializzandi: 'Bianchi, Neri' })], 'specializzandi')).toEqual(['Bianchi', 'Neri', 'Verdi'])
  })
})
