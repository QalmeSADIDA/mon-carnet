// Les écrans principaux : Aujourd'hui, Bilan du soir, Argent, Engagements, Tableau de bord.
import { useState, useEffect, useRef } from 'preact/hooks'
import { Puces, Vide, demander, vibre, useCompteur, Confettis, Nouveau, Balayable, useAppuiLong } from './ui.jsx'
import {
  today, addDays, fmtDate, fmtHeure, fmtDA, fmtMois, cat, rev, SENS, libelleRepetition, trierTaches,
  tachesActives, periode, statsPeriode, evolutionMensuelle, total, signe, MOIS_LONGS, parse,
  depensesFavorites, resteParJour, serieBilans, noterBilanFait, JOURS_LONGS, fmtDateLongue,
} from './logic.js'
import { remettreEnCours, marquerFait, supprimer, reglerEngagement, reporterEngagement, instantane, ajouterMouvement, ajouterTache, ajouterEngagement } from './store.js'
import { interpreter } from './saisie.js'
import { CarteNuit, CarteRapport } from './sommeilUI.jsx'
import { statsSommeil, duree } from './sommeil.js'

// ---------- Une ligne de tâche ----------
function LigneTache({ t, onReporter, onFait, onModifier, mode = 'normal', agenda = false }) {
  const [faite, setFaite] = useState(false)
  const valider = () => { if (faite) return; setFaite(true); vibre('succes'); setTimeout(() => onFait(t), 260) }
  const enRetard = t.date && t.date < today()
  if (agenda) {
    // Style agenda (comme le widget) : l'heure à gauche, la tâche à droite avec un liseré de couleur.
    // Validation animée : coche verte qui « pop » + onde, texte barré qui se trace, puis la ligne se replie.
    const gauche = enRetard ? (t.date === addDays(today(), -1) ? 'hier' : t.date.slice(8, 10) + '/' + t.date.slice(5, 7)) : t.heure ? t.heure.slice(0, 5) : '—'
    const couleur = enRetard ? 'rouge' : t.heure ? 'vert' : 'gris'
    const validerAnime = () => { if (faite) return; setFaite(true); vibre('succes'); setTimeout(() => onFait(t), 680) }
    return (
      <div class={`ligne-agenda ${faite ? 'part' : ''}`}>
        <div class={`colonne-heure ${enRetard ? 'rouge' : ''}`}>{gauche}</div>
        <Balayable classe={`carte tache agenda liseret-${couleur} ${faite ? 'faite' : ''}`}
          texteDroite="✅ Fait" texteGauche="⏭ Reporter"
          onDroite={validerAnime} onGauche={() => onReporter(t)} onLong={() => onModifier && onModifier(t)}>
          <div class="tache-texte">
            <div class="tache-titre"><span class="titre-txt">{t.titre}</span></div>
            {(t.repetition || Number(t.montant_prevu) > 0 || t.nb_reports > 0 || t.par_claude) && (
              <div class="badges">
                {t.repetition && <span class="badge">🔁 {libelleRepetition(t)}</span>}
                {Number(t.montant_prevu) > 0 && <span class="badge">💰 {fmtDA(t.montant_prevu)}</span>}
                {t.nb_reports > 0 && <span class={`badge ${t.nb_reports >= 3 ? 'rouge' : ''}`}>⏭ ×{t.nb_reports}</span>}
                {t.par_claude && <span class="badge claude">par Claude</span>}
              </div>
            )}
          </div>
          {faite && <span class="coche-validation" aria-hidden="true">✓</span>}
        </Balayable>
      </div>
    )
  }
  return (
    <Balayable classe={`carte tache ${enRetard ? 'retard' : ''} ${faite ? 'faite' : ''}`}
      texteDroite={mode === 'garder' ? '👍 Garder' : '✅ Fait'} texteGauche="⏭ Reporter"
      onDroite={valider} onGauche={() => onReporter(t)} onLong={() => onModifier && onModifier(t)}>
      <div class="tache-texte">
        <div class="tache-titre">{t.titre}</div>
        <div class="badges">
          {t.date && t.date < today() && <span class="badge rouge">En retard · {fmtDate(t.date)}</span>}
          {t.heure && <span class="badge">🕘 {fmtHeure(t.heure)}</span>}
          {t.repetition && <span class="badge">🔁 {libelleRepetition(t)}</span>}
          {Number(t.montant_prevu) > 0 && <span class="badge">💰 {fmtDA(t.montant_prevu)}</span>}
          {t.nb_reports > 0 && <span class={`badge ${t.nb_reports >= 3 ? 'rouge' : ''}`}>⏭ ×{t.nb_reports}</span>}
          {t.par_claude && <span class="badge claude">par Claude</span>}
        </div>
      </div>
      <span class="poignee" aria-hidden="true">⋮</span>
    </Balayable>
  )
}

function faitAvecDepense(t, ouvrir, toast) {
  const photo = instantane()
  marquerFait(t)
  if (Number(t.montant_prevu) > 0) ouvrir('depense', { montant: t.montant_prevu, categorie: t.categorie, tache_id: t.id, note: t.titre })
  else toast(`✅ ${t.titre}`, photo)
}

// ---------- 🆕 Proposition 2 : saisie rapide en une phrase ----------
function SaisieRapide({ toast }) {
  const [texte, setTexte] = useState('')
  const sens = interpreter(texte)
  const apercu = !sens ? null
    : sens.type === 'depense' ? `➖ Dépense ${fmtDA(sens.montant)} · ${cat(sens.categorie).emoji} ${cat(sens.categorie).label}${sens.date !== today() ? ' · ' + fmtDate(sens.date) : ''}`
    : sens.type === 'revenu' ? `➕ Revenu ${fmtDA(sens.montant)} · ${rev(sens.categorie).label}`
    : sens.type === 'engagement' ? `${SENS[sens.sens].emoji} ${SENS[sens.sens].court} ${sens.personne} · ${fmtDA(sens.montant)} · ${SENS[sens.sens].debutCourt.toLowerCase()} ${fmtDate(sens.date_debut).toLowerCase()} · à rendre ${fmtDate(sens.echeance).toLowerCase()}`
    : `✅ Tâche « ${sens.titre} » · ${fmtDate(sens.date)}${sens.heure ? ' à ' + sens.heure.replace(':', ' h ') : ''}`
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
        <input class="champ" value={texte} onInput={(e) => setTexte(e.currentTarget.value)} placeholder="Écris : café 200, appeler Karim demain 10h…" enterKeyHint="done" />
        <button class="btn-envoi" disabled={!sens} aria-label="Ajouter">↵</button>
      </div>
      {apercu && <div class="saisie-apercu">{apercu}</div>}
      <Nouveau n={2} />
    </form>
  )
}

// ---------- 🆕 Proposition 8 : bande de la semaine ----------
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
      <Nouveau n={8} />
    </div>
  )
}

// En-tête des onglets (style agenda) : grand titre + petite ligne de résumé
export function TeteEcran({ titre, resume }) {
  return (
    <header class="tete-agenda">
      <div class="tete-date">{titre}</div>
      {resume && <div class="tete-resume">{resume}</div>}
    </header>
  )
}

const jourLocal = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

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
  // Sections : le jour choisi d'abord ; « À venir » seulement quand on regarde aujourd'hui
  const sections = jourChoisi ? [
    { cle: 'jour', titre: 'Prévu ce jour-là', classe: 'vert', liste: duJour },
  ] : [
    { cle: 'retard', titre: 'En retard', classe: 'rouge', liste: retard },
    { cle: 'jour', titre: "Aujourd'hui", classe: 'vert', liste: duJour },
    { cle: 'demain', titre: 'Demain', classe: 'gris', liste: actives.filter((t) => t.date === addDays(t0, 1)) },
    { cle: 'semaine', titre: 'Cette semaine', classe: 'gris', liste: actives.filter((t) => t.date > addDays(t0, 1) && t.date <= addDays(t0, 7)) },
    { cle: 'tard', titre: 'Plus tard', classe: 'gris', liste: actives.filter((t) => t.date > addDays(t0, 7)) },
    { cle: 'sans', titre: 'Sans date', classe: 'gris', liste: actives.filter((t) => !t.date) },
  ]
  const engProches = data.engagements.filter((e) => !e.supprime && e.statut === 'en_cours' && e.echeance && e.echeance <= addDays(t0, 7)).sort((a, b) => a.echeance.localeCompare(b.echeance))
  const heure = new Date().getHours()
  const resume = [duJour.length ? `${duJour.length} à faire` : 'Rien de prévu', !jourChoisi && retard.length ? `${retard.length} en retard` : null].filter(Boolean).join(' · ')
  const lignes = (liste) => liste.map((t) => (
    <LigneTache key={t.id} t={t} agenda onFait={(x) => faitAvecDepense(x, ouvrir, toast)} onReporter={(x) => ouvrir('reporter', x)} onModifier={(x) => ouvrir('actions', { quoi: 'tache', element: x })} />
  ))
  return (
    <div class="ecran agenda">
      <header class="tete-agenda">
        <div class="tete-date">{JOURS_LONGS[dj.getDay()]} {dj.getDate()} {MOIS_LONGS[dj.getMonth()].toLowerCase()}</div>
        <div class="tete-resume">{resume}</div>
      </header>
      <CarteRapport rapports={data.rapports || []} ouvrir={ouvrir} />
      {!jourChoisi && <CarteNuit sommeil={data.sommeil || []} ouvrir={ouvrir} />}
      <BandeSemaine taches={actives} choisi={jourChoisi} onChoix={setJourChoisi} />
      <SaisieRapide toast={toast} />

      {sections.filter((g) => g.liste.length || g.cle === 'jour').map((g) => (
        <section key={g.cle} class="section-agenda">
          <h3 class={`titre-section ${g.classe}`}>{g.titre}{g.liste.length > 0 && <span class="compte">{g.liste.length}</span>}</h3>
          {g.liste.length ? lignes(g.liste) : (
            <div class="ligne-agenda"><div class="colonne-heure" /><div class="journee-libre">Journée libre 🎉 <small>Touche ＋ pour ajouter</small></div></div>
          )}
        </section>
      ))}

      {(() => {
        // Tâches faites aujourd'hui : toucher la case verte = remettre en cours (en cas d'erreur)
        const faites = data.taches.filter((t) => !t.supprime && t.statut === 'fait' && t.fait_le && jourLocal(t.fait_le) === jour)
        if (!faites.length) return null
        return (
          <section class="section-agenda">
            <h3 class="titre-section gris">Fait {jourChoisi ? 'ce jour-là' : "aujourd'hui"}<span class="compte">{faites.length}</span></h3>
            {faites.map((t) => (
              <div class="ligne-agenda" key={t.id}>
                <div class="colonne-heure">{t.heure ? t.heure.slice(0, 5) : '—'}</div>
                <button class="carte tache agenda liseret-gris tache-faite" onClick={(e) => { e.currentTarget.classList.add('remet'); vibre('leger'); setTimeout(() => { remettreEnCours(t); toast(`↩︎ « ${t.titre} » remise en cours`) }, 220) }}>
                  <span class="coche-verte">✓</span><span class="tache-titre titre-barre">{t.titre}</span>
                </button>
              </div>
            ))}
            <p class="aide centre">Touche une tâche faite pour la remettre en cours</p>
          </section>
        )
      })()}

      {!jourChoisi && engProches.length > 0 && (
        <section class="section-agenda">
          <h3 class="titre-section gris">Argent à prévoir</h3>
          {engProches.map((e) => (
            <div class={`rappel-argent ${e.echeance < t0 ? 'retard' : ''}`} key={e.id}>
              <span>{SENS[e.sens].emoji}</span>
              <span class="rappel-texte"><b>{SENS[e.sens].court} {e.personne}</b><small>{e.montant ? fmtDA(e.montant) : e.description}</small></span>
              <span class="rappel-date">{e.echeance < t0 ? 'en retard' : e.echeance === t0 ? "aujourd'hui" : fmtDate(e.echeance)}</span>
            </div>
          ))}
        </section>
      )}

      <button class={`carte bilan-btn ${heure >= 18 ? 'soir' : ''}`} onClick={() => ouvrir('ecran', 'bilan')}>
        <span class="emoji-l">🌙</span>
        <span class="bilan-texte"><b>Bilan du soir</b><br /><small>Valider aujourd'hui et préparer demain</small></span>
        {serie > 0 && <span class="serie">🔥 {serie} <small>soir{serie > 1 ? 's' : ''}</small><Nouveau n={9} /></span>}
      </button>
      {actives.length > 0 && <p class="aide centre">Balaie à droite = fait · à gauche = reporter · reste appuyé = modifier</p>}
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
    ...engs.filter((e) => e.echeance === addDays(t0, 7) && e.sens !== 'promesse').map((e) => `${SENS[e.sens].court} ${e.personne}${e.montant ? ' · ' + fmtDA(e.montant) : ''}`),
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
        <button class="btn-rond" onClick={retour}>←</button>
        <h2>🌙 Bilan du soir</h2>
      </div>

      <section>
        <h3>1. Aujourd'hui — c'est fait ?</h3>
        {!aValider.length && !engAValider.length && <p class="aide">✔️ Rien à valider.</p>}
        {aValider.map((t) => <LigneTache key={t.id} t={t} onFait={(x) => faitAvecDepense(x, ouvrir, toast)} onReporter={(x) => ouvrir('reporter', x)} onModifier={(x) => ouvrir('actions', { quoi: 'tache', element: x })} />)}
        {engAValider.map((e) => <CarteEngagement key={e.id} e={e} ouvrir={ouvrir} toast={toast} />)}
      </section>

      <section>
        <h3>2. Demain — on garde ?</h3>
        {!pourDemain.length && <p class="aide">{gardees.length ? '👍 Demain est prêt.' : "Rien de prévu demain. Touche + pour ajouter."}</p>}
        {pourDemain.map((t) => <LigneTache key={t.id} t={t} mode="garder" onFait={(x) => setGardees([...gardees, x.id])} onReporter={(x) => ouvrir('reporter', x)} onModifier={(x) => ouvrir('actions', { quoi: 'tache', element: x })} />)}
      </section>

      {argent7.length > 0 && (
        <section>
          <h3>3. 💸 Dans 7 jours</h3>
          {argent7.map((a) => <div class="carte petite" key={a}>{a}</div>)}
        </section>
      )}

      {fini && <div class="carte succes">🎉 Bilan terminé. Bonne soirée !<br /><small>🔥 {serieBilans()} soir{serieBilans() > 1 ? 's' : ''} d'affilée</small></div>}
      {fete && <Confettis />}
    </div>
  )
}

// ---------- Argent ----------
function ResteParJour({ data }) {
  const r = resteParJour(data.mouvements, data.engagements)
  const v = useCompteur(r.parJour)
  return (
    <div class="carte reste-jour">
      <div><small>Tu peux dépenser environ</small><div class="reste-chiffre chiffre-anime">{fmtDA(v)} <small>/ jour</small></div>
        <small class="gris">pendant {r.jours} jour{r.jours > 1 ? 's' : ''}, jusqu'au 1er{r.aRendre > 0 ? ` · ${fmtDA(r.aRendre)} à rendre ce mois-ci déjà mis de côté` : ''}</small></div>
      <Nouveau n={5} />
    </div>
  )
}

function Favoris({ data, toast }) {
  const fav = depensesFavorites(data.mouvements)
  if (!fav.length) return null
  return (
    <section>
      <h3>⚡ En un geste <Nouveau n={4} /></h3>
      <div class="favoris">
        {fav.map((f) => (
          <button key={f.categorie + f.montant} class="favori" onClick={() => { const photo = instantane(); ajouterMouvement({ type: 'depense', montant: f.montant, categorie: f.categorie, note: f.note }); vibre(); toast(`${cat(f.categorie).emoji} ${f.note || cat(f.categorie).label} · ${fmtDA(f.montant)} noté`, photo) }}>
            <span class="emoji-l">{cat(f.categorie).emoji}</span>
            <span><b>{f.note || cat(f.categorie).label}</b><small>{fmtDA(f.montant)}</small></span>
          </button>
        ))}
      </div>
    </section>
  )
}

// Une ligne d'argent : appui long = modifier ou supprimer
function LigneArgent({ m, libelle, ouvrir }) {
  const long = useAppuiLong(() => ouvrir('actions', { quoi: 'argent', element: m }))
  return (
    <div class="carte mouvement" {...long}>
      <div>
        <div>{libelle}</div>
        {m.note && m.type !== 'depart' && <small class="gris">{m.note}</small>}
        {m.par_claude && <span class="badge claude">par Claude</span>}
      </div>
      <div class="mvt-droite">
        <b class={signe(m) > 0 ? 'vert' : 'rouge'}>{signe(m) > 0 ? '+' : '−'}{fmtDA(m.montant)}</b>
      </div>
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
  const libelle = (m) => {
    if (m.type === 'depense') return `${cat(m.categorie).emoji} ${cat(m.categorie).label}`
    if (m.type === 'revenu') return `${rev(m.categorie).emoji} ${rev(m.categorie).label}`
    if (m.type === 'depart') return '🏁 Argent de départ'
    return `🤝 ${m.note || 'Engagement'}`
  }
  const sortiesMois = mvts.filter((m) => m.type === 'depense' && m.date.startsWith(moisCourant)).reduce((x, m) => x + Number(m.montant || 0), 0)
  return (
    <div class="ecran style-agenda">
      <TeteEcran titre="Argent" resume={`${fmtDA(sortiesMois)} dépensés en ${MOIS_LONGS[parse(t0).getMonth()].toLowerCase()}`} />
      {debutMois && !salaireSaisi && (
        <button class="carte alerte" onClick={() => ouvrir('revenu', 'salaire')}>💼 <b>Saisis ton salaire du mois</b> — touche ici</button>
      )}
      <div class="grille-2">
        <button class="gros-bouton depense" onClick={() => ouvrir('depense')}><span class="emoji-xl">➖</span>Dépense</button>
        <button class="gros-bouton revenu" onClick={() => ouvrir('revenu')}><span class="emoji-xl">➕</span>Revenu</button>
      </div>
      <ResteParJour data={data} />
      <Favoris data={data} toast={toast} />
      <p class="aide centre">Reste appuyé sur une ligne pour la modifier ou la supprimer</p>
      {Object.entries(parJour).map(([jour, liste]) => (
        <section key={jour}>
          <h3>{fmtDate(jour)}</h3>
          {liste.map((m) => <LigneArgent key={m.id} m={m} libelle={libelle(m)} ouvrir={ouvrir} />)}
        </section>
      ))}
      {!mvts.length && <Vide emoji="💰" texte="Aucun mouvement pour l'instant." />}
    </div>
  )
}

// ---------- Engagements ----------
// Carte d'un engagement : balayer à droite = réglé (marché conclu), à gauche = +7 jours ; appui long = modifier
function CarteEngagement({ e, ouvrir, toast }) {
  const enCours = e.statut === 'en_cours'
  const reste = Number(e.montant || 0) - Number(e.rembourse || 0)
  const regler = () => {
    const photo = instantane()
    reglerEngagement(e); vibre('succes')
    toast(e.sens === 'promesse' ? `🤝 Promesse tenue : ${e.personne}` : `🤝 Marché conclu avec ${e.personne}`, photo)
  }
  const repousser = () => { const photo = instantane(); reporterEngagement(e, 7); toast(`Échéance repoussée d’une semaine (${e.personne})`, photo) }
  const contenu = (
    <div class="tache-texte">
      <button class="tache-titre lien-personne" onClick={() => ouvrir('personne', e.personne)}>{SENS[e.sens].emoji} {SENS[e.sens].court} <u>{e.personne}</u> ›</button>
      <div class="badges">
        {e.montant && <span class="badge">{fmtDA(e.montant)}</span>}
        {e.date_debut && <span class="badge">💸 {SENS[e.sens].debutCourt.replace(' le', '')} {fmtDate(e.date_debut).toLowerCase()}</span>}
        {e.echeance && <span class={`badge ${e.echeance < today() && enCours ? 'rouge' : ''}`}>📅 {fmtDate(e.echeance)}</span>}
        {!enCours && <span class="badge vert-badge">✅ réglé</span>}
        {e.par_claude && <span class="badge claude">par Claude</span>}
      </div>
      {e.description && <small class="gris">{e.description}</small>}
      {Number(e.montant) > 0 && Number(e.rembourse) > 0 && enCours && (
        <div class="progression"><span style={{ width: `${Math.min(100, (e.rembourse / e.montant) * 100)}%` }} /><small>{fmtDA(e.rembourse)} rendus · reste {fmtDA(reste)}</small></div>
      )}
      {enCours && e.sens !== 'promesse' && Number(e.montant) > 0 && (
        <button class="btn-partiel" onClick={() => ouvrir('partiel', e)}>💸 {e.sens === 'je_dois' ? "J'ai rendu une partie" : `${e.personne} m'a rendu une partie`} <Nouveau n={6} /></button>
      )}
    </div>
  )
  const classe = `carte engagement ${e.echeance && e.echeance < today() && enCours ? 'retard' : ''} ${enCours ? '' : 'reglee'}`
  if (!enCours) return <div class={classe}>{contenu}</div>
  return (
    <Balayable classe={classe} texteDroite={e.sens === 'promesse' ? '🤝 Tenue' : '🤝 Marché conclu'} texteGauche="+7 jours ⏭"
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
  const somme = (sens) => enCours.filter((e) => e.sens === sens).reduce((s, e) => s + Number(e.montant || 0) - Number(e.rembourse || 0), 0)
  return (
    <div class="ecran style-agenda">
      <TeteEcran titre="Engagements" resume={enCours.length ? `${enCours.length} en cours${regles.length ? ` · ${regles.length} réglé${regles.length > 1 ? 's' : ''}` : ''}` : 'Rien en cours'} />
      <div class="grille-2">
        <div class="carte chiffre"><small>Je dois</small><b class="rouge">{fmtDA(somme('je_dois'))}</b></div>
        <div class="carte chiffre"><small>On me doit</small><b class="vert">{fmtDA(somme('on_me_doit'))}</b></div>
      </div>
      <button class="btn-secondaire" onClick={() => ouvrir('engagement')}>＋ Nouvel engagement</button>
      <p class="aide">👉 Balaie à droite quand c'est réglé, à gauche pour repousser d'une semaine · reste appuyé pour modifier · touche un nom pour sa fiche <Nouveau n={7} /></p>
      {enCours.length === 0 && <Vide emoji="🤝" texte="Aucun engagement en cours." />}
      {enCours.map((e) => <CarteEngagement key={e.id} e={e} ouvrir={ouvrir} toast={toast} />)}
      {regles.length > 0 && (
        <>
          <button class="lien" onClick={() => setVoirRegles(!voirRegles)}>{voirRegles ? 'Masquer' : 'Voir'} les réglés ({regles.length})</button>
          {voirRegles && regles.map((e) => <CarteEngagement key={e.id} e={e} ouvrir={ouvrir} toast={toast} />)}
        </>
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
  const doit = engs.filter((e) => e.sens === 'je_dois').reduce((x, e) => x + Number(e.montant || 0) - Number(e.rembourse || 0), 0)
  const medoit = engs.filter((e) => e.sens === 'on_me_doit').reduce((x, e) => x + Number(e.montant || 0) - Number(e.rembourse || 0), 0)
  const prochaines = engs.filter((e) => e.echeance).sort((a, b) => a.echeance.localeCompare(b.echeance)).slice(0, 3)
  const totalAnime = useCompteur(total(mvts), 700)
  const entreesAnim = useCompteur(s.entrees)
  const sortiesAnim = useCompteur(s.sorties)
  const titrePer = per === 'mois' ? MOIS_LONGS[parse(today()).getMonth()] : per === 'mois_dernier' ? 'Mois dernier' : per === 'annee' ? 'Cette année' : `${fmtDate(d)} → ${fmtDate(f)}`
  return (
    <div class="ecran style-agenda">
      <TeteEcran titre="Tableau" resume={titrePer} />
      <div class="carte total-grand">
        <small>Ce que j'ai maintenant</small>
        <div class="gros-chiffre chiffre-anime">{fmtDA(totalAnime)}</div>
      </div>
      <ResteParJour data={data} />
      <Puces options={[{ id: 'mois', label: 'Ce mois' }, { id: 'mois_dernier', label: 'Mois dernier' }, { id: 'annee', label: 'Cette année' }, { id: 'perso', label: '📅 Dates' }]} valeur={per} onChoix={setPer} />
      {per === 'perso' && (
        <div class="ligne-champ">
          <input type="date" class="champ" value={debut} onInput={(e) => setDebut(e.currentTarget.value)} />
          <input type="date" class="champ" value={fin} onInput={(e) => setFin(e.currentTarget.value)} />
        </div>
      )}
      <div class="grille-2">
        <div class="carte chiffre"><small>Entré · {titrePer}</small><b class="vert chiffre-anime">+{fmtDA(entreesAnim)}</b></div>
        <div class="carte chiffre"><small>Sorti · {titrePer}</small><b class="rouge chiffre-anime">−{fmtDA(sortiesAnim)}</b></div>
      </div>

      <section>
        <h3>Où part mon argent</h3>
        <Puces options={[{ id: 'categorie', label: 'Par catégorie' }, { id: 'groupe', label: 'Par groupe' }]} valeur={vue} onChoix={(v) => { setVue(v); setOuverte(null) }} />
        {!s.parCategorie.length && <p class="aide">Aucune dépense sur cette période.</p>}
        {(vue === 'groupe' ? s.parGroupe : s.parCategorie).map((c) => (
          <div key={c.id}>
            <button class="barre-ligne" onClick={() => setOuverte(ouverte === c.id ? null : c.id)}>
              <span class="barre-label">{c.emoji} {c.label}</span>
              <span class="barre-fond"><span class="barre" style={{ width: `${(c.montant / maxCat) * 100}%` }} /></span>
              <span class="barre-val">{fmtDA(c.montant)}<small> · {Math.round((c.montant / s.sorties) * 100)}%</small></span>
            </button>
            {ouverte === c.id && (
              <div class="detail">
                {s.depenses.filter((m) => vue === 'groupe' ? (cat(m.categorie || 'divers').groupe || 'famille') === c.id : (m.categorie || 'divers') === c.id).sort((a, b) => b.date.localeCompare(a.date)).map((m) => (
                  <div class="detail-ligne" key={m.id}><span>{fmtDate(m.date)} · {vue === 'groupe' ? `${cat(m.categorie).emoji} ${cat(m.categorie).label}` : ''}{m.note ? `${vue === 'groupe' ? ' — ' : ''}${m.note}` : ''}</span><b>{fmtDA(m.montant)}</b></div>
                ))}
              </div>
            )}
          </div>
        ))}
      </section>

      <section>
        <h3>Mois par mois</h3>
        <div class="evo">
          {evo.map((e) => (
            <div class="evo-col" key={e.ym}>
              <div class="evo-barres">
                <span class="evo-b vert-bg" style={{ height: `${(e.entrees / maxEvo) * 100}%` }} title={fmtDA(e.entrees)} />
                <span class="evo-b rouge-bg" style={{ height: `${(e.sorties / maxEvo) * 100}%` }} title={fmtDA(e.sorties)} />
              </div>
              <small>{fmtMois(e.ym)}</small>
            </div>
          ))}
        </div>
        <p class="legende"><span class="pastille vert-bg" /> Entrées <span class="pastille rouge-bg" /> Sorties</p>
      </section>

      {(() => {
        const sm = statsSommeil(data.sommeil || [], 30)
        if (!sm) return null
        return (
          <section>
            <h3>Sommeil (30 jours)</h3>
            <button class="carte" onClick={() => ouvrir && ouvrir('sommeil')}>
              😴 <b>{duree(sm.dureeMoy)}</b> par nuit en moyenne · coucher vers <b>{sm.coucherMoy}</b>, lever vers <b>{sm.leverMoy}</b>
              <br /><small class="gris">{sm.regularite}{sm.courtes ? ` · ${sm.courtes} nuit${sm.courtes > 1 ? 's' : ''} de moins de 6 h` : ''}</small>
            </button>
          </section>
        )
      })()}

      <section>
        <h3>Engagements</h3>
        <div class="grille-2">
          <div class="carte chiffre"><small>Je dois</small><b class="rouge">{fmtDA(doit)}</b></div>
          <div class="carte chiffre"><small>On me doit</small><b class="vert">{fmtDA(medoit)}</b></div>
        </div>
        {prochaines.map((e) => <div class="carte petite" key={e.id}>{SENS[e.sens].emoji} {SENS[e.sens].court} {e.personne}{e.montant ? ` · ${fmtDA(e.montant)}` : ''} · {fmtDate(e.echeance)}</div>)}
      </section>
    </div>
  )
}
