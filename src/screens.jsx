// Les écrans principaux : Aujourd'hui, Bilan du soir, Argent, Engagements, Tableau de bord.
import { useState, useEffect, useRef } from 'preact/hooks'
import {
  Check, SkipForward, ArrowUp, ChevronRight, ChevronLeft, ChevronDown, Moon, Flame, Plus, Minus, Briefcase, Handshake, Wallet, BedDouble,
  CircleCheck, ThumbsUp, PartyPopper,
} from 'lucide-preact'
import { Segments, TitreSection, Vide, vibre, useCompteur, Confettis, Balayable, useAppuiLong } from './ui.jsx'
import { Rond, iconeCat, iconeGroupe, iconeArgent, iconeRevenu, iconeSens, tonSens, tonCat, tonGroupe, tonArgent } from './icones.jsx'
import {
  today, addDays, fmtDate, fmtDA, fmtMois, cat, rev, SENS, libelleRepetition, trierTaches,
  tachesActives, periode, statsPeriode, evolutionMensuelle, total, signe, MOIS_LONGS, parse,
  depensesFavorites, serieBilans, noterBilanFait, JOURS_LONGS,
} from './logic.js'
import { remettreEnCours, marquerFait, reglerEngagement, reporterEngagement, instantane, ajouterMouvement, ajouterTache, ajouterEngagement } from './store.js'
import { interpreter } from './saisie.js'
import { CarteNuit, CarteRapport } from './sommeilUI.jsx'
import { CarteBudget } from './budgetUI.jsx'
import { statsSommeil, duree } from './sommeil.js'

// ---------- Une ligne de tâche ----------
// Le titre à gauche, l'heure ou la date en petit à droite, rien d'autre.
// Balayer à droite = fait (ou « garder » dans le bilan), à gauche = reporter, appui long = modifier.
// Validation animée : coche verte qui « pop », texte barré qui se trace, puis la ligne se replie.
function LigneTache({ t, onReporter, onFait, onModifier, mode = 'normal', jourAffiche = today() }) {
  const [faite, setFaite] = useState(false)
  const garder = mode === 'garder'
  const enRetard = t.date && t.date < today()
  const h = t.heure ? t.heure.slice(0, 5) : ''
  const quand = t.date === jourAffiche || !t.date ? h : enRetard ? (t.date === addDays(today(), -1) ? 'hier' : fmtDate(t.date)) : `${t.date === addDays(today(), 1) ? 'demain' : fmtDate(t.date)} ${h}`.trim()
  const detail = [t.repetition && libelleRepetition(t), Number(t.montant_prevu) > 0 && fmtDA(t.montant_prevu), t.nb_reports > 1 && `reporté ${t.nb_reports} fois`, t.par_claude && 'par Claude'].filter(Boolean).join(' · ')
  const valider = () => { if (faite) return; setFaite(true); vibre('succes'); setTimeout(() => onFait(t), 680) }
  return (
    <div class={`ligne-tache ${faite ? 'part' : ''}`}>
      <Balayable classe={`ligne tache ${faite ? 'faite' : ''} ${garder ? 'garder' : ''}`}
        texteDroite={garder ? <><ThumbsUp size={20} /> Garder</> : <><Check size={20} /> Fait</>} texteGauche={<>Reporter <SkipForward size={20} /></>}
        onDroite={valider} onGauche={() => onReporter(t)} onLong={() => onModifier && onModifier(t)}>
        <span class="ligne-texte">
          <span class="ligne-titre"><span class="titre-txt">{t.titre}</span></span>
          {detail && <small>{detail}</small>}
        </span>
        {quand && !faite && <span class={`ligne-droite discret ${enRetard ? 'etiquette rouge' : t.date === jourAffiche ? 'etiquette vert' : ''}`}>{quand}</span>}
        {faite && <span class="coche-validation" aria-hidden="true"><Check size={18} strokeWidth={3} /></span>}
      </Balayable>
    </div>
  )
}

function faitAvecDepense(t, ouvrir, toast) {
  const photo = instantane()
  marquerFait(t)
  if (Number(t.montant_prevu) > 0) ouvrir('depense', { montant: t.montant_prevu, categorie: t.categorie, tache_id: t.id, note: t.titre })
  else toast(`Fait : ${t.titre}`, photo)
}

// ---------- Saisie rapide en une phrase ----------
function SaisieRapide({ toast }) {
  const [texte, setTexte] = useState('')
  const sens = interpreter(texte)
  const apercu = !sens ? null
    : sens.type === 'depense' ? `Dépense ${fmtDA(sens.montant)} · ${cat(sens.categorie).label}${sens.date !== today() ? ' · ' + fmtDate(sens.date) : ''}`
    : sens.type === 'revenu' ? `Revenu ${fmtDA(sens.montant)} · ${rev(sens.categorie).label}`
    : sens.type === 'engagement' ? `${SENS[sens.sens].court} ${sens.personne} · ${fmtDA(sens.montant)} · ${SENS[sens.sens].debutCourt.toLowerCase()} ${fmtDate(sens.date_debut).toLowerCase()} · à rendre ${fmtDate(sens.echeance).toLowerCase()}`
    : `Tâche « ${sens.titre} » · ${fmtDate(sens.date)}${sens.heure ? ' à ' + sens.heure.replace(':', ' h ') : ''}`
  const Icone = !sens ? null : sens.type === 'depense' ? iconeCat(sens.categorie) : sens.type === 'revenu' ? iconeRevenu(sens.categorie) : sens.type === 'engagement' ? iconeSens(sens.sens) : CircleCheck
  const valider = (e) => {
    e?.preventDefault()
    if (!sens) return
    const photo = instantane()
    if (sens.type === 'depense') ajouterMouvement({ type: 'depense', montant: sens.montant, categorie: sens.categorie, note: sens.note, date: sens.date })
    else if (sens.type === 'revenu') ajouterMouvement({ type: 'revenu', montant: sens.montant, categorie: sens.categorie })
    else if (sens.type === 'engagement') ajouterEngagement({ sens: sens.sens, personne: sens.personne, montant: sens.montant, echeance: sens.echeance, date_debut: sens.date_debut }, true)
    else ajouterTache({ titre: sens.titre, date: sens.date, heure: sens.heure ? `${sens.heure}:00` : null })
    vibre()
    toast(`Ajouté : ${apercu}`, photo)
    setTexte('')
  }
  return (
    <form class="saisie-rapide" onSubmit={valider}>
      <div class="saisie-ligne">
        <input value={texte} onInput={(e) => setTexte(e.currentTarget.value)} placeholder="Ajouter : café 200…" aria-label="Ajouter en une phrase" enterKeyHint="done" />
        <button class="btn-envoi" disabled={!sens} aria-label="Ajouter"><ArrowUp size={20} strokeWidth={2.4} /></button>
      </div>
      {apercu && <div class="saisie-apercu"><Icone size={18} /><span>{apercu}</span></div>}
    </form>
  )
}

// ---------- Bande de la semaine ----------
function BandeSemaine({ taches, choisi, onChoix }) {
  const t0 = today()
  const jours = Array.from({ length: 7 }, (_, i) => addDays(t0, i))
  return (
    <div class="bande-semaine">
      {jours.map((d) => {
        const n = taches.filter((t) => t.date === d || (d === t0 && t.date && t.date < t0)).length
        const jd = parse(d)
        return (
          <button key={d} class={`jour ${(choisi || t0) === d ? 'actif' : ''} ${d === t0 ? 'auj' : ''}`} onClick={() => { vibre('leger'); onChoix(d === t0 ? null : d) }}>
            <small>{JOURS_LONGS[jd.getDay()].slice(0, 3)}</small>
            <b>{jd.getDate()}</b>
            <span class="points">{Array.from({ length: Math.min(n, 3) }, (_, i) => <i key={i} />)}</span>
          </button>
        )
      })}
    </div>
  )
}

// En-tête des onglets : grand titre + petite ligne de résumé (+ un bouton à droite si besoin)
export function TeteEcran({ titre, resume, children }) {
  return (
    <header class="tete-ecran">
      <div><h1>{titre}</h1>{resume && <p>{resume}</p>}</div>
      {children}
    </header>
  )
}

const jourLocal = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

// ---------- « Voir tout » : les jours suivants, cachés au départ ----------
// Le bouton reste à sa place ; la liste se déplie dessous et les lignes arrivent l'une après l'autre (style.css, .repli).
function VoirTout({ nombre, children }) {
  const [ouvert, setOuvert] = useState(false)
  const carte = useRef(null)
  // Si la liste s'ouvre sous le bas de l'écran, la page remonte doucement pour la montrer (le bouton reste visible)
  useEffect(() => {
    if (!ouvert) return
    const minuteur = setTimeout(() => {
      const r = carte.current.getBoundingClientRect()
      const manque = Math.min(r.bottom - (window.innerHeight - 100), r.top - 100) // 100 px : barre du bas / en-tête
      if (manque > 0) window.scrollBy({ top: manque, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    }, 170)
    return () => clearTimeout(minuteur)
  }, [ouvert])
  return (
    <section>
      <TitreSection>À venir</TitreSection>
      <div class="liste" ref={carte}>
        <button class={`voir-tout ${ouvert ? 'ouvert' : ''}`} aria-expanded={ouvert} onClick={() => { vibre('leger'); setOuvert(!ouvert) }}>
          {ouvert ? 'Voir moins' : `Voir tout (${nombre})`} <ChevronDown size={18} strokeWidth={2.4} />
        </button>
        <div class={`repli ${ouvert ? 'ouvert' : ''}`} inert={!ouvert}><div class="repli-int">{children}</div></div>
      </div>
    </section>
  )
}

// ---------- Aujourd'hui ----------
export function Aujourdhui({ data, ouvrir, toast }) {
  const t0 = today()
  const [jourChoisi, setJourChoisi] = useState(null)
  const actives = tachesActives(data.taches).sort(trierTaches)
  const serie = serieBilans()
  const jour = jourChoisi || t0
  const dj = parse(jour)
  const retard = actives.filter((t) => t.date && t.date < t0)
  const duJour = actives.filter((t) => t.date === jour)
  // Tout ce qui vient après aujourd'hui, du plus proche au plus loin ; les tâches sans date à la fin
  const aVenir = [...actives.filter((t) => t.date > t0).sort((a, b) => a.date.localeCompare(b.date) || (a.heure || '99').localeCompare(b.heure || '99')), ...actives.filter((t) => !t.date)]
  // Tant qu'il reste des tâches aujourd'hui, la suite reste cachée derrière « Voir tout ».
  // Quand aujourd'hui est fini, on montre demain, et seulement demain.
  const demain = addDays(t0, 1)
  const jourFini = !jourChoisi && !duJour.length
  const toutFait = jourFini && data.taches.some((t) => !t.supprime && t.statut === 'fait' && t.date === t0)
  const pourDemain = jourFini ? aVenir.filter((t) => t.date === demain) : []
  const cachees = jourFini ? aVenir.filter((t) => t.date !== demain) : aVenir
  const finiAuDepart = useRef(jourFini) // demain n'arrive en animation que si on vient de finir la journée
  const sections = jourChoisi ? [
    { cle: 'jour', titre: 'Prévu ce jour-là', liste: duJour },
  ] : [
    { cle: 'retard', titre: 'En retard', ton: 'rouge', liste: retard },
    { cle: 'jour', titre: "Aujourd'hui", liste: duJour },
    { cle: 'demain', titre: 'Demain', liste: pourDemain, jour: demain },
  ]
  const engProches = data.engagements.filter((e) => !e.supprime && e.statut === 'en_cours' && e.echeance && e.echeance <= addDays(t0, 7)).sort((a, b) => a.echeance.localeCompare(b.echeance))
  const heure = new Date().getHours()
  const resume = [duJour.length ? `${duJour.length} à faire` : toutFait ? 'Tout est fait' : 'Rien de prévu', !jourChoisi && retard.length ? `${retard.length} en retard` : null].filter(Boolean).join(' · ')
  const lignes = (liste, jourAffiche = jour) => liste.map((t) => (
    <LigneTache key={t.id} t={t} jourAffiche={jourAffiche} onFait={(x) => faitAvecDepense(x, ouvrir, toast)} onReporter={(x) => ouvrir('reporter', x)} onModifier={(x) => ouvrir('actions', { quoi: 'tache', element: x })} />
  ))
  return (
    <div class="ecran">
      <TeteEcran titre={`${JOURS_LONGS[dj.getDay()]} ${dj.getDate()} ${MOIS_LONGS[dj.getMonth()].toLowerCase()}`} resume={resume} />
      <div class="liste acces">
        <CarteRapport rapports={data.rapports || []} ouvrir={ouvrir} />
        {!jourChoisi && <CarteNuit sommeil={data.sommeil || []} ouvrir={ouvrir} />}
      </div>
      <BandeSemaine taches={actives} choisi={jourChoisi} onChoix={setJourChoisi} />
      <SaisieRapide toast={toast} />

      {sections.filter((g) => g.liste.length || g.cle === 'jour').map((g) => (
        <section key={g.cle} class={g.cle === 'demain' && !finiAuDepart.current ? 'arrive' : ''}>
          <TitreSection ton={g.ton} droite={g.liste.length || null}>{g.titre}</TitreSection>
          <div class="liste">
            {g.liste.length ? lignes(g.liste, g.jour) : <div class="rien">{toutFait ? 'Tout est fait' : 'Rien de prévu'}</div>}
          </div>
        </section>
      ))}
      {!jourChoisi && cachees.length > 0 && <VoirTout nombre={cachees.length}>{lignes(cachees)}</VoirTout>}

      {(() => {
        // Tâches faites aujourd'hui : toucher la ligne = remettre en cours (en cas d'erreur)
        const faites = data.taches.filter((t) => !t.supprime && t.statut === 'fait' && t.fait_le && jourLocal(t.fait_le) === jour)
        if (!faites.length) return null
        return (
          <section>
            <TitreSection droite={faites.length}>Fait {jourChoisi ? 'ce jour-là' : "aujourd'hui"}</TitreSection>
            <div class="liste">
              {faites.map((t) => (
                <button key={t.id} class="ligne tache-faite" onClick={(e) => { e.currentTarget.classList.add('remet'); vibre('leger'); setTimeout(() => { remettreEnCours(t); toast(`« ${t.titre} » remise en cours`) }, 220) }}>
                  <span class="coche-verte"><Check size={14} strokeWidth={3} /></span><span class="ligne-texte"><span class="ligne-titre">{t.titre}</span></span>
                </button>
              ))}
            </div>
          </section>
        )
      })()}

      {!jourChoisi && engProches.length > 0 && (
        <section>
          <TitreSection>Argent à prévoir</TitreSection>
          <div class="liste">
            {engProches.map((e) => (
              <button class="ligne" key={e.id} onClick={() => ouvrir('personne', e.personne)}>
                <Rond de={iconeSens(e.sens)} ton={tonSens(e.sens)} />
                <span class="ligne-texte"><span class="ligne-titre">{SENS[e.sens].court} {e.personne}</span><small>{e.montant ? fmtDA(e.montant - (e.rembourse || 0)) : e.description}</small></span>
                <span class={`ligne-droite discret ${e.echeance < t0 ? 'rouge' : ''}`}>{e.echeance < t0 ? 'en retard' : e.echeance === t0 ? "aujourd'hui" : fmtDate(e.echeance)}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <button class={`carte-bilan ${heure >= 18 ? 'soir' : ''}`} onClick={() => ouvrir('ecran', 'bilan')}>
        <Moon size={22} />
        <b>Bilan du soir</b>
        {serie > 0 && <span class="serie" title="Soirs d'affilée"><Flame size={18} /> {serie} soir{serie > 1 ? 's' : ''}</span>}
        <ChevronRight size={20} class="chevron" />
      </button>
    </div>
  )
}

// ---------- Bilan du soir ----------
export function Bilan({ data, ouvrir, toast, retour }) {
  const t0 = today()
  const demain = addDays(t0, 1)
  const [gardees, setGardees] = useState([])
  const actives = tachesActives(data.taches).sort(trierTaches)
  const aValider = actives.filter((t) => t.date && t.date <= t0)
  const pourDemain = actives.filter((t) => t.date === demain && !gardees.includes(t.id))
  const engs = data.engagements.filter((e) => !e.supprime && e.statut === 'en_cours')
  const engAValider = engs.filter((e) => e.echeance && e.echeance <= t0)
  const argent7 = [
    ...engs.filter((e) => e.echeance === addDays(t0, 7) && e.sens !== 'promesse').map((e) => `${SENS[e.sens].court} ${e.personne}${e.montant ? ' · ' + fmtDA(resteDe(e)) : ''}`),
    ...actives.filter((t) => t.date === addDays(t0, 7) && Number(t.montant_prevu) > 0).map((t) => `${t.titre} · ${fmtDA(t.montant_prevu)}`),
  ]
  const fini = !aValider.length && !pourDemain.length && !engAValider.length
  const [auDepart] = useState(!fini)
  const [fete, setFete] = useState(false)
  useEffect(() => { if (fini) noterBilanFait() }, [fini])
  useEffect(() => { if (fini && auDepart) { setFete(true); vibre('succes'); const t = setTimeout(() => setFete(false), 2200); return () => clearTimeout(t) } }, [fini])
  return (
    <div class="ecran">
      <div class="entete-ecran">
        <button class="btn-icone" onClick={retour} aria-label="Retour"><ChevronLeft size={24} /></button>
        <h1>Bilan du soir</h1>
      </div>

      <section>
        <TitreSection>Aujourd'hui, c'est fait ?</TitreSection>
        <div class="liste">
          {!aValider.length && !engAValider.length && <div class="rien">Rien à valider</div>}
          {aValider.map((t) => <LigneTache key={t.id} t={t} onFait={(x) => faitAvecDepense(x, ouvrir, toast)} onReporter={(x) => ouvrir('reporter', x)} onModifier={(x) => ouvrir('actions', { quoi: 'tache', element: x })} />)}
          {engAValider.map((e) => <LigneEngagement key={e.id} e={e} ouvrir={ouvrir} toast={toast} complet />)}
        </div>
      </section>

      <section>
        <TitreSection>Demain, on garde ?</TitreSection>
        <div class="liste">
          {!pourDemain.length && <div class="rien">{gardees.length ? 'Demain est prêt' : 'Rien de prévu demain'}</div>}
          {pourDemain.map((t) => <LigneTache key={t.id} t={t} jourAffiche={demain} mode="garder" onFait={(x) => setGardees([...gardees, x.id])} onReporter={(x) => ouvrir('reporter', x)} onModifier={(x) => ouvrir('actions', { quoi: 'tache', element: x })} />)}
        </div>
      </section>

      {argent7.length > 0 && (
        <section>
          <TitreSection>Argent dans 7 jours</TitreSection>
          <div class="liste">{argent7.map((a) => <div class="ligne" key={a}><span class="ligne-texte"><span class="ligne-titre">{a}</span></span></div>)}</div>
        </section>
      )}

      {fini && (
        <div class="bilan-fini">
          <PartyPopper size={28} />
          <b>Bilan terminé. Bonne soirée !</b>
          <small>{serieBilans()} soir{serieBilans() > 1 ? 's' : ''} d'affilée</small>
        </div>
      )}
      {fete && <Confettis />}
    </div>
  )
}

// ---------- Argent ----------
// Dépenses qui reviennent souvent : un seul toucher pour les noter
function Favoris({ data, toast }) {
  const fav = depensesFavorites(data.mouvements)
  if (!fav.length) return null
  return (
    <section>
      <TitreSection>En un geste</TitreSection>
      <div class="favoris">
        {fav.map((f) => (
          <button key={f.categorie + f.montant} class="favori" onClick={() => { const photo = instantane(); ajouterMouvement({ type: 'depense', montant: f.montant, categorie: f.categorie, note: f.note }); vibre(); toast(`${f.note || cat(f.categorie).label} · ${fmtDA(f.montant)} noté`, photo) }}>
            <Rond de={iconeCat(f.categorie)} ton={tonCat(f.categorie)} />
            <span><b>{f.note || cat(f.categorie).label}</b><small>{fmtDA(f.montant)}</small></span>
          </button>
        ))}
      </div>
    </section>
  )
}

// Une ligne d'argent : appui long = modifier ou supprimer
function LigneArgent({ m, ouvrir }) {
  const long = useAppuiLong(() => ouvrir('actions', { quoi: 'argent', element: m }))
  const titre = m.type === 'depense' ? cat(m.categorie).label : m.type === 'revenu' ? rev(m.categorie).label : m.type === 'depart' ? 'Argent de départ' : m.note || 'Engagement'
  const detail = [['depense', 'revenu'].includes(m.type) && m.note, m.par_claude && 'par Claude'].filter(Boolean).join(' · ')
  const entre = signe(m) > 0
  return (
    <div class="ligne mouvement" {...long}>
      <Rond de={iconeArgent(m)} ton={tonArgent(m)} />
      <span class="ligne-texte"><span class="ligne-titre">{titre}</span>{detail && <small>{detail}</small>}</span>
      <span class={`ligne-droite montant ${entre ? 'vert' : ''}`}>{entre ? '+' : '−'}{fmtDA(m.montant)}</span>
    </div>
  )
}

export function Argent({ data, ouvrir, toast }) {
  const mvts = data.mouvements.filter((m) => !m.supprime).sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || '').localeCompare(a.created_at || ''))
  const t0 = today()
  const moisCourant = t0.slice(0, 7)
  const salaireSaisi = mvts.some((m) => m.type === 'revenu' && m.categorie === 'salaire' && m.date.startsWith(moisCourant))
  const debutMois = Number(t0.slice(8)) <= 5
  const parJour = {}
  for (const m of mvts.slice(0, 120)) (parJour[m.date] ||= []).push(m)
  const sortiesMois = mvts.filter((m) => m.type === 'depense' && m.date.startsWith(moisCourant)).reduce((x, m) => x + Number(m.montant || 0), 0)
  return (
    <div class="ecran">
      <TeteEcran titre="Argent" resume={`${fmtDA(sortiesMois)} dépensés en ${MOIS_LONGS[parse(t0).getMonth()].toLowerCase()}`} />
      <div class="deux-boutons">
        <button class="btn-plein" onClick={() => ouvrir('depense')}><Minus size={20} strokeWidth={2.4} /> Dépense</button>
        <button class="btn-clair" onClick={() => ouvrir('revenu')}><Plus size={20} strokeWidth={2.4} /> Revenu</button>
      </div>
      {debutMois && !salaireSaisi && (
        <div class="liste">
          <button class="ligne" onClick={() => ouvrir('revenu', 'salaire')}>
            <Rond de={Briefcase} ton="orange" />
            <span class="ligne-texte"><span class="ligne-titre">Saisis ton salaire du mois</span></span>
            <ChevronRight size={20} class="chevron" />
          </button>
        </div>
      )}
      <CarteBudget data={data} ouvrir={ouvrir} />
      <Favoris data={data} toast={toast} />
      {Object.entries(parJour).map(([jour, liste]) => (
        <section key={jour}>
          <TitreSection>{fmtDate(jour)}</TitreSection>
          <div class="liste">{liste.map((m) => <LigneArgent key={m.id} m={m} ouvrir={ouvrir} />)}</div>
        </section>
      ))}
      {!mvts.length && <Vide icone={Wallet} texte="Aucun mouvement pour l'instant." />}
    </div>
  )
}

// ---------- Engagements ----------
const resteDe = (e) => Number(e.montant || 0) - Number(e.rembourse || 0)

// Une ligne d'engagement : balayer à droite = réglé (marché conclu), à gauche = +7 jours ; appui long = modifier.
// complet : écrit aussi « Je dois à… » (utile quand la ligne n'est pas rangée sous un titre).
function LigneEngagement({ e, ouvrir, toast, complet = false }) {
  const enCours = e.statut === 'en_cours'
  const reste = resteDe(e)
  const enRetard = enCours && e.echeance && e.echeance < today()
  const regler = () => {
    const photo = instantane()
    reglerEngagement(e); vibre('succes')
    toast(e.sens === 'promesse' ? `Promesse tenue : ${e.personne}` : `Marché conclu avec ${e.personne}`, photo)
  }
  const repousser = () => { const photo = instantane(); reporterEngagement(e, 7); toast(`Échéance repoussée d’une semaine (${e.personne})`, photo) }
  const detail = [e.date_debut && `${SENS[e.sens].debutCourt.replace(' le', '')} ${fmtDate(e.date_debut).toLowerCase()}`, e.par_claude && 'par Claude'].filter(Boolean).join(' · ')
  const partiel = enCours && e.sens !== 'promesse' && Number(e.montant) > 0
  const contenu = (
    <>
      <Rond de={enCours ? iconeSens(e.sens) : Check} ton={enCours ? tonSens(e.sens) : 'vert'} />
      <div class="ligne-texte">
        <button class="ligne-titre lien-personne" onClick={() => ouvrir('personne', e.personne)}>{complet ? `${SENS[e.sens].court} ` : ''}{e.personne} <ChevronRight size={16} /></button>
        {e.description && <small>{e.description}</small>}
        {detail && <small>{detail}</small>}
        {partiel && Number(e.rembourse) > 0 && (
          <div class="avancement"><span class="jauge"><i style={{ width: `${Math.min(100, (e.rembourse / e.montant) * 100)}%` }} /></span><small>{fmtDA(e.rembourse).replace(/.DA$/, '')} rendus sur {fmtDA(e.montant)}</small></div>
        )}
        {partiel && <button class="btn-texte" onClick={() => ouvrir('partiel', e)}>{e.sens === 'je_dois' ? "J'ai rendu une partie" : "On m'a rendu une partie"}</button>}
      </div>
      <div class="ligne-droite empile">
        {e.montant ? <b>{fmtDA(enCours ? reste : e.montant)}</b> : null}
        {enCours ? e.echeance && <small class={enRetard ? 'rouge' : ''}>{enRetard ? 'en retard' : fmtDate(e.echeance).toLowerCase()}</small> : <small>réglé</small>}
      </div>
    </>
  )
  if (!enCours) return <div class="ligne engagement regle">{contenu}</div>
  return (
    <Balayable classe="ligne engagement" texteDroite={<><Check size={20} /> {e.sens === 'promesse' ? 'Tenue' : 'Marché conclu'}</>} texteGauche={<>+7 jours <SkipForward size={20} /></>}
      onDroite={regler} onGauche={repousser} onLong={() => ouvrir('actions', { quoi: 'engagement', element: e })}>
      {contenu}
    </Balayable>
  )
}

export function Engagements({ data, ouvrir, toast }) {
  const [voirRegles, setVoirRegles] = useState(false)
  const engs = data.engagements.filter((e) => !e.supprime)
  const enCours = engs.filter((e) => e.statut === 'en_cours').sort((a, b) => (a.echeance || '9999').localeCompare(b.echeance || '9999'))
  const regles = engs.filter((e) => e.statut === 'regle')
  const groupes = [
    { sens: 'je_dois', titre: 'Je dois' },
    { sens: 'on_me_doit', titre: 'On me doit' },
    { sens: 'promesse', titre: 'Promesses' },
  ].map((g) => ({ ...g, liste: enCours.filter((e) => e.sens === g.sens) })).filter((g) => g.liste.length)
  return (
    <div class="ecran">
      <TeteEcran titre="Engagements" resume={enCours.length ? `${enCours.length} en cours${regles.length ? ` · ${regles.length} réglé${regles.length > 1 ? 's' : ''}` : ''}` : 'Rien en cours'}>
        <button class="btn-plein petit" onClick={() => ouvrir('engagement')}><Plus size={18} strokeWidth={2.4} /> Nouveau</button>
      </TeteEcran>
      {enCours.length === 0 && <Vide icone={Handshake} texte="Aucun engagement en cours." />}
      {groupes.map((g) => (
        <section key={g.sens}>
          <TitreSection droite={g.sens === 'promesse' ? g.liste.length : <b class={tonSens(g.sens)}>{fmtDA(g.liste.reduce((x, e) => x + resteDe(e), 0))}</b>}>{g.titre}</TitreSection>
          <div class="liste">{g.liste.map((e) => <LigneEngagement key={e.id} e={e} ouvrir={ouvrir} toast={toast} />)}</div>
        </section>
      ))}
      {regles.length > 0 && (
        <section>
          <button class="btn-texte" onClick={() => setVoirRegles(!voirRegles)}>{voirRegles ? 'Masquer' : 'Voir'} les réglés ({regles.length})</button>
          {voirRegles && <div class="liste">{regles.map((e) => <LigneEngagement key={e.id} e={e} ouvrir={ouvrir} toast={toast} complet />)}</div>}
        </section>
      )}
    </div>
  )
}

// ---------- Tableau de bord ----------
export function Tableau({ data, ouvrir }) {
  const [per, setPer] = useState('mois')
  const [debut, setDebut] = useState(today().slice(0, 8) + '01')
  const [fin, setFin] = useState(today())
  const [ouverte, setOuverte] = useState(null)
  const [vue, setVue] = useState('categorie')
  const [d, f] = periode(per, debut, fin)
  const mvts = data.mouvements.filter((m) => !m.supprime)
  const s = statsPeriode(mvts, d, f)
  const evo = evolutionMensuelle(mvts)
  const maxCat = Math.max(1, ...s.parCategorie.map((c) => c.montant), ...s.parGroupe.map((c) => c.montant))
  const maxEvo = Math.max(1, ...evo.flatMap((e) => [e.entrees, e.sorties]))
  const engs = data.engagements.filter((e) => !e.supprime && e.statut === 'en_cours')
  const somme = (sens) => engs.filter((e) => e.sens === sens).reduce((x, e) => x + resteDe(e), 0)
  const prochaines = engs.filter((e) => e.echeance).sort((a, b) => a.echeance.localeCompare(b.echeance)).slice(0, 3)
  const totalAnime = useCompteur(total(mvts), 700)
  const entreesAnim = useCompteur(s.entrees)
  const sortiesAnim = useCompteur(s.sorties)
  const titrePer = per === 'mois' ? MOIS_LONGS[parse(today()).getMonth()] : per === 'mois_dernier' ? 'Mois dernier' : per === 'annee' ? 'Cette année' : `${fmtDate(d)} → ${fmtDate(f)}`
  const parGroupe = vue === 'groupe'
  const sm = statsSommeil(data.sommeil || [], 30)
  return (
    <div class="ecran">
      <TeteEcran titre="Tableau" resume={titrePer} />
      <div class="total">
        <span>Ce que j'ai maintenant</span>
        <b>{fmtDA(totalAnime)}</b>
      </div>
      <CarteBudget data={data} ouvrir={ouvrir} />

      <section>
        <Segments options={[{ id: 'mois', label: 'Ce mois' }, { id: 'mois_dernier', label: 'Mois dernier' }, { id: 'annee', label: 'Année' }, { id: 'perso', label: 'Dates' }]} valeur={per} onChoix={setPer} />
        {per === 'perso' && (
          <div class="ligne-champ">
            <input type="date" class="champ" aria-label="Du" value={debut} onInput={(e) => setDebut(e.currentTarget.value)} />
            <input type="date" class="champ" aria-label="Au" value={fin} onInput={(e) => setFin(e.currentTarget.value)} />
          </div>
        )}
        <div class="liste duo">
          <div><small>Entré</small><b class="vert">+{fmtDA(entreesAnim)}</b></div>
          <div><small>Sorti</small><b class="orange">−{fmtDA(sortiesAnim)}</b></div>
        </div>
      </section>

      <section>
        <TitreSection>Où part mon argent</TitreSection>
        <Segments options={[{ id: 'categorie', label: 'Par catégorie' }, { id: 'groupe', label: 'Par groupe' }]} valeur={vue} onChoix={(v) => { setVue(v); setOuverte(null) }} />
        <div class="liste">
          {!s.parCategorie.length && <div class="rien">Aucune dépense sur cette période</div>}
          {(parGroupe ? s.parGroupe : s.parCategorie).map((c) => (
            <div key={c.id} class={`ton-${parGroupe ? tonGroupe(c.id) : tonCat(c.id)}`}>
              <button class="ligne" aria-expanded={ouverte === c.id} onClick={() => setOuverte(ouverte === c.id ? null : c.id)}>
                <Rond de={parGroupe ? iconeGroupe(c.id) : iconeCat(c.id)} ton={parGroupe ? tonGroupe(c.id) : tonCat(c.id)} />
                <span class="ligne-texte">
                  <span class="ligne-titre deux"><span>{c.label}</span><b>{fmtDA(c.montant)}</b></span>
                  <span class="jauge"><i style={{ width: `${(c.montant / maxCat) * 100}%` }} /></span>
                </span>
                <span class="pourcent">{Math.round((c.montant / s.sorties) * 100)} %</span>
              </button>
              {ouverte === c.id && (
                <div class="detail">
                  {s.depenses.filter((m) => parGroupe ? (cat(m.categorie || 'divers').groupe || 'famille') === c.id : (m.categorie || 'divers') === c.id).sort((a, b) => b.date.localeCompare(a.date)).map((m) => (
                    <div class="detail-ligne" key={m.id}><span>{[fmtDate(m.date), parGroupe && cat(m.categorie).label, m.note].filter(Boolean).join(' · ')}</span><b>{fmtDA(m.montant)}</b></div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      <section>
        <TitreSection>Mois par mois</TitreSection>
        <div class="liste graphique">
          <p class="legende"><i class="g-entrees" /> Entrées <i class="g-sorties" /> Sorties</p>
          <div class="evo">
            {evo.map((e) => (
              <div class="evo-col" key={e.ym}>
                <div class="evo-barres">
                  <span class="evo-b g-entrees" style={{ height: `${(e.entrees / maxEvo) * 100}%` }} title={fmtDA(e.entrees)} />
                  <span class="evo-b g-sorties" style={{ height: `${(e.sorties / maxEvo) * 100}%` }} title={fmtDA(e.sorties)} />
                </div>
                <small>{fmtMois(e.ym).split(' ')[0]}</small>
              </div>
            ))}
          </div>
        </div>
      </section>

      {sm && (
        <section>
          <TitreSection>Sommeil sur 30 jours</TitreSection>
          <div class="liste">
            <button class="ligne" onClick={() => ouvrir && ouvrir('sommeil')}>
              <Rond de={BedDouble} ton="violet" />
              <span class="ligne-texte"><span class="ligne-titre">{duree(sm.dureeMoy)} par nuit</span><small>{sm.coucherMoy} → {sm.leverMoy} · {sm.regularite}{sm.courtes ? ` · ${sm.courtes} nuit${sm.courtes > 1 ? 's' : ''} de moins de 6 h` : ''}</small></span>
              <ChevronRight size={20} class="chevron" />
            </button>
          </div>
        </section>
      )}

      <section>
        <TitreSection>Engagements</TitreSection>
        <div class="liste">
          <div class="duo">
            <div><small>Je dois</small><b class="rouge">{fmtDA(somme('je_dois'))}</b></div>
            <div><small>On me doit</small><b class="vert">{fmtDA(somme('on_me_doit'))}</b></div>
          </div>
          {prochaines.map((e) => (
            <button class="ligne" key={e.id} onClick={() => ouvrir('personne', e.personne)}>
              <Rond de={iconeSens(e.sens)} ton={tonSens(e.sens)} />
              <span class="ligne-texte"><span class="ligne-titre">{SENS[e.sens].court} {e.personne}</span>{e.montant ? <small>{fmtDA(resteDe(e))}</small> : null}</span>
              <span class={`ligne-droite discret ${e.echeance < today() ? 'rouge' : ''}`}>{e.echeance < today() ? 'en retard' : fmtDate(e.echeance)}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}
