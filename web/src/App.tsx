import { useMemo } from 'react'
import { aggiungiGiorni, giornoDi, inizioGiorno } from './nucleo/calendario'
import * as F from './nucleo/formati'
import { linkGoogleMaps } from './nucleo/viaggio'
import { useCollezione, useImpostazioni } from './dati/hooks'
import { profiloPrincipale } from './dati/profili'
import { ErrorePagina } from './interfaccia/ErrorePagina'
import { Guscio, InArrivo, SEZIONI, type Sezione } from './interfaccia/Guscio'
import { meseDaParametro, useRotta } from './interfaccia/navigazione'
import { DettaglioTurno } from './moduli/turni/viste/DettaglioTurno'
import { ImpostazioniTurni } from './moduli/turni/viste/ImpostazioniTurni'
import { NuoviTurni } from './moduli/turni/viste/NuoviTurni'
import { RiepilogoTurni } from './moduli/turni/viste/RiepilogoTurni'
import { StampaTurni } from './moduli/turni/viste/StampaTurni'
import { Impostazioni } from './interfaccia/Impostazioni'
import { SezioneInArrivo, Specializzazione } from './moduli/specializzazione/viste/Specializzazione'
import { Agenda, ElencoImpegni } from './moduli/agenda/viste/Agenda'
import { Task, TaskDiOggi } from './moduli/task/viste/Task'
import { Budget, CategorieBudget } from './moduli/budget/viste/Budget'
import { Casa } from './moduli/casa/viste/Casa'
import { Applications } from './moduli/applications/viste/Applications'
import { Commercial } from './moduli/commercial/viste/Commercial'
import { Salvati } from './moduli/commercial/viste/Salvati'
import { Studio } from './moduli/studio/viste/Studio'
import { CorsiEcm, JournalClubPagina } from './moduli/specializzazione/viste/EcmJournal'
import { Journaling } from './moduli/journaling/viste/Journaling'
import { AbitudiniDiOggi } from './moduli/abitudini/viste/HabitTracker'
import { RaccoltaPostIt } from './moduli/oggi/PostIt'
import { Chat, PromemoriaDiOggi } from './moduli/chat/Chat'
import { ScegliProfiloCompatto } from './interfaccia/profili'
import { Calcolatori } from './moduli/calcolatori/Calcolatori'
import { Logbook } from './moduli/specializzazione/viste/Logbook'
import { EsamiOLezioni } from './moduli/specializzazione/viste/Esami'
import { Tasse } from './moduli/specializzazione/viste/Tasse'
import { FileTurni } from './moduli/specializzazione/viste/FileTurni'
import { DiarioTurni } from './moduli/specializzazione/viste/DiarioTurni'
import { FileUtili } from './moduli/specializzazione/viste/FileUtili'
import { StoricoFerie } from './moduli/specializzazione/viste/StoricoFerie'
import { BannerConsultorio } from './moduli/turni/viste/BannerConsultorio'
import { BannerOrari, FineTurnoOggi } from './moduli/turni/viste/BannerOrari'
import { SchedaProcedura } from './moduli/specializzazione/viste/SchedaProcedura'
import { ImpostazioniSpecializzazione } from './moduli/specializzazione/viste/ImpostazioniSpecializzazione'
import { IconaImpostazioni, IconaPin } from './interfaccia/icone'
import { VistaTurni } from './moduli/turni/viste/VistaTurni'
import { impegniTra } from './moduli/agenda/impegni'
import { chiaveGiorno, classeSigla, coloreDi, datiDa, oggi, perId, sedeEffettiva, siglaTurno, testoColleghi, titoloTurno, turniPerGiorno } from './moduli/turni/supporto'
import { giorniMalattia } from './moduli/turni/malattia'
import { minuti } from './moduli/turni/tipi'

export function App() {
  const { percorso, parametri } = useRotta()
  const [sezione = 'oggi', sotto] = percorso
  const g0 = oggi()
  const { anno, mese } = meseDaParametro(parametri.get('mese'), { anno: g0.anno, mese: g0.mese })

  let pagina
  if (sezione === 'turni') {
    if (sotto === 'nuovi') pagina = <NuoviTurni anno={anno} mese={mese} giorniIniziali={parametri.get('giorni')?.split(',') ?? []} />
    else if (sotto === 'riepilogo') pagina = <RiepilogoTurni anno={anno} mese={mese} />
    else if (sotto === 'impostazioni') pagina = <ImpostazioniTurni />
    else if (sotto === 'stampa') pagina = <StampaTurni anno={anno} mese={mese} />
    else if (sotto) pagina = <DettaglioTurno key={sotto} id={sotto} />
    else pagina = <VistaTurni anno={anno} mese={mese} />
  } else if (sezione === 'agenda') {
    pagina = <Agenda key={sotto ? `${sotto}-${percorso[2]}` : 'agenda'} vistaParam={parametri.get('vista')} giornoParam={parametri.get('giorno')} eventoAperto={sotto === 'evento' ? percorso[2] : undefined} notaAperta={sotto === 'nota' ? percorso[2] : undefined} />
  } else if (sezione === 'specializzazione') {
    if (sotto === 'logbook') pagina = <Logbook key={parametri.get('nuova') ?? ''} apriNuova={parametri.get('nuova') === '1'} />
    else if (sotto === 'esami') pagina = <EsamiOLezioni key="esame" tipo="esame" />
    else if (sotto === 'lezioni') pagina = <EsamiOLezioni key="lezione" tipo="lezione" />
    else if (sotto === 'riunioni') pagina = <EsamiOLezioni key="riunione" tipo="riunione" />
    else if (sotto === 'tasse') pagina = <Tasse />
    else if (sotto === 'fileturni') pagina = <FileTurni />
    else if (sotto === 'fileutili') pagina = <FileUtili />
    else if (sotto === 'ferie') pagina = <StoricoFerie />
    else if (sotto === 'diario') pagina = <DiarioTurni />
    else if (sotto === 'ecm') pagina = <CorsiEcm />
    else if (sotto === 'journal') pagina = <JournalClubPagina />
    else if (sotto === 'procedura' && percorso[2]) pagina = <SchedaProcedura id={percorso[2]} />
    else if (sotto === 'calcolatori') pagina = <Calcolatori key={percorso[2] ?? ''} id={percorso[2]} />
    else if (sotto === 'ricerca') pagina = <SezioneInArrivo titolo="Ricerca" testo="Questa sezione la sviluppiamo più avanti: dimmi tu cosa ti serve (progetti, articoli, scadenze, dati raccolti…)." />
    else if (sotto === 'impostazioni') pagina = <ImpostazioniSpecializzazione />
    else pagina = <Specializzazione />
  } else if (sezione === 'task') pagina = <Task key={parametri.get('scheda') ?? 'oggi'} apertoId={sotto} giorno={parametri.get('giorno')} minuto={parametri.get('minuto')} scheda={parametri.get('scheda')} />
  else if (sezione === 'studio') pagina = <Studio scheda={parametri.get('scheda')} risorseQuiz={parametri.get('risorse')} />
  else if (sezione === 'applications') pagina = <Applications />
  else if (sezione === 'commercial') pagina = <Commercial settimanaParam={parametri.get('settimana')} />
  else if (sezione === 'salvati') pagina = <Salvati />
  else if (sezione === 'casa') pagina = <Casa meseParam={parametri.get('mese') ?? undefined} />
  else if (sezione === 'budget') pagina = sotto === 'categorie' ? <CategorieBudget /> : <Budget meseParam={parametri.get('mese')} />
  else if (sezione === 'journaling') pagina = <Journaling taccuinoId={sotto} paginaId={parametri.get('pagina')} scheda={parametri.get('scheda')} meseHabit={parametri.get('mese')} />
  else if (sezione === 'habit') pagina = <Journaling scheda="habit" meseHabit={parametri.get('mese')} />
  else if (sezione === 'postit') pagina = <RaccoltaPostIt />
  else if (sezione === 'chat') pagina = <Chat />
  else if (sezione === 'cerca') pagina = <InArrivo titolo="Cerca" />
  else if (sezione === 'impostazioni') pagina = <Impostazioni />
  else pagina = <Oggi />

  const attiva = (sezione === 'habit' ? 'journaling' : sezione === 'impostazioni' || SEZIONI.some((x) => x.id === sezione) ? sezione : 'oggi') as Sezione | 'impostazioni'
  return <Guscio attiva={attiva}><ErrorePagina chiave={location.hash}>{pagina}</ErrorePagina></Guscio>
}

/** "Oggi": le attività di oggi in evidenza, quelle di domani più piccole e richiudibili. */
function Oggi() {
  const turni = useCollezione('turni')
  const modelli = useCollezione('modelliTurno')
  const sedi = useCollezione('sedi')
  const assegnazioni = useCollezione('assegnazioni')
  const giornate = useCollezione('ferie')
  const eventi = useCollezione('eventi')
  const esami = useCollezione('esami')
  const tasse = useCollezione('tasse')
  const attivita = useCollezione('attivita')
  const note = useCollezione('noteGiorno')
  const piani = useCollezione('pianiStudio')
  const sessioniPiano = useCollezione('sessioniPiano')
  const impostazioniOggi = useImpostazioni()
  const mappaModelli = useMemo(() => perId(modelli), [modelli])
  const mappaSedi = useMemo(() => perId(sedi), [sedi])
  const g0 = oggi()
  // Gli altri impegni dell'agenda (i turni hanno le loro schede qui sotto).
  const altri = [
    ...impegniTra({ giornate, eventi, esami, tasse, attivita, note, piani, sessioniPiano }, chiaveGiorno(g0), chiaveGiorno(aggiungiGiorni(g0, 1))),
    ...(profiloPrincipale() ? impegniTra({ turni, modelli: mappaModelli, giornate, riunioniTolte: impostazioniOggi?.riunioniTolte ?? [] }, chiaveGiorno(g0), chiaveGiorno(aggiungiGiorni(g0, 1))).filter((i) => i.fonte === 'riunione') : []),
  ]
  // I task di oggi hanno un riquadro a parte, con il cerchio da spuntare.
  const altriOggi = altri.filter((i) => i.giorno === chiaveGiorno(g0) && i.fonte !== 'task' && i.fonte !== 'nota')
  const noteOggi = altri.filter((i) => i.giorno === chiaveGiorno(g0) && i.fonte === 'nota')
  const altriDomani = altri.filter((i) => i.giorno !== chiaveGiorno(g0))
  const inizioOggi = inizioGiorno(g0), inizioDomani = inizioGiorno(aggiungiGiorni(g0, 1)), inizioDopodomani = inizioGiorno(aggiungiGiorni(g0, 2))
  const malattia = giorniMalattia(giornate)
  const ordinati = [...turniPerGiorno(turni ?? []).values()].flat()
  // Oggi: turni che iniziano oggi o sono ancora in corso (es. la notte iniziata ieri sera).
  const diOggi = ordinati.filter((t) => t.inizio < inizioDomani && t.fine > inizioOggi)
  const diDomani = ordinati.filter((t) => t.inizio >= inizioDomani && t.inizio < inizioDopodomani)

  return (
    <div className="schermata" style={{ maxWidth: 720 }}>
      <header className="intestazione">
        <div>
          <div className="sopratitolo">{F.dataEstesa(Date.now())}</div>
          <h1 className="titolo-grande">Oggi</h1>
        </div>
        <span className="riga-azioni"><ScegliProfiloCompatto />
        <a className="pulsante tondo" href="#/impostazioni" aria-label="Impostazioni, sincronizzazione e backup"><IconaImpostazioni dimensione={18} /></a></span>
      </header>

      <BannerConsultorio />
      <BannerOrari />
      {noteOggi.map((n) => (
        <a key={n.chiave} className="nota-oggi" href={n.link}>
          <IconaPin dimensione={18} />
          <span className="crescente"><span>{n.titolo}</span>{n.dettaglio && <span className="piccolo" style={{ opacity: 0.75 }}>{n.dettaglio}</span>}</span>
        </a>
      ))}
      {diOggi.length === 0 && altriOggi.length === 0 && <div className="scheda secondario">Nessuna attività oggi. <a href="#/agenda">Vai all'agenda</a></div>}
      {altriOggi.length > 0 && <ElencoImpegni voci={altriOggi} />}
      {diOggi.map((t) => {
        const sede = mappaSedi.get(sedeEffettiva(t, assegnazioni) ?? '')
        const partenza = sede?.minutiViaggio && !t.tuttoIlGiorno && t.inizio > Date.now() ? t.inizio - sede.minutiViaggio * 60_000 : undefined
        return (
          <div key={t.id} className="scheda scheda-turno">
            <a href={`#/turni/${t.id}`} style={{ display: 'flex', flexDirection: 'column', gap: 4, color: 'var(--testo)' }}>
              <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className={`${classeSigla(t.tipo, coloreDi(t, mappaModelli))}${malattia.has(chiaveGiorno(giornoDi(t.inizio))) ? ' saltato' : ''}`}>{siglaTurno(t, mappaModelli)}</span>
                  <span className="titolo">{titoloTurno(t, mappaModelli)}</span>
                </span>
                {minuti(datiDa(t)) > 0 && <span className="secondario piccolo numeri">{F.durata(minuti(datiDa(t)))}</span>}
              </span>
              <span className="secondario piccolo numeri">{t.tuttoIlGiorno ? 'Tutto il giorno' : `${F.ora(t.inizio)} – ${F.ora(t.fine)}`}{sede ? ` · ${sede.nome}` : ''}</span>
              {testoColleghi(t) && <span className="secondario piccolo" style={{ whiteSpace: 'pre-line' }}>{testoColleghi(t)}</span>}
              {t.note && <span className="piccolo" style={{ whiteSpace: 'pre-wrap' }}>{t.note}</span>}
            </a>
            {(partenza || sede?.indirizzo) && (
              <span className="piccolo" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderTop: '1px solid var(--linea)', paddingTop: 8 }}>
                {partenza ? <span style={{ color: 'var(--accento)', fontWeight: 500 }}>Parti alle {F.ora(partenza)} · {sede!.minutiViaggio} min</span> : <span />}
                {sede?.indirizzo && <a href={linkGoogleMaps(sede.indirizzo)} target="_blank" rel="noreferrer">Percorso con traffico ›</a>}
              </span>
            )}
          </div>
        )
      })}

      {profiloPrincipale() && <FineTurnoOggi />}

      <PromemoriaDiOggi />
      <TaskDiOggi />
      <AbitudiniDiOggi />

      <details className="domani" open={diOggi.length === 0 && altriOggi.length === 0}>
        <summary className="titolo-sezione" style={{ cursor: 'pointer' }}>
          Domani <span className="secondario piccolo" style={{ fontWeight: 400 }}>· {diDomani.length + altriDomani.length === 0 ? 'nessuna attività' : diDomani.length + altriDomani.length === 1 ? '1 attività' : `${diDomani.length + altriDomani.length} attività`}</span>
        </summary>
        <div className="lista" style={{ marginTop: 8 }}>
          {diDomani.length + altriDomani.length === 0 && <div className="vuoto piccolo">Niente in programma</div>}
          {diDomani.map((t) => (
            <a key={t.id} className="riga piccolo" href={`#/turni/${t.id}`}>
              <span className={`${classeSigla(t.tipo, coloreDi(t, mappaModelli))}${malattia.has(chiaveGiorno(giornoDi(t.inizio))) ? ' saltato' : ''}`}>{siglaTurno(t, mappaModelli)}</span>
              <span className="crescente">
                <span style={{ fontWeight: 500 }}>{titoloTurno(t, mappaModelli)}</span>
                <span className="secondario numeri">{t.tuttoIlGiorno ? 'Tutto il giorno' : `${F.ora(t.inizio)} – ${F.ora(t.fine)}`}{mappaSedi.get(sedeEffettiva(t, assegnazioni) ?? '') ? ` · ${mappaSedi.get(sedeEffettiva(t, assegnazioni) ?? '')!.nome}` : ''}</span>
              </span>
            </a>
          ))}
        </div>
        {altriDomani.length > 0 && <div style={{ marginTop: 8 }}><ElencoImpegni voci={altriDomani} /></div>}
      </details>
    </div>
  )
}

