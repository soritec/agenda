import { describe, expect, it } from 'vitest'
import { leggiTurni, meseDelFile, meseDelNome, modelloPerSigla, type PezzoTesto } from '../src/moduli/turni/importaPdf'

/** Tabella finta: righe di caselle a colonne fisse (x = 40 + 80·i), una riga ogni 20 punti. */
function tabella(righe: string[][], pagina = 1, y0 = 100): PezzoTesto[] {
  return righe.flatMap((r, i) => r.flatMap((testo, j) => (testo ? [{ testo, x: 40 + 80 * j, y: y0 + 20 * i, larghezza: testo.length * 5, pagina }] : [])))
}

describe('lettura dei turni dal PDF', () => {
  const titolo: PezzoTesto = { testo: 'Novembre 2026', x: 250, y: 60, larghezza: 100, pagina: 1 }

  it('trova il mese', () => {
    expect(meseDelFile([titolo])).toBe('2026-11')
  })

  it('nome nelle caselle: la sigla viene dalla colonna (G / N)', () => {
    const pezzi = [titolo, ...tabella([
      ['', 'Gruppo A G', 'Gruppo B G', 'Gruppo A N', 'Gruppo B N'],
      ['Domenica 1', 'Rossi', 'Bianchi', 'Verdi', 'Neri'],
      ['Lunedì 2', 'Bianchi', 'Rossi R.', 'Rossi', 'Gialli'],
      ['Martedì 3', 'Verdi', 'Gialli', 'Bianchi', 'Rossi'],
    ])]
    expect(leggiTurni(pezzi, ['rossi']).turni).toEqual([
      { giorno: '2026-11-01', sigla: 'G', colonna: 'Gruppo A G', colleghi: ['Bianchi'] },
      { giorno: '2026-11-02', sigla: 'N', colonna: 'Gruppo A N', colleghi: ['Gialli'] },
      { giorno: '2026-11-03', sigla: 'N', colonna: 'Gruppo B N', colleghi: ['Bianchi'] },
    ])
  })

  it('colonna per persona: la sigla è nella casella, lo smonto si salta', () => {
    const pezzi = [titolo, ...tabella([['ALTRA TABELLA'], ['', 'Rossi', 'Bianchi'], ['Lunedì 2', '', 'GSP'], ['Martedì 3', 'NSP', ''], ['Mercoledì 4', 'smo', 'GSP']], 2)]
    expect(leggiTurni(pezzi, ['Rossi']).turni).toEqual([{ giorno: '2026-11-03', sigla: 'NSP', colonna: 'Rossi' }])
  })

  it('griglia del mese: riga per persona, più caselle per giorno, sigle tradotte', () => {
    const pezzo = (testo: string, x: number, y: number): PezzoTesto => ({ testo, x, y, larghezza: testo.length * 5, pagina: 1 })
    // Ogni giorno è largo 54 con tre caselle da 18; il giorno 1 parte da 246 e la sua intestazione manca.
    const casella = (giorno: number, n = 0) => 248 + 54 * (giorno - 1) + 18 * n
    const pezzi = [
      pezzo('novembre 2026', 148, 143),
      ...[2, 3, 4, 5, 6, 7, 8, 9].map((g) => pezzo(`${g}L`, casella(g) + 22, 143)),
      pezzo('Bianchi', 170, 174), pezzo('G', casella(1), 174),
      pezzo('Rossi', 170, 190), pezzo('RGI', casella(1), 190), pezzo('RGI', casella(1, 1), 190), pezzo('RGI', casella(1, 2), 190),
      pezzo('eco', casella(2), 191), pezzo('op', casella(2, 1), 190),
      pezzo('N', casella(3), 190), pezzo('N', casella(3, 1), 190), pezzo('SMO', casella(4), 190),
      pezzo('RIPCO', casella(5), 190), pezzo('F', casella(6), 190), pezzo('X', casella(7), 190), pezzo('cons', casella(8), 190),
    ]
    expect(leggiTurni(pezzi, ['Rossi'])).toEqual({ mese: '2026-11', turni: [
      { giorno: '2026-11-01', sigla: 'Rg', colonna: '', nelFile: 'RGI' },
      { giorno: '2026-11-02', sigla: 'eco', colonna: '', fascia: 'M' },
      { giorno: '2026-11-02', sigla: 'op', colonna: '', fascia: 'P' },
      { giorno: '2026-11-03', sigla: 'N', colonna: '' },
      { giorno: '2026-11-05', sigla: 'RIPCO', colonna: '', giornata: 'riposo' },
      { giorno: '2026-11-06', sigla: 'F', colonna: '', giornata: 'ferie' },
      { giorno: '2026-11-08', sigla: 'Cs', colonna: '', nelFile: 'cons', fascia: 'M' },
    ] })
  })

  it('guardie: tra i colleghi solo chi è in triage nello stesso orario', () => {
    const colonne = [titolo, ...tabella([['ALTRA TABELLA'], ['', 'Rossi', 'BIANCHI', 'Verdi'], ['Lunedì 2', 'G', 'GSP', 'G'], ['Martedì 3', 'NSP', 'G', 'N'], ['Mercoledì 4', 'eco', 'smo', 'op'], ['Giovedì 5', 'N', 'NSP', 'G']], 2)]
    expect(leggiTurni(colonne, ['Rossi']).turni.map((t) => [t.giorno, t.colleghi])).toEqual([
      ['2026-11-02', ['Verdi']], ['2026-11-03', ['Verdi']], ['2026-11-04', undefined], ['2026-11-05', undefined],
    ])
  })

  it('griglia: insieme solo nella stessa parte della giornata', () => {
    const pezzo = (testo: string, x: number, y: number): PezzoTesto => ({ testo, x, y, larghezza: testo.length * 5, pagina: 1 })
    const casella = (giorno: number, n = 0) => 248 + 54 * (giorno - 1) + 18 * n
    const griglia = [
      pezzo('novembre 2026', 148, 143), ...[1, 2, 3, 4, 5, 6].map((g) => pezzo(`${g}L`, casella(g) + 22, 143)),
      // Bianchi: eco di mattina, reparto tutto il giorno, op di pomeriggio, sala parto di notte.
      pezzo('Bianchi', 170, 174), pezzo('eco', casella(1), 174), ...[0, 1, 2].map((n) => pezzo('ROS', casella(2, n), 174)), pezzo('op', casella(3, 1), 174), pezzo('NSP', casella(4), 174), pezzo('F', casella(5), 174),
      pezzo('Rossi', 170, 190), pezzo('II anno', 60, 190), pezzo('eco', casella(1), 190), pezzo('R', casella(2, 1), 190), pezzo('op', casella(3), 190), pezzo('N', casella(4), 190), pezzo('F', casella(5), 190),
      pezzo('VERDI', 170, 206), pezzo('eco', casella(1, 1), 206), pezzo('R', casella(2), 206), pezzo('op', casella(3), 206), pezzo('N', casella(4), 206), pezzo('N', casella(4, 1), 206),
    ]
    expect(leggiTurni(griglia, ['Rossi']).turni.map((t) => [t.giorno, t.sigla, t.fascia, t.colleghi])).toEqual([
      ['2026-11-01', 'eco', 'M', ['Bianchi']], ['2026-11-02', 'R', 'P', ['Bianchi']], ['2026-11-03', 'op', 'M', ['Verdi']],
      ['2026-11-04', 'N', undefined, ['Verdi']], ['2026-11-05', 'F', undefined, undefined],
    ])
  })

  it('Excel: una casella unita vale per tutte le parti del giorno che copre', async () => {
    const { pezziDaCelle } = await import('../src/moduli/turni/leggiExcel')
    const c = (riga: number, colonna: number, testo: string, colonne = 1) => ({ riga, colonna, testo, colonne })
    const pezzi = pezziDaCelle('Novembre 2026', 1, [...[1, 2, 3, 4, 5].map((n) => c(1, 2 + 3 * (n - 1), `${n}L`, 3)),
      c(2, 1, 'Rossi'), c(2, 2, 'eco', 3), c(2, 5, 'eco'), c(2, 9, 'eco'),
      c(3, 1, 'Bianchi'), c(3, 3, 'eco'), c(3, 6, 'eco'), c(3, 8, 'eco', 2)])
    expect(leggiTurni(pezzi, ['Rossi']).turni.map((t) => [t.giorno, t.fascia, t.colleghi])).toEqual([
      ['2026-11-01', undefined, ['Bianchi']], ['2026-11-02', 'M', undefined], ['2026-11-03', 'P', ['Bianchi']],
    ])
  })

  it('senza mese o senza nome non trova niente', () => {
    const pezzi = tabella([['', 'Rossi'], ['Lunedì 2', 'G']])
    expect(leggiTurni(pezzi, ['Rossi']).turni).toEqual([])
    expect(leggiTurni([titolo, ...pezzi], []).turni).toEqual([])
  })

  it('collega la sigla al turno tipo', () => {
    expect(modelloPerSigla('gsp', [{ sigla: 'G' }, { sigla: 'GSP' }])).toEqual({ sigla: 'GSP' })
  })
})

describe('griglia dei turni da Excel', () => {
  it('ricava giorni e mese dalle caselle', async () => {
    const { pezziDaCelle } = await import('../src/moduli/turni/leggiExcel')
    const giorni = [2, 3, 4, 5, 6].map((n, i) => ({ riga: 1, colonna: 5 + 3 * i, testo: `${n}L`, colonne: 3 }))
    const pezzi = pezziDaCelle('Novembre 2026', 1, [...giorni,
      { riga: 3, colonna: 1, testo: 'Rossi', colonne: 1 }, { riga: 3, colonna: 2, testo: 'G', colonne: 1 },
      { riga: 3, colonna: 5, testo: 'eco', colonne: 1 }, { riga: 3, colonna: 9, testo: 'op', colonne: 1 }])
    expect(leggiTurni(pezzi, ['Rossi']).turni.map((t) => [t.giorno, t.sigla])).toEqual([['2026-11-01', 'G'], ['2026-11-02', 'eco'], ['2026-11-03', 'op']])
  })
})

describe('mese dal nome del file', () => {
  it('legge mese e anno', () => {
    expect(meseDelNome('Guardie novembre 2026.docx.pdf')).toBe('2026-11')
    expect(meseDelNome('turni_Dicembre.pdf', 2026)).toBe('2026-12')
    expect(meseDelNome('turni.pdf', 2026)).toBeUndefined()
  })
})

describe('file dei turni per mese', () => {
  it('raggruppa per mese del nome o del caricamento', async () => {
    const { fileTurniPerMese } = await import('../src/moduli/turni/fileTurni')
    const ott = Date.parse('2026-10-27T12:00:00Z')
    const g = fileTurniPerMese([
      { nome: 'Guardie novembre 2026.pdf', creatoIl: ott, collegatoA: 'file-turni' },
      { nome: 'turni.pdf', creatoIl: ott + 1, collegatoA: 'file-turni' },
      { nome: 'Turni novembre.pdf', creatoIl: ott + 2, collegatoA: 'file-turni' },
      { nome: 'altro.pdf', creatoIl: ott, collegatoA: 'procedura:1' },
    ])
    expect(g.map((x) => [x.mese, x.file.map((f) => f.nome)])).toEqual([
      ['2026-11', ['Turni novembre.pdf', 'Guardie novembre 2026.pdf']],
      ['2026-10', ['turni.pdf']],
    ])
  })
})
