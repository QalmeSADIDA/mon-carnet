// Les feuilles de saisie : tâche, report, dépense, revenu, engagement.
import { useState } from 'preact/hooks'
import { Feuille, Puces, Pave, Montant, ChoixDate, vibre, Nouveau, demander } from './ui.jsx'
import { CATEGORIES, GROUPES, REVENUS, RAISONS, SENS, JOURS_LONGS, today, addDays, prochainWeekend, premiereDate, fmtDA, fmtDate, fmtDateLongue, cat, rev, depensesFavorites, categoriesFrequentes, signe } from './logic.js'
import { ajouterTache, reporter, ajouterMouvement, ajouterEngagement, rembourserPartiel, getEtat, changerDateDebut, enregistrer, supprimer, modifierEngagement, supprimerEngagement, modifierMouvement, supprimerMouvement } from './store.js'
import { Share } from '@capacitor/share'
import { Capacitor } from '@capacitor/core'

const optionsDate = () => {
  const t = today()
  return [
    { id: 'auj', label: "Aujourd'hui", date: t },
    { id: 'dem', label: 'Demain', date: addDays(t, 1) },
    { id: 'apd', label: 'Après-demain', date: addDays(t, 2) },
    { id: 'we', label: 'Week-end', date: prochainWeekend() },
  ]
}

export function MenuAjout({ onChoix, onFermer }) {
  const items = [
    { id: 'tache', emoji: '✅', label: 'Tâche' },
    { id: 'depense', emoji: '➖', label: 'Dépense' },
    { id: 'revenu', emoji: '➕', label: 'Revenu' },
    { id: 'engagement', emoji: '🤝', label: 'Engagement' },
  ]
  return (
    <Feuille titre="Ajouter" onFermer={onFermer}>
      <div class="grille-2">
        {items.map((i) => (
          <button key={i.id} class="gros-bouton" onClick={() => onChoix(i.id)}><span class="emoji-xl">{i.emoji}</span>{i.label}</button>
        ))}
      </div>
    </Feuille>
  )
}

// Sert à créer une tâche, ou à la modifier quand « initial » est fourni (appui long sur une tâche)
export function NouvelleTache({ onFermer, onFait, initial }) {
  const i = initial || {}
  const [titre, setTitre] = useState(i.titre || '')
  const [date, setDate] = useState(initial ? i.date ?? null : today())
  const [avecHeure, setAvecHeure] = useState(!!i.heure)
  const [heure, setHeure] = useState(i.heure ? i.heure.slice(0, 5) : '09:00')
  const [rappel, setRappel] = useState(i.rappel_avant_min ?? 60)
  const [repete, setRepete] = useState(!!i.repetition)
  const [rep, setRep] = useState(i.repetition || 'semaine')
  const [repVal, setRepVal] = useState(i.repetition === 'semaine' ? i.repetition_valeur : new Date().getDay())
  const [joursX, setJoursX] = useState(i.repetition === 'x_jours' ? i.repetition_valeur : 15)
  const [jourMois, setJourMois] = useState(i.repetition === 'mois' ? i.repetition_valeur : new Date().getDate())
  const [avecMontant, setAvecMontant] = useState(Number(i.montant_prevu) > 0)
  const [montant, setMontant] = useState(i.montant_prevu ? String(Number(i.montant_prevu)) : '')
  const [categorie, setCategorie] = useState(i.categorie || 'divers')

  const valider = () => {
    if (!titre.trim()) return
    const valeurRep = rep === 'semaine' ? repVal : rep === 'mois' ? jourMois : rep === 'x_jours' ? joursX : null
    const champs = {
      titre: titre.trim(),
      date: repete && !date ? premiereDate(rep, valeurRep) : date,
      heure: avecHeure ? `${heure}:00` : null,
      rappel_avant_min: rappel,
      repetition: repete ? rep : null,
      repetition_valeur: repete ? valeurRep : null,
      montant_prevu: avecMontant && Number(montant) > 0 ? Number(montant) : null,
      categorie: avecMontant ? categorie : null,
    }
    if (initial) { enregistrer('taches', { id: initial.id, ...champs }); onFait(`Tâche modifiée : ${champs.titre}`) }
    else { const t = ajouterTache(champs); onFait(`Tâche ajoutée : ${t.titre}`) }
  }

  return (
    <Feuille titre={initial ? '✏️ Modifier la tâche' : 'Nouvelle tâche'} onFermer={onFermer}>
      <input class="champ grand" placeholder="Quoi ?" value={titre} onInput={(e) => setTitre(e.currentTarget.value)} autoFocus={!initial} />

      <h3>Quand ?</h3>
      <ChoixDate valeur={date} onChoix={setDate} options={optionsDate()} />

      <h3>Heure</h3>
      <Puces options={[{ id: false, label: 'Sans heure' }, { id: true, label: '🕘 À une heure précise' }]} valeur={avecHeure} onChoix={setAvecHeure} />
      {avecHeure && (
        <>
          <input type="time" class="champ" value={heure} onInput={(e) => setHeure(e.currentTarget.value)} />
          <p class="aide">Rappel avant :</p>
          <Puces options={[15, 30, 60, 120].map((m) => ({ id: m, label: m < 60 ? `${m} min` : `${m / 60} h` }))} valeur={rappel} onChoix={setRappel} />
        </>
      )}

      <h3>🔁 Répéter</h3>
      <Puces options={[{ id: false, label: 'Une seule fois' }, { id: true, label: '🔁 Répéter' }]} valeur={repete} onChoix={setRepete} />
      {repete && (
        <div class="bloc">
          <Puces
            options={[
              { id: 'jour', label: 'Chaque jour' },
              { id: 'semaine', label: 'Chaque semaine' },
              { id: 'mois', label: 'Chaque mois' },
              { id: 'annee', label: 'Chaque année' },
              { id: 'x_jours', label: 'Tous les X jours' },
            ]}
            valeur={rep}
            onChoix={setRep}
          />
          {rep === 'semaine' && <Puces options={[6, 0, 1, 2, 3, 4, 5].map((j) => ({ id: j, label: JOURS_LONGS[j].slice(0, 3) }))} valeur={repVal} onChoix={setRepVal} />}
          {rep === 'mois' && (
            <label class="ligne-champ">Le <input type="number" min="1" max="31" class="champ court" value={jourMois} onInput={(e) => setJourMois(Math.min(31, Math.max(1, Number(e.currentTarget.value) || 1)))} /> de chaque mois</label>
          )}
          {rep === 'x_jours' && (
            <label class="ligne-champ">Tous les <input type="number" min="1" max="365" class="champ court" value={joursX} onInput={(e) => setJoursX(Math.max(1, Number(e.currentTarget.value) || 1))} /> jours</label>
          )}
        </div>
      )}

      <h3>💰 Ça coûte de l'argent ?</h3>
      <Puces options={[{ id: false, label: 'Non' }, { id: true, label: 'Oui, montant prévu' }]} valeur={avecMontant} onChoix={setAvecMontant} />
      {avecMontant && (
        <div class="bloc">
          <input type="number" inputMode="numeric" class="champ" placeholder="Montant prévu (DA)" value={montant} onInput={(e) => setMontant(e.currentTarget.value)} />
          <Puces options={CATEGORIES} valeur={categorie} onChoix={setCategorie} />
        </div>
      )}

      <button class="btn-principal" disabled={!titre.trim()} onClick={valider}>{initial ? 'Enregistrer les changements' : 'Ajouter la tâche'}</button>
      {initial && <button class="lien danger" onClick={() => { if (demander('Supprimer cette tâche ?')) { supprimer('taches', initial); onFait(`Tâche supprimée : ${initial.titre}`) } }}>🗑 Supprimer la tâche</button>}
    </Feuille>
  )
}

export function Reporter({ tache, onFermer, onFait }) {
  const base = today() > (tache.date || today()) ? today() : tache.date || today()
  const options = [
    { id: 'dem', label: 'Demain', date: addDays(today(), 1) },
    { id: 'p2', label: '+2 jours', date: addDays(base, 2) },
    { id: 'we', label: 'Week-end', date: prochainWeekend() },
    { id: 's1', label: '+1 semaine', date: addDays(base, 7) },
  ]
  const [date, setDate] = useState(options[0].date)
  const [raison, setRaison] = useState(null)
  const [autre, setAutre] = useState('')
  const raisonFinale = raison === 'autre' ? autre.trim() : raison
  return (
    <Feuille titre={`⏭ Reporter : ${tache.titre}`} onFermer={onFermer}>
      <h3>À quand ?</h3>
      <ChoixDate valeur={date} onChoix={setDate} options={options} permettreSansDate={false} />
      <h3>Pourquoi ?</h3>
      <Puces options={[...RAISONS.map((r) => ({ id: r, label: r })), { id: 'autre', label: 'Autre…' }]} valeur={raison} onChoix={setRaison} />
      {raison === 'autre' && <input class="champ" placeholder="La raison" value={autre} onInput={(e) => setAutre(e.currentTarget.value)} autoFocus />}
      {(tache.nb_reports || 0) >= 2 && <p class="avertissement">C'est le {(tache.nb_reports || 0) + 1}e report de cette tâche.</p>}
      <button class="btn-principal" disabled={!date || !raisonFinale} onClick={() => { reporter(tache, date, raisonFinale); onFait('Tâche reportée') }}>Reporter</button>
    </Feuille>
  )
}

// Grille de catégories : les plus utilisées d'abord, puis toutes, rangées par groupe
function GrilleCategories({ actif, choisie, onChoix }) {
  const frequentes = categoriesFrequentes(getEtat().mouvements)
  const bouton = (c) => (
    <button key={c.id} class={`cat-btn petit ${choisie === c.id ? 'suggere' : ''}`} onClick={() => onChoix(c.id)}>
      <span class="emoji-l">{c.emoji}</span><span>{c.label}</span>
    </button>
  )
  return (
    <div class={actif ? '' : 'inactif'}>
      {frequentes.length > 0 && (<><h4 class="titre-groupe">⭐ Les plus utilisées</h4><div class="grille-cat trois">{frequentes.map(bouton)}</div></>)}
      {GROUPES.map((g) => (
        <div key={g.id}>
          <h4 class="titre-groupe">{g.emoji} {g.label}</h4>
          <div class="grille-cat trois">{CATEGORIES.filter((c) => c.groupe === g.id).map(bouton)}</div>
        </div>
      ))}
    </div>
  )
}

// Choix de la date d'une ligne d'argent
function DateArgent({ date, setDate }) {
  const [perso, setPerso] = useState(false)
  const t = today()
  return (
    <div>
      <div class="puces petit">
        <button class={`puce ${date === t && !perso ? 'actif' : ''}`} onClick={() => { setPerso(false); setDate(t) }}>Aujourd'hui</button>
        <button class={`puce ${date === addDays(t, -1) && !perso ? 'actif' : ''}`} onClick={() => { setPerso(false); setDate(addDays(t, -1)) }}>Hier</button>
        <button class={`puce ${perso || (date !== t && date !== addDays(t, -1)) ? 'actif' : ''}`} onClick={() => setPerso(true)}>📅 {date !== t && date !== addDays(t, -1) ? fmtDate(date) : 'Autre jour'}</button>
      </div>
      {perso && <input type="date" class="champ" value={date} max={t} onInput={(e) => e.currentTarget.value && setDate(e.currentTarget.value)} />}
    </div>
  )
}

// Dépense : nouvelle (initial = suggestion venant d'une tâche) ou modification (edition = la ligne existante)
export function Depense({ onFermer, onFait, initial, edition }) {
  const base = edition || initial || {}
  const [montant, setMontant] = useState(base.montant ? String(Number(base.montant)) : '')
  const [date, setDate] = useState(edition?.date || today())
  const [note, setNote] = useState(edition?.note || '')
  const [categorie, setCategorie] = useState(edition?.categorie || null)
  const choisir = (c) => {
    if (!Number(montant)) return
    if (edition) { setCategorie(c); return }
    vibre()
    ajouterMouvement({ type: 'depense', montant: Number(montant), categorie: c, date, tache_id: initial?.tache_id || null, note: note.trim() || initial?.note || null })
    onFait(`Dépense notée : ${fmtDA(montant)} · ${cat(c).label}`)
  }
  return (
    <Feuille titre={edition ? '✏️ Modifier la dépense' : '➖ Dépense'} onFermer={onFermer}>
      <Montant valeur={montant} />
      {!initial && !edition && depensesFavorites(getEtat().mouvements).length > 0 && (
        <div class="favoris mini">
          {depensesFavorites(getEtat().mouvements).map((f) => (
            <button key={f.categorie + f.montant} class="favori" onClick={() => { vibre(); ajouterMouvement({ type: 'depense', montant: f.montant, categorie: f.categorie, note: f.note }); onFait(`${f.note || cat(f.categorie).label} · ${fmtDA(f.montant)} noté`) }}>
              <span>{cat(f.categorie).emoji}</span><span><b>{f.note || cat(f.categorie).label}</b><small>{fmtDA(f.montant)}</small></span>
            </button>
          ))}
          <Nouveau n={4} />
        </div>
      )}
      <Pave valeur={montant} onChange={setMontant} />
      <DateArgent date={date} setDate={setDate} />
      <input class="champ" placeholder="Note (facultatif) : ex. thé avec Karim" value={note} onInput={(e) => setNote(e.currentTarget.value)} />
      <h3>{edition ? 'Catégorie' : Number(montant) ? 'Touche la catégorie pour enregistrer' : "Tape d'abord le montant"}</h3>
      <GrilleCategories actif={!!Number(montant)} choisie={categorie || initial?.categorie} onChoix={choisir} />
      {edition && <button class="btn-principal" disabled={!Number(montant)} onClick={() => { modifierMouvement(edition, { montant: Number(montant), categorie: categorie || 'divers', date, note: note.trim() || null }); onFait('Dépense modifiée ✅') }}>Enregistrer les changements</button>}
    </Feuille>
  )
}

// Autres lignes d'argent (revenu, argent de départ, remboursement…) : montant, date, note (+ type de revenu)
export function ModifierArgent({ m, onFermer, onFait }) {
  const [montant, setMontant] = useState(String(Number(m.montant)))
  const [date, setDate] = useState(m.date)
  const [note, setNote] = useState(m.note || '')
  const [categorie, setCategorie] = useState(m.categorie || 'autre')
  const titre = m.type === 'revenu' ? 'Revenu' : m.type === 'depart' ? "Argent de départ" : m.note || 'Mouvement'
  return (
    <Feuille titre={`✏️ ${titre}`} onFermer={onFermer}>
      <Montant valeur={montant} />
      <Pave valeur={montant} onChange={setMontant} />
      <DateArgent date={date} setDate={setDate} />
      <input class="champ" placeholder="Note (facultatif)" value={note} onInput={(e) => setNote(e.currentTarget.value)} />
      {m.type === 'revenu' && <Puces options={REVENUS} valeur={categorie} onChoix={setCategorie} />}
      <button class="btn-principal" disabled={!Number(montant)} onClick={() => { modifierMouvement(m, { montant: Number(montant), date, note: note.trim() || null, ...(m.type === 'revenu' ? { categorie } : {}) }); onFait('Modifié ✅') }}>Enregistrer les changements</button>
    </Feuille>
  )
}

// Menu de l'appui long : ✏️ Modifier / 🗑 Supprimer
export function MenuActions({ quoi, element, onFermer, ouvrir, onFait }) {
  const libelle = quoi === 'tache' ? `« ${element.titre} »`
    : quoi === 'engagement' ? `${SENS[element.sens].court} ${element.personne}`
    : element.type === 'depense' ? `${cat(element.categorie).emoji} ${element.note || cat(element.categorie).label} · ${fmtDA(element.montant)}`
    : `${element.note || (element.type === 'revenu' ? rev(element.categorie).label : 'Argent')} · ${fmtDA(element.montant)}`
  const modifier = () => {
    if (quoi === 'tache') ouvrir('tache', element)
    else if (quoi === 'engagement') ouvrir('engagement', element)
    else if (element.type === 'depense') ouvrir('modifier_depense', element)
    else ouvrir('modifier_argent', element)
  }
  const effacer = () => {
    const question = quoi === 'engagement' ? "Supprimer cet engagement (et l'argent qui y est lié) ?" : 'Supprimer définitivement ?'
    if (!demander(question)) return
    if (quoi === 'tache') supprimer('taches', element)
    else if (quoi === 'engagement') supprimerEngagement(element)
    else supprimerMouvement(element)
    onFait('Supprimé 🗑')
  }
  return (
    <Feuille titre={libelle} onFermer={onFermer}>
      <div class="menu-actions">
        <button class="action-ligne" onClick={modifier}><span class="emoji-l">✏️</span><span><b>Modifier</b><small>Changer le texte, la date, le montant…</small></span></button>
        <button class="action-ligne danger" onClick={effacer}><span class="emoji-l">🗑</span><span><b>Supprimer</b><small>Tu pourras encore toucher « Annuler » juste après</small></span></button>
      </div>
    </Feuille>
  )
}

export function Revenu({ onFermer, onFait, typeInitial }) {
  const [montant, setMontant] = useState('')
  const choisir = (categorie) => {
    if (!Number(montant)) return
    vibre()
    ajouterMouvement({ type: 'revenu', montant: Number(montant), categorie })
    onFait(`Revenu noté : ${fmtDA(montant)}`)
  }
  return (
    <Feuille titre={typeInitial === 'salaire' ? '💼 Salaire du mois' : '➕ Revenu'} onFermer={onFermer}>
      <Montant valeur={montant} />
      <Pave valeur={montant} onChange={setMontant} />
      <h3>{Number(montant) ? 'Touche le type pour enregistrer' : "Tape d'abord le montant"}</h3>
      <div class={`grille-2 ${Number(montant) ? '' : 'inactif'}`}>
        {REVENUS.map((r) => (
          <button key={r.id} class={`gros-bouton ${typeInitial === r.id ? 'suggere' : ''}`} onClick={() => choisir(r.id)}><span class="emoji-l">{r.emoji}</span>{r.label}</button>
        ))}
      </div>
    </Feuille>
  )
}

// Sert à créer un engagement, ou à le modifier quand « initial » est fourni (appui long)
export function NouvelEngagement({ onFermer, onFait, initial }) {
  const t = today()
  const i = initial || {}
  const [sens, setSens] = useState(i.sens || null)
  const [personne, setPersonne] = useState(i.personne || '')
  const [montant, setMontant] = useState(i.montant ? String(Number(i.montant)) : '')
  const [echeance, setEcheance] = useState(initial ? i.echeance ?? null : addDays(t, 7))
  const [dateDebut, setDateDebut] = useState(i.date_debut || t)
  const [description, setDescription] = useState(i.description || '')
  const [bouge, setBouge] = useState(true)
  const ok = sens && personne.trim() && (sens === 'promesse' || Number(montant) > 0 || description.trim())
  return (
    <Feuille titre={initial ? '✏️ Modifier' : '🤝 Engagement'} onFermer={onFermer}>
      <div class="grille-3">
        {Object.entries(SENS).map(([id, s]) => (
          <button key={id} class={`gros-bouton ${sens === id ? 'actif' : ''}`} onClick={() => setSens(id)}><span class="emoji-l">{s.emoji}</span>{s.label}</button>
        ))}
      </div>
      {sens && (
        <>
          <input class="champ grand" placeholder={sens === 'je_dois' ? 'À qui ?' : sens === 'on_me_doit' ? 'Qui ?' : 'Qui a promis / à qui ?'} value={personne} onInput={(e) => setPersonne(e.currentTarget.value)} />
          {sens !== 'promesse' && <input type="number" inputMode="numeric" class="champ" placeholder="Montant (DA)" value={montant} onInput={(e) => setMontant(e.currentTarget.value)} />}
          <input class="champ" placeholder={sens === 'promesse' ? 'Quoi ? (ex. m’aider à déménager)' : 'Note (facultatif)'} value={description} onInput={(e) => setDescription(e.currentTarget.value)} />
          <h3>📅 {SENS[sens].debut}</h3>
          <ChoixDate valeur={dateDebut} onChoix={(d) => setDateDebut(d || t)} permettreSansDate={false} options={[
            { id: 'auj', label: "Aujourd'hui", date: t },
            { id: 'hier', label: 'Hier', date: addDays(t, -1) },
            { id: 's1', label: 'Il y a une semaine', date: addDays(t, -7) },
          ]} />
          {dateDebut > t && <p class="avertissement">Cette date est dans le futur : vérifie-la.</p>}
          <h3>{sens === 'promesse' ? 'À tenir pour le' : 'À rendre pour le'}</h3>
          <ChoixDate valeur={echeance} onChoix={setEcheance} options={[
            { id: '1s', label: '1 semaine', date: addDays(t, 7) },
            { id: '2s', label: '2 semaines', date: addDays(t, 14) },
            { id: '1m', label: '1 mois', date: addDays(t, 30) },
          ]} />
          {!initial && sens !== 'promesse' && Number(montant) > 0 && (
            <>
              <h3>{sens === 'je_dois' ? "Cet argent est-il dans mon total ?" : "Cet argent est-il sorti de mon total ?"}</h3>
              <Puces options={[{ id: true, label: 'Oui, ça change mon total' }, { id: false, label: 'Non, déjà compté avant' }]} valeur={bouge} onChoix={setBouge} />
            </>
          )}
          <button class="btn-principal" disabled={!ok} onClick={() => {
            const champs = { sens, personne: personne.trim(), montant: Number(montant) || null, echeance, date_debut: dateDebut, description: description.trim() || null }
            if (initial) { modifierEngagement(initial, champs); onFait('Modifié ✅') }
            else { ajouterEngagement(champs, bouge); onFait('Engagement noté') }
          }}>{initial ? 'Enregistrer les changements' : 'Enregistrer'}</button>
          {initial && <button class="lien danger" onClick={() => { if (demander(`Supprimer cet engagement (et l'argent qui y est lié) ?`)) { supprimerEngagement(initial); onFait('Engagement supprimé') } }}>🗑 Supprimer</button>}
        </>
      )}
    </Feuille>
  )
}

// ---------- 🆕 Proposition 6 : remboursement partiel ----------
export function Partiel({ eng, onFermer, onFait }) {
  const reste = Number(eng.montant || 0) - Number(eng.rembourse || 0)
  const [montant, setMontant] = useState('')
  const ok = Number(montant) > 0 && Number(montant) <= reste
  return (
    <Feuille titre={eng.sens === 'je_dois' ? `💸 J'ai rendu une partie à ${eng.personne}` : `💸 ${eng.personne} m'a rendu une partie`} onFermer={onFermer}>
      <p class="aide">Pour quand la personne ne rend pas tout d'un coup. Reste à {eng.sens === 'je_dois' ? 'rendre' : 'recevoir'} : <b>{fmtDA(reste)}</b> sur {fmtDA(eng.montant)}. Tape combien a été rendu aujourd'hui :</p>
      <Montant valeur={montant} />
      <div class="puces petit">
        {[0.25, 0.5].map((f) => <button key={f} class="puce" onClick={() => setMontant(String(Math.round(reste * f)))}>{f * 100} %</button>)}
        <button class="puce" onClick={() => setMontant(String(reste))}>Tout ({fmtDA(reste)})</button>
      </div>
      <Pave valeur={montant} onChange={setMontant} />
      {Number(montant) > reste && <p class="avertissement">C'est plus que ce qui reste.</p>}
      <button class="btn-principal" disabled={!ok} onClick={() => { rembourserPartiel(eng, Number(montant)); vibre('succes'); onFait(Number(montant) >= reste ? 'Tout est rendu ✅' : `${fmtDA(montant)} notés · reste ${fmtDA(reste - Number(montant))}`) }}>Enregistrer</button>
    </Feuille>
  )
}

// ---------- 🆕 Proposition 7 : fiche d'une personne + message de rappel ----------
export function FichePersonne({ nom, data, onFermer }) {
  const [copie, setCopie] = useState(false)
  const engs = data.engagements.filter((e) => !e.supprime && e.personne.toLowerCase() === nom.toLowerCase())
  const ids = new Set(engs.map((e) => e.id))
  const historique = data.mouvements.filter((m) => !m.supprime && ids.has(m.engagement_id)).sort((a, b) => b.date.localeCompare(a.date))
  const enCours = engs.filter((e) => e.statut === 'en_cours')
  const reste = (e) => Number(e.montant || 0) - Number(e.rembourse || 0)
  const meDoit = enCours.filter((e) => e.sens === 'on_me_doit').reduce((s, e) => s + reste(e), 0)
  const jeDois = enCours.filter((e) => e.sens === 'je_dois').reduce((s, e) => s + reste(e), 0)
  const solde = meDoit - jeDois
  const prochaine = enCours.filter((e) => e.echeance).sort((a, b) => a.echeance.localeCompare(b.echeance))[0]
  // Détail de chaque prêt avec sa date : « 5 000 DA le 12 novembre »
  const detail = (sens) => enCours.filter((e) => e.sens === sens && reste(e) > 0)
    .map((e) => `${fmtDA(e.montant)}${e.date_debut ? ` le ${fmtDateLongue(e.date_debut)}` : ''}${Number(e.rembourse) > 0 ? ` (il reste ${fmtDA(reste(e))})` : ''}`)
  const liste = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' et ' + l[l.length - 1] : l[0] || '')
  const promesses = enCours.filter((e) => e.sens === 'promesse')
  const message = solde > 0
    ? `Salam ${nom}, j'espère que tu vas bien. Petit rappel amical : je t'ai prêté ${liste(detail('on_me_doit'))}${prochaine ? `, à rendre pour le ${fmtDateLongue(prochaine.echeance)}` : ''}. Dis-moi quand ça t'arrange. Merci !`
    : solde < 0
    ? `Salam ${nom}, je n'oublie pas : tu m'as prêté ${liste(detail('je_dois'))}${prochaine ? `. Je compte te rendre ça pour le ${fmtDateLongue(prochaine.echeance)}` : ''}. Merci encore !`
    : promesses.length
    ? `Salam ${nom}, j'espère que tu vas bien. Petit rappel amical : ${liste(promesses.map((p) => `${p.description ? `« ${p.description} »` : 'ta promesse'}${p.date_debut ? ` (promis le ${fmtDateLongue(p.date_debut)})` : ''}`))}${promesses[0].echeance ? `, prévu pour le ${fmtDateLongue(promesses[0].echeance)}` : ''}. Merci !`
    : null
  const [modif, setModif] = useState(null)
  const partager = async () => {
    // Dans l'APK : la fenêtre de partage d'Android (WhatsApp, SMS…) ; ailleurs : celle du navigateur
    try { if (Capacitor.isNativePlatform()) { await Share.share({ text: message, dialogTitle: `Envoyer à ${nom}` }); return } } catch { return }
    try { if (navigator.share) { await navigator.share({ text: message }); return } } catch {}
    try { await navigator.clipboard.writeText(message); setCopie(true) } catch { setCopie(true) }
  }
  return (
    <Feuille titre={`👤 ${nom}`} onFermer={onFermer}>
      {solde === 0 && promesses.length ? (
        <div class="carte solde-personne"><small>🤝 Promesse en cours</small><div class="titre-promesse">{promesses.map((p) => p.description || 'Promesse').join(' · ')}</div></div>
      ) : (
        <div class={`carte solde-personne ${solde > 0 ? 'vert-bord' : solde < 0 ? 'rouge-bord' : ''}`}>
          <small>{solde > 0 ? `${nom} te doit` : solde < 0 ? `Tu dois à ${nom}` : 'Vous êtes quittes'}</small>
          <div class="gros-chiffre">{fmtDA(Math.abs(solde))}</div>
        </div>
      )}
      {message && (
        <>
          <h3>Message de rappel</h3>
          <div class="message-rappel">{message}</div>
          <button class="btn-principal" onClick={partager}>📤 Envoyer (WhatsApp, SMS…)</button>
          {copie && <p class="info">Message copié : colle-le dans WhatsApp.</p>}
        </>
      )}
      <h3>Engagements</h3>
      {engs.map((e) => (
        <div class="carte petite eng-fiche" key={e.id}>
          <div>{SENS[e.sens].emoji} <b>{SENS[e.sens].label}{e.montant ? ` · ${fmtDA(e.montant)}` : ''}</b> · {e.statut === 'regle' ? '✅ réglé' : 'en cours'}</div>
          <div class="eng-dates">
            <button class="date-pret" onClick={() => setModif(modif === e.id ? null : e.id)}>📅 {SENS[e.sens].debutCourt} {e.date_debut ? fmtDateLongue(e.date_debut) : '—'} ✏️</button>
            {e.echeance && <span class="gris">· à rendre le {fmtDateLongue(e.echeance)}</span>}
          </div>
          {modif === e.id && <input type="date" class="champ" value={e.date_debut || ''} max={today()} onInput={(ev) => { if (ev.currentTarget.value) changerDateDebut(e, ev.currentTarget.value) }} />}
        </div>
      ))}
      {historique.length > 0 && <h3>Historique</h3>}
      {historique.map((m) => <div class="detail-ligne" key={m.id}><span>{fmtDate(m.date)} · {m.note}</span><b class={signe(m) > 0 ? 'vert' : 'rouge'}>{signe(m) > 0 ? '+' : '−'}{fmtDA(m.montant)}</b></div>)}
      <Nouveau n={7} />
    </Feuille>
  )
}
