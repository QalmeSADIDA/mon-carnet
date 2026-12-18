// Budget de dépenses : carte « Tu peux dépenser » et feuille pour le fixer.
// Mahmoud choisit : un montant PAR JOUR, ou un montant POUR LE MOIS (divisé par le nombre de jours du mois).
import { useState } from 'preact/hooks'
import { Feuille, Puces, vibre } from './ui.jsx'
import { fixerBudget } from './store.js'
import { today, parse, fmtDA, suiviBudget, MOIS_LONGS } from './logic.js'

const nomMois = () => MOIS_LONGS[parse(today()).getMonth()].toLowerCase()

export function CarteBudget({ data, ouvrir }) {
  const s = suiviBudget(data.budgets, data.mouvements)
  const debutMois = Number(today().slice(8)) <= 5
  if (!s) {
    return (
      <button class="carte budget vide" onClick={() => ouvrir('budget')}>
        <b>💰 Fixe ton budget de dépenses</b>
        <small class="gris">Par jour, ou pour tout le mois (je le divise par le nombre de jours)</small>
      </button>
    )
  }
  const depasse = s.resteJour < 0
  const pctMois = Math.min(100, Math.round((s.depMois / Math.max(1, s.totalMois)) * 100))
  return (
    <button class="carte budget" onClick={() => ouvrir('budget')}>
      {s.reprisDuMoisPrecedent && debutMois && <div class="budget-nouveau">Nouveau mois : touche ici pour garder ou changer ton budget</div>}
      <small>Tu peux dépenser aujourd'hui</small>
      <div class="reste-chiffre">{fmtDA(s.parJour)} <small>/ jour</small></div>
      <div class={`budget-jour ${depasse ? 'rouge' : ''}`}>
        Dépensé aujourd'hui : <b>{fmtDA(s.depJour)}</b> · {depasse ? <>dépassé de <b>{fmtDA(-s.resteJour)}</b></> : <>reste <b>{fmtDA(s.resteJour)}</b></>}
      </div>
      <div class="budget-barre"><i class={pctMois >= 100 ? 'rouge-bg' : pctMois >= 80 ? 'orange-bg' : ''} style={{ width: `${pctMois}%` }} /></div>
      <small class="gris">{nomMois()} : {fmtDA(s.depMois)} dépensés sur {fmtDA(s.totalMois)}{s.budget.mode === 'mois' ? ` (${fmtDA(s.totalMois)} ÷ ${s.joursMois} jours)` : ''}</small>
    </button>
  )
}

export function FeuilleBudget({ data, onFermer, onFait }) {
  const actuel = suiviBudget(data.budgets, data.mouvements)
  const [mode, setMode] = useState(actuel?.budget.mode || 'mois')
  const [montant, setMontant] = useState(actuel ? String(Number(actuel.budget.montant)) : '')
  const n = Number(montant) || 0
  const joursMois = actuel?.joursMois || new Date(parse(today()).getFullYear(), parse(today()).getMonth() + 1, 0).getDate()
  const apercu = mode === 'mois' ? `soit ${fmtDA(Math.round(n / joursMois))} par jour (${joursMois} jours en ${nomMois()})` : `soit ${fmtDA(n * joursMois)} pour ${nomMois()}`
  const valider = () => {
    if (!n) return
    fixerBudget(mode, n)
    vibre('succes')
    onFait(`💰 Budget de ${nomMois()} enregistré`)
  }
  return (
    <Feuille titre={`💰 Budget de ${nomMois()}`} onFermer={onFermer}>
      <p class="aide">Choisis comment tu veux fixer ton budget. Il reste valable les mois suivants tant que tu ne le changes pas ; au début de chaque mois, l'appli te propose de le garder ou de le changer.</p>
      <Puces options={[{ id: 'mois', label: '📅 Pour tout le mois' }, { id: 'jour', label: '☀️ Par jour' }]} valeur={mode} onChoix={setMode} />
      <label class="etiquette-champ">
        {mode === 'mois' ? 'Somme à dépenser ce mois-ci (DA)' : 'Somme à dépenser par jour (DA)'}
        <input class="champ grand-champ" type="number" inputMode="numeric" min="0" step="100" value={montant} onInput={(e) => setMontant(e.currentTarget.value)} placeholder={mode === 'mois' ? 'ex. 60000' : 'ex. 2000'} />
      </label>
      {n > 0 && <p class="aide">👉 {apercu}</p>}
      <button class="btn-principal" onClick={valider}>Enregistrer</button>
    </Feuille>
  )
}
