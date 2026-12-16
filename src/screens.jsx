// Les écrans principaux : Aujourd'hui, Bilan du soir, Argent, Engagements, Tableau de bord.
import { useState, useEffect } from 'preact/hooks'
import { Puces, Vide, demander, vibre, useCompteur, Confettis } from './ui.jsx'
import {
  today, addDays, fmtDate, fmtHeure, fmtDA, fmtMois, cat, rev, SENS, libelleRepetition, trierTaches,
  tachesActives, periode, statsPeriode, evolutionMensuelle, total, signe, MOIS_LONGS, parse,
} from './logic.js'
import { marquerFait, supprimer, reglerEngagement, reporterEngagement } from './store.js'

// ---------- Une ligne de tâche ----------
function LigneTache({ t, onReporter, onFait, mode = 'normal' }) {
  const [faite, setFaite] = useState(false)
  const valider = () => { if (faite) return; setFaite(true); vibre('succes'); setTimeout(() => onFait(t), 260) }
  return (
    <div class={`carte tache ${t.date && t.date < today() ? 'retard' : ''} ${faite ? 'faite' : ''}`}>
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
  )
}

function faitAvecDepense(t, ouvrir, toast) {
  marquerFait(t)
  if (Number(t.montant_prevu) > 0) ouvrir('depense', { montant: t.montant_prevu, categorie: t.categorie, tache_id: t.id, note: t.titre })
  else toast(`✅ ${t.titre}`)
}

// ---------- Aujourd'hui ----------
export function Aujourdhui({ data, ouvrir, toast }) {
  const t0 = today()
  const actives = tachesActives(data.taches).sort(trierTaches)
  const groupes = [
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
      <button class={`carte bilan-btn ${heure >= 18 ? 'soir' : ''}`} onClick={() => ouvrir('ecran', 'bilan')}>
        <span class="emoji-l">🌙</span>
        <span><b>Bilan du soir</b><br /><small>Valider aujourd'hui et préparer demain</small></span>
      </button>
      {engProches.length > 0 && (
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
            <LigneTache key={t.id} t={t} onFait={(x) => faitAvecDepense(x, ouvrir, toast)} onReporter={(x) => ouvrir('reporter', x)} />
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
        {aValider.map((t) => <LigneTache key={t.id} t={t} onFait={(x) => faitAvecDepense(x, ouvrir, toast)} onReporter={(x) => ouvrir('reporter', x)} />)}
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
        {pourDemain.map((t) => <LigneTache key={t.id} t={t} mode="garder" onFait={(x) => setGardees([...gardees, x.id])} onReporter={(x) => ouvrir('reporter', x)} />)}
      </section>

      {argent7.length > 0 && (
        <section>
          <h3>3. 💸 Dans 7 jours</h3>
          {argent7.map((a) => <div class="carte petite" key={a}>{a}</div>)}
        </section>
      )}

      {fini && <div class="carte succes">🎉 Bilan terminé. Bonne soirée !</div>}
      {fete && <Confettis />}
    </div>
  )
}

// ---------- Argent ----------
export function Argent({ data, ouvrir }) {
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
                <button class="btn-suppr" onClick={() => demander('Supprimer cette ligne ?') && supprimer('mouvements', m)} aria-label="Supprimer">🗑</button>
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
export function Engagements({ data, ouvrir, toast }) {
  const [voirRegles, setVoirRegles] = useState(false)
  const engs = data.engagements.filter((e) => !e.supprime)
  const enCours = engs.filter((e) => e.statut === 'en_cours').sort((a, b) => (a.echeance || '9999').localeCompare(b.echeance || '9999'))
  const regles = engs.filter((e) => e.statut === 'regle')
  const somme = (sens) => enCours.filter((e) => e.sens === sens).reduce((s, e) => s + Number(e.montant || 0), 0)
  const Carte = ({ e }) => (
    <div class={`carte engagement ${e.echeance && e.echeance < today() && e.statut === 'en_cours' ? 'retard' : ''}`}>
      <div class="tache-texte">
        <div class="tache-titre">{SENS[e.sens].emoji} {SENS[e.sens].court} {e.personne}</div>
        <div class="badges">
          {e.montant && <span class="badge">{fmtDA(e.montant)}</span>}
          {e.echeance && <span class={`badge ${e.echeance < today() && e.statut === 'en_cours' ? 'rouge' : ''}`}>📅 {fmtDate(e.echeance)}</span>}
          {e.par_claude && <span class="badge claude">par Claude</span>}
        </div>
        {e.description && <small class="gris">{e.description}</small>}
      </div>
      {e.statut === 'en_cours' && (
        <div class="tache-actions">
          <button class="btn-fait" onClick={() => { if (demander(`Marquer comme ${e.sens === 'promesse' ? 'tenue' : 'rendu'} ?`)) { reglerEngagement(e); toast(e.sens === 'promesse' ? 'Promesse tenue ✅' : 'Rendu ✅ (total mis à jour)') } }}>✅</button>
          <button class="btn-report" onClick={() => { reporterEngagement(e, 7); toast('Échéance repoussée d’une semaine') }}>+7j</button>
        </div>
      )}
    </div>
  )
  return (
    <div class="ecran">
      <div class="grille-2">
        <div class="carte chiffre"><small>Je dois</small><b class="rouge">{fmtDA(somme('je_dois'))}</b></div>
        <div class="carte chiffre"><small>On me doit</small><b class="vert">{fmtDA(somme('on_me_doit'))}</b></div>
      </div>
      <button class="btn-secondaire" onClick={() => ouvrir('engagement')}>＋ Nouvel engagement</button>
      {enCours.length === 0 && <Vide emoji="🤝" texte="Aucun engagement en cours." />}
      {enCours.map((e) => <Carte key={e.id} e={e} />)}
      {regles.length > 0 && (
        <>
          <button class="lien" onClick={() => setVoirRegles(!voirRegles)}>{voirRegles ? 'Masquer' : 'Voir'} les réglés ({regles.length})</button>
          {voirRegles && regles.map((e) => <Carte key={e.id} e={e} />)}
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
  const doit = engs.filter((e) => e.sens === 'je_dois').reduce((x, e) => x + Number(e.montant || 0), 0)
  const medoit = engs.filter((e) => e.sens === 'on_me_doit').reduce((x, e) => x + Number(e.montant || 0), 0)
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
