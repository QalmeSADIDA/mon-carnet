// Petits éléments d'interface réutilisés partout : feuille du bas, pavé numérique, puces.
import { useState } from 'preact/hooks'
import { DEMO } from './config.js'

// Demande de confirmation (dans l'aperçu web, les fenêtres de confirmation sont bloquées : on accepte directement)
export const demander = (msg) => (DEMO ? true : window.confirm(msg))

export function Feuille({ titre, onFermer, children }) {
  return (
    <div class="voile" onClick={(e) => e.target === e.currentTarget && onFermer()}>
      <div class="feuille">
        <div class="feuille-tete">
          <h2>{titre}</h2>
          <button class="btn-rond" onClick={onFermer} aria-label="Fermer">✕</button>
        </div>
        <div class="feuille-corps">{children}</div>
      </div>
    </div>
  )
}

export function Puces({ options, valeur, onChoix, multi = false, grand = false }) {
  return (
    <div class={`puces ${grand ? 'grand' : ''}`}>
      {options.map((o) => {
        const actif = multi ? valeur?.includes(o.id) : valeur === o.id
        return (
          <button key={o.id} class={`puce ${actif ? 'actif' : ''}`} onClick={() => onChoix(o.id)}>
            {o.emoji && <span class="emoji">{o.emoji}</span>}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function Pave({ valeur, onChange }) {
  const appui = (k) => {
    if (k === '⌫') return onChange(valeur.slice(0, -1))
    if (valeur.length >= 9) return
    if (k === '000') return valeur && onChange(valeur + '000')
    if (valeur === '' && k === '0') return
    onChange(valeur + k)
  }
  return (
    <div class="pave">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', '⌫'].map((k) => (
        <button key={k} class="touche" onClick={() => appui(k)}>{k}</button>
      ))}
    </div>
  )
}

export function Montant({ valeur }) {
  const n = Number(valeur || 0)
  return <div class={`montant-saisi ${n ? '' : 'vide'}`}>{n.toLocaleString('fr-FR').replace(/ | /g, ' ')} <small>DA</small></div>
}

export function ChoixDate({ valeur, onChoix, options, permettreSansDate = true }) {
  const [perso, setPerso] = useState(false)
  const estPerso = valeur && !options.some((o) => o.date === valeur)
  return (
    <div>
      <div class="puces">
        {options.map((o) => (
          <button key={o.id} class={`puce ${valeur === o.date && !perso ? 'actif' : ''}`} onClick={() => { setPerso(false); onChoix(o.date) }}>{o.label}</button>
        ))}
        <button class={`puce ${perso || estPerso ? 'actif' : ''}`} onClick={() => setPerso(true)}>📅 Choisir</button>
        {permettreSansDate && <button class={`puce ${valeur === null && !perso ? 'actif' : ''}`} onClick={() => { setPerso(false); onChoix(null) }}>Sans date</button>}
      </div>
      {(perso || estPerso) && <input type="date" class="champ" value={valeur || ''} onInput={(e) => onChoix(e.currentTarget.value || null)} />}
    </div>
  )
}

export function Vide({ emoji, texte }) {
  return <div class="vide"><div class="vide-emoji">{emoji}</div><p>{texte}</p></div>
}
