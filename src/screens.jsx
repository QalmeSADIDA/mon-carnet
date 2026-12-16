// Les écrans principaux : Aujourd'hui, Bilan du soir, Argent, Engagements, Tableau de bord.
import { useState, useEffect, useRef } from 'preact/hooks'
import { Puces, Vide, demander, vibre, useCompteur, Confettis, Nouveau, useAppuiLong } from './ui.jsx'
import {
  today, addDays, fmtDate, fmtHeure, fmtDA, fmtMois, cat, rev, SENS, libelleRepetition, trierTaches,
  tachesActives, periode, statsPeriode, evolutionMensuelle, total, signe, MOIS_LONGS, parse,
  depensesFavorites, resteParJour, serieBilans, noterBilanFait, JOURS_LONGS,
} from './logic.js'
import { marquerFait, supprimer, reglerEngagement, reporterEngagement, instantane, ajouterMouvement, ajouterTache, ajouterEngagement } from './store.js'
import { interpreter } from './saisie.js'

// ---------- Une ligne de tâche ----------
function LigneTache({ t, onReporter, onFait, onModifier, mode = 'normal' }) {
  const [faite, setFaite] = useState(false)
  const long = useAppuiLong(() => onModifier && onModifier(t))
  const [dx, setDx] = useState(0)
  const depart = useRef(null)
  const valider = () => { if (faite) return; setFaite(true); vibre('succes'); setTimeout(() => onFait(t), 260) }
  // 🆕 Proposition 1 : balayer la carte (droite = fait, gauche = reporter)
  const SEUIL = 90
  const bas = (e) => { long.onPointerDown(e); depart.current = { x: e.clientX, y: e.clientY, actif: false } }
  const bouge = (e) => {
    long.onPointerMove(e)
    const d = depart.current
    if (!d) return
    const x = e.clientX - d.x
    if (!d.actif && Math.abs(x) > 12 && Math.abs(x) > Math.abs(e.clientY - d.y)) { d.actif = true; e.currentTarget.setPointerCapture?.(e.pointerId) }
    if (d.actif) { setDx(Math.max(-140, Math.min(140, x))); if (Math.abs(x) > SEUIL && Math.abs(dx) <= SEUIL) vibre() }
  }
  const haut = () => {
    long.onPointerUp()
    const d = depart.current
    depart.current = null
    if (!d?.actif) return
    if (dx > SEUIL) { setDx(0); valider() } else if (dx < -SEUIL) { setDx(0); onReporter(t) } else setDx(0)
  }
  return (
    <div class="balayage">
      <div class={`fond-balayage ${dx > 0 ? 'droite' : 'gauche'} ${Math.abs(dx) > SEUIL ? 'pret' : ''}`} style={{ opacity: Math.min(1, Math.abs(dx) / 60) }}>
        <span>{mode === 'garder' ? '👍 Garder' : '✅ Fait'}</span><span>⏭ Reporter</span>
      </div>
    <div class={`carte tache ${t.date && t.date < today() ? 'retard' : ''} ${faite ? 'faite' : ''} ${dx ? 'glisse' : ''}`}
      style={dx ? { transform: `translateX(${dx}px)` } : undefined}
      onPointerDown={bas} onPointerMove={bouge} onPointerUp={haut} onPointerCancel={haut} onContextMenu={long.onContextMenu}>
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
      <div class="tache-actions">
        <button class="btn-fait" onClick={valider} aria-label="Fait">{mode === 'garder' ? '👍' : '✅'}</button>
        <button class="btn-report" onClick={() => onReporter(t)} aria-label="Reporter">⏭</button>
      </div>
    </div>
    </div>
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
          <button key={d} class={`jour ${choisi === d ? 'actif' : ''} ${d === t0 ? 'auj' : ''}`} onClick={() => onChoix(choisi === d ? null : d)}>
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

// ---------- Aujourd'hui ----------
export function Aujourdhui({ data, ouvrir, toast }) {
  const t0 = today()
  const [jourChoisi, setJourChoisi] = useState(null)
  const actives = tachesActives(data.taches).sort(trierTaches)
  const serie = serieBilans()
  const groupes = jourChoisi ? [{ titre: `📅 ${fmtDate(jourChoisi)}`, liste: actives.filter((t) => t.date === jourChoisi || (jourChoisi === t0 && t.date && t.date < t0)) }] : [
    { titre: '⚠️ En retard', liste: actives.filter((t) => t.date && t.date < t0) },
    { titre: "📌 Aujourd'hui", liste: actives.filter((t) => t.date === t0) },
    { titre: '🌅 Demain', liste: actives.filter((t) => t.date === addDays(t0, 1)) },
    { titre: '📅 Les 7 prochains jours', liste: actives.filter((t) => t.date > addDays(t0, 1) && t.date <= addDays(t0, 7)) },
    { titre: '🗓️ Plus tard', liste: actives.filter((t) => t.date > addDays(t0, 7)) },
    { titre: '📝 Sans date', liste: actives.filter((t) => !t.date) },
  ]
  const engProches = data.engagements.filter((e) => !e.supprime && e.statut === 'en_cours' && e.echeance && e.echeance <= addDays(t0, 7)).sort((a, b) => a.echeance.localeCompare(b.echeance))
  const heure = new Date().getHours()
  return (
    <div class="ecran">
      <SaisieRapide toast={toast} />
      <BandeSemaine taches={actives} choisi={jourChoisi} onChoix={setJourChoisi} />
      <button class={`carte bilan-btn ${heure >= 18 ? 'soir' : ''}`} onClick={() => ouvrir('ecran', 'bilan')}>
        <span class="emoji-l">🌙</span>
        <span class="bilan-texte"><b>Bilan du soir</b><br /><small>Valider aujourd'hui et préparer demain</small></span>
        {serie > 0 && <span class="serie">🔥 {serie} <small>soir{serie > 1 ? 's' : ''}</small><Nouveau n={9} /></span>}
      </button>
      {!jourChoisi && engProches.length > 0 && (
        <section>
          <h3>💸 Argent à prévoir (7 jours)</h3>
          {engProches.map((e) => (
            <div class={`carte petite ${e.echeance < t0 ? 'retard' : ''}`} key={e.id}>
              {SENS[e.sens].emoji} <b>{SENS[e.sens].court} {e.personne}</b> · {e.montant ? fmtDA(e.montant) : e.description} · {fmtDate(e.echeance)}
            </div>
          ))}
        </section>
      )}
      {actives.length === 0 && <Vide emoji="🎉" texte="Aucune tâche. Touche + pour en ajouter une." />}
      {groupes.filter((g) => g.liste.length).map((g) => (
        <section key={g.titre}>
          <h3>{g.titre} <span class="compte">{g.liste.length}</span></h3>
          {g.liste.map((t) => (
            <LigneTache key={t.id} t={t} onFait={(x) => faitAvecDepense(x, ouvrir, toast)} onReporter={(x) => ouvrir('reporter', x)} onModifier={(x) => ouvrir('tache', x)} />
          ))}
        </section>
      ))}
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
        {aValider.map((t) => <LigneTache key={t.id} t={t} onFait={(x) => faitAvecDepense(x, ouvrir, toast)} onReporter={(x) => ouvrir('reporter', x)} onModifier={(x) => ouvrir('tache', x)} />)}
        {engAValider.map((e) => (
          <div class="carte tache retard" key={e.id}>
            <div class="tache-texte"><div class="tache-titre">{SENS[e.sens].emoji} {SENS[e.sens].court} {e.personne}</div><div class="badges"><span class="badge rouge">Échéance {fmtDate(e.echeance)}</span>{e.montant && <span class="badge">{fmtDA(e.montant)}</span>}</div></div>
            <div class="tache-actions">
              <button class="btn-fait" onClick={() => { vibre('succes'); reglerEngagement(e); toast('Réglé ✅') }}>✅</button>
              <button class="btn-report" onClick={() => { reporterEngagement(e, 1); toast('Reporté à demain') }}>⏭</button>
            </div>
          </div>
        ))}
      </section>

      <section>
        <h3>2. Demain — on garde ?</h3>
        {!pourDemain.length && <p class="aide">{gardees.length ? '👍 Demain est prêt.' : "Rien de prévu demain. Touche + pour ajouter."}</p>}
        {pourDemain.map((t) => <LigneTache key={t.id} t={t} mode="garder" onFait={(x) => setGardees([...gardees, x.id])} onReporter={(x) => ouvrir('reporter', x)} onModifier={(x) => ouvrir('tache', x)} />)}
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
  return (
    <div class="ecran">
      {debutMois && !salaireSaisi && (
        <button class="carte alerte" onClick={() => ouvrir('revenu', 'salaire')}>💼 <b>Saisis ton salaire du mois</b> — touche ici</button>
      )}
      <div class="grille-2">
        <button class="gros-bouton depense" onClick={() => ouvrir('depense')}><span class="emoji-xl">➖</span>Dépense</button>
        <button class="gros-bouton revenu" onClick={() => ouvrir('revenu')}><span class="emoji-xl">➕</span>Revenu</button>
      </div>
      <ResteParJour data={data} />
      <Favoris data={data} toast={toast} />
      {Object.entries(parJour).map(([jour, liste]) => (
        <section key={jour}>
          <h3>{fmtDate(jour)}</h3>
          {liste.map((m) => (
            <div class="carte mouvement" key={m.id}>
              <div>
                <div>{libelle(m)}</div>
                {m.note && m.type !== 'depart' && <small class="gris">{m.note}</small>}
                {m.par_claude && <span class="badge claude">par Claude</span>}
              </div>
              <div class="mvt-droite">
                <b class={signe(m) > 0 ? 'vert' : 'rouge'}>{signe(m) > 0 ? '+' : '−'}{fmtDA(m.montant)}</b>
                <button class="btn-suppr" onClick={() => { if (!demander('Supprimer cette ligne ?')) return; const photo = instantane(); supprimer('mouvements', m); toast('Ligne supprimée', photo) }} aria-label="Supprimer">🗑</button>
              </div>
            </div>
          ))}
        </section>
      ))}
      {!mvts.length && <Vide emoji="💰" texte="Aucun mouvement pour l'instant." />}
    </div>
  )
}

// ---------- Engagements ----------
// Carte d'un engagement : appui long = modifier
function CarteEngagement({ e, ouvrir, toast }) {
  const long = useAppuiLong(() => ouvrir('engagement', e))
  return (
    <div class={`carte engagement ${e.echeance && e.echeance < today() && e.statut === 'en_cours' ? 'retard' : ''}`} {...long}>
      <div class="tache-texte">
        <button class="tache-titre lien-personne" onClick={() => ouvrir('personne', e.personne)}>{SENS[e.sens].emoji} {SENS[e.sens].court} <u>{e.personne}</u> ›</button>
        <div class="badges">
          {e.montant && <span class="badge">{fmtDA(e.montant)}</span>}
          {e.date_debut && <span class="badge">💸 {SENS[e.sens].debutCourt.replace(' le', '')} {fmtDate(e.date_debut).toLowerCase()}</span>}
          {e.echeance && <span class={`badge ${e.echeance < today() && e.statut === 'en_cours' ? 'rouge' : ''}`}>📅 {fmtDate(e.echeance)}</span>}
          {e.par_claude && <span class="badge claude">par Claude</span>}
        </div>
        {e.description && <small class="gris">{e.description}</small>}
        {Number(e.montant) > 0 && Number(e.rembourse) > 0 && (
          <div class="progression"><span style={{ width: `${Math.min(100, (e.rembourse / e.montant) * 100)}%` }} /><small>{fmtDA(e.rembourse)} rendus · reste {fmtDA(e.montant - e.rembourse)}</small></div>
        )}
      </div>
      {e.statut === 'en_cours' && (
        <div class="tache-actions colonne">
          <div class="tache-actions">
            <button class="btn-fait" onClick={() => { if (demander(`Marquer comme ${e.sens === 'promesse' ? 'tenue' : 'rendu'} ?`)) { const photo = instantane(); reglerEngagement(e); vibre('succes'); toast(e.sens === 'promesse' ? 'Promesse tenue ✅' : 'Rendu ✅ (total mis à jour)', photo) } }}>✅</button>
            <button class="btn-report" onClick={() => { const photo = instantane(); reporterEngagement(e, 7); toast('Échéance repoussée d’une semaine', photo) }}>+7j</button>
          </div>
          {e.sens !== 'promesse' && Number(e.montant) > 0 && <button class="btn-partiel" onClick={() => ouvrir('partiel', e)}>½ Partiel <Nouveau n={6} /></button>}
        </div>
      )}
    </div>
  )
}

export function Engagements({ data, ouvrir, toast }) {
  const [voirRegles, setVoirRegles] = useState(false)
  const engs = data.engagements.filter((e) => !e.supprime)
  const enCours = engs.filter((e) => e.statut === 'en_cours').sort((a, b) => (a.echeance || '9999').localeCompare(b.echeance || '9999'))
  const regles = engs.filter((e) => e.statut === 'regle')
  const somme = (sens) => enCours.filter((e) => e.sens === sens).reduce((s, e) => s + Number(e.montant || 0) - Number(e.rembourse || 0), 0)
  return (
    <div class="ecran">
      <div class="grille-2">
        <div class="carte chiffre"><small>Je dois</small><b class="rouge">{fmtDA(somme('je_dois'))}</b></div>
        <div class="carte chiffre"><small>On me doit</small><b class="vert">{fmtDA(somme('on_me_doit'))}</b></div>
      </div>
      <button class="btn-secondaire" onClick={() => ouvrir('engagement')}>＋ Nouvel engagement</button>
      <p class="aide">Touche un nom pour voir sa fiche · reste appuyé sur une carte pour la modifier <Nouveau n={7} /></p>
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
export function Tableau({ data }) {
  const [per, setPer] = useState('mois')
  const [debut, setDebut] = useState(today().slice(0, 8) + '01')
  const [fin, setFin] = useState(today())
  const [ouverte, setOuverte] = useState(null)
  const [d, f] = periode(per, debut, fin)
  const mvts = data.mouvements.filter((m) => !m.supprime)
  const s = statsPeriode(mvts, d, f)
  const evo = evolutionMensuelle(mvts)
  const maxCat = Math.max(1, ...s.parCategorie.map((c) => c.montant))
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
    <div class="ecran">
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
        {!s.parCategorie.length && <p class="aide">Aucune dépense sur cette période.</p>}
        {s.parCategorie.map((c) => (
          <div key={c.id}>
            <button class="barre-ligne" onClick={() => setOuverte(ouverte === c.id ? null : c.id)}>
              <span class="barre-label">{c.emoji} {c.label}</span>
              <span class="barre-fond"><span class="barre" style={{ width: `${(c.montant / maxCat) * 100}%` }} /></span>
              <span class="barre-val">{fmtDA(c.montant)}<small> · {Math.round((c.montant / s.sorties) * 100)}%</small></span>
            </button>
            {ouverte === c.id && (
              <div class="detail">
                {s.depenses.filter((m) => (m.categorie || 'divers') === c.id).sort((a, b) => b.date.localeCompare(a.date)).map((m) => (
                  <div class="detail-ligne" key={m.id}><span>{fmtDate(m.date)}{m.note ? ` · ${m.note}` : ''}</span><b>{fmtDA(m.montant)}</b></div>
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
