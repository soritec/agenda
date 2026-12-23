import { EstraiDaFile } from './EstraiDaFile'
import { useMemo, useState } from 'react'
import { giornoDi, intervalloMese, istante, stessoGiorno } from '../../../nucleo/calendario'
import { eFestivo } from '../../../nucleo/festivita'
import * as F from '../../../nucleo/formati'
import { elimina, salva, salvaTanti } from '../../../dati/archivio'
import { CATALOGO_SCUOLA } from '../catalogoScuola'
import { conOrariFissi } from '../senzaOrari'
import { eliminaTurno as eliminaTurnoConSmonto, segnaGiornate, spostaTurno, togliGiornata } from '../smonto'
import { useTrascinamento, type Rilascio } from '../../../interfaccia/trascina'
import { turnoSpostato } from '../../agenda/sposta'
import type { GiornataSpeciale, Turno } from '../../../dati/modello'
import { annoAccademico, FERIE_ANNUE, ferieUsate, nomeAnnoAccademico } from '../ferie'
import { giornoPagamentoAmt } from '../../budget/logica'
import { tariffaPerIConti } from '../amt'
import { giorniMalattia, turniFatti } from '../malattia'
import { scambiaNelGiorno } from '../ordineGiorno'
import { useCollezione, useImpostazioni } from '../../../dati/hooks'
import { Foglio, mostraAvviso } from '../../../interfaccia/componenti'
import { GiornoRapido } from './GiornoRapido'
import { eliminaVoceScuola, useVociScuola, VoceScuola } from './VoceScuola'
import { usePressioneLunga } from '../../../interfaccia/pressione'
import { SchedaScuola } from '../../specializzazione/viste/Indicazioni'
import type { VoceScuola as Voce } from '../scuola'
import { SceltaOspedale } from './SceltaOspedale'
import { SvuotaMese } from './SvuotaMese'
import { assegnazioneDelMese } from '../assegnazioni'
import { IconaAvanti, IconaCestino, IconaImpostazioni, IconaIndietro, IconaPiu, IconaSalvadanaio, IconaStampa, IconaArticolo } from '../../../interfaccia/icone'
import { parametroMese } from '../../../interfaccia/navigazione'
import { sovrapposizioni } from '../controlli'
import { calcolaRiepilogo } from '../riepilogo'
import { AREE_ROTAZIONE, areaDelMese, MESI_PER_ROTAZIONE, TITOLI_AREA, type AreaRotazione } from '../rotazione'
import { ETICHETTE_GIORNATA, minuti, TIPI_GIORNATA, tipoGiornataDa, tipoTurnoDa, TITOLI_GIORNATA, TITOLI_TIPO_TURNO, type TipoTurno } from '../tipi'
import { celleMese, chiaveGiorno, classeSigla, coloreDi, datiConSede, datiDa, larghezzaTurno, sedeEffettiva, oggi, orarioCompatto, perId, siglaTurno, testoAlPassaggio, titoloTurno, turniPerGiorno } from '../supporto'

const GIORNI = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom']

export function VistaTurni({ anno, mese }: { anno: number; mese: number }) {
  const turni = useCollezione('turni')
  const modelli = useCollezione('modelliTurno')
  const sedi = useCollezione('sedi')
  const periodi = useCollezione('periodiRotazione')
  const assegnazioni = useCollezione('assegnazioni')
  const ferie = useCollezione('ferie')
  const impostazioni = useImpostazioni()
  const scuola = useVociScuola(anno, mese)
  const [schedaScuola, setSchedaScuola] = useState<Voce>()
  // Solo tenendo premuto (o col clic destro): al passaggio del mouse non compare nessuna ×.
  const pressioneScuola = usePressioneLunga()
  async function eliminaScuola(v: Voce) {
    pressioneScuola.setAttivo(undefined)
    const annulla = await eliminaVoceScuola(v, impostazioni?.riunioniTolte)
    mostraAvviso(`Eliminato: ${v.nome}`, () => void annulla())
  }
  const [sceltaArea, setSceltaArea] = useState(false)
  const [sceltaOspedale, setSceltaOspedale] = useState(false)
  const [estrai, setEstrai] = useState(false)
  const [svuota, setSvuota] = useState(false)
  // Giorno in cui l'utente ha tenuto premuto un turno: mostra le × per eliminare.
  const [inModifica, setInModifica] = useState<string>()
  const [giornoAperto, setGiornoAperto] = useState<string>()
  const ferieDelGiorno = useMemo(() => new Map((ferie ?? []).map((f) => [f.giorno, f])), [ferie])
  const malattia = useMemo(() => giorniMalattia(ferie), [ferie])
  type Trascinato = { turno?: Turno; giornata?: GiornataSpeciale }
  // Tenere premuto: compare la × del giorno; tenere premuto e muovere (o trascinare col mouse): sposta in un altro giorno.
  const pressione = useTrascinamento<Trascinato>((x, dove) => void sposta(x, dove), (giorno) => setInModifica(giorno.split('|')[0]))
  async function sposta(x: Trascinato, dove: Rilascio) {
    setInModifica(undefined)
    if (x.turno) {
      const da = chiaveGiorno(giornoDi(x.turno.inizio))
      if (da === dove.giorno) {
        // Stesso giorno: lasciato sopra un altro turno (o ce n'è solo un altro) → si scambiano mattina e pomeriggio.
        const delGiorno = perGiorno.get(da) ?? []
        const altro = delGiorno.find((t) => t.id === dove.sopra && t.id !== x.turno!.id) ?? (delGiorno.length === 2 && dove.sopra !== x.turno.id ? delGiorno.find((t) => t.id !== x.turno!.id) : undefined)
        if (!altro) return
        const cambiati = scambiaNelGiorno(delGiorno, x.turno.id, altro.id)
        if (!cambiati) { mostraAvviso('Questi turni hanno già un orario: cambialo aprendo il turno'); return }
        const prima = delGiorno.filter((t) => cambiati.some((c) => c.id === t.id))
        await salvaTanti('turni', cambiati)
        mostraAvviso(`Scambiati: ${titoloTurno(x.turno, mappaModelli)} e ${titoloTurno(altro, mappaModelli)}`, () => void salvaTanti('turni', prima))
        return
      }
      const annulla = await spostaTurno(x.turno, turnoSpostato(x.turno, { giorno: dove.giorno }))
      mostraAvviso(`${titoloTurno(x.turno, mappaModelli)} spostato a ${F.dataEstesa(istante(Number(dove.giorno.slice(0, 4)), Number(dove.giorno.slice(5, 7)), Number(dove.giorno.slice(8, 10)), 12))}`, () => void annulla())
    } else if (x.giornata) {
      const g = x.giornata
      if (g.giorno === dove.giorno) return
      if (ferieDelGiorno.has(dove.giorno)) { mostraAvviso('Quel giorno ha già una giornata segnata'); return }
      if (tipoGiornataDa(g.tipo) === 'malattia') {
        const annullaTolta = await togliGiornata(g)
        const annullaSegnata = await segnaGiornate([dove.giorno], 'malattia')
        mostraAvviso('Malattia spostata', () => void annullaSegnata().then(annullaTolta))
        return
      }
      await salva('ferie', { ...g, giorno: dove.giorno })
      mostraAvviso(`${TITOLI_GIORNATA[tipoGiornataDa(g.tipo)]} spostato`, () => void salva('ferie', g))
    }
  }
  async function eliminaGiornata(g: GiornataSpeciale, nome: string) {
    const annulla = await togliGiornata(g)
    setInModifica(undefined)
    mostraAvviso(`Tolto: ${nome}`, () => void annulla())
  }
  async function eliminaTurno(id: string, nome: string) {
    const annulla = await eliminaTurnoConSmonto(id)
    setInModifica(undefined)
    mostraAvviso(`Eliminato: ${nome}`, () => void annulla())
  }

  const mappaModelli = useMemo(() => perId(modelli), [modelli])
  const mappaSedi = useMemo(() => perId(sedi), [sedi])
  const perGiorno = useMemo(() => turniPerGiorno(turni ?? []), [turni])
  const sabatoFestivo = impostazioni?.sabatoFestivo
  const tariffaAmtCent = tariffaPerIConti(impostazioni)
  const tariffaAmtLordaCent = impostazioni?.tariffaAmtLordaCent
  const riepilogo = useMemo(
    () => (turni && impostazioni ? calcolaRiepilogo(turniFatti(turni, malattia).map((t) => datiConSede(t, assegnazioni)), anno, mese, { sabatoFestivo, tariffaAmtCent, tariffaAmtLordaCent }) : undefined),
    [tariffaAmtCent, tariffaAmtLordaCent, turni, malattia, assegnazioni, impostazioni, sabatoFestivo, anno, mese],
  )
  const delMese = useMemo(() => {
    const { inizio, fine } = intervalloMese(anno, mese)
    return (turni ?? []).filter((t) => t.inizio >= inizio && t.inizio < fine)
  }, [turni, anno, mese])
  const numeroSovrapposizioni = useMemo(() => sovrapposizioni(turniFatti(delMese, malattia).map(datiDa)).length, [delMese, malattia])
  const tipiDelMese = useMemo(() => [...new Set(delMese.map((t) => tipoTurnoDa(t.tipo)))] as TipoTurno[], [delMese])
  const amtDelMese = useMemo(() => [...new Map(delMese.filter((t) => tipoTurnoDa(t.tipo) === 'amt').map((t) => [titoloTurno(t, mappaModelli), coloreDi(t, mappaModelli)]))], [delMese, mappaModelli])
  const prossimi = useMemo(() => {
    const ora = Date.now()
    return turniFatti(turni ?? [], malattia).filter((t) => t.fine > ora).sort((a, b) => a.inizio - b.inizio).slice(0, 5)
  }, [turni, malattia])

  const qui = parametroMese(anno, mese)
  const pagamentoAmt = giornoPagamentoAmt(qui, impostazioni?.giornoPagamentoAmt)
  const giornateMese = TIPI_GIORNATA.map((tipo) => ({
    tipo, numero: (ferie ?? []).filter((f) => f.giorno.startsWith(qui) && tipoGiornataDa(f.tipo) === tipo).length,
  })).filter((x) => x.numero > 0)
  const area = periodi ? areaDelMese(periodi, anno, mese) : undefined
  const ancoraDelMese = periodi?.find((p) => p.meseInizio === qui)
  const ospedale = assegnazioni ? assegnazioneDelMese(assegnazioni, anno, mese) : undefined
  const precedente = mese === 1 ? parametroMese(anno - 1, 12) : parametroMese(anno, mese - 1)
  const successivo = mese === 12 ? parametroMese(anno + 1, 1) : parametroMese(anno, mese + 1)
  const g0 = oggi()

  async function scegliArea(a: AreaRotazione) {
    await salva('periodiRotazione', ancoraDelMese ? { ...ancoraDelMese, area: a } : { meseInizio: qui, area: a })
    setSceltaArea(false)
  }

  return (
    <div className="schermata">
      <header className="testata-turni">
        <h1 className="titolo-grande">Turni</h1>
        <div className="pillole">
          {periodi && (
            <button type="button" className={`pillola${area ? ` ${area.area}` : ''}`} onClick={() => setSceltaArea(true)}>
              {area ? `${TITOLI_AREA[area.area]} · mese ${area.meseDellaRotazione} di ${MESI_PER_ROTAZIONE}` : 'Scegli l’area di rotazione'}
            </button>
          )}
          {assegnazioni && (
            <button type="button" className={`pillola${ospedale ? ' ospedale' : ''}`} onClick={() => setSceltaOspedale(true)}>
              {ospedale && mappaSedi.get(ospedale.periodo.sedeId)
                ? `${mappaSedi.get(ospedale.periodo.sedeId)!.nome} · mese ${ospedale.meseDelPeriodo} di ${ospedale.periodo.mesi}`
                : 'Scegli l’ospedale'}
            </button>
          )}
        </div>
        <div className="riga-azioni azioni">
          <button type="button" className="pulsante con-icona" onClick={() => setEstrai(true)} aria-label="Estrai i turni dai file" title="Estrai i turni dai file"><IconaArticolo dimensione={18} /><span className="solo-largo">Estrai da file</span></button>
          <a className="pulsante con-icona" href={`#/turni/stampa?mese=${qui}`} aria-label="Stampa, PDF e Calendario Apple"><IconaStampa dimensione={18} /><span className="solo-largo">Stampa ed esporta</span></a>
          {delMese.length + giornateMese.reduce((n, g) => n + g.numero, 0) > 0 && (
            <button type="button" className="pulsante tondo pericolo" onClick={() => setSvuota(true)} aria-label="Svuota il mese" title="Svuota il mese"><IconaCestino dimensione={18} /></button>
          )}
          <a className="pulsante tondo" href="#/turni/impostazioni" aria-label="Turni tipo, sedi e regole"><IconaImpostazioni dimensione={18} /></a>
          <a className="pulsante tondo primario" href={`#/turni/nuovi?mese=${qui}`} aria-label="Aggiungi turni"><IconaPiu dimensione={18} /></a>
        </div>
      </header>
      <div className="riga-azioni navigazione-mese">
        <a className="pulsante tondo" href={`#/turni?mese=${precedente}`} aria-label="Mese precedente"><IconaIndietro dimensione={18} /></a>
        <a className="pulsante" href={`#/turni?mese=${parametroMese(g0.anno, g0.mese)}`} title="Torna al mese di oggi"
          style={{ minWidth: 150, fontWeight: 600, textTransform: 'capitalize' }}>{F.mese(istante(anno, mese, 1))}</a>
        <a className="pulsante tondo" href={`#/turni?mese=${successivo}`} aria-label="Mese successivo"><IconaAvanti dimensione={18} /></a>
        {riepilogo && riepilogo.turniAmt > 0 && (riepilogo.compensoAmtCent > 0 || !tariffaAmtCent) && (
          <a className="extra-amt" href={riepilogo.compensoAmtCent > 0 ? '#/budget?mese=' + pagamentoAmt.slice(0, 7) : '#/turni/impostazioni'}>
            <IconaSalvadanaio dimensione={18} />
            {riepilogo.compensoAmtCent > 0
              ? <span>Extra AMT <strong className="numeri">+{F.importo(riepilogo.compensoAmtCent)}</strong>{impostazioni?.tariffaAmtCent ? ' netti' : tariffaAmtLordaCent ? ' lordi' : ''}{impostazioni?.tariffaAmtCent && riepilogo.lordoAmtCent > 0 ? <span className="numeri"> · {F.importo(riepilogo.lordoAmtCent)} lordi</span> : null}<span className="quando"> · il {Number(pagamentoAmt.slice(8))} {F.mese(istante(Number(pagamentoAmt.slice(0, 4)), Number(pagamentoAmt.slice(5, 7)), 1)).slice(0, 3)}</span></span>
              : <span>Scrivi la tariffa AMT</span>}
          </a>
        )}
      </div>

      {modelli && modelli.length === 0 && (
        <div className="scheda">
          <div className="titolo-sezione">Per iniziare, carica i turni tipo</div>
          <p className="secondario">Con un tocco aggiungo le sigle della scuola (G, N, R, P, DSO, E, Sop…). Poi puoi modificarle o aggiungerne altre.</p>
          <div className="riga-azioni">
            <button type="button" className="pulsante primario" onClick={() => void salvaTanti('modelliTurno', CATALOGO_SCUOLA.map((v, i) => ({
              nome: v.nome, sigla: v.sigla, tipo: v.tipo, ordine: i,
              minutoInizio: v.orari[0], minutoFine: v.orari[1], tuttoIlGiorno: !conOrariFissi(v.tipo) || undefined, info: v.info,
            })))}>Carica le sigle della scuola</button>
            <a className="pulsante" href="#/turni/impostazioni">Crea a mano</a>
          </div>
        </div>
      )}

      <div className="colonne">
        <div className="principale">
          <section className="mese grande" aria-label="Calendario del mese: tocca un giorno per aggiungere un turno">
            <div className="giorni-settimana">{GIORNI.map((g) => <span key={g}>{g}</span>)}</div>
            <div className="griglia">
              {celleMese(anno, mese).map((g, i) => {
                if (!g) return <span key={`v${i}`} />
                const k = chiaveGiorno(g)
                const delGiorno = perGiorno.get(k) ?? []
                const festivo = eFestivo(istante(g.anno, g.mese, g.giorno, 12), { sabatoFestivo })
                const classi = ['cella', festivo && 'festivo', stessoGiorno(g, g0) && 'oggi'].filter(Boolean).join(' ')
                const ferieGiorno = ferieDelGiorno.get(k)
                const modifica = inModifica === k
                return (
                  <div key={k} data-giorno={k} className={`${classi}${ferieGiorno ? ` g-${tipoGiornataDa(ferieGiorno.tipo)}` : ''}`}>
                    <button type="button" className="aggiungi"
                      onClick={() => (inModifica ? setInModifica(undefined) : setGiornoAperto(k))}
                      aria-label={`Apri ${F.dataEstesa(istante(g.anno, g.mese, g.giorno, 12))}: aggiungi turni o giornate`} />
                    <span className="numero">{g.giorno}</span>
                    <span className="sigle">
                      {ferieGiorno && (
                        <span className="riga-turno">
                          <button type="button" className={`etichetta-giornata g-${tipoGiornataDa(ferieGiorno.tipo)}`}
                            {...pressione.gestori(`${k}|g`, { giornata: ferieGiorno })}
                            onClick={() => { if (pressione.eraPressione() || modifica) return; setGiornoAperto(k) }}
                            aria-label={`${TITOLI_GIORNATA[tipoGiornataDa(ferieGiorno.tipo)]}. Tieni premuto per togliere`}>
                            {ETICHETTE_GIORNATA[tipoGiornataDa(ferieGiorno.tipo)]}
                          </button>
                          <button type="button" className={`elimina rapida${modifica ? ' visibile' : ''}`} aria-label={`Togli ${TITOLI_GIORNATA[tipoGiornataDa(ferieGiorno.tipo)]}`}
                            onClick={() => void eliminaGiornata(ferieGiorno, TITOLI_GIORNATA[tipoGiornataDa(ferieGiorno.tipo)])}>×</button>
                        </span>
                      )}
                      {delGiorno.map((t) => {
                        const nome = titoloTurno(t, mappaModelli)
                        const alPassaggio = testoAlPassaggio(t, tipoTurnoDa(t.tipo) === 'amt' ? mappaSedi.get(t.sedeId ?? '')?.nome : undefined)
                        return (
                          <span key={t.id} className="turno-mini">
                            <span className="riga-turno">
                              <a className={`${classeSigla(t.tipo, coloreDi(t, mappaModelli))} barra-turno${malattia.has(k) ? ' saltato' : ''}`} style={{ width: larghezzaTurno(t) }} href={`#/turni/${t.id}`}
                                data-elemento={t.id} data-nota={modifica ? undefined : alPassaggio}
                                {...pressione.gestori(`${k}|${t.id}`, { turno: t })}
                                onClick={(e) => { if (pressione.eraPressione() || modifica) e.preventDefault() }}
                                aria-label={`${nome}, ${t.tuttoIlGiorno ? 'tutto il giorno' : `${F.ora(t.inizio)}–${F.ora(t.fine)}`}${alPassaggio ? `. ${alPassaggio}` : ''}${malattia.has(k) ? '. Non fatto per malattia' : ''}. Tieni premuto per eliminare`}>
                                {siglaTurno(t, mappaModelli)}
                                {t.note && !modifica && <span className="ha-nota" />}
                              </a>
                              <button type="button" className={`elimina rapida${modifica ? ' visibile' : ''}`} aria-label={`Elimina ${nome}`} onClick={() => void eliminaTurno(t.id, nome)}>×</button>
                            </span>
                            {!modifica && orarioCompatto(t) && <span className="orario-mini">{orarioCompatto(t)}</span>}
                          </span>
                        )
                      })}
                      {(scuola.get(k) ?? []).map((v) => (
                        <span key={v.chiave} className="voce-premibile" {...pressioneScuola.gestori(v.chiave)}>
                          <VoceScuola voce={v} onApri={() => { if (!pressioneScuola.eraPressione()) setSchedaScuola(v) }} />
                          {pressioneScuola.attivo === v.chiave && <button type="button" className="x-elimina in-riga" aria-label={`Elimina ${v.nome}`} onClick={() => void eliminaScuola(v)}>×</button>}
                        </span>
                      ))}
                    </span>
                  </div>
                )
              })}
            </div>
          </section>
          <span className="secondario piccolo non-stampare">Tocca un giorno per aggiungere turni, ferie, riposo… Tieni premuto un turno per eliminarlo, o tienilo premuto e trascinalo in un altro giorno (o sopra un altro turno, per scambiare mattina e pomeriggio).</span>
          {tipiDelMese.length > 0 && (
            <div className="legenda">
              {tipiDelMese.filter((t) => TITOLI_TIPO_TURNO[t] && t !== 'amt').map((t) => (
                <span key={t}><span className={classeSigla(t)} style={{ minWidth: 14, height: 12 }} />{TITOLI_TIPO_TURNO[t]}</span>
              ))}
              {amtDelMese.map(([nome, colore]) => <span key={nome}><span className={classeSigla('amt', colore)} style={{ minWidth: 14, height: 12 }} />{nome}</span>)}
            </div>
          )}
        </div>

        <aside className="laterale-destra">
          {riepilogo && (
            <a className="striscia" href={`#/turni/riepilogo?mese=${qui}`}>
              <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span className="secondario piccolo">Questo mese</span>
                <span className="numeri" style={{ fontWeight: 600 }}>
                  {F.durata(riepilogo.minutiTotali)} · {riepilogo.numeroTurni} turni · {riepilogo.guardieGiorno} guardie di giorno · {riepilogo.notti} guardie di notte · {riepilogo.turniFestivi} festivi
                  {giornateMese.filter((x) => x.tipo !== 'smontoNotte').map((x) => ` · ${x.numero} ${TITOLI_GIORNATA[x.tipo].toLowerCase()}`).join('')}
                </span>
                {riepilogo.turniAmt > 0 && <span className="numeri piccolo">AMT, contati a parte: {riepilogo.turniAmt === 1 ? '1 turno' : `${riepilogo.turniAmt} turni`}{riepilogo.minutiAmt > 0 ? ` · ${F.durata(riepilogo.minutiAmt)}` : ''}</span>}
              </span>
              <IconaAvanti dimensione={16} />
            </a>
          )}
          <a className="piccolo" href="#/specializzazione/ferie" title="Anno accademico, da novembre a ottobre. Contano solo i giorni dal lunedì al venerdì non festivi">Ferie {nomeAnnoAccademico(annoAccademico(qui))}: {ferieUsate(ferie ?? [], annoAccademico(qui))} giorni su {FERIE_ANNUE}</a>
          {numeroSovrapposizioni > 0 && (
            <div className="avviso">
              {numeroSovrapposizioni === 1 ? 'Due turni si sovrappongono' : `${numeroSovrapposizioni} sovrapposizioni tra turni`} in questo mese.
            </div>
          )}
          <section>
            <h2 className="titolo-sezione" style={{ marginBottom: 8 }}>Prossimi</h2>
            <div className="lista">
              {prossimi.length === 0 && <div className="vuoto">Nessun turno in programma</div>}
              {prossimi.map((t) => (
                <a key={t.id} className="riga" href={`#/turni/${t.id}`}>
                  <span className="numeri" style={{ width: 56, textAlign: 'center', lineHeight: 1.15 }}>
                    <span className="secondario piccolo" style={{ display: 'block', textTransform: 'uppercase' }}>{F.dataBreve(t.inizio).split(' ')[0]}</span>
                    <span style={{ fontSize: 20, fontWeight: 600 }}>{F.dataBreve(t.inizio).split(' ')[1]}</span>
                  </span>
                  <span className="crescente">
                    <span style={{ fontWeight: 500 }}>{titoloTurno(t, mappaModelli)}</span>
                    <span className="secondario piccolo numeri">
                      {t.tuttoIlGiorno ? 'Tutto il giorno' : `${F.ora(t.inizio)} – ${F.ora(t.fine)}`}{mappaSedi.get(sedeEffettiva(t, assegnazioni) ?? '') ? ` · ${mappaSedi.get(sedeEffettiva(t, assegnazioni) ?? '')!.nome}` : ''}
                    </span>
                  </span>
                  {minuti(datiDa(t)) > 0 && <span className="secondario piccolo numeri">{F.durata(minuti(datiDa(t)))}</span>}
                </a>
              ))}
            </div>
          </section>
        </aside>
      </div>

      {schedaScuola && <SchedaScuola voce={{ ...schedaScuola, titolo: schedaScuola.nome }} onChiudi={() => setSchedaScuola(undefined)} />}
      <EstraiDaFile aperto={estrai} onChiudi={() => setEstrai(false)} />
      {svuota && (
        <SvuotaMese anno={anno} mese={mese} turni={delMese.length} giornate={giornateMese.reduce((n, g) => n + g.numero, 0)} onChiudi={() => setSvuota(false)} />
      )}
      {sceltaOspedale && <SceltaOspedale anno={anno} mese={mese} onChiudi={() => setSceltaOspedale(false)} />}
      {giornoAperto && <GiornoRapido giorno={giornoAperto} onCambia={setGiornoAperto} onChiudi={() => setGiornoAperto(undefined)} />}

      <Foglio aperto={sceltaArea} titolo="Area di rotazione" onChiudi={() => setSceltaArea(false)}>
        <p className="secondario" style={{ margin: 0 }}>
          Scegli l'area di {F.mese(istante(anno, mese, 1))}. Da questo mese contano {MESI_PER_ROTAZIONE} mesi di quell'area, poi l'app alterna da sola Ginecologia e Ostetricia ogni {MESI_PER_ROTAZIONE} mesi.
        </p>
        <div className="scelte">
          {AREE_ROTAZIONE.map((a) => (
            <button key={a} type="button" className="scelta" aria-pressed={area?.area === a && area.scelto} onClick={() => void scegliArea(a)}>
              <span style={{ fontWeight: 600 }}>{TITOLI_AREA[a]}</span>
              <span className="secondario piccolo">da {F.mese(istante(anno, mese, 1))}</span>
            </button>
          ))}
        </div>
        {ancoraDelMese && (
          <button type="button" className="pulsante pericolo" onClick={() => void elimina('periodiRotazione', ancoraDelMese.id).then(() => setSceltaArea(false))}>
            Togli la scelta fatta per questo mese
          </button>
        )}
      </Foglio>
    </div>
  )
}
