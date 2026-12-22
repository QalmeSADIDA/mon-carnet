// Budget de dépenses : carte « Tu peux dépenser » et feuille pour le fixer.
// Mahmoud choisit : un montant PAR JOUR, ou un montant POUR LE MOIS (divisé par le nombre de jours du mois).
import { useState } from 'preact/hooks'
import { Wallet, ChevronRight } from 'lucide-preact'
import { Feuille, Segments, vibre } from './ui.jsx'
import { Rond } from './icones.jsx'
import { fixerBudget } from './store.js'
import { today, parse, fmtDA, suiviBudget, MOIS_LONGS } from './logic.js'

const nomMois = () => MOIS_LONGS[parse(today()).getMonth()].toLowerCase()

export function CarteBudget({ data, ouvrir }) {
  const s = suiviBudget(data.budgets, data.mouvements)
  const debutMois = Number(today().slice(8)) <= 5
  if (!s) {
    return (
      <div class="liste">
        <button class="ligne" onClick={() => ouvrir('budget')}>
          <Rond de={Wallet} ton="vert" />
          <span class="ligne-texte"><span class="ligne-titre">Fixe ton budget de dépenses</span><small>Par jour, ou pour tout le mois</small></span>
          <ChevronRight size={20} class="chevron" />
        </button>
      </div>
    )
  }
  const depasse = s.resteJour < 0
  const pctMois = Math.min(100, Math.round((s.depMois / Math.max(1, s.totalMois)) * 100))
  return (
    <button class="budget" onClick={() => ouvrir('budget')}>
      {s.reprisDuMoisPrecedent && debutMois && <span class="budget-nouveau">Nouveau mois : touche ici pour garder ou changer ton budget</span>}
      <span class="budget-titre">{depasse ? 'Budget du jour dépassé de' : "Tu peux dépenser aujourd'hui"}</span>
      <b class={`budget-chiffre ${depasse ? 'rouge' : ''}`}>{fmtDA(Math.abs(s.resteJour))}</b>
      <small>{fmtDA(s.depJour)} dépensés sur {fmtDA(s.parJour)} par jour</small>
      <span class="jauge"><i class={pctMois >= 100 ? 'plein' : pctMois >= 80 ? 'presque' : ''} style={{ width: `${pctMois}%` }} /></span>
      <small>{nomMois()[0].toUpperCase() + nomMois().slice(1)} : {fmtDA(s.depMois)} sur {fmtDA(s.totalMois)}</small>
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
    onFait(`Budget de ${nomMois()} enregistré`)
  }
  return (
    <Feuille titre={`Budget de ${nomMois()}`} onFermer={onFermer}>
      <p class="aide">Choisis comment tu veux fixer ton budget. Il reste valable les mois suivants tant que tu ne le changes pas ; au début de chaque mois, l'appli te propose de le garder ou de le changer.</p>
      <Segments options={[{ id: 'mois', label: 'Pour tout le mois' }, { id: 'jour', label: 'Par jour' }]} valeur={mode} onChoix={setMode} />
      <label class="etiquette-champ">
        {mode === 'mois' ? 'Somme à dépenser ce mois-ci (DA)' : 'Somme à dépenser par jour (DA)'}
        <input class="champ grand-champ" type="number" inputMode="numeric" min="0" step="100" value={montant} onInput={(e) => setMontant(e.currentTarget.value)} placeholder={mode === 'mois' ? 'ex. 60000' : 'ex. 2000'} />
      </label>
      {n > 0 && <p class="aide">{apercu[0].toUpperCase() + apercu.slice(1)}</p>}
      <button class="btn-principal" onClick={valider}>Enregistrer</button>
    </Feuille>
  )
}
