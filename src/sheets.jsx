// Les feuilles de saisie : tâche, report, dépense, revenu, engagement.
import { useState } from 'preact/hooks'
import { Feuille, Puces, Pave, Montant, ChoixDate, vibre } from './ui.jsx'
import { CATEGORIES, REVENUS, RAISONS, SENS, JOURS_LONGS, today, addDays, prochainWeekend, premiereDate, fmtDA, cat } from './logic.js'
import { ajouterTache, reporter, ajouterMouvement, ajouterEngagement } from './store.js'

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

export function NouvelleTache({ onFermer, onFait }) {
  const [titre, setTitre] = useState('')
  const [date, setDate] = useState(today())
  const [avecHeure, setAvecHeure] = useState(false)
  const [heure, setHeure] = useState('09:00')
  const [rappel, setRappel] = useState(60)
  const [repete, setRepete] = useState(false)
  const [rep, setRep] = useState('semaine')
  const [repVal, setRepVal] = useState(new Date().getDay())
  const [joursX, setJoursX] = useState(15)
  const [jourMois, setJourMois] = useState(new Date().getDate())
  const [avecMontant, setAvecMontant] = useState(false)
  const [montant, setMontant] = useState('')
  const [categorie, setCategorie] = useState('divers')

  const valider = () => {
    if (!titre.trim()) return
    const valeurRep = rep === 'semaine' ? repVal : rep === 'mois' ? jourMois : rep === 'x_jours' ? joursX : null
    const t = ajouterTache({
      titre: titre.trim(),
      date: repete && !date ? premiereDate(rep, valeurRep) : date,
      heure: avecHeure ? `${heure}:00` : null,
      rappel_avant_min: rappel,
      repetition: repete ? rep : null,
      repetition_valeur: repete ? valeurRep : null,
      montant_prevu: avecMontant && Number(montant) > 0 ? Number(montant) : null,
      categorie: avecMontant ? categorie : null,
    })
    onFait(`Tâche ajoutée : ${t.titre}`)
  }

  return (
    <Feuille titre="Nouvelle tâche" onFermer={onFermer}>
      <input class="champ grand" placeholder="Quoi ?" value={titre} onInput={(e) => setTitre(e.currentTarget.value)} autoFocus />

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

      <button class="btn-principal" disabled={!titre.trim()} onClick={valider}>Ajouter la tâche</button>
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

export function Depense({ onFermer, onFait, initial }) {
  const [montant, setMontant] = useState(initial?.montant ? String(initial.montant) : '')
  const [date, setDate] = useState(today())
  const choisir = (categorie) => {
    if (!Number(montant)) return
    vibre()
    ajouterMouvement({ type: 'depense', montant: Number(montant), categorie, date, tache_id: initial?.tache_id || null, note: initial?.note || null })
    onFait(`Dépense notée : ${fmtDA(montant)} · ${cat(categorie).label}`)
  }
  return (
    <Feuille titre="➖ Dépense" onFermer={onFermer}>
      <Montant valeur={montant} />
      <Pave valeur={montant} onChange={setMontant} />
      <div class="puces petit">
        <button class={`puce ${date === today() ? 'actif' : ''}`} onClick={() => setDate(today())}>Aujourd'hui</button>
        <button class={`puce ${date === addDays(today(), -1) ? 'actif' : ''}`} onClick={() => setDate(addDays(today(), -1))}>Hier</button>
      </div>
      <h3>{Number(montant) ? 'Touche la catégorie pour enregistrer' : "Tape d'abord le montant"}</h3>
      <div class={`grille-cat ${Number(montant) ? '' : 'inactif'}`}>
        {CATEGORIES.map((c) => (
          <button key={c.id} class={`cat-btn ${initial?.categorie === c.id ? 'suggere' : ''}`} onClick={() => choisir(c.id)}><span class="emoji-l">{c.emoji}</span>{c.label}</button>
        ))}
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

export function NouvelEngagement({ onFermer, onFait }) {
  const t = today()
  const [sens, setSens] = useState(null)
  const [personne, setPersonne] = useState('')
  const [montant, setMontant] = useState('')
  const [echeance, setEcheance] = useState(addDays(t, 7))
  const [description, setDescription] = useState('')
  const [bouge, setBouge] = useState(true)
  const ok = sens && personne.trim() && (sens === 'promesse' || Number(montant) > 0 || description.trim())
  return (
    <Feuille titre="🤝 Engagement" onFermer={onFermer}>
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
          <h3>Échéance</h3>
          <ChoixDate valeur={echeance} onChoix={setEcheance} options={[
            { id: '1s', label: '1 semaine', date: addDays(t, 7) },
            { id: '2s', label: '2 semaines', date: addDays(t, 14) },
            { id: '1m', label: '1 mois', date: addDays(t, 30) },
          ]} />
          {sens !== 'promesse' && Number(montant) > 0 && (
            <>
              <h3>{sens === 'je_dois' ? "Tu as reçu l'argent maintenant ?" : "Tu as donné l'argent maintenant ?"}</h3>
              <Puces options={[{ id: true, label: 'Oui (ça change mon total)' }, { id: false, label: 'Non, c’est ancien' }]} valeur={bouge} onChoix={setBouge} />
            </>
          )}
          <button class="btn-principal" disabled={!ok} onClick={() => {
            ajouterEngagement({ sens, personne: personne.trim(), montant: Number(montant) || null, echeance, description: description.trim() || null }, bouge)
            onFait('Engagement noté')
          }}>Enregistrer</button>
        </>
      )}
    </Feuille>
  )
}
